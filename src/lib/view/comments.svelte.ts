import { isNew } from '../core/comment.ts';
import type { About, Comment, NewComment, Unsent as One, Rect } from '../core/types.ts';
import type { Standing } from '../live.svelte.ts';
import { signs } from './standing.ts';
import type { Unsent } from './unsent.svelte.ts';

/** A name for a new comment. `randomUUID` isn't there on a phone, which has no https here. */
export const newId = () =>
	[...crypto.getRandomValues(new Uint8Array(12))]
		.map((byte) => byte.toString(16).padStart(2, '0'))
		.join('');

/** How long one deleted or closed here can be brought back, in milliseconds. The file has it longer. */
const undoable = 60 * 60 * 1000;

/** The comments on one version: the feed's, and changes to them, which come back through the feed. */
export class Comments {
	readonly #prototype: string;
	readonly #version: string;
	readonly #fed: () => Comment[];
	readonly #unsent: Unsent;
	readonly #now: () => Standing;
	readonly #isWorking: () => boolean;
	/** The one that is being written here. */
	#open = $state<string>();
	/**
	 * What the last change answered with. The feed comes on a connection of its own, so for a moment
	 * it can still say what was before: this holds `fresh` that long, and then until the feed says
	 * something new.
	 */
	#answered = $state.raw<{ over: Comment[]; list: Comment[]; fresh: boolean }>();
	/** How many changes were sent, and the last one that answered: an earlier one's comes too late. */
	#sent = 0;
	#heard = 0;
	/** Deleted or closed here, those of one press together, the last ones last, for Undo. */
	#gone: { ids: string[]; at: number }[] = [];

	/** Those on the version `version` of the prototype of that id, all of whose comments the feed gives with `fed`. */
	constructor(
		prototype: string,
		version: string,
		fed: () => Comment[],
		{ unsent, now, isWorking }: { unsent: Unsent; now: () => Standing; isWorking: () => boolean },
	) {
		this.#prototype = prototype;
		this.#version = version;
		this.#fed = fed;
		this.#unsent = unsent;
		this.#now = now;
		this.#isWorking = isWorking;
	}

	/** Whether the app is, so nothing can be sent now. What's written is kept until it's back. */
	get closed() {
		return this.#now() === 'closed' || this.#now() === 'refused';
	}

	/** What to say of that. */
	get sign() {
		return signs[this.#now()];
	}

	/** Whether an agent is at work on the prototype. */
	get working() {
		return this.#isWorking();
	}

	/** What someone is still writing, here or in another window: new comments, and changes to one. */
	get unsent(): One[] {
		return this.#unsent.of(this.#prototype).filter(({ id, about }) => {
			if (about) return about.version === this.#version;
			return id !== 'chat' && this.list.some((one) => one.id === id);
		});
	}

	/** The new ones among them that aren't open here, on the steps `of` gives. */
	newOnes(older: number | undefined): (One & { about: About })[] {
		return this.unsent.flatMap(({ about, ...one }) => {
			if (!about || one.id === this.#open || (older && about.step !== older)) return [];
			// For a moment after it's sent, it's both.
			return this.list.some(({ id }) => id === one.id) ? [] : [{ ...one, about }];
		});
	}

	/** Keeps what's being written as it is now, and that this window has it open. */
	keep(one: Omit<One, 'at'>) {
		this.#open = one.id;
		this.#unsent.write(this.#prototype, one);
		this.#unsent.open = { of: this.#prototype, id: one.id };
	}

	/** This window has it open no more. It's kept for later, or gone. Another can be open by now. */
	leave(id: string, isKept: boolean) {
		if (this.#open === id) this.#open = undefined;
		if (this.#unsent.open?.id === id) this.#unsent.open = undefined;
		if (!isKept) this.#unsent.write(this.#prototype, { id, words: '' });
	}

	/** Has one that was taken back as it was. */
	putBack({ id, words, about }: One) {
		this.#unsent.write(this.#prototype, { id, words, about });
	}

	/** The one this window had open when it was closed or loaded again. */
	get left(): One | undefined {
		const { of, id } = this.#unsent.open ?? {};
		return of === this.#prototype ? this.unsent.find((one) => one.id === id) : undefined;
	}

	get list(): Comment[] {
		const comments = this.#fed();
		const answered = this.#answered;
		const isNewer = answered && (answered.fresh || answered.over === comments);
		const all = isNewer ? answered.list : comments;
		return all.filter(({ version }) => version === this.#version);
	}

	/** Those made on step `older`, or with none given, as while the newest is open, all of them. */
	of(older: number | undefined): Comment[] {
		return older ? this.list.filter(({ step }) => step === older) : this.list;
	}

	get canRestore() {
		return this.#gone.some(({ at }) => at > Date.now() - undoable);
	}

	/** The ids of those to send: finished, not sent, and with no change to them half written. */
	ready(older: number | undefined): string[] {
		const halves = this.unsent.map(({ id }) => id);
		const ready = this.of(older).filter((one) => isNew(one) && !halves.includes(one.id));
		return ready.map(({ id }) => id);
	}

	/** How many are still being written, here or in another window: new ones, and changes to one. */
	unfinished(older: number | undefined): number {
		const list = this.of(older);
		return this.unsent.filter(({ id, about }) => {
			if (list.some((one) => one.id === id)) return !about;
			return Boolean(about && (!older || about.step === older));
		}).length;
	}

	/** The server's answer, read to its end: one left unread holds on to its connection. */
	async #ask(method: string, path: string, body: unknown) {
		const address = `/prototypes/${encodeURIComponent(this.#prototype)}/comments${path}`;
		const response = await fetch(address, {
			method,
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body),
			signal: AbortSignal.timeout(20_000),
		});
		return { status: response.status, says: await response.text() };
	}

	/** Whether it was kept, or what it changes is gone. The comment `leaving` can stay even so. */
	async #send(
		method: string,
		path: string,
		body: unknown,
		leaving?: string,
	): Promise<'kept' | 'stayed' | 'gone' | 'failed'> {
		this.#sent += 1;
		const turn = this.#sent;
		try {
			const { status, says } = await this.#ask(method, path, body);
			if (status !== 200) return status === 404 ? 'gone' : 'failed';
			const list: Comment[] = JSON.parse(says);
			const came = list.some(({ id }) => id === leaving) ? 'stayed' : 'kept';
			if (turn < this.#heard) return came;
			this.#heard = turn;
			const answered = { over: this.#fed(), list, fresh: true };
			this.#answered = answered;
			setTimeout(() => {
				if (this.#answered === answered) this.#answered = { ...answered, fresh: false };
			}, 500);
			return came;
		} catch {
			return 'failed';
		}
	}

	async add(comment: NewComment) {
		return (await this.#send('POST', '', comment)) === 'kept';
	}

	/** `was` is what it said when the change was begun: another window can have changed it since. */
	async edit(id: string, words: string, was: string) {
		return (await this.#send('PATCH', `/${id}`, { words, was })) === 'kept';
	}

	async remove(id: string) {
		return this.#leave([id], { deleted: true });
	}

	/** Takes them off the prototype, whatever the agent said of them. */
	close(ids: string[]) {
		return this.#leave(ids, { closed: true });
	}

	/** Gives those that left, or nothing when one failed. One another window just changed can stay. */
	async #leave(ids: string[], how: { deleted: true } | { closed: true }) {
		const all = await Promise.all(ids.map((id) => this.#send('PATCH', `/${id}`, how, id)));
		const left = ids.filter((_, index) => all[index] === 'kept');
		if (left.length) this.#gone.push({ ids: left, at: Date.now() });
		return all.every((came) => came === 'kept' || came === 'stayed') ? left : undefined;
	}

	/** Makes one the person's to send again. One the file no longer has is added again. */
	async reopen({ id, words, version, step, size, on, shape, place }: Comment) {
		const done = await this.#send('PATCH', `/${id}`, { reopened: true });
		if (done !== 'gone') return done === 'kept';
		return this.add({ id, words, version, step, size, on, ...(shape && { shape }), place });
	}

	/**
	 * Brings back what holds `id`, or what was deleted or closed last and is still kept. Gives the first
	 * it brought back.
	 */
	async restore(id?: string): Promise<string | undefined> {
		const one = this.#gone.findLast(({ ids }) => !id || ids.includes(id));
		if (!one || one.at < Date.now() - undoable) return;
		this.#gone = this.#gone.filter((other) => other !== one);
		const back = { deleted: false };
		const all = await Promise.all(one.ids.map((id) => this.#send('PATCH', `/${id}`, back)));
		const first = one.ids[all.indexOf('kept')];
		if (first) return first;
		const isFailed = all.includes('failed');
		if (isFailed) this.#gone.push(one);
		return id || isFailed ? undefined : this.restore();
	}

	/** Sends them to the agent as one message. Gives how many went, or nothing when that failed. */
	async send(ids: string[], to: { agent?: string; step?: number }): Promise<number | undefined> {
		try {
			const response = await fetch(`/send/${encodeURIComponent(this.#prototype)}`, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ comments: ids, version: this.#version, ...to }),
				signal: AbortSignal.timeout(20_000),
			});
			const said = await response.text();
			return response.ok ? JSON.parse(said).sent : undefined;
		} catch {
			return;
		}
	}

	/** Sends the page a comment was made on, for its picture. The comment holds without one. */
	async picture(id: string, page: string, over: Rect) {
		await this.#ask('PUT', `/${id}/page`, { page, over }).catch(() => undefined);
	}
}
