<script lang="ts" module>
	import { touched } from '../narrow.ts';

	/** How wide it is at the stage's right, in pixels, and how far from its edge. */
	export const listPlace = () => ({ width: touched.current ? 340 : 300, edge: 8 });
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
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
	<span
		class={['line-clamp-4 wrap-anywhere whitespace-pre-wrap', { 'text-gray-900': answered }]}
		dir="auto"
		>{words}</span
	>
	{#if where}
		<small class="block text-xs wrap-anywhere">{where}</small>
	{/if}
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
			{#if index === deleted}
				{@render undoing()}
			{/if}
			<li class="row">
				<Bubble
					number={index + 1}
					{look}
					gone={isGone}
					going={going?.ids.includes(comment.id) ? going : undefined}
				/>
				{#if comment.id === editing}
					<div
						class="-my-1 min-w-0 flex-1 rounded-md py-0.5 pr-0.5 pl-2 ring-1 ring-primary ring-inset"
					>
						{@render editor()}
					</div>
				{:else}
					<div class="min-w-0 flex-1">
						<!-- Its own words say why it can't be shown. -->
						<button
							type="button"
							class={[
								'show focus-visible:outline-focus focus-visible:outline-primary focus-visible:outline-offset-2 focus-visible:outline-solid',
								{ tight: comment.answer },
							]}
							aria-disabled={isGone ? 'true' : undefined}
							onclick={() => !isGone && onshow(comment)}
						>
							{@render said(
								wordsOf(comment),
								comment.answer
									? undefined
									: `${isNew(comment) ? shortOf(comment.id, going) : 'Sent'} · ${whereOf(comment, place, step)}`,
								Boolean(comment.answer),
							)}
						</button>
						{#if comment.answer || (look && !working)}
							<Answer
								{comment}
								off={later}
								onclose={() => onclose([comment])}
								onreopen={() => onreopen(comment)}
							/>
						{/if}
					</div>
					<CommentMenu {off} onedit={() => onedit(comment)} ondelete={() => ondelete(comment)} />
				{/if}
			</li>
		{/each}
		{#if deleted !== undefined && deleted >= comments.length}
			{@render undoing()}
		{/if}
		{#each unsent as one (one.id)}
			<li class="row">
				<Bubble />
				<button
					type="button"
					class="show focus-visible:outline-focus focus-visible:outline-primary focus-visible:outline-offset-2 focus-visible:outline-solid"
					onclick={() => ongoon(one)}
				>
					{@render said(
						wordsOf(one),
						`Not added yet · ${whereOf(one.about, places[one.id], step)}`,
					)}
				</button>
				<CommentMenu onedit={() => ongoon(one)} ondelete={() => onremove(one)} />
			</li>
		{/each}
	</ol>
	{#if trouble}
		<p class="mx-2 mt-1 mb-1.5 text-xs text-red-900" role="alert">{trouble}</p>
	{/if}
</section>

<style>
	.row {
		display: flex;
		align-items: start;
		gap: 0.5rem;
		padding: 0.375rem 0.25rem 0.375rem 0.5rem;
		border-radius: var(--radius-md);
		transition: background-color var(--motion-duration-quick) var(--motion-ease-out);
	}

	.row:has(.show:hover:not([aria-disabled])) {
		background: var(--hover);
	}

	/* The kit's button holds one line. This one holds a comment. */
	.show {
		width: 100%;
		min-width: 0;
		border-radius: var(--radius-sm);
		text-align: start;
	}

	.show[aria-disabled] {
		cursor: default;
	}

	/* The first line stands in the middle of what a finger can hit, its number and its menu beside it. */
	@media (pointer: coarse) {
		.row {
			padding-block: 0;
		}

		.row > :global(span:first-child) {
			margin-top: 0.75rem;
		}

		.show {
			min-height: 2.75rem;
			padding-block: 0.75rem;
		}

		.tight {
			margin-bottom: -0.625rem;
		}
	}
</style>
