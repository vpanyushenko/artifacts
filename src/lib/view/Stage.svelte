<script lang="ts">
	import { type Snippet, untrack } from 'svelte';
	import type { Prototype, Rect, Version } from '../core/types.ts';
	import type { Scrolls, Told } from '../frame/messages.ts';
	import { Link } from './link.svelte.ts';
	import { type Size, sizes } from './sizes.ts';

	/** What's laid over the screen is told of it. */
	type Shown = {
		link: Link | undefined;
		version: number;
		/** That same number, when there's a newer one. */
		older: number | undefined;
		scale: number;
		bounds: Rect;
	};
	type Props = {
		prototype: Prototype;
		/** The one of its versions to show, or its draft. */
		version: Version;
		size: Size;
		over: Snippet<[Shown]>;
		/** Hears what the page that shows says unasked. */
		onheard: (told: Told) => void;
	};
	const { prototype, version, size, over, onheard }: Props = $props();

	let width = $state(0);
	let height = $state(0);
	const pad = 18;
	const screen = $derived(sizes[size]);
	const scale = $derived(Math.min(1, width / screen.width, height / screen.height));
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
			if (told.outside) say('That link leads outside the prototype.');
			onheard(told);
		});
		links = { ...links, [page]: link };
	}

	async function arrive(one: Version) {
		const { page } = one;
		if (!greeted.has(page)) await new Promise((done) => setTimeout(done, 300));
		if (!greeted.delete(page) && opened.has(page)) return openAgain(page);
		opened.add(page);
		if (scrolls.length) await links[page]?.go(scrolls);
		if (page === version.page) loaded = one;
	}

	// A script that sends the page elsewhere leaves the browser's own error in the frame, as nothing
	// but the prototype opens there. The prototype is put back, but for one that leaves each time.
	let turns = $state.raw<Record<string, number>>({});
	let left: number[] = [];
	function openAgain(page: string) {
		left = [...left.filter((at) => at > Date.now() - 10_000), Date.now()];
		if (left.length > 3) return;
		opened.delete(page);
		links[page]?.close();
		turns = { ...turns, [page]: (turns[page] ?? 0) + 1 };
		say('That leads outside the prototype, so it was opened again.');
	}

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

	let said = $state('');
	let saying: ReturnType<typeof setTimeout> | undefined;
	/** Says something at the prototype's foot for a moment. */
	export function say(what: string) {
		clearTimeout(saying);
		said = what;
		saying = setTimeout(() => {
			said = '';
		}, 4000);
	}
	$effect(() => () => clearTimeout(saying));
</script>

<svelte:window onmessage={greet} />

<div class="stage" style:padding="{pad}px" aria-busy={loaded?.page !== version.page}>
	<div class="room" bind:clientWidth={width} bind:clientHeight={height}>
		<div
			class="shown"
			style:width="{screen.width * scale}px"
			style:height="{screen.height * scale}px"
		>
			<div class="screen">
				{#each pages as one (`${one.page} ${turns[one.page] ?? 0}`)}
					<iframe
						src={one.page}
						title="{prototype.title}, version {one.number}"
						sandbox="allow-scripts"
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
						onload={() => arrive(one)}
					></iframe>
				{/each}
			</div>
			{#if loaded}
				{@render over({ link: links[loaded.page], version: loaded.number, older, scale, bounds })}
			{/if}
		</div>
	</div>
	<p role="status" class={{ said }}>{said}</p>
</div>

<style>
	.stage {
		position: relative;
		overflow: hidden;
		min-height: 0;
		background: var(--surface);
	}

	.room {
		display: grid;
		place-items: center;
		width: 100%;
		height: 100%;
	}

	.shown {
		position: relative;
	}

	.screen {
		position: absolute;
		inset: 0;
		overflow: hidden;
		border-radius: 10px;
		background: var(--background);
		box-shadow:
			0 1px 3px rgb(0 0 0 / 14%),
			0 8px 26px rgb(0 0 0 / 10%);
	}

	iframe {
		position: absolute;
		inset: 0 auto auto 0;
		border: 0;
		transform-origin: 0 0;
	}

	.waiting {
		visibility: hidden;
	}

	p {
		position: absolute;
		inset: auto 16px 14px;
		width: fit-content;
		margin: 0 auto;
		pointer-events: none;
	}

	.said {
		padding: 8px 14px;
		border-radius: 18px;
		background: #26262b;
		box-shadow: 0 6px 20px rgb(0 0 0 / 25%);
		color: #fff;
		font-size: 0.8125rem;
		text-align: center;
	}
</style>
