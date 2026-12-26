<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { About, Comment, Rect, Unsent } from '../core/types.ts';
	import type { Place } from '../frame/messages.ts';
	import { whereOf } from './about.ts';
	import CommentMenu from './CommentMenu.svelte';
	import Icon from './Icon.svelte';

	type Props = {
		comments: Comment[];
		places: Record<string, Place>;
		/** The version that shows. */
		version: number;
		bounds: Rect;
		/** The one being edited, and what edits it. */
		editing?: string;
		editor: Snippet;
		/** Where one was just deleted, and what brings it back. */
		deleted?: number;
		undo: Snippet;
		trouble?: string;
		/** New ones still being written, which come last, and what goes on with one. */
		unsent: (Unsent & { about: About })[];
		ongoon: (one: Unsent) => void;
		/** Why none can be deleted now. */
		off?: string;
		onshow: (comment: Comment) => void;
		onedit: (comment: Comment) => void;
		ondelete: (comment: Comment) => void;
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
		onshow,
		onedit,
		ondelete,
	}: Props = $props();

	let list: HTMLElement;
	$effect(() => list.focus({ preventScroll: true }));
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
	<ol>
		{#each comments as comment, index (comment.id)}
			{const place = $derived(places[comment.id])}
			{#if index === deleted}
				{@render undoing()}
			{/if}
			<li>
				<span class={['number', { gone: place === 'gone' }]} aria-hidden="true">{index + 1}</span>
				{#if comment.id === editing}
					<div class="editor">{@render editor()}</div>
				{:else}
					<button
						type="button"
						class="show"
						disabled={place === 'gone'}
						title={place === 'gone' ? undefined : 'Show it on the prototype'}
						onclick={() => onshow(comment)}
					>
						<span class="words" dir="auto">{comment.words}</span>
						<small>{whereOf(comment, place, version)}</small>
					</button>
					<CommentMenu {off} onedit={() => onedit(comment)} ondelete={() => ondelete(comment)} />
				{/if}
			</li>
		{/each}
		{#if deleted !== undefined && deleted >= comments.length}
			{@render undoing()}
		{/if}
		{#each unsent as one (one.id)}
			<li>
				<span class="number unsent" aria-hidden="true"><Icon name="draw" /></span>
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

	.number {
		flex: none;
		width: 20px;
		height: 20px;
		margin-top: 1px;
		border-radius: 50%;
		background: var(--mark);
		color: #fff;
		font-size: 0.6875rem;
		font-weight: 600;
		line-height: 20px;
		text-align: center;
	}

	.gone {
		background: none;
		box-shadow: inset 0 0 0 1.5px var(--muted);
		color: var(--muted);
	}

	.unsent {
		display: grid;
		place-items: center;
		background: none;
		box-shadow: inset 0 0 0 1.5px var(--focus);
		color: var(--focus);
	}

	.unsent > :global(svg) {
		width: 11px;
		height: 11px;
	}

	.show {
		flex: 1;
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

		.show {
			min-height: 44px;
		}
	}
</style>
