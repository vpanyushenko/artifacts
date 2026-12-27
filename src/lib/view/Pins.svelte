<script lang="ts">
	import { Check, Pencil } from '@lucide/svelte';
	import { TitleTooltip } from 'tglow-ui';
	import type { Rect } from '../core/types.ts';
	import { narrow, touched } from '../narrow.ts';
	import type { Look } from './look.ts';
	import Ring from './Ring.svelte';
	import { isRunning, type Waiting } from './waits.ts';

	type Pin = {
		id: string;
		/** None for one still being written. */
		number?: number;
		/** How it looks once it's sent. */
		look?: Look;
		/** What it is, for a screen reader. */
		says: string;
		/** What there is to know of it that it doesn't show. */
		hint?: string;
		/** When it goes to the agent, while it waits for that. */
		going?: Waiting;
		/** Where what it's on is. */
		rect: Rect;
		onopen: () => void;
	};
	type Props = {
		/** Each that can be seen. */
		pins: Pin[];
		/** The whole stage, from the screen's top left, and what of the screen is in sight on it. */
		bounds: Rect;
		view: Rect;
		/** The one that's open. */
		open?: string;
	};
	const { pins, bounds, view, open }: Props = $props();

	/** How far from the stage's edges one stays, so that all of it shows, and the ring around it. */
	const edge = $derived(narrow.current || touched.current ? 20 : 18);
	const isIn = (at: number, length: number, from: number, all: number) =>
		at < from + all && at + length > from;
	const within = (at: number, from: number, to: number) => Math.max(from, Math.min(to, at));

	/** Each on its mark's corner, within the screen, and beside any other already there. */
	const placed = $derived.by(() => {
		const taken: { x: number; y: number }[] = [];
		const left = Math.max(view.x, bounds.x + edge);
		const right = Math.min(view.x + view.width, bounds.x + bounds.width - edge);
		const top = Math.max(view.y, bounds.y + edge);
		const bottom = Math.min(view.y + view.height, bounds.y + bounds.height - edge);
		return pins
			.filter(
				({ rect }) =>
					isIn(rect.x, rect.width, view.x, view.width) &&
					isIn(rect.y, rect.height, view.y, view.height),
			)
			.map((pin) => {
				let x = within(pin.rect.x + pin.rect.width, left, right);
				const y = within(pin.rect.y, top, bottom);
				while (taken.some((at) => Math.abs(at.x - x) < 24 && Math.abs(at.y - y) < 24)) x -= 26;
				taken.push({ x, y });
				return { ...pin, x, y };
			});
	});
</script>

{#each placed as { id, number, look, says, hint, going, x, y, onopen } (id)}
	<TitleTooltip text={number ? (hint ?? '') : 'Go on writing'}>
		{#snippet children(tooltip)}
			<button
				type="button"
				class={[
					look,
					{ unsent: !number, many: Number(number) > 99 },
					'tg-touch-target text-xs leading-none font-semibold pointer-coarse:text-sm pointer-coarse:leading-none',
					'focus-visible:outline-focus focus-visible:outline-primary focus-visible:outline-offset-2 focus-visible:outline-solid',
				]}
				aria-label={says}
				aria-expanded={id === open}
				style:left="{x}px"
				style:top="{y}px"
				onclick={onopen}
				{@attach tooltip}
			>
				{#if going && isRunning(going)}
					<Ring {going} />
				{/if}
				{#if look === 'done' || look === 'resolved'}
					<Check class="size-3 stroke-3" />
				{:else if look === 'undone'}
					!
				{:else if number}
					{number}
				{:else}
					<Pencil class="size-2.5" />
				{/if}
			</button>
		{/snippet}
	</TitleTooltip>
{/each}

<style>
	button {
		--size: 22px;
		--color: var(--color-mark);
		display: grid;
		place-items: center;
		position: absolute;
		z-index: 1;
		pointer-events: auto;
		width: var(--size);
		height: var(--size);
		margin: calc(var(--size) / -2);
		border-radius: 50%;
		background: var(--color);
		box-shadow: 0 0 0 1.5px #fff;
		color: #fff;
		transition: background-color var(--motion-duration-quick) var(--motion-ease-out);
	}

	.done {
		--color: var(--color-mark-done);
	}

	.undone {
		--color: var(--color-mark-undone);
	}

	.sent,
	.resolved {
		--color: var(--color-mark-sent);
	}

	/* Three figures, in the same circle. */
	.many {
		font-size: 0.625rem;
	}

	.sent,
	.unsent {
		background: #fff;
		box-shadow: 0 0 0 1.5px var(--color);
		color: var(--color);
	}

	button:hover,
	button[aria-expanded="true"] {
		background: color-mix(in srgb, var(--color), #000 18%);
		color: #fff;
	}

	/* Easy to hit with a finger, and no bigger to look at. */
	@media (pointer: coarse) {
		button {
			--size: 28px;
		}
	}
</style>
