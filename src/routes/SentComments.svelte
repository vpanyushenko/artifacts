<script lang="ts">
	import type { SentComment } from '#lib/core/types.ts';
	import { aboutOf } from '#lib/view/about.ts';
	import Bubble from '#lib/view/Bubble.svelte';
	import { lookOf, says } from '#lib/view/look.ts';

	type Props = {
		comments: SentComment[];
		/** What they are, as `3 comments on version 1`. */
		title: string;
		/** Whether they're still to go to the agent. */
		unsent: boolean;
		onshow: (comment: SentComment) => void;
	};
	const { comments, title, unsent, onshow }: Props = $props();
</script>

<section aria-label={title} class={{ unsent }}>
	<h2>{title}</h2>
	<ol>
		{#each comments as comment, index (comment.id)}
			{const look = $derived(lookOf(comment) ?? 'sent')}
			<li>
				<button type="button" title="Show where it was" onclick={() => onshow(comment)}>
					<Bubble number={index + 1} {look} />
					<span>
						<span class="said">Comment {index + 1}, {unsent ? 'not sent' : says[look]}:</span>
						<span class={['words', { answered: comment.answer }]} dir="auto">{comment.words}</span>
						{#if comment.answer}
							<span dir="auto">{comment.answer.says}</span>
						{:else}
							<small
								>{comment.was ? 'Changed · ' : comment.again ? 'Again · ' : ''}{aboutOf(
									comment,
								)}</small
							>
						{/if}
					</span>
				</button>
			</li>
		{/each}
	</ol>
</section>

<style>
	section {
		justify-self: end;
		width: 92%;
		padding: 6px 4px;
		border-radius: 12px;
		background: var(--surface);
	}

	/* As the words of a message that hasn't gone. */
	.unsent {
		background: none;
		box-shadow: inset 0 0 0 1px var(--line-strong);
		color: var(--muted);
	}

	h2 {
		margin: 2px 8px;
		font-size: inherit;
		font-weight: 600;
	}

	ol {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	button {
		position: relative;
		display: flex;
		align-items: start;
		gap: 8px;
		width: 100%;
		padding: 5px 8px;
		border: 0;
		border-radius: 8px;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}

	button:hover {
		background: color-mix(in srgb, currentColor 7%, transparent);
	}

	button:focus-visible {
		outline-offset: -2px;
	}

	button > span {
		min-width: 0;
	}

	/* The same as its number, for who can't see that. */
	.said {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}

	button > span > span:not(.said) {
		display: block;
		overflow-wrap: anywhere;
		white-space: pre-wrap;
	}

	.answered,
	small {
		color: var(--muted);
	}

	small {
		display: block;
		font-size: 0.78125rem;
		overflow-wrap: anywhere;
	}

	@media (pointer: coarse) {
		button {
			min-height: 44px;
		}
	}
</style>
