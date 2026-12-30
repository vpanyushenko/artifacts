import { untrack } from 'svelte';
import type { Prototype } from '../core/types.ts';
import { Live, type Standing } from '../live.svelte.ts';
import { signing } from '../signing.svelte.ts';
import { Comments } from './comments.svelte.ts';
import { Goings } from './going.svelte.ts';
import { Unsent } from './unsent.svelte.ts';

/** Follows the live feed for as long as the component that makes it shows. */
export class Feed {
	/** Every prototype as it is now. Undefined until the feed's first word. */
	prototypes = $state.raw<Prototype[]>();
	#live = $state.raw<Live>();
	/** What's being written, here and in other windows. */
	readonly unsent: Unsent;
	/** How the comments that aren't sent yet stand. */
	readonly going: Goings;
	readonly #comments = new Map<string, Comments>();

	/** `remembers` is where this window keeps which comment it has open, to open it again. */
	constructor(remembers: () => Storage) {
		// A phone that can only look sends nothing. What's written there is kept as with the app closed.
		const sends = () => this.now === 'live' && signing.can;
		this.unsent = new Unsent(sends, remembers);
		this.going = new Goings(sends);
		$effect(() => {
			if (this.now === 'refused') untrack(() => signing.forget());
		});
		$effect(() => {
			const live = new Live('/feed', {
				message: (data) => {
					this.prototypes = JSON.parse(data);
				},
				unsent: (data) => this.unsent.hear(JSON.parse(data)),
				going: (data) => this.going.hear(JSON.parse(data)),
			});
			this.#live = live;
			return () => live.close();
		});
	}

	get now(): Standing {
		return this.#live?.now ?? 'opening';
	}

	/** The comments on the prototype `id`: the same ones for all that shows them, as the view and a chat. */
	commentsOn(id: string): Comments {
		const prototype = () => this.prototypes?.find((one) => one.id === id);
		const none: Prototype['comments'] = [];
		const comments =
			this.#comments.get(id) ??
			new Comments(id, () => prototype()?.comments ?? none, {
				versions: () => prototype()?.versions ?? [],
				unsent: this.unsent,
				now: () => this.now,
				isWorking: () => Boolean(prototype()?.working),
				goings: this.going,
			});
		this.#comments.set(id, comments);
		return comments;
	}
}
