<script lang="ts">
	import { Check, Pencil } from '@lucide/svelte';
	import TitleTooltip from 'tglow-ui/ui/tooltip/TitleTooltip.svelte';
	import type { Going } from '../core/going.ts';
	import type { Rect } from '../core/types.ts';
	import type { Look } from './look.ts';
	import Ring from './Ring.svelte';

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
		going?: Going;
		/** Where what it's on is. */
		rect: Rect;
		onopen: () => void;
	};
	type Props = {
		/** Each that can be seen. */
		pins: Pin[];
		width: number;
		height: number;
		/** How far from the screen's edges they stay, where nothing's around it to show the rest of one. */
		edge?: number;
		/** The one that's open. */
		open?: string;
	};
	const { pins, width, height, edge = 0, open }: Props = $props();

	/** Each on its mark's corner, within the screen, and beside any other already there. */
	const placed = $derived.by(() => {
		const taken: { x: number; y: number }[] = [];
		return pins
			.filter(
				({ rect }) =>
					rect.x < width && rect.x + rect.width > 0 && rect.y < height && rect.y + rect.height > 0,
			)
			.map((pin) => {
				let x = Math.min(pin.rect.x + pin.rect.width, width - edge);
				const y = Math.max(edge, pin.rect.y);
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
					{ unsent: !number },
					'text-xs leading-none font-semibold pointer-coarse:text-sm pointer-coarse:leading-none',
					'focus-visible:outline-focus focus-visible:outline-primary focus-visible:outline-offset-2 focus-visible:outline-solid',
				]}
				aria-label={says}
				aria-expanded={id === open}
				style:left="{x}px"
				style:top="{y}px"
				onclick={onopen}
				{@attach tooltip}
			>
				{#if going?.is === 'soon' || going?.is === 'busy'}
					<Ring {going} />
				{/if}
				{#if look === 'done'}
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

	.sent {
		--color: var(--color-mark-sent);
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

		button::before {
			position: absolute;
			inset: -8px;
			content: "";
		}
	}
</style>
