<script lang="ts">
	import type { Comment } from '../core/types.ts';
	import Button from '../kit/Button.svelte';

	type Props = {
		comment: Comment;
		/** Why neither can be done now. */
		off?: string;
		/** Nothing when it's closed already. */
		onclose?: () => void;
		onreopen: () => void;
	};
	const { comment, off, onclose, onreopen }: Props = $props();

	/** As wide as its word: the kit has a button in a popover as wide as that. */
	const quiet = 'w-auto px-1.5 font-medium text-gray-900 hover:text-gray-1000';
</script>

{#if comment.answer}
	<p class="wrap-anywhere" dir="auto">{comment.answer.says}</p>
{/if}
<div class="mt-0.5 -ml-1.5 flex gap-0.5">
	{#if onclose}
		<Button label="Close" {off} class={quiet} onclick={onclose} />
	{/if}
	<Button
		label="Reopen"
		tip="It goes again, with more to say if you like"
		{off}
		class={quiet}
		onclick={onreopen}
	/>
</div>
