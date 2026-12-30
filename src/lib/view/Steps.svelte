<script lang="ts">
	import { Trash2, X } from '@lucide/svelte';
	import { tick, untrack } from 'svelte';
	import { on } from 'svelte/events';
	import { MediaQuery, SvelteSet } from 'svelte/reactivity';
	import { isComposingKey } from 'tglow-ui/utils/composing.js';
	import { stepName } from '../core/step.ts';
	import { pictureOf, type Shot } from '../core/step-picture.ts';
	import type { Prototype, Step } from '../core/types.ts';
	import type { Scrolls } from '../frame/messages.ts';
	import Button from '../kit/Button.svelte';
	import { ago } from './ago.ts';
	import type { Opened } from './opened.ts';
	import { Pictures } from './pictures.svelte.ts';
	import { removeVersion } from './removing.ts';
	import StepBar from './StepBar.svelte';
	import StepCard from './StepCard.svelte';
	import { Seen } from './seen.svelte.ts';
	import { behind, isTight, type Room, stand } from './stand.ts';
	import type { Timeline } from './timeline.svelte.ts';

	type Props = {
		prototype: Prototype;
		/** The version that's open, by its letter, and its step. */
		letter: string;
		opened: Step;
		/** The step it's asked to show. While something's being written on the one that's open, that can be a later one. */
		asked: Step;
		timeline: Timeline;
		/** Where the page's own place is on the stage, and how big its screen is, in its own pixels. */
		room: Room;
		screen: { width: number; height: number };
		/** The page that shows, which stands among these as the step it is. */
		shown?: string;
		/** Whether that one is on screen by now: until then its picture is. */
		painted: boolean;
		/** How far the page that's open is scrolled. */
		scrolled: () => Scrolls;
		/** Whether a page is here, so it opens with the app closed too. */
		has: (page: string) => boolean;
		/** Why nothing else can be opened now: the app is closed. */
		off?: string;
		/** Why its version can't be removed now. */
		stays?: string;
		/** Whether it has its own way out, where the button that opened it is out of sight. */
		closes?: boolean;
		onversion: (to: Opened) => void;
		/** What had the focus here goes. */
		onleave: () => void;
	};
	const {
		prototype,
		letter,
		opened,
		asked,
		timeline,
		room,
		screen,
		shown,
		painted,
		scrolled,
		has,
		off,
		stays,
		closes = false,
		onversion,
		onleave,
	}: Props = $props();

	const id = $props.id();
	const several = $derived(prototype.versions.length > 1);
	const version = $derived(prototype.versions.find((one) => one.letter === letter));
	const steps = $derived(version?.steps ?? []);
	const count = $derived(steps.length);
	/** The place of the step that's open, which is gone back to. */
	const home = $derived(steps.findIndex(({ number }) => number === opened.number));
	const front = $derived(steps[timeline.front]);

	const seen = new Seen();
	/** Those that came while an older one was open, which stay new until the newest is. */
	const isNew = ({ number }: Step) =>
		Boolean(version && home < count - 1 && seen.isNew(prototype.id, version, number));

	/** It says how long ago as it opens. */
	let now = $state(Date.now());
	let box = $state<HTMLElement>();
	let list = $state<HTMLElement>();

	// How the pages were drawn, for their pictures: as big as they're laid out here, and with about as many
	// pixels as they're shown with. While the window or the divider moves, the ones before are stretched.
	const isDark = new MediaQuery('(prefers-color-scheme: dark)', false);
	const measure = (): Shot => {
		const { by } = stand(0, 1, room);
		const shows = ((by * room.whole.width) / screen.width) * devicePixelRatio;
		const scale = Math.max(0.5, Math.min(1.5, Math.ceil(shows * 4) / 4));
		return { width: screen.width, height: screen.height, scale, dark: isDark.current };
	};
	/** The last few there were, the one now last. */
	let shots = $state.raw<Shot[]>([]);
	const shot = $derived(shots.at(-1));
	function setShot(next: Shot) {
		const isNow = (one: Shot) => JSON.stringify(one) === JSON.stringify(next);
		if (shot && isNow(shot)) return;
		shots = [...shots.filter((one) => !isNow(one)), next].slice(-4);
	}
	/** How far the page that was open was scrolled: the others are seen as far down. */
	let scrolls = $state.raw<Scrolls>([]);
	const isDown = $derived(scrolls.some(({ x, y }) => x || y));
	$effect(() => {
		const next = room.whole.width && room.whole.height ? measure() : undefined;
		if (!next || count < 2) return;
		// With it closed, those nearest are gotten ahead, once nobody's at the size any more.
		const later = setTimeout(
			() => {
				setShot(next);
			},
			timeline.isShown ? 300 : 2000,
		);
		return () => clearTimeout(later);
	});

	const pictures = new Pictures(() => !off);
	const topOf = ({ page }: Step) => (shot ? pictureOf(page, shot, []) : '');
	const downOf = ({ page }: Step) => (shot ? pictureOf(page, shot, scrolls) : '');
	/** Those of it that are here, each over the one before: of the last size it had, of this one, and as far down. */
	const picturesOf = (step: Step) => {
		const tops = shots.map((one) => pictureOf(step.page, one, []));
		const all = tops.filter((one) => pictures.has(one)).slice(-2);
		const down = isDown ? downOf(step) : '';
		return pictures.has(down) ? [...all, down] : all;
	};
	/** The places of those that show, and of the one that would come next. */
	const low = $derived(Math.max(0, Math.ceil(timeline.at - behind - 0.5)));
	const high = $derived(Math.min(count - 1, Math.floor(timeline.at + 1)));
	const cards = $derived(
		timeline.isShown
			? steps.slice(low, high + 1).map((step, index) => ({ step, at: low + index }))
			: [],
	);
	const near = $derived.by(() => {
		const from = timeline.isShown ? timeline.front : home;
		return steps
			.map((step, at) => ({ step, far: Math.abs(at - from), at }))
			.filter(({ at }) => at <= from + 1 && at >= from - behind)
			.sort((a, b) => a.far - b.far)
			.map(({ step }) => step);
	});
	$effect(() => {
		const all = shot && count > 1 && !off ? near : [];
		const down = isDown && timeline.isShown ? all.map(downOf) : [];
		const wanted = [...all.map(topOf), ...down];
		untrack(() => pictures.want(wanted));
	});

	// Closed, the app may only have been gone.
	$effect(() => {
		if (!off) untrack(() => pictures.askAgain());
	});

	// Those there's no picture of are drawn themselves, one at a time, the nearest first. The one in front
	// is there itself.
	const begun = new SvelteSet<string>();
	const drawn = new SvelteSet<string>();
	const bare = $derived(near.filter((one) => pictures.lacks(topOf(one)) && one.page !== shown));
	$effect(() => {
		if (!timeline.isOpen || !timeline.isStill) return;
		const next = bare.find(({ page }) => !drawn.has(page));
		if (next) untrack(() => begun.add(next.page));
	});
	$effect(() => {
		const there = cards.map(({ step }) => step.page);
		untrack(() => {
			for (const page of begun) {
				if (there.includes(page)) continue;
				begun.delete(page);
				drawn.delete(page);
			}
		});
	});

	/** Opens it over the prototype, or goes back to the step that's open. */
	export function toggle() {
		if (timeline.isOpen) return back();
		if (home < 0) return;
		now = Date.now();
		scrolls = scrolled();
		setShot(measure());
		// One that couldn't be taken may be now.
		pictures.askAgain();
		timeline.open(home, count);
		// Drawn first: it's there to be given the focus then.
		tick().then(() => list?.focus({ preventScroll: true }));
	}
	export function back() {
		if (!timeline.isOpen) return;
		timeline.looked = undefined;
		leave(home);
	}
	function leave(at: number) {
		const had = box?.contains(document.activeElement);
		timeline.close(at);
		if (had) onleave();
	}
	const whyNot = (step: Step | undefined) =>
		step && step.page !== opened.page && !has(step.page) ? off : undefined;
	function open() {
		const at = timeline.front;
		if (!front || whyNot(front)) return;
		if (at === home) return back();
		timeline.looked = front;
		onversion({ version: letter, step: front.number });
		leave(at);
	}
	const stepBy = (by: number) => timeline.go(timeline.front + by);

	// The page itself comes in front once it's still there, but not in place of one that can't come now.
	$effect(() => {
		if (!timeline.isOpen || !timeline.isStill || !front || whyNot(front)) return;
		const looked = front.page === opened.page ? undefined : front;
		const later = setTimeout(() => {
			timeline.looked = looked;
		}, 100);
		return () => clearTimeout(later);
	});
	/** When the page that shows was on screen, and how long its picture still takes to go from over it. */
	let came = 0;
	const paints = 300;
	$effect(() => {
		void [shown, painted];
		came = performance.now();
	});
	// Once it's back in its place it goes. The page that was opened can still be on its way there.
	$effect(() => {
		if (!timeline.isShown || timeline.isOpen || !timeline.isStill) return;
		const { looked } = timeline;
		const isIt = looked ? shown === looked.page && asked.page === shown : shown === opened.page;
		const isThere = isIt && painted;
		const wait = isThere ? came + paints - performance.now() : 3000;
		if (wait <= 0) return untrack(() => timeline.end());
		const later = setTimeout(() => timeline.end(), wait);
		return () => clearTimeout(later);
	});

	// What was open as this last looked: its version, its place, and how many steps there were.
	let was = untrack(() => ({ letter, home, count }));
	$effect(() => {
		const is = { letter, home, count };
		untrack(() => {
			const { letter: of, home: from, count: had } = was;
			was = is;
			if (!timeline.isShown) return;
			if (of !== is.letter) {
				// Another version: its page is the card in front, on its way to its place.
				timeline.looked = undefined;
				timeline.turn(is.home, is.count);
				return leave(is.home);
			}
			timeline.has(is.count);
			const wasNewest = from === had - 1;
			const isNewest = is.home === is.count - 1;
			// An agent added one, and whoever is on the newest goes on to it.
			if (is.count > had && wasNewest && isNewest) {
				if (timeline.front === had - 1) timeline.go(is.home);
			} else if (from !== is.home && timeline.isOpen) back();
		});
	});

	/** Which one a press there is on: its place, the one in front of the others. */
	function placeAt({ clientX, clientY }: MouseEvent) {
		const { left, top } = list?.getBoundingClientRect() ?? { left: 0, top: 0 };
		const [x, y] = [clientX - left, clientY - top];
		return cards.findLast(({ at }) => {
			const one = stand(timeline.at - at, timeline.out, room);
			const isIn = (spot: number, from: number, length: number) =>
				spot >= from && spot <= from + length * one.by;
			return (
				one.shows > 0.3 && isIn(x, one.x, room.whole.width) && isIn(y, one.y, room.whole.height)
			);
		})?.at;
	}
	let pointed = $state<number>();

	/** How far something goes for one step, in pixels: a wheel or a trackpad, and a finger on the screen. */
	const farWheel = 160;
	const farTouch = 170;

	// A trackpad goes on by itself once it's let go, ever slower. Nearly over, that doesn't hold it up.
	let most = 0;
	let isCoasting = false;
	let pause: ReturnType<typeof setTimeout> | undefined;
	function wheel(event: WheelEvent) {
		event.preventDefault();
		if (event.ctrlKey) return;
		// What's under the pointer is another by then.
		pointed = undefined;
		const line = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
		const { deltaX, deltaY } = event;
		const by = (Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY) * line;
		clearTimeout(pause);
		pause = setTimeout(() => {
			most = 0;
			isCoasting = false;
			timeline.rest();
		}, 140);
		const isSlow = Math.abs(by) < 3;
		if (isCoasting && isSlow) return;
		isCoasting = isSlow && most > 15;
		most = isCoasting ? 0 : Math.max(most, Math.abs(by));
		if (isCoasting) timeline.rest();
		else timeline.push(by / farWheel);
	}
	$effect(() => () => clearTimeout(pause));

	/** A finger on it: where it was last, the way it goes once that's clear, and its speed. */
	let finger: { x: number; y: number; at: number; way?: 'x' | 'y'; speed: number } | undefined;
	let wasDragged = false;
	function press(event: PointerEvent) {
		wasDragged = false;
		if (event.pointerType === 'mouse' || !event.isPrimary) return;
		list?.setPointerCapture(event.pointerId);
		finger = { x: event.clientX, y: event.clientY, at: event.timeStamp, speed: 0 };
	}
	function drag(event: PointerEvent) {
		if (event.pointerType === 'mouse') pointed = timeline.isStill ? placeAt(event) : undefined;
		if (!finger || !event.isPrimary) return;
		const { clientX: x, clientY: y, timeStamp: at } = event;
		const [dx, dy] = [x - finger.x, y - finger.y];
		if (!finger.way && Math.hypot(dx, dy) < 8) return;
		finger.way ??= Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
		wasDragged = true;
		// Down, or to the right, brings those before.
		const by = -(finger.way === 'x' ? dx : dy) / farTouch;
		const took = Math.max(1, at - finger.at);
		finger = { ...finger, x, y, at, speed: finger.speed * 0.6 + (by / took) * 0.4 };
		timeline.push(by);
	}
	function lift(event: PointerEvent) {
		if (!finger || !event.isPrimary) return;
		// Held still before it's let go, it isn't thrown.
		timeline.rest(event.timeStamp - finger.at < 80 ? finger.speed : 0);
		finger = undefined;
	}
	function click(event: MouseEvent) {
		if (wasDragged) return;
		const at = placeAt(event);
		if (at === undefined) return;
		if (at === timeline.front) open();
		else timeline.go(at);
	}

	const ways: Record<string, number> = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 };
	function keydown(event: KeyboardEvent) {
		if (event.metaKey || event.ctrlKey || event.altKey || event.key === 'Tab') return;
		// None of the view's own keys work on what's under this.
		event.stopPropagation();
		const by = ways[event.key];
		if (by) stepBy(by);
		else if (event.key === 'Home') timeline.go(0);
		else if (event.key === 'End') timeline.go(count - 1);
		else return;
		event.preventDefault();
	}
	/** A wheel and the keys work the same over all of it, its buttons too. */
	function hear(over: HTMLElement) {
		const ends = [on(over, 'wheel', wheel, { passive: false }), on(over, 'keydown', keydown)];
		return () => {
			for (const end of ends) end();
		};
	}
	/**
	 * The view's own keys work on what's under this, so wherever the keyboard is they stop here, but in
	 * something being written. Escape goes back, once no menu is open.
	 */
	function keepKeys(event: KeyboardEvent) {
		if (!timeline.isShown || isComposingKey(event) || event.altKey) return;
		const writes = 'input, textarea, select, [contenteditable]';
		if (event.target instanceof Element && event.target.closest(writes)) return;
		const isHeld = event.metaKey || event.ctrlKey;
		if (isHeld ? /^z$/i.test(event.key) : /^[cd+=0-]$/i.test(event.key)) {
			event.stopImmediatePropagation();
			return;
		}
		if (event.key !== 'Escape') return;
		// One on the page, as a comment being written, is out of sight with the rest of what's over it.
		const isMenu = (one: Element) => one.checkVisibility({ visibilityProperty: true });
		if ([...document.querySelectorAll('[data-tg-popover-surface]')].some(isMenu)) return;
		event.preventDefault();
		event.stopImmediatePropagation();
		back();
	}

	function remove() {
		// Both are others by the time it's undone: the version beside it is open, or another prototype.
		const { id: of } = prototype;
		const gone = letter;
		removeVersion(of, gone, () => {
			if (prototype.id === of) onversion({ version: gone });
		});
	}
	const whyKept = $derived(
		stays ?? (prototype.on === letter ? 'An agent is changing it' : undefined),
	);
	const ring = $derived(stand(0, timeline.out, room));
	/** Whether that has room for its words beside the pages behind. */
	const isClear = $derived(stand(behind - 1, 1, room).x > 128);
	/** Whether the list has the keyboard, which says each step by itself. */
	let isHeard = $state(false);
</script>

<svelte:window onkeydowncapture={keepKeys} />

{#if timeline.isShown && front}
	<div class="back" style:opacity={timeline.out}></div>
	{#each cards as { step, at } (step.page)}
		{const its = $derived(stand(timeline.at - at, timeline.out, room))}
		{const isPointed = $derived(pointed === at && at < timeline.front)}
		<div class="contents" style:--at={3 * at + (step.page === shown ? 3 : 1)}>
			<StepCard
				{step}
				isNew={isNew(step)}
				stand={isPointed ? { ...its, dim: its.dim * 0.4 } : its}
				{room}
				{screen}
				pictures={picturesOf(step)}
				draws={begun.has(step.page)}
				{scrolls}
				isLive={step.page === shown && painted}
				ondrawn={() => drawn.add(step.page)}
			/>
		</div>
	{/each}
	<fieldset
		class="over"
		style:z-index={3 * count + 1}
		{@attach hear}
		aria-label="History"
		bind:this={box}
	>
		<!-- What's pressed on it is told by where each card stands, so a page never hears of it. -->
		<div
			class={['list group outline-hidden', { 'cursor-pointer': pointed !== undefined }]}
			role="listbox"
			tabindex="0"
			aria-label={several ? `History of ${letter}, oldest first` : 'History, oldest first'}
			aria-activedescendant="{id}-{front.number}"
			bind:this={list}
			onfocus={() => {
				isHeard = true;
			}}
			onblur={() => {
				isHeard = false;
			}}
			onclick={click}
			onkeydown={(event) => {
				if (event.key !== 'Enter' && event.key !== ' ') return;
				event.preventDefault();
				open();
			}}
			onpointerdown={press}
			onpointermove={drag}
			onpointerup={lift}
			onpointercancel={lift}
			onpointerleave={() => {
				pointed = undefined;
			}}
		>
			<!-- Where the keyboard is: on the one in front. -->
			<div
				class="invisible absolute top-0 left-0 rounded-xl group-focus-visible:visible group-focus-visible:ring-focus group-focus-visible:ring-primary"
				style:width="{ring.by * room.whole.width}px"
				style:height="{ring.by * room.whole.height}px"
				style:transform="translate({ring.x}px, {ring.y}px)"
			></div>
			{#each steps as step (step.number)}
				<div
					id="{id}-{step.number}"
					class="sr-only"
					role="option"
					tabindex="-1"
					aria-selected={step === front}
				>
					{[
						stepName(step.number),
						isNew(step) && 'new',
						step.number === opened.number && 'open now',
						step.asked,
						step.did,
						ago(step.saved, now),
					]
						.filter(Boolean)
						.join(', ')}
				</div>
			{/each}
		</div>
		<div
			class="absolute inset-x-2.5 bottom-2.5"
			style:transform="translateY({(1 - timeline.out) * 130}%)"
		>
			<StepBar
				step={front}
				isNew={isNew(front)}
				isFirst={timeline.front === 0}
				isNewest={timeline.front === count - 1}
				{now}
				off={whyNot(front)}
				tight={isTight(room.stage)}
				says={!isHeard}
				onstep={stepBy}
				onopen={open}
			/>
		</div>
		{#if several}
			<div class="absolute top-2 left-2" style:opacity={timeline.out}>
				<Button
					theme="ghost"
					icon={Trash2}
					label={isClear ? `Remove ${letter}` : undefined}
					ariaLabel="Remove {letter}"
					tip={isClear ? undefined : `Remove ${letter}`}
					off={whyKept}
					placement="bottom"
					class="h-8 min-w-8 px-2 font-normal text-gray-900 hover:text-red-900 active:text-red-900 [&_svg]:text-current"
					onclick={remove}
				/>
			</div>
		{/if}
		{#if closes}
			<!-- A phone has no Escape. -->
			<div class="absolute top-2 right-2" style:opacity={timeline.out}>
				<Button
					icon={X}
					ariaLabel="Back to {stepName(opened.number)}"
					tip="Back to {stepName(opened.number)}"
					placement="bottom"
					class="h-8 min-w-8 px-2 text-gray-900 hover:text-gray-1000 [&_svg]:text-current"
					onclick={back}
				/>
			</div>
		{/if}
	</fieldset>
{/if}

<style>
	.back,
	.over,
	.list {
		position: absolute;
		inset: 0;
	}

	.back {
		z-index: 0;
		background: var(--past);
	}

	.over {
		overflow: hidden;
	}

	.list {
		touch-action: none;
		-webkit-user-select: none;
		user-select: none;
	}
</style>
