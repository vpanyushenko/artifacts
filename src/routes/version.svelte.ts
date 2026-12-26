import type { Prototype, Version } from '#lib/core/types.ts';

/** Which version of a prototype is open: its newest, or an older one that was picked. */
export class OpenVersion {
	readonly #of: () => Prototype | undefined;
	#picked = $state<number>();

	/** `of` is the prototype that's open, and `picked` the number it starts with. */
	constructor(of: () => Prototype | undefined, picked?: number) {
		this.#of = of;
		this.#picked = picked;
	}

	/** Shows version `number`, or with nothing the newest, whichever that is by then. */
	show = (number?: number) => {
		this.#picked = number === this.newest?.number ? undefined : number;
	};

	get newest(): Version | undefined {
		return this.#of()?.versions.at(-1);
	}

	/** The one that shows, or its draft while the first is being made. */
	get shown(): Version | undefined {
		const picked = this.#of()?.versions.find(({ number }) => number === this.#picked);
		return picked ?? this.newest ?? this.#of()?.draft;
	}

	/** Its number, when there's a newer one. */
	get older(): number | undefined {
		const { newest, shown } = this;
		return newest && shown !== newest ? shown?.number : undefined;
	}

	/** What a window that shows it is called. */
	get title() {
		const of = this.#of();
		if (!of) return 'artifacts';
		return `${of.title}${this.shown ? ` · version ${this.shown.number}` : ''}`;
	}
}
