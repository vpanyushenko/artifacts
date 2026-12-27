<script lang="ts">
	import { untrack } from 'svelte';
	import Notice from '#lib/Notice.svelte';
	import { narrow, roomy } from '#lib/narrow.ts';
	import { Feed } from '#lib/view/feed.svelte.ts';
	import LiveSign from '#lib/view/LiveSign.svelte';
	import type { Opened } from '#lib/view/opened.ts';
	import PrototypeView from '#lib/view/PrototypeView.svelte';
	import { signs } from '#lib/view/standing.ts';
	import { goto } from '$app/navigation';
	import { updated } from '$app/state';
	import { remember } from '../../remembered.ts';
	import Strip from '../../Strip.svelte';
	import TitleBar from '../../TitleBar.svelte';
	import { OpenVersion } from '../../version.svelte.ts';
	import { addressOf } from '../address.ts';
	import type { PageProps } from './$types';

	// A prototype in a browser: what the app has beside its chat, at full width.
	const { data }: PageProps = $props();
	let size = $state(untrack(() => data.size));

	// Each of a browser's tabs has its own open.
	const feed = new Feed(() => sessionStorage);
	const shown = $derived(feed.prototypes?.find(({ id }) => id === data.id));
	// The address alone says what shows, so loading it again, Back and Forward each show what it did.
	const version = new OpenVersion(
		() => shown,
		() => data.opened,
	);

	const showVersion = (to: Opened) =>
		goto(addressOf(data.id, version.follow(to)), { replace: true, reset: false });

	const closed = $derived(feed.now === 'closed' || feed.now === 'refused');
	/** Why another one can't be opened now: its page comes from the app. */
	const off = $derived(closed ? `You can open another one ${signs[feed.now].once}` : undefined);

	// An app that comes back can be a newer one than this page is from. What's being written is kept.
	let lost = false;
	$effect(() => {
		if (feed.now === 'closed') lost = true;
		else if (feed.now === 'live' && lost) {
			lost = false;
			updated.check().then((isNewer) => isNewer && location.reload());
		}
	});

	/** Whether the sign has its place among the tools, and not in the row above them. */
	const isBelow = $derived(roomy.current);
</script>

<svelte:head>
	<title>{version.title}</title>
</svelte:head>

{#snippet sign()}
	<LiveSign now={feed.now} />
{/snippet}

<div class="window" aria-busy={!feed.prototypes}>
	<!-- A phone has none of it: another prototype is opened from the Mac. -->
	<div class="bar">
		<TitleBar end={isBelow ? undefined : sign}>
			{#if feed.prototypes}
				<Strip
					prototypes={feed.prototypes}
					prototype={shown}
					{off}
					onopen={(id) => goto(addressOf(id))}
				/>
			{:else}
				artifacts
			{/if}
		</TitleBar>
	</div>
	<main>
		{#if shown && version.shown}
			<PrototypeView
				prototype={shown}
				letter={version.letter}
				step={version.shown}
				{feed}
				onversion={showVersion}
				alone
				bind:size={
					() => size,
					(picked) => {
						size = picked;
						remember('size', picked);
					}
				}
				end={isBelow ? sign : undefined}
			/>
		{:else if feed.prototypes || closed}
			<div class="none">
				{#if shown?.working}
					<Notice title="It's being made">It shows here as it takes shape.</Notice>
				{:else if shown}
					<Notice title="Nothing to see yet">Ask for it in the app, and it shows here.</Notice>
				{:else if feed.prototypes}
					<Notice title="This prototype is gone">
						{narrow.current ? 'Open another one from the app.' : 'Pick another one above.'}
					</Notice>
				{:else}
					<Notice title={signs[feed.now].says}>{signs[feed.now].next}</Notice>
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

	/* As narrow.ts has it, but there before any script is, so nothing goes as the page opens. */
	@media (max-width: 639px), ((max-height: 479px) and (pointer: coarse)) {
		.bar {
			display: none;
		}
	}

	main {
		grid-row: 2;
		min-width: 0;
	}

	.none {
		display: grid;
		height: 100%;
		padding: 1.5rem;
	}
</style>
