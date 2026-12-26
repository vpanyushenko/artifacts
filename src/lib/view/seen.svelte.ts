import type { Version } from '../core/types.ts';

/** The newest step each version had as it was last open, by its letter. */
type Steps = Record<string, number>;

const inBrowser = 'artifacts-seen:';

function read(text: string | null): Steps | undefined {
	try {
		const steps: unknown = JSON.parse(text ?? 'null');
		if (typeof steps === 'object' && steps) return steps as Steps;
	} catch {}
}

/** Storage can be shut off. What was seen then holds until the page is loaded again. */
function readKept(prototype: string) {
	try {
		return read(localStorage.getItem(`${inBrowser}${prototype}`));
	} catch {}
}

const newestOf = ({ steps }: Version) => steps.at(-1)?.number ?? 0;

/**
 * Which versions got a new step since they were last open in this browser. It's of each browser alone:
 * what's open in the app is still news on a phone.
 */
export class Seen {
	/** By prototype, once something was open here. */
	#all = $state.raw<Record<string, Steps>>({});

	constructor() {
		$effect(() => {
			// Another tab opened one.
			const hear = ({ key, newValue }: StorageEvent) => {
				const steps = key?.startsWith(inBrowser) && read(newValue);
				if (key && steps) this.#all = { ...this.#all, [key.slice(inBrowser.length)]: steps };
			};
			addEventListener('storage', hear);
			return () => removeEventListener('storage', hear);
		});
	}

	#of(prototype: string) {
		return this.#all[prototype] ?? readKept(prototype);
	}

	/** Not one that's there as the prototype is first opened, nor a version's first step. */
	isNew(prototype: string, version: Version) {
		const steps = this.#of(prototype);
		const newest = newestOf(version);
		return Boolean(steps) && newest > 1 && newest > (steps?.[version.letter] ?? 0);
	}

	/** Keeps that `open` is, at its newest step, or that none is at that. */
	see(prototype: string, versions: Version[], open?: string) {
		const before = this.#of(prototype);
		const now = { ...before };
		for (const version of versions) {
			const { letter } = version;
			const newest = newestOf(version);
			// A folder can be another's by now, with fewer steps.
			now[letter] = !before || letter === open ? newest : Math.min(before[letter] ?? 0, newest);
		}
		const text = JSON.stringify(now);
		if (before && text === JSON.stringify(before)) return;
		this.#all = { ...this.#all, [prototype]: now };
		try {
			localStorage.setItem(`${inBrowser}${prototype}`, text);
		} catch {}
	}
}
