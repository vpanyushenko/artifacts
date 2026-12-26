<script lang="ts">
	import { untrack } from 'svelte';
	import Notice from '#lib/Notice.svelte';
	import { narrow } from '#lib/narrow.ts';
	import { Feed } from '#lib/view/feed.svelte.ts';
	import LiveSign from '#lib/view/LiveSign.svelte';
	import PrototypeView from '#lib/view/PrototypeView.svelte';
	import { afterNavigate, goto, replaceState } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { updated } from '$app/state';
	import { remember } from '../../remembered.ts';
	import Strip from '../../Strip.svelte';
	import TitleBar from '../../TitleBar.svelte';
	import { OpenVersion } from '../../version.svelte.ts';
	import type { PageProps } from './$types';

	// A prototype in a browser: what the app has beside its chat, at full width.
	const { data }: PageProps = $props();
	let size = $state(untrack(() => data.size));
	$effect(() => remember('size', size));

	// Each of a browser's tabs has its own open.
	const feed = new Feed(() => sessionStorage);
	const shown = $derived(feed.prototypes?.find(({ id }) => id === data.id));
	const version = new OpenVersion(
		() => shown,
		untrack(() => data.version),
	);

	const addressOf = (id: string, older?: number) =>
		`${resolve('/open/[id]', { id })}${older ? `?version=${older}` : ''}`;
	// The address names what shows, so loading it again shows the same.
	let arrived = $state(false);
	afterNavigate(() => {
		arrived = true;
	});
	$effect(() => {
		if (!arrived || !shown) return;
		const address = addressOf(shown.id, version.older);
		if (location.pathname + location.search !== address) replaceState(address, {});
	});

	// An app that comes back can be a newer one than this page is from. What's being written is kept.
	let lost = false;
	$effect(() => {
		if (feed.now === 'closed') lost = true;
		else if (feed.now === 'live' && lost) {
			lost = false;
			updated.check().then((isNewer) => isNewer && location.reload());
		}
	});
</script>

<svelte:head>
	<title>{version.title}</title>
</svelte:head>

{#snippet sign()}
	<LiveSign now={feed.now} />
{/snippet}

<div class="window" aria-busy={!feed.prototypes}>
	<TitleBar end={narrow.current ? sign : undefined}>
		{#if feed.prototypes}
			<Strip
				prototypes={feed.prototypes}
				prototype={shown}
				older={version.older}
				onopen={(id) => {
					version.show();
					goto(addressOf(id));
				}}
				onversion={version.show}
			/>
		{:else}
			artifacts
		{/if}
	</TitleBar>
	<main>
		{#if shown && version.shown}
			<PrototypeView
				prototype={shown}
				version={version.shown}
				{feed}
				bind:size
				end={narrow.current ? undefined : sign}
			/>
		{:else if feed.prototypes || feed.now === 'closed'}
			<div class="none">
				{#if shown?.working}
					<Notice title="It's being made">It shows here as it takes shape.</Notice>
				{:else if shown}
					<Notice title="Nothing to see yet">Ask for it in the app, and it shows here.</Notice>
				{:else if feed.prototypes}
					<Notice title="This prototype is gone">Pick another one above.</Notice>
				{:else}
					<Notice title="The app is closed">Open artifacts, and this goes on by itself.</Notice>
				{/if}
			</div>
		{/if}
	</main>
</div>

<style>
	.window {
		display: grid;
		grid-template-rows: auto minmax(0, 1fr);
		grid-template-columns: minmax(0, 1fr);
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
