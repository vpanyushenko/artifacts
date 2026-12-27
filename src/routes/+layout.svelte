<script lang="ts">
	import '../app.css';
	import { KeyObserver, ToastContainer } from 'tglow-ui';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	const { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon}>
</svelte:head>

<KeyObserver enableDarkModeShortcut={false} />
{@render children()}
<ToastContainer />
