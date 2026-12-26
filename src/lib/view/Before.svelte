<script lang="ts">
	import { stepName } from '../core/step.ts';
	import Icon from './Icon.svelte';

	type Props = {
		/** The version before the newest. */
		before: number;
		/** Whether that one shows. */
		on: boolean;
		/** Why it can't be flipped now. */
		off?: string;
		onflip: () => void;
	};
	const { before, on, off, onflip }: Props = $props();
</script>

<button
	type="button"
	aria-label="Before"
	aria-pressed={on}
	disabled={Boolean(off)}
	title={off ?? (on ? 'Back to the newest' : `See ${stepName(before)} in its place`)}
	onclick={onflip}
>
	<Icon name="before" /><span>Before</span>
</button>

<style>
	button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 5px;
		min-width: 32px;
		height: 32px;
		padding: 0 8px;
		border: 0;
		border-radius: 8px;
		background: none;
		color: var(--muted);
		font: inherit;
		font-size: 0.78125rem;
		font-weight: 500;
		cursor: pointer;
	}

	button:hover {
		background: var(--surface);
		color: var(--text);
	}

	button:disabled {
		background: none;
		opacity: 0.45;
		cursor: default;
	}

	button[aria-pressed="true"] {
		background: var(--surface);
		box-shadow: inset 0 0 0 1px var(--line-strong);
		color: var(--text);
	}

	button:focus-visible {
		border-radius: 8px;
		outline-offset: 2px;
	}

	@container (max-width: 700px) {
		span {
			display: none;
		}
	}

	@media (pointer: coarse) {
		button {
			min-width: 44px;
			height: 44px;
		}
	}
</style>
