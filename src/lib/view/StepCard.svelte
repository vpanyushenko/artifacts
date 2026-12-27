<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { Chip } from 'tglow-ui';
	import { stepName } from '../core/step.ts';
	import type { Step } from '../core/types.ts';
	import type { Scrolls } from '../frame/messages.ts';
	import { chipClass } from '../kit/chip.ts';
	import { Link } from './link.svelte.ts';
	import { type Room, type Stand, strip } from './stand.ts';

	type Props = {
		step: Step;
		/** What came since it was last seen at its newest. */
		isNew: boolean;
		stand: Stand;
		room: Room;
		/** How big its screen is, in its own pixels. */
		screen: { width: number; height: number };
		/** Its pictures that are here, by where they're served: each drawn over the one before. */
		pictures: string[];
		/** Whether its page itself is drawn, for want of a picture, scrolled as `scrolls` has it. */
		draws: boolean;
		scrolls: Scrolls;
		/** Whether its page itself shows in its place, over this. Only its chip is over that then. */
		isLive: boolean;
		ondrawn: () => void;
	};
	const { step, isNew, stand, room, screen, pictures, draws, scrolls, isLive, ondrawn }: Props =
		$props();

	const size = $derived(room.whole);
	let isDrawn = $state(false);
	/** Whether there is nothing on it yet, so it hides its page for nothing. */
	const isEmpty = $derived(!pictures.length && !isDrawn);
	/** Those that were here as it came stand at once. The others fade in, each over what was there. */
	const first = untrack(() => new Set(pictures));
	/** The last that's wholly there, so none under it is drawn any more. */
	let whole = $state(untrack(() => pictures.at(-1)));
	const seen = $derived(pictures.slice(Math.max(0, pictures.indexOf(whole ?? ''))));

	let frame = $state<HTMLIFrameElement>();
	let link: Link | undefined;
	onDestroy(() => link?.close());
	const greet = ({ data, source, ports: [port] }: MessageEvent) => {
		if (data !== 'artifacts' || !port || source !== frame?.contentWindow) return;
		link?.close();
		link = new Link(
			port,
			() => {},
			() => {},
		);
	};
	async function arrive() {
		if (scrolls.length) await link?.go(scrolls);
		isDrawn = true;
		ondrawn();
	}
</script>

<svelte:window onmessage={greet} />

<div
	class={['card', { live: isLive, lifted: !isLive }]}
	style:width="{size.width}px"
	style:height="{stand.isStrip ? Math.min(strip, size.height) : size.height}px"
	style:transform="translate({stand.x}px, {stand.y}px) scale({stand.by})"
	style:opacity={stand.shows}
	style:visibility={stand.shows ? undefined : 'hidden'}
	inert
>
	<div class={['page', { empty: isEmpty }]}>
		<!-- Read beside all else while it's far behind. As it comes to the front it's never a frame late. -->
		{#each seen as picture (picture)}
			<img
				src={picture}
				alt=""
				decoding={stand.isStrip ? 'async' : 'sync'}
				class={{ comes: !first.has(picture) }}
				onanimationend={() => {
					whole = picture;
				}}
				style:height="{size.height}px"
			>
		{/each}
		{#if draws}
			<iframe
				src={step.page}
				title={stepName(step.number)}
				sandbox="allow-scripts allow-forms"
				referrerpolicy="no-referrer"
				style:width="{screen.width}px"
				style:height="{screen.height}px"
				style:scale={size.width / screen.width}
				onload={arrive}
				bind:this={frame}
			></iframe>
		{/if}
	</div>
	{#if !isLive && stand.dim}
		<div class="haze" style:opacity={stand.dim}></div>
	{/if}
	<Chip
		label={stepName(step.number)}
		color={isNew ? 'blue' : 'gray'}
		class="absolute top-1.5 right-2 {chipClass}"
	/>
</div>

<style>
	.card {
		position: absolute;
		z-index: var(--at);
		top: 0;
		left: 0;
		border-radius: 0.75rem;
		transform-origin: 0 0;
		will-change: transform, opacity;
	}

	.page,
	.haze {
		position: absolute;
		inset: 0;
		overflow: hidden;
		border-radius: inherit;
	}

	.page {
		background: var(--background-100);
		box-shadow: 0 0 0 1px var(--past-line);
	}

	/* Dim with the distance. Only its opacity changes on the way, so nothing is painted again. */
	.haze {
		background: var(--past);
		will-change: opacity;
	}

	/* Its page is there and painted. What says so can be a frame or two ahead of the screen, so its picture
	   goes only after that. */
	.live .page {
		box-shadow: none;
		opacity: 0;
		transition: opacity var(--motion-duration-quick) var(--motion-ease-out) 160ms;
	}

	.live .empty {
		transition: none;
	}

	img {
		position: absolute;
		top: 0;
		left: 0;
		width: 100%;
		/* One of another size, until its own is here. */
		object-fit: cover;
		object-position: top left;
	}

	iframe {
		position: absolute;
		inset: 0 auto auto 0;
		max-width: none;
		border: 0;
		transform-origin: 0 0;
	}

	.comes {
		animation: comes var(--motion-duration-quick) var(--motion-ease-out);
	}

	@keyframes comes {
		from {
			opacity: 0;
		}
	}
</style>
