import { untrack } from 'svelte';
import { saysAny } from '../core/comment.ts';
import type { Unsent as One, UnsentNow } from '../core/types.ts';
import { signing } from '../signing.svelte.ts';

/** Typing is sent on this often, in milliseconds. */
const sendsEvery = 300;
const inBrowser = 'artifacts-unsent:';
const opened = 'artifacts-writing';

type Mine = { of: string; one: One };

/** Storage can be shut off, and full. What's written is then with the app alone. */
function attempt<T>(what: () => T): T | undefined {
	try {
		return what();
	} catch {
		return;
	}
}

/**
 * What's being written and isn't sent. Each word is kept in this browser as it's typed, and a moment
 * later with the prototype, so neither a closed window nor a closed app loses it. What the app
 * doesn't have yet it gets once it's back.
 */
export class Unsent {
	#fed = $state.raw<UnsentNow>({});
	/** Whether the feed has said it yet: what this browser kept can be older. */
	#heard = $state(false);
	/** What was written here and the feed hasn't said yet, by its place in this browser. */
	#mine = $state.raw<Record<string, Mine>>({});
	readonly #isLive: () => boolean;
	readonly #remembers: () => Storage;
	#timer?: ReturnType<typeof setTimeout>;

	/** `remembers` is where this window keeps which one it has open. */
	constructor(isLive: () => boolean, remembers: () => Storage) {
		this.#isLive = isLive;
		this.#remembers = remembers;
		$effect(() => {
			// The last chance, as when the window closes.
			const leave = () => document.hidden && this.#send();
			document.addEventListener('visibilitychange', leave);
			return () => {
				document.removeEventListener('visibilitychange', leave);
				this.#send();
			};
		});
		$effect(() => {
			if (!this.#isLive() || !this.#heard) return;
			// A phone that can only look shows it all the same, and it goes once that can send.
			void signing.can;
			untrack(() => {
				attempt(this.#pickUp);
				this.#send();
			});
		});
	}

	/** Takes over what this browser kept that the app didn't get, as from a window closed since. */
	#pickUp = () => {
		const all = { ...this.#mine };
		for (const [place, text] of Object.entries(localStorage)) {
			if (!place.startsWith(inBrowser)) continue;
			const left: Mine = JSON.parse(text);
			if (!(Number(all[place]?.one.at) >= left.one.at)) all[place] = left;
		}
		this.#mine = all;
		this.#leaveOld();
	};

	#fedOne(prototype: string, id: string) {
		return this.#fed[prototype]?.find((one) => one.id === id);
	}

	/** All that's being written for a prototype, or with '' for one still to be asked for. */
	of(prototype: string): One[] {
		const mine = Object.values(this.#mine).filter(({ of }) => of === prototype);
		const fed = (this.#fed[prototype] ?? []).filter(
			({ id }) => !mine.some(({ one }) => one.id === id),
		);
		return [...fed, ...mine.map(({ one }) => one)].filter(saysAny);
	}

	/** Keeps it, in place of what it was. With no words, nor a drawing, it's gone. */
	write(prototype: string, one: Omit<One, 'at'>) {
		const kept = this.of(prototype).find(({ id }) => id === one.id);
		if (kept ? kept.words === one.words && kept.about === one.about : !saysAny(one)) return;
		const place = `${inBrowser}${prototype}/${one.id}`;
		// Newer than all that's known of it, whatever another device's clock says.
		const known = Math.max(
			this.#fedOne(prototype, one.id)?.at ?? 0,
			this.#mine[place]?.one.at ?? 0,
		);
		const mine = { of: prototype, one: { ...one, at: Math.max(Date.now(), known + 1) } };
		this.#mine = { ...this.#mine, [place]: mine };
		attempt(() => localStorage.setItem(place, JSON.stringify(mine)));
		this.#soon();
	}

	hear(now: UnsentNow) {
		this.#fed = now;
		this.#heard = true;
		this.#leaveOld();
	}

	/** Forgets what the app has as new or newer, sent and taken back ones too. */
	#leaveOld() {
		for (const [place, { of, one }] of Object.entries(this.#mine)) {
			const fed = this.#fedOne(of, one.id);
			if (fed ? fed.at >= one.at : !saysAny(one)) this.#forget(place);
		}
	}

	#forget(place: string) {
		const { [place]: _, ...others } = this.#mine;
		this.#mine = others;
		attempt(() => localStorage.removeItem(place));
	}

	#soon() {
		this.#timer ??= setTimeout(() => this.#send(), sendsEvery);
	}

	#send() {
		clearTimeout(this.#timer);
		this.#timer = undefined;
		if (!this.#isLive() || !signing.can) return;
		for (const [place, mine] of Object.entries(this.#mine)) this.#put(place, mine);
	}

	async #put(place: string, mine: Mine) {
		const body = JSON.stringify({ of: mine.of, unsent: mine.one });
		const change = {
			method: 'PUT',
			headers: { 'content-type': 'application/json' },
			body,
			// It goes on once the window is closed. A browser takes only so much of those.
			keepalive: body.length < 30_000,
		};
		const answer = await signing.fetch('/unsent', change).catch(() => undefined);
		if (this.#mine[place] !== mine) return;
		if (!answer?.ok) {
			// Not now: it's sent again as more is typed, or once the feed is back.
			if (!answer && this.#isLive()) this.#soon();
			return;
		}
		// Kept, the feed says so. It isn't when it was sent meanwhile, or a newer one is there.
		const { kept } = await answer.json().catch(() => ({ kept: true }));
		if (!kept && this.#mine[place] === mine) this.#forget(place);
	}

	/** The one this window has open, to open it again after a reload. */
	get open(): { of: string; id: string } | undefined {
		return attempt(() => JSON.parse(this.#remembers().getItem(opened) ?? 'null')) ?? undefined;
	}

	set open(now) {
		attempt(() => {
			if (now) this.#remembers().setItem(opened, JSON.stringify(now));
			else this.#remembers().removeItem(opened);
		});
	}
}
