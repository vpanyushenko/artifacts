<script lang="ts">
	import { ChatMessage } from 'tglow-ui';
	import CommentLine from '#lib/view/CommentLine.svelte';
	import type { Comments } from '#lib/view/comments.svelte.ts';
	import type { How, Line } from '#lib/view/lines.ts';

	/** Comments on one version, in one bubble on the person's side. */
	type Props = {
		lines: Line[];
		comments: Comments;
		/** What they are, as `3 comments on B v2`. */
		title: string;
		/** Which version they're on, where there are several. */
		on?: string;
		/** Whether they're still to go to the agent. */
		waits?: boolean;
		onopen: (line: Line, how: How) => void;
	};
	const { lines, comments, title, on, waits = false, onopen }: Props = $props();
</script>

<ChatMessage
	side="end"
	class={[
		'[&_[data-chat-bubble]]:w-[92%] [&_[data-chat-bubble]]:max-w-none',
		// Said, and not sent yet: its outline alone.
		waits &&
			'[&_[data-chat-bubble]]:bg-transparent [&_[data-chat-bubble]]:ring-1 [&_[data-chat-bubble]]:ring-gray-400 [&_[data-chat-bubble]]:ring-inset',
	]
		.filter(Boolean)
		.join(' ')}
>
	<section aria-label={title} class="-mx-1.5 -my-0.5 leading-5">
		{#if on}
			<p class="px-1.5 pb-0.5 text-xs text-gray-900" aria-hidden="true">On {on}</p>
		{/if}
		<ol class="flex flex-col gap-0.5">
			{#each lines as line (line.key)}
				<CommentLine {line} {comments} heading={on} {onopen} />
			{/each}
		</ol>
	</section>
</ChatMessage>
