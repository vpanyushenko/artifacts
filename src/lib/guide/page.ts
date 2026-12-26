import type { Parts } from '../frame/parts.ts';

/** What the check looks for, by what's wrong. */
export type Kind = 'wide' | 'cut' | 'small' | 'out' | 'error' | 'network' | 'taken';
export type Found = { kind: Kind; what: string };

/**
 * Looks a page over from inside, a screenful at a time, for what's plainly broken. Like the frame's
 * own scripts it's sent there as its text (check.ts), so it uses only what it's given. It runs apart
 * from the page's scripts, which see nothing of it.
 */
export function watchPage(parts: Parts, screen: { width: number; touch: boolean }) {
	const found = new Map<string, Found>();
	/** Where something was found that can be seen in a picture, until it's been on the screen. */
	const unshown = new Map<string, Element>();
	const add = (kind: Kind, what: string, element?: Element) => {
		const key = `${kind} ${what}`;
		if (found.has(key)) return;
		found.set(key, { kind, what });
		if (element) unshown.set(key, element);
	};
	const point = (element: Element) => `${parts.nameOf(element)} (${parts.selectorOf(element)})`;
	const short = (text: string) => (text.length > 120 ? `${text.slice(0, 119)}…` : text);
	// This runs before there's any of the page, so nothing of it is kept from here on.
	const root = () => document.documentElement;
	const page = () => document.scrollingElement ?? root();

	const things: Record<string, string> = {
		'style-src-elem': 'a stylesheet',
		'script-src-elem': 'a script',
		'img-src': 'a picture',
		'font-src': 'a font',
		'media-src': 'a video or a sound',
		'connect-src': 'data',
	};
	const askedFor = (address: string) => {
		if (!URL.canParse(address)) return `from a ${address}: address`;
		const { origin, pathname } = new URL(address);
		// A file beside the page: said as the page wrote it, less the address it's served at.
		return `from ${short(origin === location.origin ? pathname.replace(/^\/page\/[\w-]+\//, '') : address)}`;
	};
	document.addEventListener(
		'securitypolicyviolation',
		({ blockedURI, effectiveDirective }) => {
			// Those are a script's own error, or a page within this one: each is found as itself.
			if (/eval$/.test(blockedURI) || /^(frame|object)-src$/.test(effectiveDirective)) return;
			add('network', `${things[effectiveDirective] ?? 'something'} ${askedFor(blockedURI)}`);
		},
		true,
	);

	// The prototype's own script takes these out as they come (frame/shut.ts), so they're caught on
	// their way in. A shadow written in HTML is served as a template that does nothing.
	const inside = 'iframe, frame, object, embed, template[data-shadow]';
	new MutationObserver((changes) => {
		for (const { addedNodes } of changes) {
			for (const node of addedNodes) {
				if (!(node instanceof Element)) continue;
				for (const one of [node, ...node.querySelectorAll(inside)]) {
					if (!one.matches(inside)) continue;
					const [tag = ''] = (one.cloneNode() as Element).outerHTML.split('></');
					add('taken', short(`${tag.replace('data-shadow', 'shadowrootmode').replace(/>$/, '')}>`));
				}
			}
		}
	}).observe(document, { childList: true, subtree: true });

	/**
	 * Whether the body cuts and scrolls as a box of its own. Its overflow is the screen's, unless the
	 * root has one itself.
	 */
	const isBodyBox = () => {
		const { overflowX, overflowY } = getComputedStyle(root());
		return overflowX !== 'visible' || overflowY !== 'visible';
	};
	/** Whether the page itself can't be scrolled that way, so what's past the edge is out of reach. */
	const isHeld = (way: 'overflowX' | 'overflowY') => {
		const over = getComputedStyle(isBodyBox() ? root() : document.body)[way];
		return over === 'hidden' || over === 'clip';
	};
	/** Whether `element` holds more than it shows that way, and scrolls to it. */
	const scrolls = (element: Element, way: 'x' | 'y') => {
		const { overflowX, overflowY } = getComputedStyle(element);
		return way === 'x'
			? /auto|scroll/.test(overflowX) && element.scrollWidth > element.clientWidth + 1
			: /auto|scroll/.test(overflowY) && element.scrollHeight > element.clientHeight + 1;
	};

	type Line = { left: number; top: number; right: number; bottom: number; height: number };
	type Words = { text: string; element: Element; lines: Line[] };
	/** Every piece of text that isn't hidden, with where its lines are. */
	const allWords = (): Words[] => {
		const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
		const range = document.createRange();
		const all: Words[] = [];
		for (let node = walker.nextNode(); node; node = walker.nextNode()) {
			const element = node.parentElement;
			const text = node.textContent?.trim();
			if (!text || !element) continue;
			if (!element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
			range.selectNodeContents(node);
			const lines = [...range.getClientRects()].filter(({ width, height }) => width && height);
			if (lines.length) all.push({ text, element, lines });
		}
		return all;
	};

	/** The room `element` has for what's in it, inside its borders. */
	const roomIn = (element: Element) => {
		const { left, top } = element.getBoundingClientRect();
		const x = left + element.clientLeft;
		const y = top + element.clientTop;
		const { clientWidth: width, clientHeight: height } = element;
		return { left: x, top: y, right: x + width, bottom: y + height, width, height };
	};
	/** A side bearing, or the end of a slanted letter, can be past the edge with nothing lost. */
	const spare = 4;
	const isCutAcross = (line: Line, room: { left: number; right: number }) =>
		line.left < room.right &&
		line.right > room.left &&
		(line.right - room.right > spare || room.left - line.left > spare);
	/**
	 * A line is taller than its letters, so only one that loses a third of itself is cut. One that's
	 * wholly past the end is lost too, unless it was put there: a slide, a menu that's shut.
	 */
	const isCutDown = (line: Line, room: { top: number; bottom: number }, flows: boolean) => {
		const past = Math.max(line.bottom - room.bottom, room.top - line.top);
		const isPartly = line.top < room.bottom && line.bottom > room.top;
		return isPartly ? past > line.height / 3 : flows && line.top >= room.bottom;
	};

	/** Whether something cuts a line of `element`'s text off, with no way to scroll to the rest. */
	const isCut = (element: Element, line: Line): boolean => {
		// Whether nothing on the way up scrolls to it, each way.
		let across = true;
		let down = true;
		// Whether it's where the page's own flow puts it.
		let flows = true;
		let apart = '';
		const end = isBodyBox() ? root() : document.body;
		for (let at: Element | null = element; at && at !== end; at = at.parentElement) {
			const style = getComputedStyle(at);
			const moved = style.transform !== 'none' || style.translate !== 'none';
			// What's placed by an element further up isn't held by the ones between.
			const holds = !apart || style.position !== 'static' || moved;
			if (holds && style.display !== 'inline') {
				apart = '';
				if (style.clipPath !== 'none') return false;
				const room = roomIn(at);
				const clipsX = style.overflowX !== 'visible';
				const clipsY = style.overflowY !== 'visible';
				// Folded up, or there for a screen reader alone.
				if ((clipsX && room.width <= 2) || (clipsY && room.height <= 2)) return false;
				if (scrolls(at, 'x') || style.textOverflow === 'ellipsis') across = false;
				else if (across && clipsX) {
					if (isCutAcross(line, room)) return true;
					if (line.left >= room.right || line.right <= room.left) return false;
				}
				if (scrolls(at, 'y') || style.webkitLineClamp !== 'none') down = false;
				else if (down && clipsY) {
					if (isCutDown(line, room, flows)) return true;
					if (line.top >= room.bottom || line.bottom <= room.top) return false;
				}
			}
			if (moved) flows = false;
			if (style.position === 'absolute') {
				apart = style.position;
				flows = false;
			}
			if (style.position === 'fixed') {
				// It stays where it is on the screen, whatever scrolls.
				const room = { left: 0, top: 0, right: root().clientWidth, bottom: root().clientHeight };
				const isOn = at.getBoundingClientRect().top < room.bottom;
				return (
					(across && isCutAcross(line, room)) || (down && isCutDown(line, room, flows && isOn))
				);
			}
		}
		const room = { left: 0, top: 0, right: root().clientWidth, bottom: root().clientHeight };
		return (
			(across && isHeld('overflowX') && isCutAcross(line, room)) ||
			(down && isHeld('overflowY') && isCutDown(line, room, flows))
		);
	};

	const lookForCutText = () => {
		const cut = new Set<Element>();
		for (const { element, lines } of allWords()) {
			if (!cut.has(element) && lines.some((line) => isCut(element, line))) cut.add(element);
		}
		for (const element of cut) add('cut', point(element), element);
	};

	const lookForWidth = () => {
		const room = root().clientWidth;
		if (room > screen.width + 1) {
			const tag = '<meta name="viewport" content="width=device-width, initial-scale=1">';
			return add('wide', `The page is laid out ${room} px wide, then shrunk. It needs ${tag}`);
		}
		const { body } = document;
		const isInBody = isBodyBox() && scrolls(body, 'x');
		const past = isInBody ? body.scrollWidth - body.clientWidth : page().scrollWidth - room;
		if (past <= 1 || (!isInBody && isHeld('overflowX'))) return;
		const isPast = (element: Element | null) => {
			if (!element || element === document.body || !element.checkVisibility()) return false;
			const { left, right, width } = element.getBoundingClientRect();
			return width > 0 && (right > room + 1 || left < -1);
		};
		const isHeldIn = (element: Element) => {
			for (let at = element.parentElement; at && at !== document.body; at = at.parentElement) {
				if (getComputedStyle(at).overflowX !== 'visible') return true;
			}
			return false;
		};
		const causes = [...document.body.querySelectorAll('*')]
			.filter((one) => isPast(one) && !isPast(one.parentElement) && !isHeldIn(one))
			.slice(0, 3);
		// A long word sticks out of a box that doesn't.
		if (!causes.length) {
			const word = allWords().find(({ lines }) => lines.some(({ right }) => right > room + 1));
			if (word) causes.push(word.element);
		}
		const by = causes.length ? `, past ${causes.map(point).join(' and ')}` : '';
		add('wide', `The page scrolls ${past} px sideways${by}`, causes[0]);
	};

	/** As small as a finger can be sure of, less what rounding takes. */
	const least = 43.5;
	const judged = new Set<Element>();
	/** What pressing it can land on: a box to tick is as big as its label. */
	const targetsOf = (control: Element) => {
		const ticks =
			control instanceof HTMLInputElement && /^(checkbox|radio|file)$/.test(control.type);
		const all = ticks ? [control, ...(control.labels ?? [])] : [control];
		return all.filter(
			(one) =>
				parts.isShown(one) &&
				one.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
				getComputedStyle(one).pointerEvents !== 'none',
		);
	};
	/** Whether a press that far around its middle still lands on it: padding can be drawn past its box. */
	const reaches = (targets: Element[]) => {
		const [target] = targets;
		if (!target) return true;
		const scrolled: [Element, number, number][] = [];
		for (let at: Element | null = target; at; at = at.parentElement) {
			scrolled.push([at, at.scrollLeft, at.scrollTop]);
		}
		target.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
		const { x, y, width, height } = target.getBoundingClientRect();
		const half = least / 2;
		const isWide = [
			[-half, 0],
			[half, 0],
			[0, -half],
			[0, half],
		].every(([dx = 0, dy = 0]) => {
			const hit = document.elementFromPoint(x + width / 2 + dx, y + height / 2 + dy);
			return targets.some((one) => one.contains(hit));
		});
		for (const [element, left, top] of scrolled) {
			element.scrollTo({ left, top, behavior: 'instant' });
		}
		return isWide;
	};
	const lookForSmall = () => {
		if (!screen.touch) return;
		for (const control of document.querySelectorAll(parts.controls)) {
			if (judged.has(control) || control.matches('label') || control.closest('[inert]')) continue;
			if (control.parentElement?.closest(parts.controls)?.matches(':not(label)')) continue;
			const targets = targetsOf(control);
			if (!targets.length) continue;
			judged.add(control);
			// A link in a sentence is as tall as the sentence's lines.
			const isInText =
				control.matches('a, [role="link"]') &&
				getComputedStyle(control).display === 'inline' &&
				[...(control.parentElement?.childNodes ?? [])].some(
					(node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
				);
			const rects = targets.map((one) => one.getBoundingClientRect());
			const isBig = rects.some(({ width, height }) => width >= least && height >= least);
			if (isInText || isBig || reaches(targets)) continue;
			const { width, height } = rects[0] ?? { width: 0, height: 0 };
			const size = `${Math.round(width)} by ${Math.round(height)} px`;
			add('small', `${size}: ${point(control)}`, control);
		}
	};

	const lookForWaysOut = () => {
		const ways = {
			href: 'a[href], area[href]',
			action: 'form[action]',
			// A button can send its form elsewhere than the form says.
			formaction: 'button[formaction], input[formaction]',
		};
		for (const [name, those] of Object.entries(ways)) {
			for (const element of document.querySelectorAll(those)) {
				const to = element.getAttribute(name)?.trim();
				if (!to || /^(#|javascript:)/i.test(to)) continue;
				add('out', `${point(element)} leads to ${short(to)}`);
			}
		}
	};

	const nextFrame = () => new Promise((done) => requestAnimationFrame(done));
	const wait = (time: number) => new Promise((done) => setTimeout(done, time));
	/** Waits until its fonts and pictures are there and what moves has stopped, if it does. */
	const settle = async () => {
		await nextFrame();
		await nextFrame();
		await wait(100);
		const moves = document
			.getAnimations()
			.filter(({ effect }) => effect?.getComputedTiming().endTime !== Infinity)
			.map(({ finished }) => finished.catch(() => undefined));
		const pictures = [...document.images].map((one) => one.decode().catch(() => undefined));
		await Promise.race([Promise.all([document.fonts.ready, ...moves, ...pictures]), wait(1500)]);
		await nextFrame();
	};

	/** What the screen says now. */
	const seen = () =>
		allWords()
			.filter(({ lines }) =>
				lines.some(
					({ left, top, right, bottom }) =>
						right > 0 && bottom > 0 && left < root().clientWidth && top < root().clientHeight,
				),
			)
			.map(({ text }) => text)
			.join('\n');

	/** What scrolls to show the rest: the page, or most of the screen inside it. */
	const scrollerFor = (way: 'x' | 'y') => {
		const { body } = document;
		const { scrollHeight, clientHeight } = page();
		if (way === 'y' && scrollHeight > clientHeight + 1 && !isHeld('overflowY')) return page();
		return [...(isBodyBox() ? [body] : []), ...body.querySelectorAll('*')].find(
			(one) =>
				one.clientWidth * one.clientHeight > root().clientWidth * root().clientHeight * 0.4 &&
				scrolls(one, way),
		);
	};
	/** Scrolls on by a screenful, and says whether there was more. */
	const scrollOn = () => {
		const down = scrollerFor('y');
		const scroller = down ?? scrollerFor('x');
		if (!scroller) return false;
		const { scrollLeft, scrollTop } = scroller;
		// What was half shown at the end of one is whole in the next.
		const by = down ? { top: scroller.clientHeight - 60 } : { left: scroller.clientWidth };
		scroller.scrollBy({ ...by, behavior: 'instant' });
		return scroller.scrollLeft !== scrollLeft || scroller.scrollTop !== scrollTop;
	};
	/** A page can open at its end, as a chat does. It's looked over from its top. */
	const goToTop = async () => {
		const away = [scrollerFor('y'), scrollerFor('x')].filter(
			(one) => one && (one.scrollTop || one.scrollLeft),
		);
		if (!away.length) return;
		for (const one of away) one?.scrollTo({ left: 0, top: 0, behavior: 'instant' });
		await settle();
	};
	/** What each slide said so far. After the last, a presentation can begin again. */
	const slides = new Set<string>();
	/** Turns to the next slide, as a presentation does at an arrow key. */
	const turnOn = async () => {
		slides.add(seen());
		const key = { key: 'ArrowRight', code: 'ArrowRight', bubbles: true, cancelable: true };
		(document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', key));
		(document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keyup', key));
		await settle();
		return !slides.has(seen());
	};

	/** Whether the screen has something on it that was found, and no screen before it had. */
	const showsFound = () => {
		let shows = false;
		for (const [key, element] of unshown) {
			const { left, right, top, height } = element.getBoundingClientRect();
			const middle = top + height / 2;
			// The window's own size: a phone shows a page that's too wide zoomed out, so more of it.
			if (right <= 0 || left >= innerWidth || middle < 0 || middle >= innerHeight) continue;
			if (!element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
			unshown.delete(key);
			shows = true;
		}
		return shows;
	};

	let screens = 0;
	let turns = false;
	return {
		/**
		 * Goes on to the next screenful, or slide, and looks it over. Gives whether it shows something
		 * that was found, or false when there's none to go to.
		 */
		async next(): Promise<{ shows: boolean } | false> {
			if (!screens) {
				await settle();
				await goToTop();
			} else if (!turns && scrollOn()) await settle();
			// One that scrolls has shown all it has once it's at its end.
			else if (!turns && screens > 1) return false;
			else {
				turns = true;
				if (!(await turnOn())) return false;
			}
			screens += 1;
			lookForWidth();
			lookForCutText();
			lookForSmall();
			lookForWaysOut();
			await nextFrame();
			return { shows: showsFound() };
		},
		found: () => [...found.values()],
	};
}
