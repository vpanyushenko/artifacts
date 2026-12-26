<script lang="ts">
	import Icon from './Icon.svelte';

	/** `href` shows the same prototype on its own. */
	const { href, label }: { href: string; label: string } = $props();
</script>

<a {href} target="_blank" rel="noopener" draggable="false" title={label} aria-label={label}>
	<Icon name="out" />
</a>

<style>
	/* As the list of comments beside it. */
	a {
		display: grid;
		flex: none;
		place-items: center;
		width: 32px;
		height: 32px;
		border-radius: 8px;
		color: var(--muted);
	}

	a:hover {
		background: var(--surface);
		color: var(--text);
	}

	a:focus-visible {
		border-radius: 8px;
		outline-offset: 2px;
	}

	@media (pointer: coarse) {
		a {
			width: 44px;
			height: 44px;
		}
	}
</style>
