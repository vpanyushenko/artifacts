import { SvelteMap } from 'svelte/reactivity';

/** A browser asks one address for six things at most at once, and the page in front goes ahead of these. */
const atOnce = 2;
/** As many stay at hand once they're seen. */
const most = 100;

/** Gets the steps' pictures, by where they're served: those that are wanted, the first of them first. */
export class Pictures {
	/** Each that came, and that there's `none` of. */
	readonly #found = new SvelteMap<string, HTMLImageElement | 'none'>();
	readonly #coming = new Map<string, HTMLImageElement>();
	#wanted: string[] = [];
	readonly #isLive: () => boolean;

	/** With the app closed there's no telling whether there's a picture, so nothing is asked then. */
	constructor(isLive: () => boolean) {
		this.#isLive = isLive;
	}

	has(address: string) {
		return this.#found.get(address) instanceof HTMLImageElement;
	}

	/** Whether there's no picture of it, and nobody to take one. */
	lacks(address: string) {
		return this.#found.get(address) === 'none';
	}

	/** Those there were none of are asked for once more: as the app closed, it may only have been gone. */
	askAgain() {
		for (const [address, found] of this.#found) if (found === 'none') this.#found.delete(address);
	}

	/** Those before that are still on their way are called off, but for these. */
	want(addresses: string[]) {
		this.#wanted = addresses;
		for (const [address, picture] of this.#coming) {
			if (addresses.includes(address)) continue;
			this.#coming.delete(address);
			picture.onload = null;
			picture.onerror = null;
			picture.src = '';
		}
		this.#next();
	}

	#next() {
		if (!this.#isLive()) return;
		for (const address of this.#wanted) {
			if (this.#coming.size >= atOnce) return;
			if (!this.#found.has(address) && !this.#coming.has(address)) this.#get(address);
		}
	}

	#get(address: string) {
		const picture = new Image();
		this.#coming.set(address, picture);
		const end = (found: HTMLImageElement | 'none') => {
			this.#coming.delete(address);
			// Closed meanwhile, the app may have one all the same.
			if (found !== 'none' || this.#isLive()) this.#found.set(address, found);
			const old = [...this.#found.keys()].filter((one) => !this.#wanted.includes(one));
			for (const one of old.slice(0, Math.max(0, this.#found.size - most))) this.#found.delete(one);
			this.#next();
		};
		// Read ahead of being drawn, which would hold up the frame it first shows in.
		picture.onload = () =>
			picture.decode().then(
				() => this.#coming.get(address) === picture && end(picture),
				() => end('none'),
			);
		picture.onerror = () => end('none');
		picture.src = address;
	}
}
