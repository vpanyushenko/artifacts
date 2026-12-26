<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { About, Comment, Rect, Unsent } from '../core/types.ts';
	import type { Place } from '../frame/messages.ts';
	import Answer from './Answer.svelte';
	import { whereOf } from './about.ts';
	import Bubble from './Bubble.svelte';
	import CommentMenu from './CommentMenu.svelte';
	import { lookOf } from './look.ts';

	type Props = {
		comments: Comment[];
		places: Record<string, Place>;
		/** The version that shows. */
		version: number;
		bounds: Rect;
		/** The one being edited, and what edits it. */
		editing?: string;
		editor: Snippet;
		/** Where one was just deleted or closed, and what brings it back. */
		deleted?: number;
		undo: Snippet;
		trouble?: string;
		/** New ones still being written, which come last, and what goes on with one. */
		unsent: (Unsent & { about: About })[];
		ongoon: (one: Unsent) => void;
		/** Why none can be deleted now, and why nothing else can be done either. */
		off?: string;
		later?: string;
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
		version,
		bounds,
		editing,
		editor,
		deleted,
		undo,
		trouble,
		unsent,
		ongoon,
		off,
		later,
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

	let list: HTMLElement;
	$effect(() => {
		if (focuses) list.focus({ preventScroll: true });
	});
</script>

{#snippet undoing()}
	<li class="undo">{@render undo()}</li>
{/snippet}

<section
	id="comments"
	aria-label="Comments"
	tabindex="-1"
	bind:this={list}
	style:right="{bounds.x + 8}px"
	style:top="{bounds.y + 6}px"
	style:max-width="{bounds.width - 16}px"
	style:max-height="{bounds.height - 14}px"
>
	{#if says}
		<header>
			<h2>{says}</h2>
			{#if done.length > 1}
				<button type="button" disabled={Boolean(later)} title={later} onclick={() => onclose(done)}>
					Close {done.length} done
				</button>
			{/if}
		</header>
	{/if}
	<ol>
		{#each comments as comment, index (comment.id)}
			{const place = $derived(places[comment.id])}
			{const look = $derived(lookOf(comment))}
			{#if index === deleted}
				{@render undoing()}
			{/if}
			<li>
				<Bubble number={index + 1} {look} gone={place === 'gone'} />
				{#if comment.id === editing}
					<div class="editor">{@render editor()}</div>
				{:else}
					<div class="one">
						<button
							type="button"
							class={['show', { tight: comment.answer }]}
							disabled={place === 'gone'}
							title={place === 'gone' ? undefined : 'Show it on the prototype'}
							onclick={() => onshow(comment)}
						>
							<span class={['words', { answered: comment.answer }]} dir="auto"
								>{comment.words}</span
							>
							{#if !comment.answer}
								<small>{look ? 'Sent · ' : ''}{whereOf(comment, place, version)}</small>
							{/if}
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
			<li>
				<Bubble />
				<button type="button" class="show" title="Go on writing" onclick={() => ongoon(one)}>
					<span class="words" dir="auto">{one.words}</span>
					<small>Not added yet · {whereOf(one.about, places[one.id], version)}</small>
				</button>
			</li>
		{/each}
	</ol>
	{#if trouble}
		<p role="alert">{trouble}</p>
	{/if}
</section>

<style>
	section {
		position: absolute;
		z-index: 3;
		pointer-events: auto;
		width: 300px;
		padding: 4px;
		overflow: auto;
		border: 1px solid var(--line-strong);
		border-radius: 12px;
		background: var(--background);
		box-shadow: 0 8px 28px rgb(0 0 0 / 20%);
		color: var(--text);
		font-size: 0.875rem;
		line-height: 1.45;
		overscroll-behavior: contain;
	}

	section:focus-visible {
		border-radius: 12px;
		outline-offset: 0;
	}

	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		min-height: 32px;
		padding: 0 4px 0 8px;
	}

	h2 {
		margin: 0;
		font-size: 0.875rem;
		font-weight: 600;
	}

	header button {
		padding: 4px 8px;
		border: 0;
		border-radius: 6px;
		background: none;
		color: var(--focus);
		font: inherit;
		font-size: 0.8125rem;
		font-weight: 600;
		cursor: pointer;
	}

	header button:hover {
		background: var(--surface);
	}

	header button:disabled {
		background: none;
		color: var(--muted);
		cursor: default;
	}

	header button:focus-visible {
		outline-offset: -2px;
	}

	ol {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
		align-items: start;
		gap: 8px;
		padding: 6px 4px 6px 8px;
		border-radius: 8px;
	}

	li:has(.show:hover:enabled) {
		background: var(--surface);
	}

	.one {
		flex: 1;
		min-width: 0;
	}

	.show {
		flex: 1;
		width: 100%;
		min-width: 0;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}

	.show:disabled {
		cursor: default;
	}

	.words {
		display: -webkit-box;
		overflow: hidden;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 4;
		line-clamp: 4;
		overflow-wrap: anywhere;
		white-space: pre-wrap;
	}

	/* What the agent said of it comes first now. */
	.answered {
		color: var(--muted);
	}

	small {
		display: block;
		color: var(--muted);
		font-size: 0.78125rem;
		overflow-wrap: anywhere;
	}

	.editor {
		flex: 1;
		min-width: 0;
		margin: -3px 0;
		padding: 2px 2px 2px 8px;
		border: 1px solid var(--mark);
		border-radius: 10px;
		background: var(--background);
	}

	.undo {
		display: block;
		padding: 9px 12px;
	}

	p {
		margin: 4px 8px 6px;
		color: var(--bad);
		font-size: 0.78125rem;
	}

	@media (pointer: coarse) {
		section {
			width: 340px;
		}

		/* Its one line of words stays beside its number, however tall it is to a finger. */
		.tight,
		li:has(.tight) > :global(button) {
			margin-block: -11px;
		}

		.show,
		header button {
			min-height: 44px;
		}
	}
</style>
