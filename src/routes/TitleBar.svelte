<script lang="ts">
	import type { Snippet } from 'svelte';

	type Props = {
		children: Snippet;
		/** What stands at its end on a phone, where the row under it has no room for that. */
		end?: Snippet;
	};
	const { children, end }: Props = $props();
</script>

<header>
	{@render children()}
	{#if end}
		<div class="end">{@render end()}</div>
	{/if}
</header>

<style>
	/* In the desktop app this is the window's own bar: it holds the window's buttons and moves it.
	   app/main.ts centers the buttons in its height. */
	header {
		display: flex;
		align-items: center;
		justify-content: center;
		height: 38px;
		padding-inline: max(1rem, env(titlebar-area-x, 0px));
		border-bottom: 1px solid var(--line);
		background: var(--surface);
		color: var(--muted);
		font-size: 0.78125rem;
		-webkit-app-region: drag;
	}

	header :global(button) {
		-webkit-app-region: no-drag;
	}

	/* A press on what moves the window never reaches the page, so a menu that's open wouldn't close. */
	header:has(:global(:popover-open)) {
		-webkit-app-region: no-drag;
	}

	.end {
		display: none;
		flex: none;
		margin-inline-start: auto;
	}

	@media (max-width: 639px) {
		header:has(> .end) {
			justify-content: start;
			padding-inline: 6px;
		}

		.end {
			display: block;
		}
	}

	/* Room for buttons a finger can hit. */
	@media (pointer: coarse) {
		header {
			height: 52px;
		}
	}
</style>
