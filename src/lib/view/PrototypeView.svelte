<script lang="ts">
	import { type Snippet, untrack } from 'svelte';
	import type { Comment, Prototype, Version } from '../core/types.ts';
	import { narrow } from '../narrow.ts';
	import AllComments from './AllComments.svelte';
	import Before from './Before.svelte';
	import { Comments } from './comments.svelte.ts';
	import type { Feed } from './feed.svelte.ts';
	import Markup from './Markup.svelte';
	import Picker from './Picker.svelte';
	import Reach from './Reach.svelte';
	import Send from './Send.svelte';
	import SizePicker from './SizePicker.svelte';
	import Stage from './Stage.svelte';
	import { say } from './say.ts';
	import type { Size } from './sizes.ts';
	import Trouble from './Trouble.svelte';
	import { type Tool, tools } from './tools.ts';

	type Props = {
		prototype: Prototype;
		/** The one of its versions to show, or its draft. */
		version: Version;
		/** The feed it came from. */
		feed: Feed;
		size: Size;
		/** Called with the version to show, or nothing for the newest. */
		onversion: (number?: number) => void;
		/** The agent picked beside it, if one was. */
		agent?: string;
		/** Whether there's no chat beside it, so what came of a message is said here. */
		alone?: boolean;
		/** A comment to show where it was, on `version`, the one it was made on. */
		pointed?: { comment: Comment };
		/** What's at the end of its tools. */
		end?: Snippet;
	};
	let {
		prototype,
		version,
		feed,
		size: picked = $bindable(),
		onversion,
		agent,
		alone = false,
		pointed,
		end,
	}: Props = $props();

	/** How wide the view is, which says how much its tools can say. */
	let width = $state(0);

	/** A phone is the size itself, and the prototype has all of it that's left. */
	const size = $derived(narrow.current ? 'phone' : picked);

	// Each prototype's comments have their own Undo, and their list starts closed.
	const id = $derived(prototype.id);
	const closed = $derived(feed.now === 'closed' || feed.now === 'refused');
	const comments = $derived(
		new Comments(id, () => prototype.comments, {
			unsent: feed.unsent,
			isClosed: () => closed,
			isWorking: () => prototype.working,
		}),
	);
	let listed = $derived.by(() => {
		void id;
		return false;
	});
	const newest = $derived(prototype.versions.at(-1)?.number);
	const before = $derived(prototype.versions.at(-2)?.number);
	const older = $derived(version.number === newest ? undefined : version.number);
	const count = $derived(comments.of(older).length + comments.newOnes(older).length);
	let tool = $state<Tool>('comment');
	/** A comment belongs to a finished version, so a draft can only be used. */
	const drafting = $derived(!newest);
	const later = {
		comment: 'You can comment once version 1 is ready',
		draw: 'You can draw on it once version 1 is ready',
	};
	let markup = $state<ReturnType<typeof Markup>>();
	/** How far down the prototype is moved, so what's written on isn't behind a phone's sheet. */
	let shift = $state(0);

	const noList = $derived.by(() => {
		if (!closed || markup) return;
		return feed.now === 'refused'
			? 'Open this again from the app first'
			: 'You can see them once the app is back';
	});
	/** All its comments, and their list. On a phone the row above has them: its tools have no room. */
	export const all = {
		get count() {
			return count;
		},
		get listed() {
			return listed;
		},
		get off() {
			return noList;
		},
		ontoggle: () => {
			markup?.toggleList();
		},
	};

	// The agent's answers open by themselves as they come, but not those that were there already.
	// One sent again is answered again, in another message.
	const answersIn = (all: Comment[]) =>
		all.filter(({ answer }) => answer).map((one) => `${one.id} ${one.sent?.in}`);
	const answers = $derived(answersIn(comments.of(older)));
	let known: { of: string; answers: Set<string> } | undefined;
	$effect(() => {
		// Those there as it opens are seen on every version, not only on the one that's open.
		const seen =
			known?.of === id ? known.answers : new Set(untrack(() => answersIn(comments.list)));
		known = { of: id, answers: seen };
		const isNews = answers.some((one) => !seen.has(one));
		for (const one of answers) seen.add(one);
		if (isNews) untrack(() => markup?.showList());
	});

	// Once a change to the older version that's open is made, on to what came of it, wherever it was
	// asked for.
	let change: { of: string; from?: number; newest?: number } | undefined;
	$effect(() => {
		const was = change;
		change = prototype.working ? { of: id, from: prototype.from, newest } : undefined;
		if (was?.of !== id || !was.from || was.from !== older || was.newest === newest) return;
		untrack(() => onversion());
	});

	// Why nothing came of a message, until it's closed here or the next is sent.
	const told = $derived(prototype.trouble ? `${id} ${JSON.stringify(prototype.trouble)}` : '');
	let seen = $state('');
	$effect(() => {
		if (!told) seen = '';
	});
</script>

{#snippet row()}
	<div class="tools">
		<div class="tool">
			<Picker
				legend="Tool"
				options={tools}
				off={drafting ? later : undefined}
				named={width > 640 && !narrow.current}
				bind:value={
					() => (drafting ? 'use' : tool),
					(picked) => {
						tool = picked;
					}
				}
			/>
		</div>
		{#if !narrow.current}
			<SizePicker bind:size={picked} />
		{/if}
		<div class="end">
			{#if !narrow.current}
				{#if before && (!older || older === before)}
					<Before
						{before}
						on={older === before}
						named={width > 760}
						off={closed ? 'You can do this once the app is back' : undefined}
						onflip={() => onversion(older ? undefined : before)}
					/>
				{/if}
				<AllComments {...all} />
			{/if}
			{#key id}
				<Send
					{comments}
					{older}
					{agent}
					by={prototype.working ? (prototype.by ?? 'An agent') : undefined}
					room={narrow.current || width < 720 ? 'least' : width > 860 ? 'all' : 'some'}
					onsaid={say}
				/>
			{/key}
			{@render end?.()}
		</div>
	</div>
{/snippet}

<section
	aria-label="Prototype"
	class={['view', { phone: narrow.current }]}
	bind:clientWidth={width}
>
	{#if !narrow.current}
		{@render row()}
	{/if}
	{#key id}
		<Stage
			{prototype}
			{version}
			{size}
			fills={narrow.current}
			{shift}
			standing={feed.now}
			onheard={(told) => markup?.heard(told)}
		>
			{#snippet over(shown)}
				<Markup
					{...shown}
					{comments}
					{size}
					{drafting}
					{pointed}
					bind:tool
					bind:listed
					bind:shift
					bind:this={markup}
				/>
				{#if alone && prototype.trouble && told !== seen}
					<Trouble
						trouble={prototype.trouble}
						onclose={() => {
							seen = told;
						}}
					/>
				{/if}
			{/snippet}
		</Stage>
	{/key}
	{#if narrow.current}
		<Reach fades> {@render row()} </Reach>
	{/if}
</section>

<style>
	.view {
		display: grid;
		grid-template-rows: auto minmax(0, 1fr);
		min-width: 0;
		height: 100%;
	}

	/* The sizes keep the middle, with room for tools on either side. What doesn't fit in the row goes
	   on one of its own. */
	.tools {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		align-content: center;
		gap: 0.25rem 0.5rem;
		min-height: 3rem;
		padding: 0.25rem 0.5rem;
		border-bottom: 1px solid var(--color-gray-200);
	}

	.tool,
	.end {
		flex: 1 0 0;
		min-width: max-content;
	}

	.end {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 0.125rem;
	}

	@media (pointer: coarse) {
		.tools {
			column-gap: 0.375rem;
			padding-inline: 0.25rem;
		}
	}

	/* On a phone they're under the prototype, where a thumb is. What else comes in the row stands
	   between the tools and the end, down to 360 px. */
	.phone {
		--foot: 3.5rem;
		grid-template-rows: minmax(0, 1fr) var(--foot);
	}

	.phone .tools {
		flex: none;
		flex-wrap: nowrap;
		column-gap: 0.25rem;
		height: var(--foot);
		padding-inline: 0.375rem 0.125rem;
		border-top: 1px solid var(--color-gray-200);
		border-bottom: 0;
		background: var(--color-background-100);
		pointer-events: auto;
		touch-action: manipulation;
		user-select: none;
	}

	.phone .tool {
		flex: none;
	}
</style>
