import { beatsEvery } from './core/beat.ts';

/**
 * Whether what follows the server hears it: `opening` at first, `live`, `closed` when the app is, and
 * `refused` when it's there but this page's key is too old for it.
 */
export type Standing = 'opening' | 'live' | 'closed' | 'refused';

/** A connection lost for less than this is no news. */
const blip = 400;
/** One that takes longer than this to open leads nowhere, as to a Mac that's asleep. */
const opensIn = 8000;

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
	#quiet?: ReturnType<typeof setTimeout>;
	/** Whether the server said it's over, before it went. */
	#isOver = false;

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
		this.#expect(opensIn);
		source.onopen = () => {
			clearTimeout(this.#quiet);
			clearTimeout(this.#lost);
			this.#lost = undefined;
			this.#isOver = false;
			this.now = 'live';
		};
		for (const [kind, hear] of Object.entries(this.#hears)) {
			source.addEventListener(kind, ({ data }) => hear(data));
		}
		// Over the Wi-Fi, one that’s gone says nothing. After a first beat there are more, so a few missed
		// in a row mean nobody is there.
		source.addEventListener('beat', () => this.#expect(beatsEvery * 2.5));
		// The key was taken back. Out of sight and back, it's tried again: there can be a new one.
		source.addEventListener('over', () => {
			this.#drop();
			this.#isOver = true;
			this.now = 'refused';
		});
		// Some browsers would try again themselves, and some wouldn't after the app was closed.
		source.onerror = this.#lose;
	}

	#lose = () => {
		this.#drop();
		this.#again = setTimeout(this.#look, this.now === 'live' ? 100 : 1000);
		this.#lost ??= setTimeout(this.#ask, blip);
	};

	/** It's lost, unless it's heard again within this long. */
	#expect(within: number) {
		clearTimeout(this.#quiet);
		this.#quiet = setTimeout(this.#lose, within);
	}

	/** Why it's lost: an app that's closed answers nothing at all, and another in its place no feed. */
	#ask = async () => {
		const signal = AbortSignal.timeout(3000);
		const answer = await fetch(this.#address, { method: 'HEAD', signal }).catch(() => undefined);
		if (!this.#lost) return;
		this.#lost = undefined;
		// It's back already, and the next try finds it.
		if (answer?.ok && answer.headers.get('content-type') === 'text/event-stream') return;
		this.now = answer?.status === 403 || this.#isOver ? 'refused' : 'closed';
	};

	#drop() {
		clearTimeout(this.#again);
		clearTimeout(this.#quiet);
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
