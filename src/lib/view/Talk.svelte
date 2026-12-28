<script lang="ts">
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

	let talk: HTMLElement;
	const toEnd = () => talk.scrollTo({ top: talk.scrollHeight });
	/** Whether the end shows, in it and in what scrolls around it. */
	function isAtEnd() {
		const around = talk.closest('[data-scrolls]')?.getBoundingClientRect().bottom ?? Infinity;
		return (
			talk.scrollHeight - talk.scrollTop - talk.clientHeight < 8 &&
			talk.getBoundingClientRect().bottom < around + 8
		);
	}
	$effect(() => {
		void [id, short];
		toEnd();
	});
	// What's said next is followed from the end. Someone reading further up stays where they are.
	let follows = false;
	$effect.pre(() => {
		void [all.length, last?.answer];
		follows = Boolean(talk) && isAtEnd();
	});
	$effect(() => {
		void [all.length, last?.answer];
		if (follows) toEnd();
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
