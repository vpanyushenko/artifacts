import { untrack } from 'svelte';
import { type Doing, type GoingNow, leftAfter } from '../core/going.ts';
import { signing } from '../signing.svelte.ts';
import { newId } from './comments.svelte.ts';
import type { Waiting } from './waits.ts';

/** How often it's said that someone goes on with what they're in the middle of, in milliseconds. */
const saysEvery = 1000;

/** Something that's being done in this window, and whether it went on since that was last said. */
type Mine = {
	of: string;
	what: Doing['what'];
	version?: string;
	/** When it last went on, by `performance.now()`. */
	at: number;
	goesOn: boolean;
	later?: ReturnType<typeof setTimeout>;
};

/** Whether it still holds them back, and wasn't left alone for so long that it doesn't. */
const isOn = ({ at }: Mine) => performance.now() - at < leftAfter;

/**
 * How the comments that aren't sent yet stand, which go to the agent by themselves. The wait is the
 * server's, one for every window. This one shows it, and says what's being done here, which holds them
 * back.
 */
export class Goings {
	#all = $state.raw<Record<string, Waiting>>({});
	readonly #isLive: () => boolean;
	readonly #window = newId();
	readonly #mine = new Map<string, Mine>();
	#turn = 0;
	#agent?: string;

	constructor(isLive: () => boolean) {
		this.#isLive = isLive;
		$effect(() => {
			// A window that's closed holds nothing back.
			const leave = () => {
				for (const one of this.#mine.values()) this.#say(one, false);
			};
			addEventListener('pagehide', leave);
			return () => {
				removeEventListener('pagehide', leave);
				leave();
				for (const { later } of this.#mine.values()) clearTimeout(later);
			};
		});
		// The app can be a new one, that knows neither.
		$effect(() => {
			if (!this.#isLive()) return;
			untrack(() => {
				for (const one of this.#mine.values()) if (isOn(one)) this.#say(one, true);
				if (this.#agent) this.#post('', { agent: this.#agent });
			});
		});
	}

	hear(now: GoingNow) {
		const heard = performance.now();
		this.#all = Object.fromEntries(
			Object.entries(now).map(([id, going]) => {
				const until = going.is === 'soon' ? heard + (going.in ?? 0) : undefined;
				return [id, { ...going, until }];
			}),
		);
	}

	/** How a prototype's stand. Nothing, when there are none. */
	of(prototype: string): Waiting | undefined {
		return this.#all[prototype];
	}

	/** Whether it was heard. */
	async #post(prototype: string, said: object, keepalive = false): Promise<boolean> {
		const change = {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(said),
			keepalive,
		};
		const answer = await signing
			.fetch(`/going${prototype && `/${encodeURIComponent(prototype)}`}`, change)
			.catch(() => undefined);
		return answer?.ok === true;
	}

	#say({ of, what, version }: Mine, is: boolean) {
		this.#turn += 1;
		const doing: Doing = { window: this.#window, what, is, version, turn: this.#turn };
		if (this.#isLive()) this.#post(of, { doing }, true);
	}

	/**
	 * Says whether someone's in the middle of something on a prototype here: on the page that shows, or a
	 * message in the chat about `version`. Called again as they go on with it. Until it's over nothing
	 * goes, or until it's been left alone for a while.
	 */
	doing(of: string, what: Doing['what'], is: boolean, version?: string) {
		const key = `${of} ${what}`;
		const was = this.#mine.get(key);
		if (!is) {
			if (!was) return;
			clearTimeout(was.later);
			this.#mine.delete(key);
			this.#say(was, false);
		} else if (was?.later) {
			was.version = version;
			was.at = performance.now();
			was.goesOn = true;
		} else {
			const mine: Mine = { of, what, version, at: performance.now(), goesOn: false };
			this.#mine.set(key, mine);
			this.#say(mine, true);
			mine.later = setTimeout(() => {
				mine.later = undefined;
				if (mine.goesOn) this.doing(of, what, true, mine.version);
			}, saysEvery);
		}
	}

	/** From now on the message that's being written in the chat, if one is, is about `version`. */
	about(of: string, version?: string) {
		const key = `${of} chat`;
		const was = this.#mine.get(key);
		if (!was || was.version === version) return;
		if (!isOn(was)) return this.doing(of, 'chat', false);
		clearTimeout(was.later);
		this.#mine.delete(key);
		this.doing(of, 'chat', true, version);
	}

	/** Tries those again that didn't go. */
	tryAgain = (prototype: string) => this.#post(prototype, { again: true });
	/** The person was told that they go by themselves. */
	told = () => this.#post('', { told: true });

	/** Who gets them: the agent picked in the chat. */
	pick(agent: string) {
		if (agent === this.#agent) return;
		this.#agent = agent;
		if (this.#isLive()) this.#post('', { agent });
	}
}
