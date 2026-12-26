<script lang="ts">
	import Notice from '#lib/Notice.svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import TitleBar from './TitleBar.svelte';

	const title = $derived(page.status === 404 ? "There's no page here" : 'Something went wrong');
</script>

<svelte:head>
	<title>{title} · artifacts</title>
</svelte:head>

<div class="window">
	<TitleBar>artifacts</TitleBar>
	<main>
		<Notice {title}>
			{#if page.status === 404}
				Check the address, or go to
				<a class="font-medium text-gray-1000 underline underline-offset-3" href={resolve('/')}
					>your prototypes</a
				>.
			{:else}
				Reload the page to try again.
			{/if}
		</Notice>
	</main>
</div>

<style>
	.window {
		display: grid;
		grid-template-rows: auto 1fr;
		min-height: 100dvh;
	}

	main {
		display: grid;
		min-width: 0;
		padding: 1.5rem;
	}
</style>
