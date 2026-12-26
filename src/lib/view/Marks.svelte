<script lang="ts" module>
	import type { Rect } from '../core/types.ts';

	export type Mark = {
		id: string;
		rect: Rect;
		/** A drawing's lines, which are marked in place of a box. */
		paths: string[];
		/** What's pointed at or commented on now, by its name; kept comments have only their number. */
		name?: string;
		live?: boolean;
	};
</script>

<script lang="ts">
	const { marks }: { marks: Mark[] } = $props();
</script>

<div aria-hidden="true">
	{#each marks as { id, rect, paths, name, live } (id)}
		{#if paths.length}
			<svg aria-hidden="true">
				{#each paths as path, index (index)}
					<path d={path} />
				{/each}
			</svg>
		{:else}
			<span
				class={['box', { live }]}
				style:left="{rect.x - 2}px"
				style:top="{rect.y - 2}px"
				style:width="{rect.width + 4}px"
				style:height="{rect.height + 4}px"
			></span>
		{/if}
		{#if name}
			<em
				style:left="{Math.max(0, rect.x - 2)}px"
				style:top="{rect.y < 26 ? Math.max(4, rect.y + rect.height + 5) : rect.y - 25}px"
				>{name}</em
			>
		{/if}
	{/each}
</div>

<style>
	div {
		position: absolute;
		inset: 0;
		overflow: clip;
		overflow-clip-margin: 4px;
		pointer-events: none;
	}

	.box {
		position: absolute;
		border: 1.5px solid var(--mark);
		border-radius: 6px;
	}

	.live {
		border-width: 2px;
		background: color-mix(in srgb, var(--mark) 10%, transparent);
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
		stroke: var(--mark);
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 3;
	}

	em {
		position: absolute;
		max-width: 260px;
		padding: 4px 6px;
		overflow: hidden;
		border-radius: 4px;
		background: var(--mark);
		color: #fff;
		font-size: 0.6875rem;
		font-style: normal;
		font-weight: 600;
		line-height: 1.2;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
