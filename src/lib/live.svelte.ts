/**
 * Whether what follows the server hears it: `opening` at first, `live`, `closed` when the app is, and
 * `refused` when it's there but this page's key is too old for it.
 */
export type Standing = 'opening' | 'live' | 'closed' | 'refused';

/** A connection lost for less than this is no news. */
const blip = 400;

/**
 * Follows a feed of the server's while the page is in sight, and goes on by itself when that's back.
 * A browser holds six connections to one address at most, all its tabs together, so one that's out
 * of sight gives its own up.
 */
export class Live {
	now = $state<Standing>('opening');
	readonly #address: string;
	readonly #hears: Record<string, (data: string) => void>;
	#source?: EventSource;
	#again?: ReturnType<typeof setTimeout>;
	#lost?: ReturnType<typeof setTimeout>;

	/** `hears` is called with what each kind of news says; plain ones are `message`. */
	constructor(address: string, hears: Record<string, (data: string) => void>) {
		this.#address = address;
		this.#hears = hears;
		document.addEventListener('visibilitychange', this.#look);
		this.#look();
	}

	#look = () => {
		if (document.hidden) this.#drop();
		else this.#open();
	};

	#open() {
		if (this.#source) return;
		clearTimeout(this.#again);
		const source = new EventSource(this.#address);
		this.#source = source;
		source.onopen = () => {
			clearTimeout(this.#lost);
			this.#lost = undefined;
			this.now = 'live';
		};
		for (const [kind, hear] of Object.entries(this.#hears)) {
			source.addEventListener(kind, ({ data }) => hear(data));
		}
		// Some browsers would try again themselves, and some wouldn't after the app was closed.
		source.onerror = () => {
			this.#drop();
			this.#again = setTimeout(this.#look, this.now === 'live' ? 100 : 1000);
			this.#lost ??= setTimeout(this.#ask, blip);
		};
	}

	/** Why it's lost: an app that's closed answers nothing at all, and another in its place no feed. */
	#ask = async () => {
		const answer = await fetch(this.#address, { method: 'HEAD' }).catch(() => undefined);
		if (!this.#lost) return;
		this.#lost = undefined;
		// It's back already, and the next try finds it.
		if (answer?.ok && answer.headers.get('content-type') === 'text/event-stream') return;
		this.now = answer?.status === 403 ? 'refused' : 'closed';
	};

	#drop() {
		clearTimeout(this.#again);
		this.#source?.close();
		this.#source = undefined;
	}

	close() {
		document.removeEventListener('visibilitychange', this.#look);
		clearTimeout(this.#lost);
		this.#lost = undefined;
		this.#drop();
	}
}
