import { placeOf } from '#lib/core/letters.ts';
import type { Prototype, Step, Version } from '#lib/core/types.ts';
import { nameOf, type Opened } from '#lib/view/opened.ts';

/** Which version of a prototype is open, and which step of it: the newest, or an older one that was picked. */
export class OpenVersion {
	readonly #of: () => Prototype | undefined;
	readonly #picked: () => Opened | undefined;

	/**
	 * `of` is the prototype that's open, and `picked` what was picked of it. Nothing is its first
	 * version, at its newest step, whichever that is by then.
	 */
	constructor(of: () => Prototype | undefined, picked: () => Opened | undefined) {
		this.#of = of;
		this.#picked = picked;
	}

	get #versions(): Version[] {
		return this.#of()?.versions ?? [];
	}

	/** The one that was picked. With that removed, it's the one before it until it's back. */
	get #version(): Version | undefined {
		const place = placeOf(this.#picked()?.version ?? '');
		const all = this.#versions;
		return all.findLast(({ letter }) => placeOf(letter) <= place) ?? all[0];
	}

	/** Its letter, once there's one. */
	get letter(): string | undefined {
		return this.#version?.letter;
	}

	/** The step that shows, or the draft while the first version is being made. */
	get shown(): Step | undefined {
		const steps = this.#version?.steps;
		const picked = this.#picked();
		const older =
			picked?.version === this.letter && steps?.find(({ number }) => number === picked?.step);
		return older || (steps?.at(-1) ?? this.#of()?.draft);
	}

	/** The number of the step, when there's a newer one. */
	get older(): number | undefined {
		const newest = this.#version?.steps.at(-1);
		return newest && this.shown !== newest ? this.shown?.number : undefined;
	}

	/** Whether there are others to tell it from. */
	get several() {
		return this.#versions.length > 1;
	}

	/** What's open, to open it again elsewhere. */
	get opened(): Opened | undefined {
		return this.letter ? { version: this.letter, step: this.older } : undefined;
	}

	/** That, with no step when it's the newest, so what's open goes on to the next one. */
	follow({ version, step }: Opened): Opened {
		const steps = this.#versions.find(({ letter }) => letter === version)?.steps;
		return { version, step: step === steps?.at(-1)?.number ? undefined : step };
	}

	/** What a window that shows it is called. */
	get title() {
		const of = this.#of();
		if (!of) return 'artifacts';
		const at = this.letter && this.shown;
		if (!at) return of.title;
		return `${of.title} · ${nameOf({ version: this.letter ?? '', step: at.number }, this.several)}`;
	}
}
