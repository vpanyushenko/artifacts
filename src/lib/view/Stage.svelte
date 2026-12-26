<script lang="ts">
	import { type Snippet, untrack } from 'svelte';
	import type { Prototype, Rect, Version } from '../core/types.ts';
	import type { Scrolls, Told } from '../frame/messages.ts';
	import type { Standing } from '../live.svelte.ts';
	import Notice from '../Notice.svelte';
	import { Link } from './link.svelte.ts';
	import { say } from './say.ts';
	import { type Size, sizes } from './sizes.ts';
	import { signs } from './standing.ts';

	/** What's laid over the screen is told of it. */
	type Shown = {
		link: Link | undefined;
		version: number;
		/** That same number, when there's a newer one. */
		older: number | undefined;
		/** How big the screen is, in the prototype's own pixels. */
		screen: { width: number; height: number };
		scale: number;
		bounds: Rect;
	};
	type Props = {
		prototype: Prototype;
		/** The one of its versions to show, or its draft. */
		version: Version;
		size: Size;
		/** Whether its screen is the whole stage, as on a phone, and not one of that size on it. */
		fills?: boolean;
		/** How far down it's moved, in pixels. */
		shift?: number;
		/** Whether the app is heard: when it isn't, no page can come. */
		standing: Standing;
		over: Snippet<[Shown]>;
		/** Hears what the page that shows says unasked. */
		onheard: (told: Told) => void;
	};
	const {
		prototype,
		version,
		size,
		fills = false,
		shift = 0,
		standing,
		over,
		onheard,
	}: Props = $props();
	const closed = $derived(standing === 'closed' || standing === 'refused');

	let width = $state(0);
	let height = $state(0);
	const pad = $derived(fills ? 0 : 18);
	const screen = $derived(fills ? { width, height } : sizes[size]);
	const scale = $derived(fills ? 1 : Math.min(1, width / screen.width, height / screen.height));
	/** The whole stage, from the screen's top left. */
	const bounds = $derived({
		x: -(width - screen.width * scale) / 2 - pad,
		y: -(height - screen.height * scale) / 2 - pad,
		width: width + 2 * pad,
		height: height + 2 * pad,
	});

	let loaded = $state.raw<Version>();
	// Another version loads out of sight over the one that shows, so nothing blanks between them.
	const pages = $derived([...(loaded && loaded.page !== version.page ? [loaded] : []), version]);
	// It changes as the page does, not as that's asked for, and so does what's laid over the page.
	let older = $state<number>();
	$effect.pre(() => {
		if (loaded?.page !== version.page) return;
		const newest = prototype.versions.at(-1)?.number ?? version.number;
		older = version.number === newest ? undefined : version.number;
	});

	const frames = new Map<string, HTMLIFrameElement>();
	let links = $state.raw<Record<string, Link>>({});
	/** The pages whose script has said hello since they last loaded, and those that loaded before. */
	const greeted = new Set<string>();
	const opened = new Set<string>();
	/** How far the page that shows is scrolled, where the next version opens. */
	let scrolls: Scrolls = [];

	function greet({ data, ports: [port], source }: MessageEvent) {
		const [page] = [...frames].find(([, frame]) => frame.contentWindow === source) ?? [];
		if (data !== 'artifacts' || !port || !page) return;
		links[page]?.close();
		greeted.add(page);
		const link = new Link(port, (told) => {
			if (page !== loaded?.page) return;
			if (told.scrolls) scrolls = told.scrolls;
			if (told.outside) say('That leads outside the prototype.');
			onheard(told);
		});
		links = { ...links, [page]: link };
		// Later than it's waited for, on a slow machine.
		if (page === missed && page === version.page) arrive(version, frames.get(page));
	}

	async function arrive(one: Version, frame: HTMLIFrameElement | undefined) {
		const { page } = one;
		if (!greeted.has(page)) await new Promise((done) => setTimeout(done, 300));
		// It was loaded once more meanwhile, in a frame of its own.
		if (frames.get(page) !== frame) return;
		if (!greeted.delete(page)) return opened.has(page) ? openAgain(page) : miss(page);
		missed = undefined;
		opened.add(page);
		if (scrolls.length) await links[page]?.go(scrolls);
		if (page === version.page) loaded = one;
	}

	/** How many times each page was loaded once more. */
	let turns = $state.raw<Record<string, number>>({});
	function loadAgain(page: string) {
		missed = undefined;
		opened.delete(page);
		links[page]?.close();
		turns = { ...turns, [page]: (turns[page] ?? 0) + 1 };
	}

	// A script that sends the page elsewhere leaves the browser's own error in the frame, as nothing
	// but the prototype opens there. The prototype is put back, but for one that leaves each time.
	let left: number[] = [];
	function openAgain(page: string) {
		left = [...left.filter((at) => at > Date.now() - 10_000), Date.now()];
		if (left.length > 3) return;
		loadAgain(page);
		say('That leads outside the prototype, so it was opened again.');
	}

	// With the app closed there's the browser's own error in place of the page. It never shows: what
	// did stays until the page has come.
	let missed: string | undefined;
	function miss(page: string) {
		missed = page;
		// Closed for less than anyone noticed. For longer, it's loaded once the app is back.
		setTimeout(() => {
			if (page === missed && frames.has(page) && !closed) loadAgain(page);
		}, 1000);
	}
	let wasClosed = false;
	$effect(() => {
		if (wasClosed && !closed) {
			untrack(() => {
				const { page } = version;
				if (loaded?.page !== page || missed === page) loadAgain(page);
			});
		}
		wasClosed = closed;
	});

	$effect(() => {
		const showing = pages.map(({ page }) => page);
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
	class="relative min-h-0 overflow-hidden bg-background-200"
	style:padding="{pad}px"
	aria-busy={loaded?.page !== version.page}
>
	<div
		class="grid size-full place-items-center"
		bind:clientWidth={width}
		bind:clientHeight={height}
	>
		<div
			class="relative"
			style:width="{screen.width * scale}px"
			style:height="{screen.height * scale}px"
		>
			<div
				class={[
					'screen absolute inset-0 overflow-hidden bg-background-100',
					{ 'rounded-lg shadow-md ring-1 ring-gray-alpha-300': !fills },
				]}
				style:translate={shift ? `0 ${shift}px` : undefined}
			>
				{#each pages as one (`${one.page} ${turns[one.page] ?? 0}`)}
					<iframe
						src={one.page}
						title="{prototype.title}, version {one.number}"
						sandbox="allow-scripts allow-forms"
						referrerpolicy="no-referrer"
						class={{ waiting: one.page !== loaded?.page }}
						style:width="{screen.width}px"
						style:height="{screen.height}px"
						style:scale
						{@attach (frame: HTMLIFrameElement) => {
							frames.set(one.page, frame);
							return () => {
								if (frames.get(one.page) !== frame) return;
								frames.delete(one.page);
								// Opened again later, as an older version can be, it's new.
								opened.delete(one.page);
							};
						}}
						onload={({ currentTarget }) => arrive(one, currentTarget as HTMLIFrameElement)}
					></iframe>
				{/each}
				{#if closed && !loaded}
					<div class="absolute inset-0 grid p-6">
						<Notice title={signs[standing].says}>{signs[standing].next}</Notice>
					</div>
				{/if}
			</div>
			{#if loaded}
				{@render over({
					link: links[loaded.page],
					version: loaded.number,
					older,
					screen,
					scale,
					bounds,
				})}
			{/if}
		</div>
	</div>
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

	.waiting {
		visibility: hidden;
	}
</style>
