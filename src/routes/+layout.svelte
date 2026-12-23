<script lang="ts">
	import '../app.css';
	import favicon from '#lib/assets/favicon.svg';
	import { resolve } from '$app/paths';
	import type { LayoutProps } from './$types';

	const { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon}>
</svelte:head>

<div class="app">
	<header>
		<a href={resolve('/')}>artifacts</a>
	</header>
	<main>
		{@render children()}
	</main>
</div>

<style>
	.app {
		display: grid;
		grid-template-rows: auto 1fr;
		min-height: 100dvh;
	}

	header {
		padding: 1rem 1.5rem;
		border-bottom: 1px solid var(--line);
	}

	a {
		color: inherit;
		font-weight: 600;
		text-decoration: none;
	}

	main {
		display: grid;
		min-width: 0;
		padding: 1.5rem;
	}
</style>
