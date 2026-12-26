import type { Part, Rect } from '../core/types.ts';
import type { Spot } from './messages.ts';

/**
 * Finds a page's parts: the pieces someone would point at, never every nested div. It runs inside
 * the prototype's page, sent there as its own text (script.ts), so it uses nothing outside itself.
 */
export function makeParts() {
	const titles = 'h1, h2, h3, h4, h5, h6, [role="heading"]';
	const controls =
		'a[href], button, input:not([type="hidden"]), select, textarea, summary, label, ' +
		'[contenteditable=""], [contenteditable="true"], [onclick], [role="button"], [role="link"], ' +
		'[role="tab"], [role="switch"], [role="checkbox"], [role="radio"], [role="slider"], ' +
		'[role="menuitem"], [role="option"]';
	const landmarks = 'header, footer, nav, form, dialog, [role="dialog"], ul, ol, dl, table';
	const pieces =
		`${titles}, p, li, dt, dd, tr, td, th, table, img, svg, canvas, video, audio, figure, ` +
		'blockquote, pre, hr, header, footer, nav, aside, section, article, form, fieldset, dialog, ' +
		'[role="img"], [role="dialog"]';
	/** What a person calls each, the first that fits. */
	const kinds: [selector: string, kind: string][] = [
		['input[type="checkbox"], [role="checkbox"], [role="switch"]', 'Checkbox'],
		['input[type="radio"], [role="radio"], [role="option"]', 'Choice'],
		['input[type="range"], [role="slider"]', 'Slider'],
		['button, summary, input:is([type="button"], [type="submit"], [type="reset"])', 'Button'],
		['[role="tab"]', 'Tab'],
		['[role="button"], [role="menuitem"]', 'Button'],
		['input, select, textarea, [contenteditable]', 'Field'],
		['a[href], [role="link"]', 'Link'],
		['label', 'Label'],
		[titles, 'Title'],
		['img, svg, canvas, figure, [role="img"]', 'Picture'],
		['video', 'Video'],
		['audio', 'Sound'],
		['li, tr, dt, dd', 'Row'],
		['td, th', 'Cell'],
		['table', 'Table'],
		['ul, ol, dl', 'List'],
		['header', 'Header'],
		['footer', 'Footer'],
		['nav', 'Menu'],
		['form, fieldset', 'Form'],
		['dialog, [role="dialog"]', 'Dialog'],
		['article', 'Card'],
		['section, aside, main', 'Section'],
		['hr', 'Line'],
		['p, blockquote, pre', 'Text'],
	];

	const isPage = (element: Element) =>
		element === document.body || element === document.documentElement;
	const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();
	const short = (text: string) => {
		const line = oneLine(text);
		return line.length > 60 ? `${line.slice(0, 59)}…` : line;
	};
	/** Its words as shown, which an SVG has none of. */
	// biome-ignore lint/performance/useDomNodeTextContent: only innerText leaves out what's hidden
	const wordsOf = (element: Element) => (element instanceof HTMLElement ? element.innerText : '');
	const hasOwnWords = (element: Element) =>
		[...element.childNodes].some(
			(node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
		);

	/** One of several alike, side by side: a row, a card in a grid. */
	const isOneOfMany = (element: Element) =>
		[...(element.parentElement?.children ?? [])].some(
			(other) =>
				other !== element &&
				other.localName === element.localName &&
				other.getAttribute('class') === element.getAttribute('class'),
		);

	/** Has a look of its own, as a card has: a background, a border, a shadow. */
	const isBoxed = (element: Element) => {
		const style = getComputedStyle(element);
		const behind = element.parentElement && getComputedStyle(element.parentElement);
		const colored =
			!/^(transparent|rgba\(.*, 0\))$/.test(style.backgroundColor) &&
			style.backgroundColor !== behind?.backgroundColor;
		const sides = [
			style.borderTopWidth,
			style.borderRightWidth,
			style.borderBottomWidth,
			style.borderLeftWidth,
		];
		return (
			colored ||
			style.backgroundImage !== 'none' ||
			style.boxShadow !== 'none' ||
			sides.some((side) => Number.parseFloat(side) > 0)
		);
	};

	/** Fills the page, as a wrapper around all of it does. */
	const isWhole = (element: Element) => {
		const { width, height } = element.getBoundingClientRect();
		const page = document.documentElement;
		return width >= page.clientWidth * 0.95 && height >= page.scrollHeight * 0.9;
	};

	const isPart = (element: Element) => {
		if (element instanceof SVGElement && element.ownerSVGElement) return false;
		if (isWhole(element)) return false;
		if (element.matches(pieces) || element.localName.includes('-')) return true;
		if (hasOwnWords(element)) {
			// A word set apart in a sentence belongs to the sentence.
			const inline = getComputedStyle(element).display === 'inline';
			return !inline || !(element.parentElement && hasOwnWords(element.parentElement));
		}
		// Two bare divs side by side are layout; two of a class are cards, or rows.
		const named = element.childElementCount > 0 && element.getAttribute('class');
		return isBoxed(element) || Boolean(named && isOneOfMany(element));
	};

	/** The part `element` is of. A control is one whole, but for a card that's all one link. */
	const partOf = (element: Element | null): Element | null => {
		const control = element?.closest(controls);
		if (control && !isPage(control) && !control.querySelector(`${titles}, p, li`)) return control;
		for (let at = element; at && !isPage(at); at = at.parentElement) {
			if (at === control || isPart(at)) return at;
		}
		return null;
	};

	const labelOf = (element: Element): string => {
		const by = element
			.getAttribute('aria-labelledby')
			?.split(/\s+/)
			.map((id) => document.getElementById(id)?.textContent ?? '')
			.join(' ');
		const said =
			by?.trim() ||
			element.getAttribute('aria-label')?.trim() ||
			element.getAttribute('alt')?.trim() ||
			element.querySelector(':scope > title')?.textContent?.trim();
		if (said) return short(said);
		if (element instanceof HTMLInputElement && /^(button|submit|reset)$/.test(element.type)) {
			return short(element.value);
		}
		if (
			element instanceof HTMLInputElement ||
			element instanceof HTMLTextAreaElement ||
			element instanceof HTMLSelectElement
		) {
			const hint = element instanceof HTMLSelectElement ? '' : element.placeholder;
			const label = element.labels?.[0];
			return short((label && wordsOf(label)) || hint || element.name);
		}
		const title = element.querySelector(titles);
		if (title) return short(title.textContent ?? '');
		if (element.matches(landmarks)) return '';
		const first = wordsOf(element)
			.split('\n')
			.find((line) => line.trim());
		return short(
			first || element.querySelector('img[alt]')?.getAttribute('alt') || element.id || '',
		);
	};

	const kindOf = (element: Element) => {
		const kind = kinds.find(([selector]) => element.matches(selector))?.[1];
		if (kind === 'Picture' && element.getBoundingClientRect().width <= 48) return 'Icon';
		return kind ?? (element.childElementCount ? (isBoxed(element) ? 'Card' : 'Group') : 'Text');
	};

	const nameOf = (element: Element) => {
		if (isPage(element)) return 'The page';
		const label = labelOf(element);
		return label ? `${kindOf(element)} “${label}”` : kindOf(element);
	};

	/** The row or card `element` is in, when that's one of several alike. */
	const rowOf = (element: Element) => {
		for (let at = element.parentElement; at && !isPage(at); at = at.parentElement) {
			if (at.childElementCount && isOneOfMany(at)) return at;
		}
	};

	const selectorOf = (element: Element) => {
		const steps: string[] = [];
		for (
			let at: Element | null = element;
			at && at !== document.documentElement;
			at = at.parentElement
		) {
			const id = at.id && `#${CSS.escape(at.id)}`;
			if (id && document.querySelectorAll(id).length === 1) {
				steps.unshift(id);
				break;
			}
			const { localName } = at;
			const alike = [...(at.parentElement?.children ?? [])].filter(
				(one) => one.localName === localName,
			);
			const nth = alike.length > 1 ? `:nth-of-type(${alike.indexOf(at) + 1})` : '';
			steps.unshift(`${CSS.escape(localName)}${nth}`);
		}
		return steps.join(' > ') || 'html';
	};

	const describe = (element: Element): Part => {
		const row = rowOf(element);
		return {
			name: nameOf(element),
			selector: selectorOf(element),
			tag: element.localName,
			text: oneLine(wordsOf(element)).slice(0, 300),
			...(row && { within: nameOf(row) }),
		};
	};

	const labelIn = (name: string) => name.match(/“(.*)”$/)?.[1] ?? '';
	/** Says the same, or nearly: a count or a price can have changed, and a word or two. */
	const isLike = (one: string, other: string) => {
		const plain = (text: string) => labelIn(text).toLowerCase().replace(/\d+/g, '0');
		if (plain(one) === plain(other)) return true;
		const words = (text: string) => new Set(plain(text).match(/\p{L}+/gu));
		const [mine, theirs] = [words(one), words(other)];
		const shared = [...mine].filter((word) => theirs.has(word)).length;
		return shared > 0 && shared >= Math.min(mine.size, theirs.size) / 2;
	};

	/** The element `part` describes, in this page as it is now, or in another version of it. */
	const find = (part: Part): Element | null => {
		if (part.selector === 'body' || part.selector === 'html') return document.body;
		let there: Element | null = null;
		try {
			there = document.querySelector(part.selector);
		} catch {
			// Not a selector: what describes it is only data.
		}
		const inItsRow = (element: Element) => {
			if (!part.within) return true;
			const row = rowOf(element);
			return Boolean(row && isLike(part.within, nameOf(row)));
		};
		if (there && (there.localName !== part.tag || !inItsRow(there))) there = null;
		if (there && isLike(part.name, nameOf(there))) return there;
		if (labelIn(part.name)) {
			for (const element of document.querySelectorAll(CSS.escape(part.tag))) {
				if (nameOf(element) === part.name && inItsRow(element)) return element;
			}
		}
		// The same place with other words is still it, but not one of many: that's another row.
		return there && !isOneOfMany(there) ? there : null;
	};

	/** The part of `element` that isn't scrolled away or folded up inside something else. */
	const isShown = (element: Element) => {
		if (!element.checkVisibility({ visibilityProperty: true })) return false;
		let { left, top, right, bottom } = element.getBoundingClientRect();
		if (right <= left || bottom <= top) return false;
		for (let at = element; at.parentElement && !isPage(at.parentElement); at = at.parentElement) {
			if (getComputedStyle(at).position === 'fixed') break;
			if (getComputedStyle(at.parentElement).overflow === 'visible') continue;
			const holds = at.parentElement.getBoundingClientRect();
			left = Math.max(left, holds.left);
			top = Math.max(top, holds.top);
			right = Math.min(right, holds.right);
			bottom = Math.min(bottom, holds.bottom);
			if (right <= left || bottom <= top) return false;
		}
		return true;
	};

	const rectOf = (element: Element): Rect => {
		const { x, y, width, height } = element.getBoundingClientRect();
		return { x, y, width, height };
	};

	/** The least box that holds all of `rects`. */
	const union = (rects: Rect[]): Rect => {
		const x = Math.min(...rects.map((rect) => rect.x));
		const y = Math.min(...rects.map((rect) => rect.y));
		const right = Math.max(...rects.map((rect) => rect.x + rect.width));
		const bottom = Math.max(...rects.map((rect) => rect.y + rect.height));
		return { x, y, width: right - x, height: bottom - y };
	};

	/** Every part to be seen, in the page's order. */
	const all = () => {
		const found: Element[] = [];
		for (const element of document.body.querySelectorAll('*')) {
			if (partOf(element) !== element || !isShown(element)) continue;
			// One that only wraps the next is the same piece to a person.
			const wrap = found.at(-1);
			const same = wrap?.contains(element) && !element.matches(controls);
			if (
				wrap &&
				same &&
				`${Object.values(rectOf(wrap))}` === `${Object.values(rectOf(element))}`
			) {
				continue;
			}
			found.push(element);
		}
		return found;
	};

	const at = ({ x, y }: Spot) => partOf(document.elementFromPoint(x, y));

	/** How much of `rect` is in `box`, from 0 to 1. */
	const shareIn = (rect: Rect, box: Rect) => {
		const width = Math.min(rect.x + rect.width, box.x + box.width) - Math.max(rect.x, box.x);
		const height = Math.min(rect.y + rect.height, box.y + box.height) - Math.max(rect.y, box.y);
		return width > 0 && height > 0 ? (width * height) / (rect.width * rect.height) : 0;
	};

	/** What a box is on: the parts inside it, or else the least thing that holds it. */
	const inBox = (drawn: Rect): Element[] => {
		// A line drawn across something is still on it.
		const width = Math.max(drawn.width, 8);
		const height = Math.max(drawn.height, 8);
		const middle = { x: drawn.x + drawn.width / 2, y: drawn.y + drawn.height / 2 };
		const box = { x: middle.x - width / 2, y: middle.y - height / 2, width, height };
		const inside = all().filter((part) => shareIn(rectOf(part), box) > 0.6);
		const outer = inside.filter(
			(part) => !inside.some((other) => other !== part && other.contains(part)),
		);
		// Most of what's in a row or a card, with half of it boxed, is that row or card.
		const [first] = outer;
		let whole = outer.length > 1 && first ? partOf(first.parentElement) : null;
		while (whole && !outer.every((part) => whole?.contains(part))) {
			whole = partOf(whole.parentElement);
		}
		if (whole && shareIn(rectOf(whole), box) >= 0.5) return [whole];
		if (outer.length && outer.length <= 12) return outer;
		let holder = document.elementFromPoint(middle.x, middle.y);
		while (holder && !isPage(holder) && shareIn(box, rectOf(holder)) < 0.8) {
			holder = holder.parentElement;
		}
		if (holder instanceof SVGElement) holder = holder.ownerSVGElement ?? holder;
		return [holder && !isPage(holder) ? holder : document.body];
	};

	return { all, at, controls, describe, find, inBox, isShown, nameOf, rectOf, selectorOf, union };
}

export type Parts = ReturnType<typeof makeParts>;
