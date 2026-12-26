<script lang="ts">
	import '../app.css';
	import { onMount } from 'svelte';
	import { KeyObserver, ToastContainer, unregisterShortcut } from 'tglow-ui';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	const { children }: LayoutProps = $props();

	// The kit takes these for a command palette and a sidebar, and there are none here: in a browser
	// they're the browser's own.
	onMount(() => {
		unregisterShortcut({ key: 'k', meta: true, isGlobal: true });
		unregisterShortcut({ key: 'b', meta: true });
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon}>
</svelte:head>

<KeyObserver enableDarkModeShortcut={false} />
{@render children()}
<ToastContainer />
