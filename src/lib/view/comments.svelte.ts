import { SvelteMap } from 'svelte/reactivity';
import { isOpen, lastOf, olderOf, saidOn } from '../core/comment.ts';
import type {
	About,
	At,
	Comment,
	NewComment,
	Unsent as One,
	Rect,
	Said,
	Version,
} from '../core/types.ts';
import type { Place } from '../frame/messages.ts';
import type { Standing } from '../live.svelte.ts';
import { signing } from '../signing.svelte.ts';
import { whereOf } from './about.ts';
import type { Goings } from './going.svelte.ts';
import { draftOf, type How, type Line, lineOf, linesInChat, type Message } from './lines.ts';
import { say } from './say.ts';
import { signOf } from './standing.ts';
import { type On, standsOn } from './stands.ts';
import type { Unsent } from './unsent.svelte.ts';
import type { Waiting } from './waits.ts';

/** A name for a new comment. `randomUUID` isn't there on a phone, which has no https here. */
export const newId = () =>
	[...crypto.getRandomValues(new Uint8Array(12))]
		.map((byte) => byte.toString(16).padStart(2, '0'))
		.join('');

/** How long one deleted or resolved here can be brought back, in milliseconds. The file has it longer. */
const undoable = 60 * 60 * 1000;

/** How a comment leaves the prototype. */
export type Leaves = 'deleted' | 'resolved';

/** What shows of the prototype in this window, and where each comment is on it. */
type Shows = On & { places: Record<string, Place> };

/** What was taken off from its line a moment ago, as it was, and whether that's done. */
type Offered = { how: Leaves; comment?: Comment; draft?: One; done: Promise<boolean> };

/** What is taken off with a line, by its id: a comment, or what was half written. */
const takenOf = ({ key, draft, comment }: Line) => (draft ? key : (comment?.id ?? key));

/** The comments on a prototype: the feed's, and changes to them, which come back through the feed. */
export class Comments {
	readonly #prototype: string;
	readonly #fed: () => Comment[];
	readonly #versions: () => Version[];
	readonly #unsent: Unsent;
	readonly #now: () => Standing;
	readonly #isWorking: () => boolean;
	readonly #goings: Goings;
	/** The one whose note is open in this window, by its id, for a chat to show which that is. */
	open = $state<string>();
	/** How many were added or replied to in this window, for a chat to go to its end. */
	added = $state(0);
	/** What the window shows of the prototype, as the view says. */
	shows = $state.raw<Shows>();
	/** What is being written here, by its id. */
	#writes = $state<string>();
	/** Those taken off from their line, which offers them back for a while. By the comment's or the draft's id. */
	readonly #offered = new SvelteMap<string, Offered>();
	/**
	 * What the last change answered with. The feed comes on a connection of its own, so for a moment
	 * it can still say what was before: this holds `fresh` that long, and then until the feed says
	 * something new.
	 */
	#answered = $state.raw<{ over: Comment[]; list: Comment[]; fresh: boolean }>();
	/** How many changes were sent, and the last one that answered: an earlier one's comes too late. */
	#sent = 0;
	#heard = 0;
	/** Deleted or resolved here, the last one last, for Undo. */
	#gone: { id: string; version: string; how: Leaves; at: number }[] = [];

	/** Those on the prototype of that id, which the feed gives with `fed`, as it gives its `versions`. */
	constructor(
		prototype: string,
		fed: () => Comment[],
		{
			versions,
			unsent,
			now,
			isWorking,
			goings,
		}: {
			versions: () => Version[];
			unsent: Unsent;
			now: () => Standing;
			isWorking: () => boolean;
			goings: Goings;
		},
	) {
		this.#prototype = prototype;
		this.#fed = fed;
		this.#versions = versions;
		this.#unsent = unsent;
		this.#now = now;
		this.#isWorking = isWorking;
		this.#goings = goings;
	}

	/** Whether the app isn't heard. */
	get #isCut() {
		return this.#now() === 'closed' || this.#now() === 'refused';
	}

	/**
	 * Whether nothing can be sent now: the app is closed, or this is a phone that can only look. What's
	 * written is kept until that's over.
	 */
	get closed() {
		return this.#isCut || !signing.can;
	}

	/** What to say of that. */
	get sign() {
		return signOf(this.#now());
	}

	/** Why none can be sent, deleted or resolved now. */
	get off() {
		return this.closed ? `You can do this ${this.sign.once}` : undefined;
	}

	/** Whether an agent is at work on the prototype. */
	get working() {
		return this.#isWorking();
	}

	/** Every one of them, on all of its versions, resolved ones too. */
	get all(): Comment[] {
		const comments = this.#fed();
		const answered = this.#answered;
		const isNewer = answered && (answered.fresh || answered.over === comments);
		return isNewer ? answered.list : comments;
	}

	find(id: string | undefined): Comment | undefined {
		return this.all.find((one) => one.id === id);
	}

	#stepsOf = (version: string) =>
		this.#versions().find(({ letter }) => letter === version)?.steps ?? [];

	/** Whether a comment, or a new one that's half written, shows there: `standsOn` has when. */
	stands = (one: Comment | About, on: On) => standsOn(one, on, this.#stepsOf(one.version));

	/** The older step it's for, or nothing for its version's newest: `olderOf` has when. */
	olderFor = (one: Comment | About) => olderOf(one, this.#stepsOf(one.version));

	/** Those that show there. */
	standing = (on: On): Comment[] => this.all.filter((one) => this.stands(one, on));

	/** The same, with those just taken off from their line as they were: each stays in its place there. */
	get #lined(): Comment[] {
		const offered = [...this.#offered.values()].flatMap(({ comment }) => comment ?? []);
		const isOffered = ({ id }: Comment) => offered.some((one) => one.id === id);
		return [...this.all.filter((one) => !isOffered(one)), ...offered].sort(
			(a, b) => a.number - b.number,
		);
	}

	/** What someone is still writing, here or in another window: new comments, replies, and changes. */
	get unsent(): One[] {
		return this.#unsent.of(this.#prototype).filter(({ id, about, to }) => {
			if (!about && !to) return this.find(id);
			return (about || this.find(to)) && !this.#isSaid(id);
		});
	}

	/** Whether that was sent, from any window. For a moment after, the feed still has it half written too. */
	#isSaid = (id: string) => this.all.some((one) => saidOn(one).some((said) => said.id === id));

	/** The new ones among them that show there, and aren't open here. */
	newOnes = (on: On): (One & { about: About })[] =>
		this.unsent.flatMap(({ about, ...one }) => {
			if (!about || one.id === this.#writes) return [];
			return this.stands(about, on) ? [{ ...one, about }] : [];
		});

	/** A reply to it that was begun and not sent, here or in another window. */
	halfReply = ({ id }: Comment) => this.unsent.find(({ to }) => to === id);
	/** A change to it, the same. */
	halfEdit = ({ id }: Comment) => this.unsent.find((one) => one.id === id && one.was !== undefined);

	/** The line of what's half written: a new comment, a reply or a change. None once its comment is gone. */
	draftLine(one: One): Line | undefined {
		const comment = one.about ? undefined : this.find(one.to ?? one.id);
		const about = one.about ?? comment;
		return about && draftOf(one, about, comment);
	}

	/** A line for each new comment and each reply that's half written, but the one open here. */
	get #drafts(): Line[] {
		const offered = [...this.#offered.values()].flatMap(({ draft }) => draft ?? []);
		// Another window can have gone on with one that was deleted here, or sent it.
		const others = this.unsent.filter(({ id }) => !offered.some((one) => one.id === id));
		return [...others, ...offered].flatMap((one) => {
			if (one.id === this.#writes || this.#isSaid(one.id)) return [];
			return this.draftLine(one) ?? [];
		});
	}

	/** Whether what a line is of shows there. */
	#isOn({ comment, draft }: Line, on: On) {
		const one = comment ?? draft?.about;
		return one !== undefined && this.stands(one, on);
	}

	/**
	 * The older step a line opens on, with `on` what shows now, or nothing for its version's newest. It's the
	 * one that shows, where what the line is of is on that. One that's over is read where it was made. A
	 * reply is for the newest step, whatever it's to.
	 */
	opensOn({ comment, draft, about }: Line, on: On, how: How): number | undefined {
		const one = comment ?? draft?.about;
		if (!one || this.stands(one, on)) return on.older ? on.step : undefined;
		const isRead = comment && !isOpen(comment) && !draft && how === 'read';
		const isReply = draft?.to !== undefined || how === 'reply';
		const to = isRead ? about.step : isReply ? undefined : this.olderFor(one);
		const older = this.#stepsOf(about.version).slice(0, -1);
		return older.some(({ number }) => number === to) ? to : undefined;
	}

	/**
	 * The step a line is for, where that isn't the one that shows: nothing on the page says so. One that's
	 * over is for none, and what has been answered since is said by the line of what came after.
	 */
	elsewhere(line: Line): (At & { isNewest: boolean }) | undefined {
		const { comment, draft, does, about } = line;
		const { version } = about;
		const on = this.shows;
		const newest = this.#stepsOf(version).at(-1)?.number;
		const isFor = draft || (comment && does.length && isOpen(comment));
		if (!on || !newest || !isFor) return;
		const step = this.opensOn(line, on, 'read') ?? newest;
		if (version === on.version && step === on.step) return;
		return { version, step, isNewest: step === newest };
	}

	/** Whether a step has to be told with its version. */
	get several() {
		return this.#versions().length > 1;
	}

	/**
	 * The lines of a list of those on a version, one each: `here`, those that show on this step of it, with
	 * what's half written, and `past`, those it's done with, the last first. The newest step's list has what's
	 * open on an older one too, which a press on its line opens.
	 */
	listed(on: On): { here: Line[]; past: Line[] } {
		const here: Line[] = [];
		const past: Line[] = [];
		for (const one of this.#lined) {
			if (one.version !== on.version) continue;
			const line = lineOf(one, lastOf(one), this.working);
			const isOver = line.state === 'done' || line.state === 'resolved';
			if (this.stands(one, on) || !(on.older || isOver)) here.push(line);
			else if (isOver) past.unshift(line);
		}
		const drafts = this.#drafts.filter((line) =>
			on.older ? this.#isOn(line, on) : line.about.version === on.version,
		);
		return { here: [...here, ...drafts], past };
	}

	/** The lines of a chat that has these messages: see `linesInChat`. */
	inChat = (messages: Message[]) =>
		linesInChat(messages, {
			comments: this.#lined,
			drafts: this.#drafts,
			working: this.working,
		});

	/** What a line is on, and why the page that shows can't show that, when it can't. */
	whereOf(line: Line): string {
		const { about, key, comment } = line;
		const on = this.shows;
		const place = on && this.#isOn(line, on) ? on.places[comment?.id ?? key] : undefined;
		return whereOf(about, place, on?.step ?? about.step);
	}

	/** Keeps what's being written as it is now, and that this window has it open. */
	keep(one: Omit<One, 'at'>) {
		this.#writes = one.id;
		this.#unsent.write(this.#prototype, one);
		this.#unsent.open = { of: this.#prototype, id: one.id };
	}

	/** This window has it open no more. It's kept for later, or gone. Another can be open by now. */
	leave(id: string, isKept: boolean) {
		if (this.#writes === id) this.#writes = undefined;
		if (this.#unsent.open?.id === id) this.#unsent.open = undefined;
		if (!isKept) this.#unsent.write(this.#prototype, { id, words: '' });
	}

	/** The one this window had open when it was closed or loaded again. */
	get left(): One | undefined {
		const { of, id } = this.#unsent.open ?? {};
		return of === this.#prototype ? this.unsent.find((one) => one.id === id) : undefined;
	}

	/** Whether there's one that was deleted or resolved here and can still be brought back. */
	canRestore = () => Boolean(this.#lastGone());

	/** The one `id`, or the last on any version that is still there to show it on. */
	#lastGone = (id?: string) =>
		this.#gone.findLast(
			(one) =>
				one.at > Date.now() - undoable &&
				(id ? one.id === id : this.#versions().some(({ letter }) => letter === one.version)),
		);

	/**
	 * Says whether someone's in the middle of something on it in this window, and is called again as they
	 * go on: nothing goes meanwhile.
	 */
	doing(is: boolean) {
		this.#goings.doing(this.#prototype, 'page', is);
	}

	/** How the comment `id` stands while it waits to go. Nothing when it doesn't, or while the app isn't heard. */
	goingOf(id: string | undefined): Waiting | undefined {
		const going = this.#isCut || !id ? undefined : this.#goings.of(this.#prototype);
		if (!going || !id) return;
		if (going.ids.includes(id)) return going;
		if (!going.held?.includes(id)) return;
		return { ...going, ids: going.held, is: 'busy', until: undefined };
	}

	/** Tries those again that didn't go. */
	tryAgain = async () => {
		const isHeard = await this.#goings.tryAgain(this.#prototype);
		if (!isHeard) say('Not sent. Check that artifacts is open, then try again.');
	};

	/** The server's answer, read to its end: one left unread holds on to its connection. */
	async #ask(method: string, path: string, body: unknown) {
		const address = `/prototypes/${encodeURIComponent(this.#prototype)}/comments${path}`;
		const response = await signing.fetch(address, {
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

	async #say(method: string, path: string, body: unknown) {
		const isKept = (await this.#send(method, path, body)) === 'kept';
		if (isKept) this.added += 1;
		return isKept;
	}

	add = (comment: NewComment) => this.#say('POST', '', comment);

	/** Goes on with one, which opens it again when it was resolved. */
	reply = (id: string, reply: Pick<Said, 'id' | 'words'>) =>
		this.#say('PATCH', `/${id}`, { reply });

	/** `was` is what was said last when the change was begun: another window can have changed it since. */
	async edit(id: string, words: string, was: string) {
		return (await this.#send('PATCH', `/${id}`, { words, was })) === 'kept';
	}

	/** Takes one off the prototype. Whether it's off: one that's gone from the file is too. */
	async takeOff({ id, version }: Comment, how: Leaves) {
		const done = await this.#send('PATCH', `/${id}`, { [how]: true });
		if (done === 'kept') this.#gone.push({ id, version, how, at: Date.now() });
		return done !== 'failed';
	}

	/**
	 * Brings back the comment `id`, or what was deleted or resolved last, on whichever version, as it
	 * was before that. Gives the one it brought back.
	 */
	async restore(id?: string): Promise<string | undefined> {
		const one = this.#lastGone(id);
		if (!one) return;
		this.#gone = this.#gone.filter((other) => other !== one);
		const done = await this.#send('PATCH', `/${one.id}`, { [one.how]: false });
		if (done === 'kept') {
			this.#forget(one.id);
			return one.id;
		}
		if (done === 'failed') this.#gone.push(one);
		return id || done === 'failed' ? undefined : this.restore();
	}

	/** What was just taken off from that line, which offers it back. */
	offered = (line: Line): { how: Leaves } | undefined => this.#offered.get(takenOf(line));

	/** Nothing goes while there's one that can still be brought back with a press. */
	#hold() {
		this.#goings.doing(this.#prototype, 'undo', this.#offered.size > 0);
	}

	/** Takes what a line is of away from it. The line stays a while, to offer it back. */
	async takeFrom({ comment, draft }: Line, how: Leaves) {
		if (draft) {
			this.leave(draft.id, false);
			this.#offered.set(draft.id, { how, draft, done: Promise.resolve(true) });
			return this.#hold();
		}
		if (!comment) return;
		const done = this.takeOff(comment, how);
		this.#offered.set(comment.id, { how, comment, done });
		this.#hold();
		if (await done) return;
		this.#forget(comment.id);
		say(`Not ${how}. Check that artifacts is open, then try again.`);
	}

	/** Brings back what a line offers. Rejected when it isn't back: the kit's Undo can be pressed again then. */
	async putBack(line: Line): Promise<void> {
		const { comment } = line;
		const id = takenOf(line);
		const { draft, done } = this.#offered.get(id) ?? {};
		if (draft) {
			const { at: _, ...one } = draft;
			this.#unsent.write(this.#prototype, one);
			this.#forget(id);
			return;
		}
		await done;
		if (comment && (await this.restore(id))) return;
		say('Not brought back. Check that artifacts is open, then try again.');
		throw new Error('Not brought back.');
	}

	/** That line offers it no more. */
	forget = (line: Line) => this.#forget(takenOf(line));
	#forget(id: string) {
		if (this.#offered.delete(id)) this.#hold();
	}

	/** Sends the page a comment was made on, for its picture. The comment holds without one. */
	async picture(id: string, page: string, over: Rect) {
		await this.#ask('PUT', `/${id}/page`, { page, over }).catch(() => undefined);
	}
}
