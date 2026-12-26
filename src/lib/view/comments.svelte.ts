import type { Comment, NewComment, Prototype, Rect } from '../core/types.ts';

/** A name for a new comment. `randomUUID` isn't there on a phone, which has no https here. */
export const newId = () =>
	[...crypto.getRandomValues(new Uint8Array(12))]
		.map((byte) => byte.toString(16).padStart(2, '0'))
		.join('');

/** A prototype's comments: the feed's, and changes to them, which come back through the feed. */
export class Comments {
	readonly #prototype: () => Prototype;
	/**
	 * What the last change answered with. The feed comes on a connection of its own, so for a moment
	 * it can still say what was before: this holds `fresh` that long, and then until the feed says
	 * something new.
	 */
	#answered = $state.raw<{ over: Comment[]; list: Comment[]; fresh: boolean }>();
	/** Deleted here, the last one last, for Undo. */
	#deleted: string[] = [];

	constructor(prototype: () => Prototype) {
		this.#prototype = prototype;
	}

	get list(): Comment[] {
		const { comments } = this.#prototype();
		const answered = this.#answered;
		return answered && (answered.fresh || answered.over === comments) ? answered.list : comments;
	}

	get canRestore() {
		return this.#deleted.length > 0;
	}

	/** Whether it was kept. */
	async #send(method: string, path: string, body: unknown): Promise<boolean> {
		const { id } = this.#prototype();
		try {
			const response = await fetch(`/prototypes/${encodeURIComponent(id)}/comments${path}`, {
				method,
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(body),
				signal: AbortSignal.timeout(20_000),
			});
			if (!response.ok) return false;
			const list: Comment[] = await response.json();
			const answered = { over: this.#prototype().comments, list, fresh: true };
			this.#answered = answered;
			setTimeout(() => {
				if (this.#answered === answered) this.#answered = { ...answered, fresh: false };
			}, 500);
			return true;
		} catch {
			return false;
		}
	}

	add = (comment: NewComment) => this.#send('POST', '', comment);
	edit = (id: string, words: string) => this.#send('PATCH', `/${id}`, { words });

	async remove(id: string) {
		const done = await this.#send('PATCH', `/${id}`, { deleted: true });
		if (done) this.#deleted.push(id);
		return done;
	}

	/** Brings back `id`, or the one deleted last. Gives the one it brought back. */
	async restore(id = this.#deleted.at(-1)) {
		if (!id || !(await this.#send('PATCH', `/${id}`, { deleted: false }))) return;
		this.#deleted = this.#deleted.filter((one) => one !== id);
		return id;
	}

	/** Sends the page a comment was made on, for its picture. The comment holds without one. */
	picture = (id: string, page: string, over: Rect) =>
		this.#send('PUT', `/${id}/page`, { page, over });
}
