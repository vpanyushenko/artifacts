// Opens a prototype's page at each size, finds what's plainly broken there, and takes its pictures.
import { makeParts } from '../frame/parts.ts';
import { addFrameScript } from '../frame/script.ts';
import { type Size, sizes } from '../view/sizes.ts';
import { type Found, type Kind, watchPage } from './page.ts';

/** A page this server has at `path`, to open as a device of that size would. */
export type LookAsk = {
	path: string;
	width: number;
	height: number;
	/** How many of the picture's pixels a CSS pixel takes, across. */
	scale: number;
	touch: boolean;
	/**
	 * Runs ahead of the page's own scripts and apart from them, and gives `watchPage`'s two functions:
	 * `next` is called until it says false, and then `found`.
	 */
	script: string;
	/** The most screenfuls to look over, and to take a picture of. */
	most: { screens: number; pictures: number };
};

export type Seen = {
	found: Found[];
	/** What its scripts threw, with the line of the page as it was served, from 1. */
	errors: { says: string; line?: number }[];
	/** Where it tried to go by itself. */
	left: string[];
	/** Each screenful as a PNG in base64, in order. */
	pictures: string[];
	/** Whether it stopped answering before it was looked over. */
	stuck: boolean;
};

/** Takes a browser, so whoever starts the server brings it. */
export type Look = (ask: LookAsk) => Promise<Seen>;

export type Finding = { kind: Kind; what: string; sizes: Size[] };
export type Picture = { size: Size; png: Uint8Array };
export type Checked = { findings: Finding[]; pictures: Picture[] };

const names = Object.keys(sizes) as Size[];
const screens = 20;
/** How many of them an agent is shown, at each size. They stay in its conversation from then on. */
export const few = 4;

/** How far down the frame's script moves the page's own lines. */
const added = addFrameScript('').split('\n').length - 1;

const scriptFor = (width: number, touch: boolean) =>
	`(${watchPage})((${makeParts})(), ${JSON.stringify({ width, touch })})`;

function foundIn({ found, errors, left, stuck }: Seen, path: string): Found[] {
	const thrown = errors
		// The browser saying it will draw the rest in the next frame. Nothing is broken by it.
		.filter(({ says }) => !says.includes('ResizeObserver loop'))
		.map(({ says, line }) => ({
			kind: 'error' as const,
			what: line && line > added ? `${says}, at line ${line - added}` : says,
		}));
	const gone = left.map((to) => ({
		kind: 'out' as const,
		what: to.endsWith(path)
			? 'The page loads itself again'
			: `The page goes to ${to.slice(0, 120)} by itself`,
	}));
	const still = {
		kind: 'error' as const,
		what: 'The page stopped answering, as with a script that never ends',
	};
	return [...found, ...gone, ...thrown, ...(stuck ? [still] : [])];
}

function lookAtAll(look: Look, path: string, pictures: number) {
	return Promise.all(
		names.map((size) => {
			const { width, height } = sizes[size];
			const touch = size !== 'desktop';
			const scale = size === 'phone' ? 2 : 1;
			const script = scriptFor(width, touch);
			return look({ path, width, height, scale, touch, script, most: { screens, pictures } });
		}),
	);
}

let last: Promise<unknown> = Promise.resolve();

/**
 * Looks over the page at `path`, at every size. What's wrong at several is one finding. One page at a
 * time: each takes a browser window for every size.
 */
export async function check(look: Look, path: string, pictures = few): Promise<Checked> {
	const looking = last.then(() => lookAtAll(look, path, pictures));
	last = looking.catch(() => undefined);
	const seen = await looking;
	const findings = new Map<string, Finding>();
	const taken: Picture[] = [];
	for (const [at, size] of names.entries()) {
		const one = seen[at];
		if (!one) continue;
		for (const { kind, what } of foundIn(one, path)) {
			const key = `${kind} ${what}`;
			const finding = findings.get(key) ?? { kind, what, sizes: [] };
			findings.set(key, finding);
			if (!finding.sizes.includes(size)) finding.sizes.push(size);
		}
		for (const picture of one.pictures) {
			taken.push({ size, png: Buffer.from(picture, 'base64') });
		}
	}
	return { findings: [...findings.values()], pictures: taken };
}
