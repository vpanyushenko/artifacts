<script lang="ts" module>
	import type { Rect } from '../core/types.ts';
	import type { Look } from './look.ts';

	export type Mark = {
		id: string;
		rect: Rect;
		/** A drawing's lines, which are marked in place of a box. */
		paths: string[];
		/** What's pointed at or commented on now, by its name; kept comments have only their number. */
		name?: string;
		live?: boolean;
		/** How it looks once it's sent. */
		look?: Look;
		/** Still being written, and not open here. */
		unsent?: boolean;
	};
</script>

<script lang="ts">
	type Props = {
		marks: Mark[];
		/** The whole stage, from the screen's top left, and what of the screen is in sight on it. */
		bounds: Rect;
		view: Rect;
	};
	const { marks, bounds, view }: Props = $props();

	/** From where to where a box goes: around its part, and in sight wherever that part's own edge is. */
	const along = (at: number, length: number, first: number, end: number) => {
		const from = at < first - 1 ? at - 2 : Math.max(first, at - 2);
		const to = at + length > end + 1 ? at + length + 2 : Math.min(end, at + length + 2);
		return { from, length: to - from };
	};
	const boxOf = ({ x, y, width, height }: Rect) => ({
		across: along(x, width, bounds.x, bounds.x + bounds.width),
		down: along(y, height, bounds.y, bounds.y + bounds.height),
	});
	/** Where a name goes: over its part, or under it, or in it with no room there either. */
	const nameTop = ({ y, height }: Rect) => {
		if (y - view.y >= 26) return y - 25;
		const [first, under] = [view.y + 4, y + height + 5];
		return under + 21 > view.y + view.height ? first : Math.max(first, under);
	};
</script>

<div class="marks" aria-hidden="true">
	{#each marks as { id, rect, paths, name, live, unsent, look } (id)}
		{#if paths.length}
			<svg aria-hidden="true" class={[look, { unsent }]}>
				{#each paths as path, index (index)}
					<path d={path} />
				{/each}
			</svg>
		{:else}
			{const box = $derived(boxOf(rect))}
			<span
				class={['box', look, { live, unsent }]}
				style:left="{box.across.from}px"
				style:top="{box.down.from}px"
				style:width="{box.across.length}px"
				style:height="{box.down.length}px"
			></span>
		{/if}
		{#if name}
			<div
				class="name"
				style:left="{view.x}px"
				style:top="{nameTop(rect)}px"
				style:width="{view.width}px"
			>
				<i style:flex-basis="{Math.max(0, rect.x - 2 - view.x)}px"></i>
				<em>{name}</em>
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
</style>
