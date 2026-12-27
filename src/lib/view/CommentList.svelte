<script lang="ts" module>
	import { touched } from '../narrow.ts';

	/** How wide it is at the stage's right, in pixels, and how far from its edge. */
	export const listPlace = () => ({ width: touched.current ? 340 : 300, edge: 8 });
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { RowButton } from 'tglow-ui';
	import { isNew } from '../core/comment.ts';
	import type { About, Comment, Rect, Unsent } from '../core/types.ts';
	import type { Place } from '../frame/messages.ts';
	import Button from '../kit/Button.svelte';
	import Answer from './Answer.svelte';
	import { whereOf, wordsOf } from './about.ts';
	import Bubble from './Bubble.svelte';
	import CommentMenu from './CommentMenu.svelte';
	import { lookOf } from './look.ts';
	import { nextOf, shortOf, type Waiting } from './waits.ts';

	type Props = {
		comments: Comment[];
		places: Record<string, Place>;
		/** The number of the step that shows. */
		step: number;
		/** What it's placed in. In a sheet it has none, as that holds it. */
		bounds?: Rect;
		/** The one being edited, and what edits it. */
		editing?: string;
		editor: Snippet;
		/** Where one was just deleted or closed, and what brings it back. */
		deleted?: number;
		undo: Snippet;
		trouble?: string;
		/** New ones still being written, which come last, and what goes on with one, or takes it away. */
		unsent: (Unsent & { about: About })[];
		ongoon: (one: Unsent) => void;
		onremove: (one: Unsent) => void;
		/** Why none can be deleted now, and why nothing else can be done either. */
		off?: string;
		later?: string;
		/** How those stand that aren't sent yet, and what tries them again when they'd stay otherwise. */
		going?: Waiting;
		ontryagain?: () => void;
		/** Whether an agent is at work, so one that's sent can still get its answer. */
		working: boolean;
		/** Whether it takes the keyboard as it opens. */
		focuses: boolean;
		onshow: (comment: Comment) => void;
		onedit: (comment: Comment) => void;
		ondelete: (comment: Comment) => void;
		onclose: (comments: Comment[]) => void;
		onreopen: (comment: Comment) => void;
	};
	const {
		comments,
		places,
		step,
		bounds,
		editing,
		editor,
		deleted,
		undo,
		trouble,
		unsent,
		ongoon,
		onremove,
		off,
		later,
		going,
		ontryagain,
		working,
		focuses,
		onshow,
		onedit,
		ondelete,
		onclose,
		onreopen,
	}: Props = $props();

	const done = $derived(comments.filter((one) => one.answer?.done));
	const undone = $derived(comments.filter((one) => one.answer && !one.answer.done).length);
	const says = $derived(
		done.length
			? `${done.length} done${undone ? `, ${undone} not` : ''}`
			: undone
				? `${undone} not done`
				: '',
	);

	/** At the stage's right, wherever the screen is on it. */
	const across = $derived.by(() => {
		if (!bounds) return;
		const { width: widest, edge } = listPlace();
		const width = Math.min(widest, bounds.width - 2 * edge);
		return { left: bounds.x + bounds.width - edge - width, width };
	});

	/** A row is one button, whole, with its menu over its end, beside its first line. */
	const row = 'flex items-start gap-2 py-1.5 pr-9 pl-2 text-start';
	const menu = 'absolute top-1 right-1 pointer-coarse:top-2.5';

	let list: HTMLElement;
	$effect(() => {
		if (focuses) list.focus({ preventScroll: true });
	});
</script>

{#snippet undoing()}
	<li class="px-3 py-2">{@render undo()}</li>
{/snippet}

<!-- What a row says, and where that is. -->
{#snippet said(words: string, where: string | undefined, answered = false)}
	<span class="min-w-0 flex-1">
		<span
			class={['line-clamp-4 wrap-anywhere whitespace-pre-wrap', { 'text-gray-900': answered }]}
			dir="auto"
			>{words}</span
		>
		{#if where}
			<small class="block text-xs wrap-anywhere">{where}</small>
		{/if}
	</span>
{/snippet}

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
		<header class="flex min-h-8 items-center justify-between gap-2 pr-1 pl-2">
			<h2 class="text-sm font-semibold sm:text-sm sm:tracking-normal">{says}</h2>
			{#if done.length > 1}
				<Button
					label="Close {done.length} done"
					theme="outline"
					off={later}
					onclick={() => onclose(done)}
				/>
			{/if}
		</header>
	{/if}
	{#if going?.why}
		<div class="flex min-h-8 items-center justify-between gap-2 pr-1 pl-2 text-xs text-gray-900">
			<p class="min-w-0 py-1 wrap-anywhere">{going.why.says} {nextOf(going.why)}</p>
			{#if ontryagain}
				<Button label="Try again" theme="outline" off={later} onclick={ontryagain} />
			{/if}
		</div>
	{/if}
	<ol>
		{#each comments as comment, index (comment.id)}
			{const place = $derived(places[comment.id])}
			{const look = $derived(lookOf(comment))}
			{const isGone = $derived(place === 'gone')}
			{const answers = $derived(Boolean(comment.answer || (look && !working)))}
			{#if index === deleted}
				{@render undoing()}
			{/if}
			{#snippet bubble()}
				<Bubble
					number={index + 1}
					{look}
					gone={isGone}
					going={going?.ids.includes(comment.id) ? going : undefined}
				/>
			{/snippet}
			{#if comment.id === editing}
				<li class="flex items-start gap-2 py-1.5 pr-1 pl-2 pointer-coarse:py-3">
					<!-- Beside the first line of what edits it, by touch as well. -->
					<span class="pointer-coarse:mt-2.5">{@render bubble()}</span>
					<div
						class="-my-1 min-w-0 flex-1 rounded-md py-0.5 pr-0.5 pl-2 ring-1 ring-primary ring-inset"
					>
						{@render editor()}
					</div>
				</li>
			{:else}
				<li class="relative">
					<!-- One whose part is gone can't be shown, as its own words say, and still reads as the rest do. -->
					<RowButton
						theme="ghost"
						class={[
							row,
							answers && 'pb-1',
							isGone && 'cursor-default opacity-100 hover:bg-transparent',
						]
							.filter(Boolean)
							.join(' ')}
						isDisabled={isGone}
						onclick={() => onshow(comment)}
					>
						{@render bubble()}
						{@render said(
							wordsOf(comment),
							comment.answer
								? undefined
								: `${isNew(comment) ? shortOf(comment.id, going) : 'Sent'} · ${whereOf(comment, place, step)}`,
							Boolean(comment.answer),
						)}
					</RowButton>
					{#if answers}
						<div class="pr-9 pb-1.5 pl-9 pointer-coarse:-mt-2 pointer-coarse:pb-2.5">
							<Answer
								{comment}
								off={later}
								onclose={() => onclose([comment])}
								onreopen={() => onreopen(comment)}
							/>
						</div>
					{/if}
					<div class={menu}>
						<CommentMenu {off} onedit={() => onedit(comment)} ondelete={() => ondelete(comment)} />
					</div>
				</li>
			{/if}
		{/each}
		{#each unsent as one, index (one.id)}
			{#if comments.length + index === deleted}
				{@render undoing()}
			{/if}
			<li class="relative">
				<RowButton theme="ghost" class={row} onclick={() => ongoon(one)}>
					<Bubble />
					{@render said(
						wordsOf(one),
						`Not added yet · ${whereOf(one.about, places[one.id], step)}`,
					)}
				</RowButton>
				<div class={menu}>
					<CommentMenu onedit={() => ongoon(one)} ondelete={() => onremove(one)} />
				</div>
			</li>
		{/each}
		{#if deleted !== undefined && deleted >= comments.length + unsent.length}
			{@render undoing()}
		{/if}
	</ol>
	{#if trouble}
		<p class="mx-2 mt-1 mb-1.5 text-xs text-red-900" role="alert">{trouble}</p>
	{/if}
</section>
