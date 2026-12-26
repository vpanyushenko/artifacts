<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import Notice from '#lib/Notice.svelte';
	import { Feed } from '#lib/view/feed.svelte.ts';
	import PrototypeView from '#lib/view/PrototypeView.svelte';
	import type { PageProps } from './$types';
	import Chat from './Chat.svelte';
	import { keepFocus } from './focus.ts';
	import Halves from './Halves.svelte';
	import { remember } from './remembered.ts';
	import Strip from './Strip.svelte';
	import TitleBar from './TitleBar.svelte';

	const { data }: PageProps = $props();
	let share = $state(untrack(() => data.share));
	let size = $state(untrack(() => data.size));
	let agent = $state(untrack(() => data.agent));
	$effect(() => remember('share', share));
	$effect(() => remember('size', size));

	const feed = new Feed();
	/** The prototype that's open, by its id, or null for a new one still to be asked for. */
	let open = $state<string | null | undefined>(untrack(() => data.open));
	/** The one just asked for, which the feed can be a moment behind on. */
	let made = $state<string>();
	const awaited = $derived(Boolean(made) && open === made);
	const shown = $derived.by(() => {
		if (open === null || !feed.prototypes) return;
		const found = feed.prototypes.find(({ id }) => id === open);
		if (found || awaited) return found;
		return feed.prototypes.toSorted((a, b) => b.changed - a.changed)[0];
	});
	// Once one shows it stays, whichever is changed next.
	$effect(() => {
		if (!shown) return;
		open = shown.id;
		// The feed has it now. Should its folder go, another one shows.
		if (made === shown.id) made = undefined;
		remember('open', shown.id);
	});

	/** The older version that's open. The newest, when there's none. */
	let older = $state<number>();
	const newest = $derived(shown?.versions.at(-1));
	const version = $derived(
		shown?.versions.find(({ number }) => number === older) ?? newest ?? shown?.draft,
	);
	const isOlder = $derived(version && newest && version !== newest);

	let chat: ReturnType<typeof Chat>;
	onMount(() => keepFocus(() => chat.focus()));
	function show(id: string | null) {
		open = id;
		older = undefined;
		if (id === null) chat.focus();
	}
	function showVersion(number?: number) {
		older = number === newest?.number ? undefined : number;
	}

	const title = $derived(
		shown ? `${shown.title}${version ? ` · version ${version.number}` : ''}` : 'artifacts',
	);
</script>

<svelte:head>
	<title>{title}</title>
</svelte:head>

<div class="window" aria-busy={!feed.prototypes}>
	<TitleBar>
		{#if feed.prototypes}
			<Strip
				prototypes={feed.prototypes}
				prototype={shown}
				older={isOlder ? version?.number : undefined}
				onopen={show}
				onversion={showVersion}
			/>
		{:else}
			artifacts
		{/if}
	</TitleBar>
	<main>
		<Halves bind:share>
			{#snippet left()}
				<Chat
					bind:this={chat}
					id={shown?.id ?? (awaited ? made : undefined)}
					fresh={Boolean(feed.prototypes) && !shown && !awaited}
					from={isOlder ? version?.number : undefined}
					newest={newest?.number}
					picked={agent}
					onpick={(picked) => {
						agent = picked;
						remember('agent', picked);
					}}
					onasked={(id) => {
						made = id;
						show(id);
					}}
					onversion={showVersion}
				/>
			{/snippet}
			{#snippet right()}
				{#if shown && version}
					<PrototypeView prototype={shown} {version} bind:size />
				{:else if feed.prototypes}
					<div class="none">
						{#if shown ? shown.working : awaited}
							<Notice title="It's being made">It shows here as it takes shape.</Notice>
						{:else}
							<Notice title="Nothing to see yet">What you ask for shows here.</Notice>
						{/if}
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
