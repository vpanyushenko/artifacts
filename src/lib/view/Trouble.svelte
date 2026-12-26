<script lang="ts">
	import { Check, TriangleAlert, X } from '@lucide/svelte';
	import { cutShort } from '../core/step.ts';
	import type { Became, Rect, Trouble, Version } from '../core/types.ts';
	import Button from '../kit/Button.svelte';
	import { listPlace } from './CommentList.svelte';
	import type { Opened } from './opened.ts';
	import { goneBefore, notChanged, ready, still } from './ready.ts';

	type Props = {
		/** Why nothing came of what was sent, or not all of it, or its page wasn't checked to the end. */
		trouble?: Trouble;
		/** What became of each version it was to change, when it named any but the open one. */
		became?: Became;
		/** The stage around the screen, from the screen's top left. On a phone the screen is all of it. */
		bounds?: Rect;
		/** Where a phone's sheet starts, from the window's top, while one is open. */
		sheetTop?: number;
		/** The prototype's versions as they are now. */
		versions: Version[];
		onversion: (to: Opened) => void;
		onclose: () => void;
	};
	const { trouble, became, bounds, sheetTop, versions, onversion, onclose }: Props = $props();

	const widest = 448;
	const gap = 8;
	/**
	 * In the stage's middle, or as near to that as leaves the list of comments its place at the right.
	 * It's so with the list closed too, so neither moves as the other comes.
	 */
	const place = $derived.by(() => {
		if (!bounds) return;
		const list = listPlace();
		const end = bounds.width - list.edge - list.width - gap;
		const width = Math.min(widest, end - gap);
		return { left: bounds.x + Math.min((bounds.width - width) / 2, end - width), width };
	});
	let notice = $state<HTMLElement>();
	/** On a phone it ends over the sheet, and scrolls. That always leaves it a line, or a button. */
	const highest = $derived(
		sheetTop === undefined || !notice
			? undefined
			: Math.max(56, sheetTop - notice.getBoundingClientRect().top - gap),
	);

	const several = $derived(versions.length > 1);
	const isThere = (letter: string) => versions.some((one) => one.letter === letter);
	const left = $derived(became?.left ?? []);
	/** What went wrong, ahead of why. */
	const what = $derived.by(() => {
		const at = trouble?.at;
		if (!became) return at ? `${ready(at, undefined, several)}.` : 'Nothing came of that.';
		const isCut = at && `${at.version}’s check at every size was cut short.`;
		return [isCut, left.length && notChanged(left)].filter(Boolean).join(' ');
	});
	const next = $derived.by(() => {
		if (became) return left.length ? 'Comment there to ask again.' : '';
		return trouble?.at ? '' : 'Then send your comments again.';
	});
</script>

<!-- What came of a message, where there's no chat to say so. As the kit's notices look, and it stays
     until it's closed. The kit's banner stands in a page: in as little room as this, its × goes under
     the words. -->
<div
	role="status"
	class={[
		'pointer-events-auto absolute top-1.5 z-2 flex max-h-[calc(100%-0.75rem)] items-start gap-2.5 overflow-auto overscroll-contain rounded-lg bg-background-100 py-1.5 pr-1.5 pl-3 text-sm text-gray-1000 shadow-lg ring-1 ring-gray-alpha-400',
		{ 'inset-x-2 mx-auto max-w-md': !place },
	]}
	style:left={place && `${place.left}px`}
	style:width={place && `${place.width}px`}
	style:max-height={highest && `${highest}px`}
	bind:this={notice}
>
	<!-- In the middle of the first line, which is a finger's height when it's buttons. -->
	<span
		class={['grid h-7 shrink-0 place-items-center', { 'pointer-coarse:h-11': became?.made.length }]}
	>
		{#if trouble}
			<TriangleAlert class="size-4 text-amber-900" />
		{:else}
			<Check class="size-4 text-green-900" />
		{/if}
	</span>
	<div class="min-w-0 flex-1 wrap-anywhere">
		{#if became?.made.length}
			<div class="flex min-h-7 flex-wrap items-center gap-1.5">
				{#each became.made as one (one.version)}
					<Button
						label={ready(one, undefined, true)}
						theme="outline"
						off={isThere(one.version) ? undefined : `${one.version} was removed`}
						onclick={() => onversion({ version: one.version })}
					/>
				{/each}
			</div>
		{/if}
		{#each became?.same ?? [] as one (one.version)}
			<p class="py-1" dir="auto"><strong class="font-semibold">{still(one)}.</strong> {one.says}</p>
		{/each}
		{#if became?.removed.length}
			<p class="py-1">{goneBefore(became.removed)}</p>
		{/if}
		{#if trouble}
			<p class="py-1">
				<strong class="font-semibold">{what}</strong>
				{!became && trouble.at ? cutShort : ''}
				{trouble.says}
				{#if trouble.command}
					Run
					<code class="rounded-sm bg-gray-alpha-200 px-1 py-px select-all">{trouble.command}</code>
					in Terminal on the Mac.
				{/if}
				{next}
			</p>
		{/if}
	</div>
	<Button
		icon={X}
		ariaLabel="Close"
		tip="Close"
		class="sticky top-0 h-7 min-w-7 rounded-full"
		onclick={onclose}
	/>
</div>
