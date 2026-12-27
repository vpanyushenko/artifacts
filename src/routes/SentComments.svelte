<script lang="ts">
	import { ChatMessage, RowButton } from 'tglow-ui';
	import type { SentComment } from '#lib/core/types.ts';
	import { aboutOf, wordsOf } from '#lib/view/about.ts';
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

<ChatMessage side="end" isPending={unsent}>
	<section aria-label={title} class="-mx-1.5 leading-5">
		<h2 class="px-1.5 pb-1 text-sm leading-5 font-semibold sm:text-sm sm:tracking-normal">
			{title}
		</h2>
		<ol>
			{#each comments as comment, index (comment.id)}
				{const look = $derived(lookOf(comment) ?? 'sent')}
				<li>
					<RowButton
						theme="ghost"
						class="flex items-start gap-2 px-1.5 py-1 text-start"
						onclick={() => onshow(comment)}
					>
						<Bubble number={index + 1} {look} />
						<span class="min-w-0">
							<!-- The same as its number, for who can't see that. -->
							<span class="sr-only">
								Comment {index + 1}, {unsent ? 'not sent' : says[look]}:
							</span>
							<span
								class={[
									'block wrap-anywhere whitespace-pre-wrap',
									{ 'text-gray-900': comment.answer },
								]}
								dir="auto"
								>{wordsOf(comment)}</span
							>
							{#if comment.answer}
								<span class="block wrap-anywhere whitespace-pre-wrap" dir="auto"
									>{comment.answer.says}</span
								>
							{:else}
								<small class="block text-xs wrap-anywhere"
									>{comment.was !== undefined
										? 'Changed · '
										: comment.again
											? 'Again · '
											: ''}{aboutOf(comment)}</small
								>
							{/if}
						</span>
					</RowButton>
				</li>
			{/each}
		</ol>
	</section>
</ChatMessage>
