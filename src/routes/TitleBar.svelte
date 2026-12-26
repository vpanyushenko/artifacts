<script lang="ts">
	import type { Snippet } from 'svelte';

	type Props = {
		children: Snippet;
		/** What stands at its end, where the row under it has no room for that. */
		end?: Snippet;
	};
	const { children, end }: Props = $props();
</script>

<header
	data-controls="small"
	class={[
		'flex items-center border-b border-gray-200 bg-background-200 text-sm text-gray-900',
		end ? 'justify-start px-1.5' : 'justify-center',
	]}
>
	{@render children()}
	{#if end}
		<div class="ml-auto flex shrink-0 items-center">{@render end()}</div>
	{/if}
</header>

<style>
	/* In the desktop app this is the window's own bar: it holds the window's buttons and moves it.
	   app/main.ts centers the buttons in its height. */
	header {
		height: 38px;
		-webkit-app-region: drag;
	}

	header.justify-center {
		padding-inline: max(1rem, env(titlebar-area-x, 0px));
	}

	header :global(button) {
		-webkit-app-region: no-drag;
	}

	/* A press on what moves the window never reaches the page, so a menu that's open wouldn't close. */
	header:has(:global([data-tg-popover-surface])) {
		-webkit-app-region: no-drag;
	}

	/* Room for buttons a finger can hit. */
	@media (pointer: coarse) {
		header {
			height: 52px;
		}
	}
</style>
