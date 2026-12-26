// A comment's picture is drawn from the page as it was: `takePage` reads it in the prototype's
// frame, and `putPage` puts it back in a page of its own, with none of the prototype's scripts
// running. Both are sent there as their own text, so they use nothing outside themselves.
import type { Rect } from '../core/types.ts';

/** What the HTML of an element doesn't say of it. */
type State = {
	/** Which element it is, in the page's order, and its name to be sure. */
	at: number;
	tag: string;
	scroll?: [x: number, y: number];
	value?: string;
	checked?: boolean;
	picture?: string;
	/** Rules a script gave a style element. */
	rules?: string;
	over?: 'modal' | 'popover';
};

export type TakenPage = { html: string; quirks: boolean; states: State[]; sheets: string[] };

/** What a comment is on, to mark in its picture, in the page's pixels. */
export type Marked = { rect: Rect; paths: string[] };

export function takePage(): string {
	const states: State[] = [];
	const shadowRoots: ShadowRoot[] = [];
	const rulesOf = (sheet: CSSStyleSheet) =>
		[...sheet.cssRules].map((rule) => rule.cssText).join('\n');
	const read = (element: Element): Omit<State, 'at' | 'tag'> => {
		const state: Omit<State, 'at' | 'tag'> = {};
		if (element.scrollLeft || element.scrollTop) {
			state.scroll = [element.scrollLeft, element.scrollTop];
		}
		if (element instanceof HTMLInputElement) {
			if (/^(checkbox|radio)$/.test(element.type)) state.checked = element.checked;
			// A password's letters stay in the page.
			else if (element.type === 'password') state.value = '•'.repeat(element.value.length);
			else if (element.type !== 'file') state.value = element.value;
		} else if (element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) {
			state.value = element.value;
		} else if (element instanceof HTMLCanvasElement) {
			state.picture = element.toDataURL();
		} else if (element instanceof HTMLStyleElement) {
			if (element.sheet?.cssRules.length && !element.textContent?.trim()) {
				state.rules = rulesOf(element.sheet);
			}
		}
		if (element.matches('dialog:modal')) state.over = 'modal';
		else if (element.matches(':popover-open')) state.over = 'popover';
		return state;
	};
	for (const [at, element] of [...document.querySelectorAll('*')].entries()) {
		if (element.shadowRoot) shadowRoots.push(element.shadowRoot);
		try {
			const state = read(element);
			if (Object.keys(state).length) states.push({ at, tag: element.localName, ...state });
		} catch {
			// A canvas with another site's picture can't be read, and is drawn empty.
		}
	}
	const root = document.documentElement;
	const about = [...root.attributes].map(
		({ name, value }) => ` ${name}="${value.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`,
	);
	const page: TakenPage = {
		html: `<html${about.join('')}>${root.getHTML({ shadowRoots })}</html>`,
		quirks: document.compatMode === 'BackCompat',
		states,
		sheets: document.adoptedStyleSheets.map(rulesOf),
	};
	return JSON.stringify(page);
}

/** Settles `window.drawn` once the page stands as it was, marked, and is ready for its picture. */
export function putPage(states: State[], sheets: string[], { rect, paths }: Marked) {
	document.currentScript?.remove();
	const put = async (element: Element, state: State) => {
		if (element instanceof HTMLInputElement) {
			if (state.checked !== undefined) element.checked = state.checked;
			if (state.value !== undefined) element.value = state.value;
		} else if (element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) {
			element.value = state.value ?? '';
		} else if (element instanceof HTMLCanvasElement && state.picture) {
			const picture = new Image();
			picture.src = state.picture;
			await picture.decode();
			element.getContext('2d')?.drawImage(picture, 0, 0);
		} else if (element instanceof HTMLStyleElement && state.rules) {
			element.textContent = state.rules;
		}
		if (element instanceof HTMLDialogElement && state.over === 'modal') {
			element.close();
			element.showModal();
		} else if (element instanceof HTMLElement && state.over === 'popover') element.showPopover();
	};
	const mark = () => {
		// The page's own styles don't reach into it, nor win over what's `!important` here.
		const over = document.createElement('artifacts-mark');
		over.popover = 'manual';
		over.style.cssText = ['all: initial', 'position: fixed', 'inset: 0', 'display: block']
			.map((style) => `${style} !important`)
			.join('; ');
		const sheet = new CSSStyleSheet();
		sheet.replaceSync('artifacts-mark::backdrop { display: none !important }');
		document.adoptedStyleSheets.push(sheet);
		const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
		svg.style.cssText = 'display: block; width: 100vw; height: 100vh; fill: none; stroke: #2563eb';
		const add = (name: string, about: Record<string, string | number>) => {
			const element = document.createElementNS('http://www.w3.org/2000/svg', name);
			for (const [key, value] of Object.entries(about)) element.setAttribute(key, `${value}`);
			svg.append(element);
		};
		for (const d of paths) add('path', { d, 'stroke-width': 3, 'stroke-linecap': 'round' });
		if (!paths.length) {
			const { x, y, width, height } = rect;
			const out = { x: x - 2, y: y - 2, width: width + 4, height: height + 4, rx: 6 };
			add('rect', { ...out, 'stroke-width': 2 });
		}
		over.attachShadow({ mode: 'open' }).append(svg);
		document.documentElement.append(over);
		// Above a dialog too.
		over.showPopover();
	};
	const drawn = async () => {
		const elements = [...document.querySelectorAll('*')];
		const known = states.filter(({ at, tag }) => elements[at]?.localName === tag);
		for (const text of sheets) {
			const sheet = new CSSStyleSheet();
			sheet.replaceSync(text);
			document.adoptedStyleSheets.push(sheet);
		}
		for (const state of known) {
			const element = elements[state.at];
			if (element) await put(element, state).catch(() => undefined);
		}
		await document.fonts.ready;
		for (const animation of document.getAnimations()) {
			try {
				animation.finish();
			} catch {
				// One that never ends is drawn wherever it is.
			}
		}
		for (const { at, scroll } of known) {
			if (!scroll) continue;
			elements[at]?.scrollTo({ left: scroll[0], top: scroll[1], behavior: 'instant' });
		}
		mark();
		await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
	};
	Object.assign(window, {
		drawn: new Promise<void>((done, failed) =>
			addEventListener('load', () => drawn().then(done, failed)),
		),
	});
}
