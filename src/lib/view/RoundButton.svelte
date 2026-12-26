<script lang="ts">
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import Icon from './Icon.svelte';
	import type { icons } from './icons.ts';

	type Props = HTMLButtonAttributes & { icon: keyof typeof icons; label: string; main?: boolean };
	const { icon, label, main = false, ...rest }: Props = $props();
</script>

<button type="button" class={{ main }} title={label} aria-label={label} {...rest}>
	<Icon name={icon} />
</button>

<style>
	button {
		display: grid;
		flex: none;
		place-items: center;
		width: 28px;
		height: 28px;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: none;
		color: var(--muted);
		cursor: pointer;
	}

	button:hover,
	button[aria-expanded="true"] {
		background: var(--surface);
		color: var(--text);
	}

	.main {
		background: var(--mark);
		color: #fff;
	}

	.main:hover {
		background: color-mix(in srgb, var(--mark), #000 14%);
		color: #fff;
	}

	.main:disabled {
		background: var(--surface);
		color: var(--muted);
		cursor: default;
	}

	button:focus-visible {
		border-radius: 50%;
		outline-offset: 1px;
	}

	@media (pointer: coarse) {
		button {
			width: 44px;
			height: 44px;
		}
	}
</style>
