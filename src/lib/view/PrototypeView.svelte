<script lang="ts">
	import { type Snippet, untrack } from 'svelte';
	import type { Comment, Prototype, Version } from '../core/types.ts';
	import { narrow } from '../narrow.ts';
	import Before from './Before.svelte';
	import { Comments } from './comments.svelte.ts';
	import type { Feed } from './feed.svelte.ts';
	import Icon from './Icon.svelte';
	import Markup from './Markup.svelte';
	import Picker from './Picker.svelte';
	import Send from './Send.svelte';
	import SizePicker from './SizePicker.svelte';
	import Stage from './Stage.svelte';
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

	/** A phone is the size itself. */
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
	let stage = $state<ReturnType<typeof Stage>>();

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

<section aria-label="Prototype">
	<div class="tools">
		<Picker
			legend="Tool"
			options={tools}
			off={drafting ? later : undefined}
			named
			bind:value={
				() => (drafting ? 'use' : tool),
				(picked) => {
					tool = picked;
				}
			}
		/>
		{#if !narrow.current}
			<div class="sizes"><SizePicker bind:size={picked} /></div>
		{/if}
		<div class="end">
			{#if before && (!older || older === before)}
				<Before
					{before}
					on={older === before}
					off={closed ? 'You can do this once the app is back' : undefined}
					onflip={() => onversion(older ? undefined : before)}
				/>
			{/if}
			{#if count || listed}
				<button
					type="button"
					class="list"
					title="All comments"
					aria-label="All comments ({count})"
					aria-controls="comments"
					aria-expanded={listed}
					onclick={() => markup?.toggleList()}
				>
					<Icon name="comment" />{count}
				</button>
			{/if}
			{#key id}
				<Send
					{comments}
					{older}
					{agent}
					by={prototype.working ? (prototype.by ?? 'An agent') : undefined}
					onsaid={(says) => stage?.say(says)}
				/>
			{/key}
			{@render end?.()}
		</div>
	</div>
	{#key id}
		<Stage
			{prototype}
			{version}
			{size}
			{closed}
			onheard={(told) => markup?.heard(told)}
			bind:this={stage}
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
</section>

<style>
	section {
		container-type: inline-size;
		display: grid;
		grid-template-rows: auto minmax(0, 1fr);
		min-width: 0;
		height: 100%;
	}

	/* The sizes keep the middle, with room for tools on either side. */
	.tools {
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		align-items: center;
		min-height: 46px;
		padding: 4px 8px;
		border-bottom: 1px solid var(--line);
	}

	.sizes {
		grid-column: 2;
	}

	.end {
		display: flex;
		grid-column: 3;
		align-items: center;
		justify-self: end;
		gap: 2px;
	}

	.list {
		display: inline-flex;
		align-items: center;
		justify-content: center;

		gap: 5px;
		min-width: 32px;
		height: 32px;
		padding: 0 8px;
		border: 0;
		border-radius: 8px;
		background: none;
		color: var(--muted);
		font: inherit;
		font-size: 0.78125rem;
		font-variant-numeric: tabular-nums;
		font-weight: 500;
		cursor: pointer;
	}

	.list:hover {
		background: var(--surface);
		color: var(--text);
	}

	.list[aria-expanded="true"] {
		background: var(--surface);
		box-shadow: inset 0 0 0 1px var(--line-strong);
		color: var(--text);
	}

	.list:focus-visible {
		border-radius: 8px;
		outline-offset: 2px;
	}

	/* The narrowest half there is has no room for all of it in one row. */
	@container (max-width: 440px) {
		.tools:has(.sizes):has(.list) {
			grid-template-columns: 1fr auto;
			row-gap: 4px;
		}

		.tools:has(.sizes):has(.list) .end {
			grid-column: 1 / -1;
		}
	}

	@media (pointer: coarse) {
		.list {
			min-width: 44px;
			height: 44px;
		}

		/* A small phone has no room for the sizes in the middle. */
		.tools {
			grid-template-columns: auto auto 1fr;
			column-gap: 6px;
			padding-inline: 4px;
		}
	}
</style>
