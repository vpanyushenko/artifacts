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

	// It opens at what was said last and follows what's said next, as it's laid out from its end. Whoever
	// reads further up stays there: what comes in under that is scrolled past.
	let talk: HTMLElement | undefined;
	const around = () => talk?.closest('[data-scrolls]');
	$effect(() => {
		void short;
		around()?.scrollTo({ top: 1e6 });
	});
	let were: { one: Element; height: number }[] = [];
	$effect.pre(() => {
		void [all.length, last?.answer];
		were = [talk, around()].flatMap((one) => (one ? [{ one, height: one.scrollHeight }] : []));
	});
	$effect(() => {
		void [all.length, last?.answer];
		if (!were.some(({ one }) => one.scrollTop < -8)) return;
		for (const { one, height } of were) one.scrollTop -= one.scrollHeight - height;
	});
</script>

<!-- All that was said on a comment, in its order: the person's words, and the agent's answer to them. -->
<div class={['talk', { short }]} bind:this={talk}>
	<div>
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
</div>

<style>
	.talk {
		display: flex;
		flex-direction: column-reverse;
		max-height: 18rem;
		overflow: hidden auto;
		overflow-anchor: none;
	}

	.talk > div {
		flex: none;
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
