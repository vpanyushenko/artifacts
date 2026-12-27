<script lang="ts">
	import { Info, TriangleAlert } from '@lucide/svelte';
	import { cutShort } from '../core/step.ts';
	import type { Rect, Trouble, Unchanged } from '../core/types.ts';
	import Over from './Over.svelte';
	import { goneBefore, notChanged, ready, still } from './ready.ts';

	type Props = {
		/** Why nothing came of what was sent, or not all of it, or its page wasn't checked to the end. */
		trouble?: Trouble;
		/** The versions it was to change and didn't. */
		unchanged?: Unchanged;
		/** What went wrong, ahead of why, when that isn't that nothing came of a message. */
		title?: string;
		/** What becomes of its comments, when nothing came of them. */
		then?: string;
		/** Where it is: see Over.svelte. */
		bounds?: Rect;
		sheetTop?: number;
		onend?: (end?: number) => void;
		/** Whether there are several versions to tell apart. */
		several: boolean;
		onclose: () => void;
	};
	const { trouble, unchanged, title, then, bounds, sheetTop, onend, several, onclose }: Props =
		$props();

	const left = $derived(unchanged?.left ?? []);
	/** What went wrong, ahead of why. */
	const what = $derived.by(() => {
		const at = trouble?.at;
		if (!unchanged)
			return at ? `${ready(at, undefined, several)}.` : (title ?? 'Nothing came of that.');
		const isCut = at && `${at.version}’s check at every size was cut short.`;
		return [isCut, left.length && notChanged(left)].filter(Boolean).join(' ');
	});
	const next = $derived.by(() => {
		if (unchanged) return left.length ? 'Comment there to ask again.' : '';
		return trouble?.at ? '' : then;
	});
</script>

<!-- What didn't come of a message, where there's no chat to say so. -->
<Over {bounds} {sheetTop} {onend} {onclose}>
	{#snippet icon()}
		{#if trouble}
			<TriangleAlert class="size-4 text-amber-900" />
		{:else}
			<Info class="size-4 text-gray-900" />
		{/if}
	{/snippet}
	{#each unchanged?.same ?? [] as one (one.version)}
		<p class="py-1" dir="auto"><strong class="font-semibold">{still(one)}.</strong> {one.says}</p>
	{/each}
	{#if unchanged?.removed.length}
		<p class="py-1">{goneBefore(unchanged.removed)}</p>
	{/if}
	{#if trouble}
		<p class="py-1">
			<strong class="font-semibold">{what}</strong>
			{!unchanged && trouble.at ? cutShort : ''}
			{trouble.says}
			{#if trouble.command}
				Run
				<code class="rounded-sm bg-gray-alpha-200 px-1 py-px select-all">{trouble.command}</code>
				in Terminal on the Mac.
			{/if}
			{next}
		</p>
	{/if}
</Over>
