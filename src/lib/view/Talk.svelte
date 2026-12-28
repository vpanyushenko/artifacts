<script lang="ts">
	import { tick } from 'svelte';
	import { TitleTooltip } from 'tglow-ui';
	import { saidOn } from '../core/comment.ts';
	import type { Comment } from '../core/types.ts';
	import { wordsOf } from './about.ts';

	type Props = {
		comment: Comment;
		/** Whether there's a field under it, which takes some of its room. */
		short?: boolean;
		/** Changes what was said last. */
		onedit?: () => void;
	};
	const { comment, short = false, onedit }: Props = $props();

	const all = $derived(saidOn(comment));
	const last = $derived(all.at(-1));
	const id = $derived(comment.id);

	let talk: HTMLElement | undefined;
	const around = () => talk?.closest('[data-scrolls]');
	const toEndOf = (one: Element) => one.scrollHeight - one.clientHeight - one.scrollTop;
	/** Shows what was said last, and what scrolls around it this far from its own end. */
	function toLast(under = 0) {
		talk?.scrollTo({ top: talk.scrollHeight });
		const box = around();
		box?.scrollTo({ top: box.scrollHeight - box.clientHeight - under });
	}
	// Once what it's in has its size, and before it's seen.
	$effect(() => {
		void [id, short];
		tick().then(() => toLast());
	});

	/** How far that is from its end, while the last of it shows. None, while someone reads further up. */
	let under: number | undefined;
	$effect.pre(() => {
		void [all.length, last?.answer];
		under = undefined;
		if (!talk || toEndOf(talk) > 8) return;
		const box = around();
		const isIn =
			!box || talk.getBoundingClientRect().bottom < box.getBoundingClientRect().bottom + 8;
		if (isIn) under = box ? toEndOf(box) : 0;
	});
	// What's said next is followed from there, and what's under it stays in its place.
	$effect(() => {
		void [all.length, last?.answer];
		if (under !== undefined) toLast(under);
	});
</script>

<!-- All that was said on a comment, in its order: the person's words, and the agent's answer to them. -->
<div class={['talk', { short }]} bind:this={talk}>
	{#each all as said (said.id)}
		{#if onedit && said === last}
			<TitleTooltip text="Edit">
				{#snippet children(tooltip)}
					<button
						type="button"
						class="words tg-touch-text text-sm focus-visible:outline-focus focus-visible:outline-primary focus-visible:outline-offset-[-2px] focus-visible:outline-solid"
						dir="auto"
						onclick={onedit}
						{@attach tooltip}
					>
						{wordsOf(said)}
					</button>
				{/snippet}
			</TitleTooltip>
		{:else}
			<p class="words tg-touch-text text-sm" dir="auto">{wordsOf(said)}</p>
		{/if}
		{#if said.answer}
			<p class={['answer', { done: said.answer.done }]} dir="auto">{said.answer.says}</p>
		{/if}
	{/each}
</div>

<style>
	.talk {
		max-height: 18rem;
		overflow: auto;
		overscroll-behavior: contain;
	}

	.short {
		max-height: 9rem;
	}

	/* The kit's button holds one line. This one holds a comment. */
	.words {
		display: block;
		width: 100%;
		padding-block: 0.125rem;
		border-radius: var(--radius-sm);
		overflow-wrap: anywhere;
		text-align: start;
		white-space: pre-wrap;
	}

	button.words {
		cursor: text;
		-webkit-user-select: text;
		user-select: text;
	}

	.answer {
		margin-block: 0.25rem 0.375rem;
		padding-left: 0.5rem;
		border-left: 2px solid var(--color-mark-undone);
		overflow-wrap: anywhere;
		white-space: pre-wrap;
	}

	.done {
		border-color: var(--color-mark-done);
	}

	@media (pointer: coarse) {
		button.words {
			padding-block: 0.75rem;
		}
	}
</style>
