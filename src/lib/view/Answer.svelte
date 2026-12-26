<script lang="ts">
	import type { Comment } from '../core/types.ts';

	type Props = {
		comment: Comment;
		/** Why neither can be done now. */
		off?: string;
		/** Nothing when it's closed already. */
		onclose?: () => void;
		onreopen: () => void;
	};
	const { comment, off, onclose, onreopen }: Props = $props();
</script>

{#if comment.answer}
	<p dir="auto">{comment.answer.says}</p>
{/if}
<div>
	{#if onclose}
		<button type="button" disabled={Boolean(off)} title={off} onclick={onclose}>Close</button>
	{/if}
	<button
		type="button"
		disabled={Boolean(off)}
		title={off ?? 'Send it again, with more to say if you like'}
		onclick={onreopen}
	>
		Reopen
	</button>
</div>

<style>
	p {
		margin: 0;
		overflow-wrap: anywhere;
	}

	div {
		display: flex;
		gap: 2px;
		margin: 1px 0 0 -6px;
	}

	button {
		padding: 3px 6px;
		border: 0;
		border-radius: 6px;
		background: none;
		color: var(--muted);
		font: inherit;
		font-size: 0.78125rem;
		font-weight: 500;
		cursor: pointer;
	}

	button:hover {
		background: color-mix(in srgb, currentColor 12%, transparent);
		color: var(--text);
	}

	button:disabled {
		background: none;
		color: var(--muted);
		opacity: 0.6;
		cursor: default;
	}

	button:focus-visible {
		outline-offset: -2px;
	}

	@media (pointer: coarse) {
		button {
			min-width: 60px;
			text-align: start;
			min-height: 44px;
		}
	}
</style>
