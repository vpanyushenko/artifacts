<script lang="ts">
	import type { Comments } from './comments.svelte.ts';

	type Props = {
		comments: Comments;
		/** The older version that's open, whose comments alone show, and which the change starts from. */
		older?: number;
		/** Who gets them. Whoever was last asked, when it isn't picked here. */
		agent?: string;
		/** Who's at work on the prototype. */
		by?: string;
		/** Called with what there is to say of it. */
		onsaid: (says: string) => void;
	};
	const { comments, older, agent, by, onsaid }: Props = $props();

	const ready = $derived(comments.ready(older));
	const unfinished = $derived(comments.unfinished(older));
	const left = $derived(unfinished === 1 ? '1 is' : `${unfinished} are`);
	let sending = $state(false);

	async function send() {
		if (sending) return;
		sending = true;
		const isLeft = unfinished > 0 ? ` ${left} still unfinished.` : '';
		const count = await comments.send(ready, { agent, from: older });
		sending = false;
		if (count === undefined) onsaid('Not sent. Check that artifacts is open, then try again.');
		else if (isLeft) onsaid(`Sent.${isLeft}`);
	}
</script>

{#if ready.length}
	{#if unfinished}
		<small>{unfinished} unfinished</small>
	{/if}
	<button
		type="button"
		data-keeps-open
		disabled={sending || comments.closed}
		title={comments.closed
			? 'The app is closed. You can send once it is back.'
			: unfinished
				? `${left} still unfinished, and ${unfinished === 1 ? 'stays' : 'stay'} here`
				: undefined}
		onclick={send}
	>
		Send {ready.length}<span>{ready.length === 1 ? ' comment' : ' comments'}</span>
	</button>
{:else if by}
	<p role="status"><span>{by} is on it</span><span class="short">On it</span></p>
{/if}

<style>
	button {
		height: 32px;
		margin-inline: 4px;
		padding: 0 12px;
		border: 0;
		border-radius: 16px;
		background: var(--mark);
		color: #fff;
		font: inherit;
		font-size: 0.78125rem;
		font-variant-numeric: tabular-nums;
		font-weight: 600;
		white-space: nowrap;
		cursor: pointer;
	}

	button:hover {
		background: color-mix(in srgb, var(--mark), #000 14%);
	}

	button:disabled {
		background: var(--surface);
		color: var(--muted);
		cursor: default;
	}

	button:focus-visible {
		border-radius: 16px;
		outline-offset: 2px;
	}

	small {
		color: var(--muted);
		font-size: 0.78125rem;
		white-space: nowrap;
	}

	p {
		display: flex;
		align-items: center;
		gap: 0.25em;
		margin: 0;
		padding-inline: 6px;
		color: var(--muted);
		font-size: 0.78125rem;
		white-space: nowrap;
	}

	p::before {
		width: 7px;
		height: 7px;
		margin-right: 3px;
		border-radius: 50%;
		background: var(--mark);
		animation: breathe 1.6s ease-in-out infinite;
		content: "";
	}

	@keyframes breathe {
		50% {
			opacity: 0.3;
		}
	}

	.short {
		display: none;
	}

	@container (max-width: 820px) {
		small {
			display: none;
		}
	}

	@container (max-width: 700px) {
		span {
			display: none;
		}

		.short {
			display: inline;
		}
	}

	@media (pointer: coarse) {
		button {
			height: 44px;
			border-radius: 22px;
		}
	}
</style>
