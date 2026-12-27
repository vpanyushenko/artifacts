<script lang="ts">
	import { type Snippet, untrack } from 'svelte';
	import type { ClassValue } from 'svelte/elements';
	import { SvelteSet } from 'svelte/reactivity';
	import { byLetter } from '../core/letters.ts';
	import { stepName } from '../core/step.ts';
	import type { Prototype, Rect, Step } from '../core/types.ts';
	import type { Scrolls, Told } from '../frame/messages.ts';
	import { watchZooming, type Zooming } from '../frame/zooming.ts';
	import type { Standing } from '../live.svelte.ts';
	import Notice from '../Notice.svelte';
	import { narrow } from '../narrow.ts';
	import { Link, scaled } from './link.svelte.ts';
	import { say } from './say.ts';
	import { sizes, type ViewSize } from './sizes.ts';
	import { type Room, stand } from './stand.ts';
	import { signs } from './standing.ts';
	import type { Timeline } from './timeline.svelte.ts';
	import Zoomed from './Zoomed.svelte';
	import { Zoom } from './zoom.svelte.ts';

	/** What's laid over the screen is told of it. */
	type Shown = {
		link: Link | undefined;
		/** The version whose page shows, by its letter, and the number of its step. */
		version: string;
		step: number;
		/** That same number, when there's a newer one. */
		older: number | undefined;
		/** How big the screen is, in the prototype's own pixels. */
		screen: { width: number; height: number };
		/** How big one of those is shown, zoomed in or not. */
		scale: number;
		bounds: Rect;
		/** What of the screen is in sight, on the same ground. */
		view: Rect;
		/** Moves what's zoomed in on, and what's left of that scrolls the page. A spot is from the screen's top left. */
		pan: (by: { x: number; y: number; dx: number; dy: number }) => void;
	};
	/** What History has around the page is told of it: where that has its place, and which one shows. */
	type Around = {
		room: Room;
		screen: { width: number; height: number };
		shown: string | undefined;
		/** Whether that one is on screen by now: until then its picture is. */
		painted: boolean;
		/** The step that's open. */
		opened: Step;
	};
	type Props = {
		prototype: Prototype;
		/** The version to show, by its letter, and its step, or the draft of the first. */
		letter: string;
		step: Step;
		size: ViewSize;
		/** Whether its screen is the whole stage whatever its size, as on a phone. */
		fills?: boolean;
		/** How far down it's moved, in pixels. */
		shift?: number;
		/** Whether the app is heard: when it isn't, no page can come. */
		standing: Standing;
		/** Whether someone's in the middle of something on the page that shows. Its next step waits then. */
		holds?: boolean;
		over: Snippet<[Shown]>;
		/** The steps it's among in History. The page that shows is then a card, and what's over it is away. */
		timeline: Timeline;
		around: Snippet<[Around]>;
		/** Classes for what's around the way back from zooming. */
		keeps?: ClassValue;
		/** Hears what the page that shows says unasked. */
		onheard: (told: Told) => void;
	};
	const {
		prototype,
		letter,
		step: asked,
		size,
		fills: isWhole = false,
		shift = 0,
		standing,
		holds = false,
		over,
		timeline,
		around,
		keeps,
		onheard,
	}: Props = $props();
	const closed = $derived(standing === 'closed' || standing === 'refused');

	const fills = $derived(isWhole || size === 'fill');
	let room = $state.raw<DOMRectReadOnly>();
	// In whole pixels, and a part of one too many rather than a line of gray at the end.
	const width = $derived(Math.ceil(room?.width ?? 0));
	const height = $derived(Math.ceil(room?.height ?? 0));
	const pad = $derived(fills ? 0 : 18);
	const screen = $derived(isWhole || size === 'fill' ? { width, height } : sizes[size]);
	/** How big it's shown with all of it in sight. */
	const fit = $derived(fills ? 1 : Math.min(1, width / screen.width, height / screen.height));
	const all = $derived({ width: width + 2 * pad, height: height + 2 * pad });
	const whole = $derived({ width: screen.width * fit, height: screen.height * fit });
	const zoom = new Zoom(() => ({ stage: all, whole }));
	const scale = $derived(fit * zoom.by);
	/** The screen's top left, on the stage: it's in the middle of that, until it's zoomed in on. */
	const from = $derived(zoom.from);
	/** The whole stage, from the screen's top left. */
	const bounds = $derived({ x: -from.x, y: -from.y, ...all });
	const view = $derived.by(() => {
		const [x, y] = [Math.max(0, bounds.x), Math.max(0, bounds.y)];
		return {
			x,
			y,
			width: Math.min(screen.width * scale, bounds.x + bounds.width) - x,
			height: Math.min(screen.height * scale, bounds.y + bounds.height) - y,
		};
	});

	// Another size starts whole, and so does a window that's now too narrow to zoom in.
	$effect.pre(() => {
		void [size, narrow.current];
		untrack(() => zoom.reset());
	});

	let stage: HTMLElement | undefined;
	/** Zooms by what was asked on the stage. What's left of a move at its edge scrolls the prototype. */
	function zoomBy(asked: Zooming) {
		if (!shown || timeline.isOpen) return;
		const rest = zoom.hear(asked);
		if (!rest || !('x' in asked) || !(rest.dx || rest.dy)) return;
		links[shown]?.scroll({
			x: (asked.x - from.x) / scale,
			y: (asked.y - from.y) / scale,
			dx: rest.dx / scale,
			dy: rest.dy / scale,
		});
	}
	/** Whether it's over something laid over the prototype that scrolls by itself, as the list does. */
	function isOverList({ target }: Event) {
		for (let at = target; at instanceof Element && at !== stage; at = at.parentElement) {
			if (/auto|scroll/.test(getComputedStyle(at).overflowY)) return true;
		}
		return false;
	}
	const watch = (over: HTMLElement) =>
		watchZooming({
			over,
			first: true,
			takes: (isPinch, event) => isPinch || (zoom.isIn && !isOverList(event)),
			hear(asked) {
				if (!('x' in asked)) return zoomBy(asked);
				const { left, top } = over.getBoundingClientRect();
				zoomBy({ ...asked, x: asked.x - left, y: asked.y - top });
			},
		});
	// With commenting off the prototype's page has the pointer, and says what it has no use for.
	$effect(() => {
		if (shown) links[shown]?.zooms({ can: !narrow.current, isIn: zoom.isIn });
	});

	/** A step's page, and the letter of its version. */
	type Page = { letter: string; step: Step };
	let loaded = $state.raw<Page>();
	const shown = $derived(loaded?.step.page);
	/** The page before, under the new one for a moment. A browser takes a frame or two to paint one that was
	 * hidden, and would show nothing meanwhile. */
	let under = $state.raw<Page>();
	/** Whether the page that shows is on screen by now, or has had long enough to be. */
	let painted = $state(false);

	/** The page that's open while History has others in front, which stays as it was left. */
	let kept = $state.raw<Page>();
	$effect.pre(() => {
		if (!timeline.isShown) {
			kept = undefined;
			return;
		}
		const now = { letter, step: asked };
		const was = untrack(() => kept ?? loaded);
		// Its next step, which came by itself, waits here too while someone's in the middle of something.
		const isNext = was?.letter === letter && was.step.number <= asked.number;
		kept = holds && !older && isNext ? was : now;
	});
	/** The page that's open. What's laid over the screen is about this one, whichever is in front. */
	const own = $derived(kept ?? loaded);
	const step = $derived(timeline.looked ?? kept?.step ?? asked);

	/** Where its own place is. */
	const space = $derived({ stage: all, whole, place: { x: from.x, y: from.y, by: zoom.by } });
	/** How the page that shows stands in History: as the step it is, or as the one in front while it's on its way to another version. */
	const card = $derived.by(() => {
		if (!timeline.isShown || !loaded) return;
		const { number } = loaded.step;
		const steps = prototype.versions.find((one) => one.letter === letter)?.steps ?? [];
		const found = loaded.letter === letter ? steps.findIndex((one) => one.number === number) : -1;
		const at = found < 0 ? timeline.at : found;
		const { x, y, by, shows, dim } = stand(timeline.at - at, timeline.out, space);
		// As round as the pictures behind it, by the size it has here. All at once, as it's painted anew then.
		const isOut = timeline.out > 0.15;
		return {
			transform: `translate(${x - from.x}px, ${y - from.y}px) scale(${by / zoom.by})`,
			shows,
			dim,
			order: Math.round(3 * at + 2),
			corner: isOut ? 12 * zoom.by : fills ? 0 : 8,
			// Its foot is between two pixels, where what a page has under a bar at its own foot would show.
			foot: isOut ? zoom.by : 0,
		};
	});

	/** The most pages that are kept ready besides the one that shows. */
	const most = 8;
	/**
	 * Every version's newest, out of sight and already loaded, so another one shows at once and as it
	 * was left. They come after the first that shows, and the nearest first when they're many. With the
	 * app closed nothing more can come, so those that are here stay, near or not.
	 */
	const beside = $derived.by((): Page[] => {
		if (!shown) return [];
		const { versions } = prototype;
		const newest = versions.flatMap(({ letter, steps }, place) => {
			const step = steps.at(-1);
			return step ? [{ letter, step, place }] : [];
		});
		if (closed) return newest.filter((one) => ready.has(one.step.page));
		const at = versions.findIndex((one) => one.letter === letter);
		const far = ({ place }: { place: number }) => Math.abs(place - at);
		return newest.sort((a, b) => far(a) - far(b)).slice(0, most);
	});
	// The next one loads out of sight over the one that shows, so nothing blanks between them. They keep
	// one order: a frame that's moved in the page loads again.
	const pages = $derived.by(() => {
		const all = [
			...beside,
			...(under ? [under] : []),
			...(kept ? [kept] : []),
			...(loaded ? [loaded] : []),
			{ letter, step },
		];
		const each = new Map(all.map((one) => [one.step.page, one]));
		return [...each.values()].sort(
			(a, b) => byLetter(a.letter, b.letter) || a.step.number - b.step.number,
		);
	});
	// It changes as the page does, not as that's asked for, and so does what's laid over the page.
	let older = $state<number>();
	$effect.pre(() => {
		if (shown !== step.page || timeline.isShown) return;
		const steps = prototype.versions.find((one) => one.letter === letter)?.steps;
		const newest = steps?.at(-1)?.number ?? step.number;
		older = step.number === newest ? undefined : step.number;
	});

	/** Whether what's to show is the next step of the page that shows, which came by itself. */
	const isNext = $derived(!older && loaded?.letter === letter && loaded.step.number <= step.number);
	/**
	 * Whether the page that shows stays for now, with its next step there: someone's in the middle of
	 * something. One they picked shows at once.
	 */
	const stays = $derived(!timeline.isShown && holds && isNext && shown !== step.page);
	/** Whether another was picked, so the page that shows is only there until that one can be. */
	const leaving = $derived(!timeline.isShown && Boolean(shown) && !isNext && shown !== step.page);
	/** Whether the page that shows was passed over before it was ever painted. */
	const skipped = $derived(leaving && Boolean(under));

	const frames = new Map<string, HTMLIFrameElement>();
	let links = $state.raw<Record<string, Link>>({});
	/** The pages whose script has said hello since they last loaded, and those that loaded before. */
	const greeted = new Set<string>();
	const opened = new Set<string>();
	/** Those that can show. */
	const ready = new SvelteSet<string>();
	/** Whether that page is here already, so it opens with the app closed too. */
	export const has = (page: string) => ready.has(page);
	/** How far the page that shows is scrolled, where the next one opens, whatever it is. */
	let scrolls: Scrolls = [];
	export const scrolled = () => scrolls;

	function greet({ data, ports: [port], source }: MessageEvent) {
		const [page] = [...frames].find(([, frame]) => frame.contentWindow === source) ?? [];
		if (data !== 'artifacts' || !port || !page) return;
		links[page]?.close();
		greeted.add(page);
		const hear = (told: Told) => {
			if (page !== shown) return;
			// One that's only looked at in History has no say in where the one that's open was.
			if (told.scrolls && !timeline.isShown) scrolls = told.scrolls;
			if (told.outside) say('That leads outside the prototype.');
			const { zooming } = told;
			if (zooming && !narrow.current) {
				const at = 'x' in zooming && {
					x: from.x + zooming.x * scale,
					y: from.y + zooming.y * scale,
				};
				zoomBy({ ...zooming, ...at });
			}
			if (!timeline.isShown) onheard(told);
		};
		const link = new Link(port, hear, (rect) => {
			if (page !== shown) return;
			const { x, y, width, height } = scaled(rect, scale);
			zoom.reveal({ x: from.x + x, y: from.y + y, width, height });
		});
		links = { ...links, [page]: link };
		// Later than it's waited for, on a slow machine.
		if (missed.has(page)) arrive(page, frames.get(page));
	}

	async function arrive(page: string, frame: HTMLIFrameElement | undefined) {
		if (!greeted.has(page)) await new Promise((done) => setTimeout(done, 300));
		// It was loaded once more meanwhile, in a frame of its own.
		if (frames.get(page) !== frame) return;
		if (!greeted.delete(page)) return opened.has(page) ? openAgain(page) : miss(page);
		missed.delete(page);
		opened.add(page);
		ready.add(page);
		if (page === step.page) show(page);
	}

	/** Shows a page that's ready, where the one before it was. One that's busy shows where it is. */
	async function show(page: string) {
		if (stays) return;
		const late = new Promise((done) => setTimeout(done, 300));
		if (scrolls.length) await Promise.race([links[page]?.go(scrolls), late]);
		if (page !== step.page || !ready.has(page) || stays) return;
		// While there's one, the page that shows isn't painted yet, and would hold nothing.
		const before = under ?? loaded;
		const isBack = before?.step.page === page;
		under = timeline.isShown || isBack ? undefined : before;
		if (shown !== page) painted = isBack;
		loaded = { letter, step };
	}
	$effect(() => {
		const { page } = step;
		if (stays) return;
		untrack(() => {
			if (page !== shown && ready.has(page)) show(page);
		});
	});

	// It goes once the new one is painted, or in a while: a page can have nothing to paint, or be too busy to
	// say, and one that says so early only shows early. On a slow Mac a first picture can take half a second.
	$effect(() => {
		const page = shown;
		if (!page || painted || leaving) return;
		let isOver = false;
		const go = () => {
			if (isOver) return;
			painted = true;
			under = undefined;
		};
		untrack(() => links[page])
			?.painted()
			.then(go);
		const late = setTimeout(go, 1000);
		return () => {
			isOver = true;
			clearTimeout(late);
		};
	});

	/** That page by its address, which stays the same as History opens and closes over it. */
	const ownPage = $derived(own?.step.page);
	// Nobody hears where the comments on the one before are now.
	$effect(() => {
		const page = ownPage;
		return () => {
			if (page) untrack(() => links[page]?.follow([]));
		};
	});

	/** How many times each page was loaded once more. */
	let turns = $state.raw<Record<string, number>>({});
	function loadAgain(page: string) {
		missed.delete(page);
		opened.delete(page);
		ready.delete(page);
		links[page]?.close();
		turns = { ...turns, [page]: (turns[page] ?? 0) + 1 };
	}

	// A script that sends the page elsewhere leaves the browser's own error in the frame, as nothing
	// but the prototype opens there. The prototype is put back, but for one that leaves each time.
	let left: { page: string; at: number }[] = [];
	function openAgain(page: string) {
		left = [...left.filter(({ at }) => at > Date.now() - 10_000), { page, at: Date.now() }];
		if (left.filter((one) => one.page === page).length > 3) return;
		loadAgain(page);
		if (page === step.page) say('That leads outside the prototype, so it was opened again.');
	}

	// With the app closed there's the browser's own error in place of the page. It never shows: what
	// did stays until the page has come.
	const missed = new Set<string>();
	function miss(page: string) {
		missed.add(page);
		// Closed for less than anyone noticed. For longer, it's loaded once the app is back.
		setTimeout(() => {
			if (missed.has(page) && frames.has(page) && !closed) loadAgain(page);
		}, 1000);
	}
	let wasClosed = false;
	$effect(() => {
		if (wasClosed && !closed) {
			untrack(() => {
				for (const { page } of pages.map((one) => one.step)) {
					if (missed.has(page) || (page === step.page && !ready.has(page))) loadAgain(page);
				}
			});
		}
		wasClosed = closed;
	});

	$effect(() => {
		const showing = pages.map((one) => one.step.page);
		untrack(() => {
			for (const [page, link] of Object.entries(links)) {
				if (showing.includes(page)) continue;
				link.close();
				const { [page]: _, ...rest } = links;
				links = rest;
			}
		});
	});
</script>

<svelte:window onmessage={greet} />

<div
	class={[
		'stage relative min-h-0 overflow-hidden bg-background-200',
		{ isolate: timeline.isShown },
	]}
	style:padding="{pad}px"
	bind:this={stage}
	{@attach narrow.current ? undefined : watch}
	aria-busy={shown !== step.page && !stays}
>
	<div class="size-full" bind:contentRect={room}></div>
	<!-- What's over the page stays in its place in History, out of sight, so what's being written there is as
	     it was left. The page alone goes with the cards. -->
	<div
		class={['absolute', { away: card }]}
		inert={Boolean(card)}
		style:left="{from.x}px"
		style:top="{from.y}px"
		style:width="{screen.width * scale}px"
		style:height="{screen.height * scale}px"
	>
		<!-- The card in front, or on its way past. -->
		<div
			class={['own absolute inset-0', card && 'card lifted', { moving: card && !timeline.isStill }]}
			style:transform={card?.transform}
			style:opacity={card?.shows}
			style:visibility={card?.shows === 0 ? 'hidden' : undefined}
			style:z-index={card?.order}
			style:--zoomed={card && zoom.by}
		>
			<div
				class={[
					'screen absolute inset-0 isolate overflow-hidden bg-background-100',
					{ 'rounded-lg shadow-md ring-1 ring-gray-alpha-300': !fills },
				]}
				style:translate={shift && !card ? `0 ${shift}px` : undefined}
				style:border-radius={card && `${card.corner}px`}
				style:bottom={card && `${card.foot}px`}
			>
				{#each pages as { letter: of, step: { page, number } } (`${page} ${turns[page] ?? 0}`)}
					{const waits = $derived(page !== shown)}
					{const isHidden = $derived(waits ? page !== under?.step.page : skipped)}
					<!-- One out of sight can't take the keyboard, whatever its page does as it opens. Nor is one that's
					     about to go pressed or read. -->
					<iframe
						src={page}
						title="{prototype.title}, version {of}, {stepName(number)}"
						sandbox="allow-scripts allow-forms"
						referrerpolicy="no-referrer"
						class={{ waiting: isHidden, under: waits }}
						inert={waits || leaving}
						style:width="{screen.width}px"
						style:height="{screen.height}px"
						style:scale
						{@attach (frame: HTMLIFrameElement) => {
							// It's the same for as long as the frame is there, however often the pages are gone through.
							const its = untrack(() => page);
							frames.set(its, frame);
							return () => {
								if (frames.get(its) !== frame) return;
								frames.delete(its);
								// Opened again later, as an older step can be, it's new.
								for (const all of [opened, ready, missed]) all.delete(its);
							};
						}}
						onload={({ currentTarget }) => arrive(page, currentTarget as HTMLIFrameElement)}
					></iframe>
				{/each}
				{#if card?.dim}
					<div class="haze" style:opacity={card.dim}></div>
				{/if}
				{#if closed && !loaded}
					<div class="absolute inset-0 grid p-6">
						<Notice title={signs[standing].says}>{signs[standing].next}</Notice>
					</div>
				{/if}
			</div>
		</div>
		{#if own}
			{@render over({
				// Nothing is said on one that's about to go.
				link: leaving ? undefined : links[own.step.page],
				version: own.letter,
				step: own.step.number,
				older,
				screen,
				scale,
				bounds,
				view,
				pan: (by) => zoomBy({ ...by, x: from.x + by.x, y: from.y + by.y }),
			})}
		{/if}
	</div>
	<div class={['contents', keeps, { invisible: timeline.isShown }]}>
		<Zoomed
			{zoom}
			onleave={() => {
				// With no glass over the page, it's what's open there: with the keyboard in the page, that closes.
				const over = stage?.querySelector<HTMLElement>(
					'[role="application"], [data-tg-popover-surface]',
				);
				(over ?? frames.get(shown ?? ''))?.focus({ preventScroll: true });
			}}
		/>
	</div>
	{#if own}
		{@render around({ room: space, screen, shown, painted, opened: own.step })}
	{/if}
</div>

<style>
	/* The prototype's own page. Nothing of the app's reaches into it. */
	iframe {
		position: absolute;
		inset: 0 auto auto 0;
		max-width: none;
		border: 0;
		transform-origin: 0 0;
	}

	/* What's laid over it moves with it, in Markup.svelte. */
	.screen {
		transition: translate var(--motion-duration-base) var(--motion-ease-out);
	}

	/* What History has behind the pages, which they fade into with the distance. */
	.stage {
		--past: hsl(228 12% 92%);
		--past-line: rgb(0 0 0 / 12%);
		--past-shadow: 0.24;
	}

	:global(.dark) .stage {
		--past: hsl(240 11% 5%);
		--past-line: rgb(255 255 255 / 12%);
		--past-shadow: 0.6;
	}

	/* A card's shadow, as `0 14px 40px` would draw it round 12 px corners. It's a picture, stretched
	   between its corners: a browser draws a soft one anew each time its card is another size. */
	.stage :global(.lifted)::before {
		--px: calc(var(--zoomed, 1) * 1px);
		content: "";
		position: absolute;
		z-index: -1;
		inset: calc(var(--px) * -40) calc(var(--px) * -54) calc(var(--px) * -68);
		border-image:
			url("../assets/shadow.png") 95 109 123 / calc(var(--px) * 95) calc(var(--px) * 109)
			calc(var(--px) * 123);
		border-style: solid;
		opacity: var(--past-shadow);
	}

	.card {
		transform-origin: 0 0;
	}

	.moving {
		will-change: transform, opacity;
	}

	.card .screen {
		box-shadow: 0 0 0 calc(var(--zoomed) * 1px) var(--past-line);
	}

	.haze {
		position: absolute;
		inset: 0;
		background: var(--past);
		will-change: opacity;
	}

	/* Its comments, and all else that's over the page: what's being written there stays as it is. */
	.away > :global(:not(.own)) {
		visibility: hidden;
	}

	.under {
		z-index: -1;
	}

	.waiting {
		visibility: hidden;
	}
</style>
