<script lang="ts" module>
	import type { Rect } from '../core/types.ts';
	import type { Look } from './look.ts';

	export type Mark = {
		id: string;
		/** None, for a drawing alone. */
		box?: Rect;
		/** The least box that holds it and the lines. */
		rect: Rect;
		/** What's drawn on it. */
		paths: string[];
		/** What's pointed at or commented on now, by its name; kept comments have only their number. */
		name?: string;
		/** Takes the last line drawn on it off, from that name. */
		onundo?: () => void;
		live?: boolean;
		/** How it looks once it's sent. */
		look?: Look;
		/** Still being written, and not open here. */
		unsent?: boolean;
	};
</script>

<script lang="ts">
	import { Undo2 } from '@lucide/svelte';
	import TitleTooltip from 'tglow-ui/ui/tooltip/TitleTooltip.svelte';
	import { undoKey } from './holding.ts';

	type Props = {
		marks: Mark[];
		/** How wide the screen is, where there's nothing beside it for a box to stand out on. */
		within?: number;
	};
	const { marks, within }: Props = $props();

	const sides = ({ x, width }: Rect) => {
		const [left, right] = [x - 2, x + width + 2];
		if (within === undefined) return { left, width: right - left };
		return { left: Math.max(0, left), width: Math.min(within, right) - Math.max(0, left) };
	};
</script>

<div class="marks">
	{#each marks as { id, box, rect, paths, name, onundo, live, unsent, look } (id)}
		{const at = $derived(box ?? rect)}
		{#if paths.length}
			<svg aria-hidden="true" class={[look, { unsent }]}>
				{#each paths as path, index (index)}
					<path d={path} />
				{/each}
			</svg>
		{/if}
		{#if box}
			<span
				class={['box', look, { live, unsent }]}
				style:left="{sides(box).left}px"
				style:top="{box.y - 2}px"
				style:width="{sides(box).width}px"
				style:height="{box.height + 4}px"
			></span>
		{/if}
		{#if name}
			<div class="name" style:top="{at.y < 26 ? Math.max(4, at.y + at.height + 5) : at.y - 25}px">
				<i style:flex-basis="{Math.max(0, at.x - 2)}px"></i>
				<em class={{ joined: onundo }} aria-hidden="true">{name}</em>
				{#if onundo}
					<TitleTooltip text="Undo the last line ({undoKey})">
						{#snippet children(tooltip)}
							<!-- The words keep the keyboard as it is pressed. -->
							<button
								type="button"
								class="focus-visible:outline-focus focus-visible:outline-primary focus-visible:outline-offset-2 focus-visible:outline-solid"
								aria-label="Undo the last line"
								onmousedown={(event) => event.preventDefault()}
								onclick={onundo}
								{@attach tooltip}
							>
								<Undo2 class="size-3" />
							</button>
						{/snippet}
					</TitleTooltip>
				{/if}
			</div>
		{/if}
	{/each}
</div>

<style>
	.marks {
		position: absolute;
		inset: 0;
		overflow: clip;
		overflow-clip-margin: 4px;
		--color: var(--color-mark);
	}

	.box {
		position: absolute;
		border: 1.5px solid var(--color);
		border-radius: 6px;
	}

	.live {
		border-width: 2px;
		background: color-mix(in srgb, var(--color) 10%, transparent);
	}

	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
	}

	path {
		fill: none;
		stroke: var(--color);
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 3;
	}

	.sent {
		--color: var(--color-mark-sent);
	}

	.done {
		--color: var(--color-mark-done);
	}

	.undone {
		--color: var(--color-mark-undone);
	}

	.box.unsent {
		border-style: dashed;
	}

	.unsent path {
		stroke-dasharray: 7 7;
	}

	/* It starts where its part does, or as far before that as it takes to fit. */
	.name {
		position: absolute;
		/* Over the numbers. */
		z-index: 2;
		display: flex;
		width: 100%;
	}

	i {
		flex: 0 1 0;
	}

	em {
		flex: none;
		max-width: min(260px, 100%);
		padding: 4px 6px;
		overflow: hidden;
		border-radius: 4px;
		background: var(--color);
		color: #fff;
		font-size: 0.6875rem;
		font-style: normal;
		font-weight: 600;
		line-height: 1.2;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	/* With room for its button beside it, however narrow the page is shown. */
	.joined {
		max-width: min(260px, calc(100% - 1.5rem));
		border-start-end-radius: 0;
		border-end-end-radius: 0;
	}

	button {
		display: grid;
		flex: none;
		place-items: center;
		position: relative;
		width: 1.5rem;
		border-inline-start: 1px solid rgb(255 255 255 / 40%);
		border-start-end-radius: 4px;
		border-end-end-radius: 4px;
		background: var(--color);
		color: #fff;
		pointer-events: auto;
		transition: background-color var(--motion-duration-quick) var(--motion-ease-out);
	}

	button:hover {
		background: color-mix(in srgb, var(--color), #000 18%);
	}

	button::after {
		position: absolute;
		inset: -5px -4px -5px 0;
		content: "";
	}
</style>
