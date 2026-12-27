<script lang="ts" module>
	import { touched } from '../narrow.ts';

	/** How wide it is at the stage's right, in pixels, and how far from its edge. */
	export const listPlace = () => ({ width: touched.current ? 340 : 300, edge: 8 });
</script>

<script lang="ts">
	import type { Rect } from '../core/types.ts';
	import Button from '../kit/Button.svelte';
	import CommentLine from './CommentLine.svelte';
	import type { Comments } from './comments.svelte.ts';
	import type { How, Line } from './lines.ts';
	import { isStuck, nextOf } from './waits.ts';

	/** The comments on a version, where there's no chat that has them. */
	type Props = {
		comments: Comments;
		/** Those that show on this step, with what's half written, and those it's done with. */
		here: Line[];
		past: Line[];
		/** What it's placed in. In a sheet it has none, as that holds it. */
		bounds?: Rect;
		/** Whether it takes the keyboard as it opens. */
		focuses: boolean;
		onopen: (line: Line, how: How) => void;
	};
	const { comments, here, past, bounds, focuses, onopen }: Props = $props();

	const done = $derived(here.filter(({ state }) => state === 'done').length);
	const undone = $derived(here.filter(({ state }) => state === 'undone').length);
	const says = $derived(
		done ? `${done} done${undone ? `, ${undone} not` : ''}` : undone ? `${undone} not done` : '',
	);
	/** How those stand that didn't go, and why. */
	const kept = $derived(
		here.map(({ comment }) => comments.goingOf(comment?.id)).find((going) => going?.why),
	);

	/** At the stage's right, wherever the screen is on it. */
	const across = $derived.by(() => {
		if (!bounds) return;
		const { width: widest, edge } = listPlace();
		const width = Math.min(widest, bounds.width - 2 * edge);
		return { left: bounds.x + bounds.width - edge - width, width };
	});

	let list: HTMLElement;
	$effect(() => {
		if (focuses) list.focus({ preventScroll: true });
	});
</script>

<section
	id="comments"
	aria-label="Comments"
	class={[
		'text-sm text-gray-1000 outline-hidden',
		bounds
			? 'pointer-events-auto absolute z-3 overflow-auto overscroll-contain rounded-md bg-background-100 p-1 shadow-lg ring-1 ring-gray-alpha-400 focus-visible:ring-focus focus-visible:ring-primary'
			: '-mx-2 -my-1',
	]}
	tabindex="-1"
	data-scrolls={bounds && ''}
	bind:this={list}
	style:width={across && `${across.width}px`}
	style:left={across && `${across.left}px`}
	style:top={bounds && `${bounds.y + 6}px`}
	style:max-height={bounds && `${bounds.height - 14}px`}
>
	{#if says}
		<h2
			class="flex min-h-8 items-center px-1.5 text-sm font-semibold sm:text-sm sm:tracking-normal"
		>
			{says}
		</h2>
	{/if}
	{#if kept?.why}
		<div class="flex min-h-8 items-center justify-between gap-2 px-1.5 text-xs text-gray-900">
			<p class="min-w-0 py-1 wrap-anywhere">{kept.why.says} {nextOf(kept.why)}</p>
			{#if isStuck(kept)}
				<Button label="Try again" theme="outline" off={comments.off} onclick={comments.tryAgain} />
			{/if}
		</div>
	{/if}
	<ol>
		{#each here as line (line.key)}
			<CommentLine {line} {comments} {onopen} />
		{/each}
	</ol>
	{#if past.length}
		<h3
			class={[
				'px-1.5 pt-2 pb-1 text-xs font-medium text-gray-900',
				{ 'mt-1 border-t border-gray-alpha-300': here.length },
			]}
		>
			Done and resolved
		</h3>
		<ol>
			{#each past as line (line.key)}
				<CommentLine {line} {comments} {onopen} />
			{/each}
		</ol>
	{/if}
</section>
