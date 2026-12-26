<script lang="ts">
	import { tick } from 'svelte';
	import RoundButton from './RoundButton.svelte';

	type Props = {
		words: string;
		/** A new comment is sent; one that's there is saved. */
		fresh: boolean;
		/** Why it wasn't kept. */
		trouble?: string;
		/** What there is to know of the words. */
		note?: string;
		/** Why it can't be kept now. The words stay. */
		off?: string;
		onsave: () => void;
		oncancel: () => void;
	};
	let { words = $bindable(), fresh, trouble, note, off, onsave, oncancel }: Props = $props();

	const hint = 'What should change?';
	let field: HTMLTextAreaElement;
	$effect(() => {
		tick().then(() => {
			field?.focus({ preventScroll: true });
			field?.setSelectionRange(field.value.length, field.value.length);
		});
	});

	function press(event: KeyboardEvent) {
		// Enter also picks a word where letters are composed, as in Japanese: 229 is Safari's.
		const composing = event.isComposing || event.keyCode === 229;
		if (event.key === 'Enter' && !event.shiftKey && !composing) {
			event.preventDefault();
			if (words.trim() && !off) onsave();
		} else if (event.key === 'Escape' && !composing) {
			event.stopPropagation();
			oncancel();
		}
	}
</script>

<div class="line">
	<!-- The same words unseen behind the field give it its height, in every browser. -->
	<div class="field" data-words="{words || hint} ">
		<textarea
			rows="1"
			dir="auto"
			aria-label="Your comment"
			placeholder={hint}
			maxlength="10000"
			bind:value={words}
			bind:this={field}
			onkeydown={press}
		></textarea>
	</div>
	<RoundButton icon="cancel" label="Cancel (Esc)" onclick={oncancel} />
	<RoundButton
		icon={fresh ? 'send' : 'save'}
		label={fresh ? 'Add comment (Enter)' : 'Save (Enter)'}
		main
		disabled={!words.trim() || Boolean(off)}
		{...off ? { title: off } : {}}
		onclick={onsave}
	/>
</div>
{#if off || note}
	<p class="note" role="status">{off || note}</p>
{/if}
{#if trouble && !off}
	<p role="alert">{trouble}</p>
{/if}

<style>
	.line {
		display: flex;
		align-items: end;
		gap: 4px;
	}

	.field {
		display: grid;
		flex: 1;
		min-width: 0;
		max-height: 118px;
		overflow: auto;
	}

	.field::after,
	textarea {
		grid-area: 1 / 1;
		margin: 0;
		padding: 4px 0;
		border: 0;
		font: inherit;
		overflow-wrap: anywhere;
		white-space: pre-wrap;
	}

	.field::after {
		visibility: hidden;
		content: attr(data-words);
	}

	textarea {
		width: 100%;
		overflow: hidden;
		background: none;
		color: inherit;
		resize: none;
	}

	/* What's around it shows it's active, in the color of the marks. */
	textarea:focus-visible {
		outline: none;
	}

	textarea::placeholder {
		color: var(--muted);
		opacity: 1;
	}

	p.note {
		color: var(--muted);
	}

	p {
		margin: 2px 6px 4px 0;
		color: var(--bad);
		font-size: 0.78125rem;
	}

	@media (pointer: coarse) {
		.line {
			align-items: center;
		}

		/* Under 16 px, a phone zooms in on it. */
		.field {
			font-size: 1rem;
		}
	}
</style>
