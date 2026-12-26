import type { About, Comment, NewComment, Unsent as One, Rect } from '../core/types.ts';
import type { Unsent } from './unsent.svelte.ts';

/** A name for a new comment. `randomUUID` isn't there on a phone, which has no https here. */
export const newId = () =>
	[...crypto.getRandomValues(new Uint8Array(12))]
		.map((byte) => byte.toString(16).padStart(2, '0'))
		.join('');

/** One prototype's comments: the feed's, and changes to them, which come back through the feed. */
export class Comments {
	readonly #prototype: string;
	readonly #fed: () => Comment[];
	readonly #unsent: Unsent;
	readonly #isClosed: () => boolean;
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
	/** Deleted here, the last one last, for Undo. */
	#deleted: string[] = [];

	/** The comments on the prototype of that id, which the feed gives with `fed`. */
	constructor(
		prototype: string,
		fed: () => Comment[],
		{ unsent, isClosed }: { unsent: Unsent; isClosed: () => boolean },
	) {
		this.#prototype = prototype;
		this.#fed = fed;
		this.#unsent = unsent;
		this.#isClosed = isClosed;
	}

	/** Whether the app is, so nothing can be sent now. What's written is kept until it's back. */
	get closed() {
		return this.#isClosed();
	}

	/** What someone is still writing, here or in another window: new comments, and changes to one. */
	get unsent(): One[] {
		return this.#unsent.of(this.#prototype).filter(({ id }) => id !== 'chat');
	}

	/** The new ones among them that aren't open here, on the versions `of` gives. */
	newOnes(older: number | undefined): (One & { about: About })[] {
		return this.unsent.flatMap(({ about, ...one }) => {
			if (!about || one.id === this.#open || (older && about.version !== older)) return [];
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

	/** This window has it open no more. It's kept for later, or gone. */
	leave(id: string, isKept: boolean) {
		this.#open = undefined;
		this.#unsent.open = undefined;
		if (!isKept) this.#unsent.write(this.#prototype, { id, words: '' });
	}

	/** The one this window had open when it was closed or loaded again. */
	get left(): One | undefined {
		const { of, id } = this.#unsent.open ?? {};
		return of === this.#prototype ? this.unsent.find((one) => one.id === id) : undefined;
	}

	get list(): Comment[] {
		const comments = this.#fed();
		const answered = this.#answered;
		return answered && (answered.fresh || answered.over === comments) ? answered.list : comments;
	}

	/** Those made on version `older`, or with none given, as while the newest is open, all of them. */
	of(older: number | undefined): Comment[] {
		return older ? this.list.filter(({ version }) => version === older) : this.list;
	}

	get canRestore() {
		return this.#deleted.length > 0;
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

	/** Whether it was kept, or what it changes is gone. */
	async #send(method: string, path: string, body: unknown): Promise<'kept' | 'gone' | 'failed'> {
		this.#sent += 1;
		const turn = this.#sent;
		try {
			const { status, says } = await this.#ask(method, path, body);
			if (status !== 200) return status === 404 ? 'gone' : 'failed';
			const list: Comment[] = JSON.parse(says);
			if (turn < this.#heard) return 'kept';
			this.#heard = turn;
			const answered = { over: this.#fed(), list, fresh: true };
			this.#answered = answered;
			setTimeout(() => {
				if (this.#answered === answered) this.#answered = { ...answered, fresh: false };
			}, 500);
			return 'kept';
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
		const done = (await this.#send('PATCH', `/${id}`, { deleted: true })) === 'kept';
		if (done) this.#deleted.push(id);
		return done;
	}

	/** Brings back `id`, or the one deleted last that's still kept. Gives the one it brought back. */
	async restore(id?: string): Promise<string | undefined> {
		const one = id ?? this.#deleted.at(-1);
		if (!one) return;
		this.#deleted = this.#deleted.filter((other) => other !== one);
		const done = await this.#send('PATCH', `/${one}`, { deleted: false });
		if (done === 'kept') return one;
		if (done === 'failed') this.#deleted.push(one);
		return id || done === 'failed' ? undefined : this.restore();
	}

	/** Sends the page a comment was made on, for its picture. The comment holds without one. */
	async picture(id: string, page: string, over: Rect) {
		await this.#ask('PUT', `/${id}/page`, { page, over }).catch(() => undefined);
	}
}
