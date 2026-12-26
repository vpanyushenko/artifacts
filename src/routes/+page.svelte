<script lang="ts">
	import { untrack } from 'svelte';
	import Notice from '#lib/Notice.svelte';
	import { Feed } from '#lib/view/feed.svelte.ts';
	import PrototypeView from '#lib/view/PrototypeView.svelte';
	import type { PageProps } from './$types';
	import Chat from './Chat.svelte';
	import Halves from './Halves.svelte';
	import { remember } from './remembered.ts';
	import TitleBar from './TitleBar.svelte';

	const { data }: PageProps = $props();
	let share = $state(untrack(() => data.share));
	let size = $state(untrack(() => data.size));
	$effect(() => remember('share', share));
	$effect(() => remember('size', size));

	const feed = new Feed();
	// The one saved last, so a prototype shows as soon as it's made.
	const shown = $derived(
		feed.prototypes?.toSorted(
			(a, b) => (b.versions.at(-1)?.saved ?? 0) - (a.versions.at(-1)?.saved ?? 0),
		)[0],
	);
	const title = $derived(
		shown ? `${shown.title} · version ${shown.versions.at(-1)?.number}` : 'artifacts',
	);
</script>

<svelte:head>
	<title>{title}</title>
</svelte:head>

<div class="window" aria-busy={!feed.prototypes}>
	<TitleBar {title} />
	<main>
		<Halves bind:share>
			{#snippet left()}
				<Chat />
			{/snippet}
			{#snippet right()}
				{#if shown}
					<PrototypeView prototype={shown} bind:size />
				{:else if feed.prototypes}
					<div class="none">
						<Notice title="No prototypes yet"
							>Prototypes your agents make will show up here.</Notice
						>
					</div>
				{/if}
			{/snippet}
		</Halves>
	</main>
</div>

<style>
	.window {
		display: grid;
		grid-template-rows: auto minmax(0, 1fr);
		height: 100dvh;
	}

	main {
		min-width: 0;
	}

	.none {
		display: grid;
		height: 100%;
		padding: 1.5rem;
	}
</style>
