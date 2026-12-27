import type { Part } from '../core/types.ts';
import type { Asks, Place, Told } from './messages.ts';
import type { Parts } from './parts.ts';
import type { watchZooming } from './zooming.ts';

/**
 * Answers the view from inside a prototype's page, and says what happens there. Like parts.ts it's
 * sent there as its own text, so it uses only what it's given.
 */
export function runFrame(
	parts: Parts,
	takePage: () => string,
	watch: typeof watchZooming,
	/** Whether it's still.ts that asks, in the page itself, and no view around it. */
	isStill = false,
) {
	document.currentScript?.remove();
	// Opened by itself, in a tab.
	if (parent === window && !isStill) return;

	// A port keeps this apart from any messages of the page's own.
	const { port1: port, port2: theirs } = new MessageChannel();
	const tell = (told: Told) => port.postMessage(told);
	const page = () => document.scrollingElement ?? document.documentElement;

	/** The last part pointed at or stepped to. */
	let current: Element | null = null;
	const found = (part: Element | null) => {
		if (part) current = part;
		return part && { name: parts.nameOf(part), rect: parts.rectOf(part) };
	};

	let followed: { id: string; on: Part[] }[] = [];
	let elements = new Map<string, Element[]>();
	/** When each was last looked for, and whether the page changed since. */
	let looked = -Infinity;
	let changed = true;
	let said = '';
	let queued = false;
	let later: ReturnType<typeof setTimeout> | undefined;
	const soon = () => {
		if (queued || !followed.length) return;
		queued = true;
		requestAnimationFrame(measure);
	};
	const measure = () => {
		queued = false;
		if (!document.body) return;
		const wait = looked + 150 - performance.now();
		if (changed && wait <= 0) {
			elements = new Map(
				followed.map(({ id, on }) => [id, on.map(parts.find).filter((one) => one !== null)]),
			);
			changed = false;
			looked = performance.now();
		} else if (changed) {
			clearTimeout(later);
			later = setTimeout(soon, wait);
		}
		const places: Record<string, Place> = {};
		for (const [id, on] of elements) {
			const shown = on.filter(parts.isShown);
			if (shown.length) places[id] = parts.union(shown.map(parts.rectOf));
			else places[id] = on.length ? 'hidden' : 'gone';
		}
		const now = JSON.stringify(places);
		const moved = now !== said;
		said = now;
		if (moved) tell({ places });
		const moving = document
			.getAnimations()
			.some(
				({ playState, effect }) =>
					playState === 'running' && effect?.getComputedTiming().endTime !== Infinity,
			);
		if (moved || moving) soon();
	};
	const anew = () => {
		changed = true;
		soon();
	};

	/** Whether it can be scrolled. A page can be held still with more in it than shows. */
	const scrolls = (one: Element) => {
		const root = document.documentElement;
		const isPage = one === page();
		const isRoots = getComputedStyle(root).overflowY !== 'visible' || !document.body;
		const { overflowX, overflowY } = getComputedStyle(
			isPage ? (isRoots ? root : document.body) : one,
		);
		const can = (over: string, more: number) =>
			more > 1 && (isPage ? !/hidden|clip/.test(over) : /auto|scroll/.test(over));
		return (
			can(overflowY, one.scrollHeight - one.clientHeight) ||
			can(overflowX, one.scrollWidth - one.clientWidth)
		);
	};
	/** Whether it's most of the screen, so where that is in the page is where it is. */
	const isMain = (one: Element) =>
		one === page() || one.clientWidth * one.clientHeight > (innerWidth * innerHeight) / 2;
	const findMain = () =>
		scrolls(page())
			? page()
			: [...document.querySelectorAll('body *')].find((one) => isMain(one) && scrolls(one));
	const at = ({ scrollLeft, scrollTop }: Element) => `${scrollLeft} ${scrollTop}`;
	/** Where `go` put them. That they moved there is no news. */
	const put = new Map<Element, string>();
	const scrolled = new Set<Element>();
	let telling = false;
	const scroll = ({ target }: Event) => {
		soon();
		const one = target instanceof Element ? target : page();
		const isPut = put.get(one) === at(one);
		put.delete(one);
		if (isPut) return;
		scrolled.add(one);
		if (telling) return;
		telling = true;
		requestAnimationFrame(() => {
			telling = false;
			const now = [...scrolled]
				.filter((one) => one.isConnected)
				.slice(0, 30)
				.map((one) => ({
					selector: one === page() ? '' : parts.selectorOf(one),
					x: one.scrollLeft,
					y: one.scrollTop,
					main: isMain(one),
				}));
			tell({ scrolls: now });
		});
	};

	const canScroll = (element: Element, dx: number, dy: number) => {
		const { overflowX, overflowY } = getComputedStyle(element);
		const room = (at: number, most: number, by: number) => (by < 0 ? at > 0 : by > 0 && at < most);
		return (
			(/auto|scroll/.test(overflowY) &&
				room(element.scrollTop, element.scrollHeight - element.clientHeight - 1, dy)) ||
			(/auto|scroll/.test(overflowX) &&
				room(element.scrollLeft, element.scrollWidth - element.clientWidth - 1, dx))
		);
	};

	let zooms = { can: false, isIn: false };
	watch({
		over: window,
		takes: (isPinch) => zooms.can && (isPinch || zooms.isIn),
		hear: (zooming) => tell({ zooming }),
	});

	const asks: Asks = {
		at: (spot) => found(parts.at(spot)),
		step(by) {
			const all = parts.all();
			const from = current ? all.indexOf(current) : -1;
			const { innerHeight } = window;
			const next =
				from === -1
					? (all.find((part) => part.getBoundingClientRect().bottom > 0) ?? all[0])
					: all[(from + by + all.length) % all.length];
			const rect = next?.getBoundingClientRect();
			if (rect && (rect.top < 0 || rect.bottom > innerHeight)) {
				next?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
			}
			return found(next ?? null);
		},
		pick(what) {
			const at = 'spot' in what ? parts.at(what.spot) : 'stepped' in what ? current : null;
			if (at) current = at;
			const on = 'box' in what ? parts.inBox(what.box) : at?.isConnected ? [at] : [];
			if (!on.length) return null;
			return {
				on: on.map(parts.describe),
				over: parts.union(on.map(parts.rectOf)),
				scroll: { x: page().scrollLeft, y: page().scrollTop },
			};
		},
		scroll({ x, y, dx, dy }) {
			let at = document.elementFromPoint(x, y);
			while (at && at !== page() && at !== document.body && !canScroll(at, dx, dy)) {
				at = at.parentElement;
			}
			const under = at && at !== document.body ? at : page();
			under.scrollBy({ left: dx, top: dy, behavior: 'instant' });
		},
		go(all) {
			for (const { selector, x, y, main } of all) {
				const own = selector ? document.querySelector(selector) : page();
				// In another version it can be the page that scrolls here, and a part of it there.
				const to = own && scrolls(own) ? own : main ? findMain() : undefined;
				if (!to) continue;
				const before = at(to);
				to.scrollTo({ left: x, top: y, behavior: 'instant' });
				if (at(to) !== before) put.set(to, at(to));
			}
		},
		show(on) {
			const there = on.map(parts.find).filter((one) => one !== null);
			const rect = there[0]?.getBoundingClientRect();
			const inSight = rect && rect.top >= 0 && rect.bottom <= innerHeight;
			if (!(inSight && there[0] && parts.isShown(there[0]))) {
				there[0]?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
			}
			const shown = there.filter(parts.isShown);
			return shown.length ? parts.union(shown.map(parts.rectOf)) : null;
		},
		follow(comments) {
			followed = comments;
			elements = new Map();
			// Looked for at once, however new the page: until then there's no place to say.
			looked = -Infinity;
			said = '';
			// The last one gone leaves no place to say.
			if (!followed.length) tell({ places: {} });
			anew();
		},
		zooms(now) {
			zooms = now;
		},
		take: takePage,
		async painted() {
			const frame = () => new Promise(requestAnimationFrame);
			await frame();
			await frame();
			// Its first picture can be on screen later than that. The browser says when it is, or never does, of
			// a page with nothing in it: nobody waits for it by then. Safari says it of no sealed page.
			if (!PerformanceObserver.supportedEntryTypes.includes('paint')) return;
			if (performance.getEntriesByType('paint').length) return;
			await new Promise<void>((done) => {
				const over = () => {
					seen.disconnect();
					clearTimeout(late);
					done();
				};
				const seen = new PerformanceObserver(over);
				const late = setTimeout(over, 1000);
				seen.observe({ type: 'paint', buffered: true });
			});
		},
	};
	port.onmessage = async ({ data: { id, ask, about } }) => {
		let answer: unknown;
		try {
			answer = await asks[ask as keyof Asks](about as never);
		} catch (error) {
			console.warn('artifacts:', error);
		}
		port.postMessage({ id, answer });
	};

	const quietly = { capture: true, passive: true };
	addEventListener('scroll', scroll, quietly);
	for (const event of ['resize', 'load', 'toggle', 'input', 'transitionrun', 'animationstart']) {
		addEventListener(event, soon, quietly);
	}
	document.fonts.addEventListener('loadingdone', soon);
	new MutationObserver(anew).observe(document, {
		subtree: true,
		childList: true,
		attributes: true,
		characterData: true,
	});
	addEventListener('pointerdown', () => tell({ pressed: true }), quietly);
	// A finger that scrolls is no pointer any more, and still down: its touches say when it's up.
	const lift = (event: Event) => {
		const isUp =
			event instanceof PointerEvent
				? event.pointerType !== 'touch'
				: !(event as TouchEvent).touches.length;
		if (isUp) tell({ pressed: false });
	};
	for (const event of ['pointerup', 'pointercancel', 'touchend', 'touchcancel']) {
		addEventListener(event, lift, quietly);
	}

	// The key that has a mouse draw, wherever the keyboard is: the view covers the page while it's held.
	let held = false;
	const hold = ({ altKey, ctrlKey }: { altKey: boolean; ctrlKey: boolean }) => {
		const now = altKey && !ctrlKey;
		if (now || held) tell({ held: now });
		held = now;
	};
	window.addEventListener('keydown', (event) => !event.repeat && hold(event), quietly);
	window.addEventListener('keyup', hold, quietly);
	window.addEventListener('pointermove', hold, quietly);
	window.addEventListener('blur', () => hold({ altKey: false, ctrlKey: false }));

	// After the page's own, which may have dealt with it.
	addEventListener('click', (event) => {
		if (event.defaultPrevented) return;
		const link = event
			.composedPath()
			.find((one) => one instanceof Element && one.matches('a[href], area[href]'));
		if (!(link instanceof Element)) return;
		const to = link.getAttribute('href')?.trim() ?? '';
		if (/^(#|javascript:)/i.test(to)) return;
		event.preventDefault();
		// An empty one, as a placeholder, leads nowhere.
		if (to) tell({ outside: true });
	});
	// A form that nothing in the page answers would leave the browser's own error in the frame.
	window.addEventListener('submit', (event) => {
		const { target, submitter } = event;
		if (event.defaultPrevented || !(target instanceof Element)) return;
		const said = (name: string) =>
			submitter?.getAttribute(`form${name}`) ?? target.getAttribute(name) ?? '';
		// One that shuts its dialog goes nowhere.
		if (/^dialog$/i.test(said('method'))) return;
		event.preventDefault();
		const to = said('action').trim();
		if (to && !/^(#|javascript:)/i.test(to)) tell({ outside: true });
	});
	window.addEventListener('keydown', (event) => {
		const { key, target, defaultPrevented, repeat, metaKey, ctrlKey, altKey, shiftKey } = event;
		if (defaultPrevented || repeat || altKey || shiftKey) return;
		const writes = 'input, select, textarea, [contenteditable]:not([contenteditable="false"])';
		if (target instanceof Element && target.closest(writes)) return;
		const undo = key === 'z' && (metaKey || ctrlKey);
		if (undo || (/^([cd]|Escape)$/i.test(key) && !metaKey && !ctrlKey)) tell({ key });
	});

	parent.postMessage('artifacts', '*', [theirs]);
}
