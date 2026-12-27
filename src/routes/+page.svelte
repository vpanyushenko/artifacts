<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { SplitView } from 'tglow-ui';
	import type { Comment } from '#lib/core/types.ts';
	import Notice from '#lib/Notice.svelte';
	import { narrow } from '#lib/narrow.ts';
	import { Feed } from '#lib/view/feed.svelte.ts';
	import OpenElsewhere from '#lib/view/OpenElsewhere.svelte';
	import type { Opened } from '#lib/view/opened.ts';
	import PrototypeView from '#lib/view/PrototypeView.svelte';
	import { say } from '#lib/view/say.ts';
	import { isViewSize } from '#lib/view/sizes.ts';
	import type { PageProps } from './$types';
	import Chat from './Chat.svelte';
	import { keepFocus } from './focus.ts';
	import OnPhone from './OnPhone.svelte';
	import { addressOf } from './open/address.ts';
	import PhoneEnd from './PhoneEnd.svelte';
	import { Phones } from './phones.svelte.ts';
	import { remember } from './remembered.ts';
	import Strip from './Strip.svelte';
	import TitleBar from './TitleBar.svelte';
	import { OpenVersion } from './version.svelte.ts';

	const { data }: PageProps = $props();
	let share = $state(untrack(() => data.share));
	let size = $state(untrack(() => data.size));
	let agent = $state(untrack(() => data.agent));
	$effect(() => remember('share', share));

	// The app has one window, which is the same one after it was closed.
	const feed = new Feed(() => localStorage);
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
	/** What was picked of it, and which version of each other one was open last. */
	let picked = $state.raw<Opened | undefined>(
		untrack(() => (data.version ? { version: data.version } : undefined)),
	);
	const left = new Map<string, string>();
	const version = new OpenVersion(
		() => shown,
		() => picked,
	);
	$effect(() => {
		if (!shown || !version.letter) return;
		left.set(shown.id, version.letter);
		remember('version', version.letter);
	});

	let chat = $state<ReturnType<typeof Chat>>();
	onMount(() => keepFocus(() => chat?.focus()));
	function show(id: string | null) {
		open = id;
		pointed = undefined;
		const last = id && left.get(id);
		picked = last ? { version: last } : undefined;
		if (id === null) chat?.focus();
	}

	/** A comment picked in the chat, to show where it was: on the step and at the size it was made at. */
	let pointed = $state.raw<{ of?: string; comment: Comment }>();
	function point(comment: Comment) {
		const { version: letter, step } = comment;
		if (!shown?.versions.some((one) => one.letter === letter)) return say(`${letter} was removed.`);
		picked = version.follow({ version: letter, step });
		if (isViewSize(comment.size.name)) size = comment.size.name;
		pointed = { of: shown?.id, comment };
	}
	/** Another version or step was opened since, so a comment that was picked is over. */
	function pickVersion(to: Opened) {
		pointed = undefined;
		picked = version.follow(to);
	}

	/** Where a browser shows what's open here. */
	const elsewhere = $derived(
		shown && addressOf(shown.id, version.several || version.older ? version.opened : undefined),
	);

	const phones = new Phones();
	let view = $state<ReturnType<typeof PrototypeView>>();
</script>

<svelte:head>
	<title>{version.title}</title>
</svelte:head>

{#snippet above()}
	<PhoneEnd {view} />
{/snippet}

<div class="window" aria-busy={!feed.prototypes}>
	<TitleBar end={narrow.current ? above : undefined}>
		{#if feed.prototypes}
			<Strip
				prototypes={feed.prototypes}
				prototype={shown}
				letter={version.letter}
				older={version.older}
				onopen={show}
				onnew={() => show(null)}
				onversion={pickVersion}
				history={view?.history}
			/>
		{:else}
			artifacts
		{/if}
	</TitleBar>
	<main>
		<!-- The chat's share is remembered in percent. A window with no room for both has the prototype alone. -->
		<SplitView
			label="Resize the chat"
			bind:share={
				() => share / 100,
				(to) => {
					share = to * 100;
				}
			}
			startShare={0.4}
			minFirst={280}
			minSecond={340}
			oneBelow={640}
			shown="second"
		>
			{#snippet first()}
				<Chat
					bind:this={chat}
					id={shown?.id ?? (awaited ? made : undefined)}
					fresh={Boolean(feed.prototypes) && !shown && !awaited}
					versions={shown?.versions ?? []}
					opened={version.opened}
					unsent={feed.unsent}
					going={feed.going}
					picked={agent}
					onpick={(picked) => {
						agent = picked;
						remember('agent', picked);
					}}
					onasked={(id) => {
						made = id;
						show(id);
					}}
					onversion={pickVersion}
					onshow={point}
				/>
			{/snippet}
			{#snippet second()}
				{#if shown && version.shown}
					<PrototypeView
						prototype={shown}
						letter={version.letter}
						step={version.shown}
						{feed}
						bind:size={
							() => size,
							(picked) => {
								size = picked;
								remember('size', picked);
							}
						}
						onversion={pickVersion}
						pointed={pointed?.of === shown.id ? pointed : undefined}
						bind:this={view}
					>
						{#snippet end()}
							{#if phones.now.is !== 'none'}
								<OnPhone {phones} href={elsewhere} />
							{/if}
							{#if elsewhere}
								<OpenElsewhere href={elsewhere} label="Open in your browser" />
							{/if}
						{/snippet}
					</PrototypeView>
				{:else if feed.prototypes}
					<div class="none">
						{#if phones.now.is === 'on'}
							<div class="phones"><OnPhone {phones} /></div>
						{/if}
						{#if shown ? shown.working : awaited}
							<Notice title="It's being made">It shows here as it takes shape.</Notice>
						{:else}
							<Notice title="Nothing to see yet">What you ask for shows here.</Notice>
						{/if}
					</div>
				{/if}
			{/snippet}
		</SplitView>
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
		position: relative;
		display: grid;
		height: 100%;
		padding: 1.5rem;
	}

	/* Where it stands among the tools, once there are any. */
	.phones {
		position: absolute;
		top: 0.5rem;
		right: 0.5rem;
	}
</style>
