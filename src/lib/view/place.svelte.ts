/** Where a phone's round button stands: at which side, how far down of 1, and whether it's tucked away there. */
export type Place = { side: 'left' | 'right'; down: number; isAway: boolean };

const inBrowser = 'artifacts-tools';

/** Near a thumb, and over what a prototype has at its own foot. */
const first: Place = { side: 'right', down: 0.88, isAway: false };

function read(): Place {
	try {
		const kept: unknown = JSON.parse(localStorage.getItem(inBrowser) ?? 'null');
		if (typeof kept !== 'object' || !kept) return first;
		const { side, down, isAway } = { ...first, ...kept };
		if (!(down >= 0 && down <= 1)) return first;
		return { side: side === 'left' ? 'left' : 'right', down, isAway: isAway === true };
	} catch {}
	return first;
}

/** Where it was put in this browser. Where storage is shut off, it holds until the page is loaded again. */
export class Placed {
	#now = $state.raw(read());

	get now() {
		return this.#now;
	}

	put(to: Partial<Place>) {
		this.#now = { ...this.#now, ...to };
		try {
			localStorage.setItem(inBrowser, JSON.stringify(this.#now));
		} catch {}
	}
}
