<script lang="ts">
	import { type Snippet, untrack } from 'svelte';
	import { firstLetter } from '../core/letters.ts';
	import type { Comment, Prototype, Step } from '../core/types.ts';
	import Button from '../kit/Button.svelte';
	import { narrow, touched } from '../narrow.ts';
	import AllComments from './AllComments.svelte';
	import { Comments } from './comments.svelte.ts';
	import type { Feed } from './feed.svelte.ts';
	import History from './History.svelte';
	import Markup from './Markup.svelte';
	import { nameOf, type Opened } from './opened.ts';
	import Picker from './Picker.svelte';
	import Reach from './Reach.svelte';
	import { ready } from './ready.ts';
	import Send from './Send.svelte';
	import SizePicker from './SizePicker.svelte';
	import Stage from './Stage.svelte';
	import { say } from './say.ts';
	import { Seen } from './seen.svelte.ts';
	import type { Size } from './sizes.ts';
	import Trouble from './Trouble.svelte';
	import { type Tool, tools } from './tools.ts';
	import Versions from './Versions.svelte';

	type Props = {
		prototype: Prototype;
		/** The version to show, by its letter, and its step, or the draft of the first. */
		letter?: string;
		step: Step;
		/** The feed it came from. */
		feed: Feed;
		size: Size;
		onversion: (to: Opened) => void;
		/** The agent picked beside it, if one was. */
		agent?: string;
		/** Whether there's no chat beside it, so what came of a message is said here. */
		alone?: boolean;
		/** A comment to show where it was, on the step it was made on. */
		pointed?: { comment: Comment };
		/** What's at the end of its tools. */
		end?: Snippet;
	};
	let {
		prototype,
		letter = firstLetter,
		step,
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

	const id = $derived(prototype.id);
	const { versions } = $derived(prototype);
	const several = $derived(versions.length > 1);
	const closed = $derived(feed.now === 'closed' || feed.now === 'refused');

	// The comments on each version have their own Undo, which holds while another one is open. Their
	// list starts closed.
	const kept = new Map<string, Comments>();
	function commentsOn(version: string) {
		const key = `${id} ${version}`;
		const its =
			kept.get(key) ??
			new Comments(id, version, () => prototype.comments, {
				unsent: feed.unsent,
				now: () => feed.now,
				isWorking: () => prototype.working,
			});
		kept.set(key, its);
		return its;
	}
	const comments = $derived(commentsOn(letter));
	const later = $derived(closed ? `You can do this ${comments.sign.once}` : undefined);
	let stage = $state<ReturnType<typeof Stage>>();
	/** Why each version that can't be opened can't: with the app closed, one whose page isn't here yet. */
	const unopened = $derived.by(() => {
		const why: Record<string, string> = {};
		if (!later) return why;
		for (const { letter, steps } of versions) {
			if (!stage?.has(steps.at(-1)?.page ?? '')) why[letter] = later;
		}
		return why;
	});
	/** What's open, as one value: it changes only when that does, and not with each word of the feed. */
	const at = $derived(`${id} ${letter}`);
	let listed = $derived.by(() => {
		void at;
		return false;
	});
	const newest = $derived(versions.find((one) => one.letter === letter)?.steps.at(-1)?.number);
	const older = $derived(step.number === newest ? undefined : step.number);
	const count = $derived(comments.of(older).length + comments.newOnes(older).length);
	let tool = $state<Tool>('comment');
	/** A comment belongs to a finished page, so a draft can only be used. */
	const drafting = $derived(!newest);
	const onceReady = {
		comment: 'You can comment once it’s ready',
		draw: 'You can draw on it once it’s ready',
	};
	let markup = $state<ReturnType<typeof Markup>>();
	let past = $state<ReturnType<typeof History>>();
	/** Where a phone's sheet starts, from the window's top, while one is open. */
	let sheetTop = $state<number>();
	/** How far down the prototype is moved, so what's written on isn't behind that sheet. */
	let shift = $derived.by(() => {
		void id;
		return 0;
	});

	/** How wide the widest label in the switch between versions is, as it's drawn. */
	let widest = $state(0);

	/**
	 * Whether the tools take two rows, how many versions the switch between them has room for, with the
	 * rest in a menu beside it, and how wide `each` is there, all alike. It's by the width alone, so nothing
	 * moves as a comment or Send comes and goes. One row is for when it holds every version, or five and
	 * the menu. That one is `brief`, without its words, where they'd leave fewer than two versions to
	 * compare. What's left is for words: whether the history is named, `past`, and the tools, `named`, and
	 * how many Send has.
	 */
	const room = $derived.by(() => {
		// In pixels: a tool, the menu of the rest, the other tools with a number and Send, and the size's row
		// but for the versions. Then what the tools' names take, each as wide as the widest, and what `end` holds.
		const [one, menu, tools, under] = touched.current ? [44, 92, 530, 210] : [36, 88, 486, 194];
		const names = 230;
		const others = tools + (alone ? (end ? 160 : 0) : 76);
		// The least a version takes, and what it has with the kit's 10 px on either side of the widest.
		const least = touched.current ? 44 : 32;
		const full = Math.max(least, widest + 20);
		if (narrow.current) {
			// By touch each has 6 px or more on either side, or down to 2 where that keeps three in sight, or two
			// and the menu, which is 44 px there. With a mouse they're lower, and it takes 8 to keep the dot clear
			// of what's written. Send has its arrow alone where its words would leave three with less.
			const wanted = Math.max(least, widest + (touched.current ? 12 : 16));
			const tight = touched.current ? Math.max(least, widest + 4) : wanted;
			const free = width - 3 * one - 24;
			const short = several && free - 102 < Math.min(3, versions.length) * wanted;
			const left = free - (short ? 72 : 102);
			const all = versions.length * (versions.length > 3 ? wanted : tight) <= left;
			const its = all ? left : left - 44;
			const two = Math.min(2, Math.floor(its / tight));
			const most = all ? versions.length : Math.max(1, two, Math.floor(its / wanted));
			const each = Math.min(full, Math.max(tight, Math.floor(its / most)));
			const sends = short ? 'none' : 'least';
			return { most, each, two: false, named: false, sends, past: false, brief: true } as const;
		}
		const each = full;
		const holds = (free: number) => Math.floor((free - 8) / each);
		const fit = (free: number, rest: number) =>
			versions.length <= holds(free) ? versions.length : Math.max(1, holds(free - rest));
		// The history's name, and with one version its step, up to three digits of it.
		const [name, its] = [68, several ? 0 : 48];
		const beside = width - others - its;
		const isOne = several
			? versions.length <= holds(beside) || holds(beside - menu) >= 5
			: beside >= 0;
		const free = isOne ? beside : width - under - its;
		const brief = several && fit(free, menu) < 2;
		const more = brief ? 44 : menu;
		const most = Math.min(9, fit(free, more));
		const spare = several ? free - most * each - 16 - (most < versions.length ? more : 0) : free;
		// The history's name comes first, then the tools', then Send's words.
		const past = spare > name;
		const named = isOne && spare - name > names;
		const words = isOne ? spare - name - names : 0;
		// With the divider pulled close, the first of two rows holds no words of Send's at all.
		const fewest = !isOne && width < 380 ? 'none' : 'least';
		const sends = words > 180 ? 'all' : words > 80 ? 'some' : fewest;
		return { most, each, two: !isOne, named, sends, past, brief } as const;
	});

	const noList = $derived(closed && !markup ? `You can see them ${comments.sign.once}` : undefined);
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

	// The agent's answers open by themselves as they come, but not those that were there already. Those
	// that came to another version meanwhile open with it. One sent again is answered again, in another
	// message.
	const answersIn = (all: Comment[]) =>
		all.filter(({ answer }) => answer).map((one) => `${one.id} ${one.sent?.in}`);
	const answers = $derived(answersIn(comments.of(older)));
	let known: { of: string; answers: Set<string> } | undefined;
	$effect(() => {
		// Those there as it opens are seen on every version, not only on the one that's open.
		const seen =
			known?.of === id ? known.answers : new Set(untrack(() => answersIn(prototype.comments)));
		known = { of: id, answers: seen };
		if (markup?.of() !== letter) return;
		const isNews = answers.some((one) => !seen.has(one));
		for (const one of answers) seen.add(one);
		if (isNews) untrack(() => markup?.showList());
	});

	// On to what came first of a message, from the step it was asked on, wherever that was done: what
	// came of an older step, or a new version. Not while something's being written about this one.
	let met: { of: string; came?: string } | undefined;
	$effect(() => {
		const { came } = prototype;
		const isNews = met?.of === id && came && came.of !== met.came;
		met = { of: id, came: came?.of ?? (met?.of === id ? met.came : undefined) };
		if (!isNews || !came.from) return;
		const { from, to } = came;
		untrack(() => {
			if (letter !== from.version || (older && older !== from.step)) return;
			const isNew = to.version !== letter;
			const isWriting =
				markup?.isBusy() || feed.unsent.of(id).some((one) => one.id === 'chat' && one.words);
			if (isNew ? !isWriting : older) onversion({ version: to.version });
		});
	});

	// Those with a step that's new here, but for the one that's open. When that one's open at an older step,
	// its newest is still new once another is opened.
	const seen = new Seen();
	const fresh = $derived(versions.filter((one) => one.letter !== letter && seen.isNew(id, one)));
	$effect(() => {
		const now = [id, versions, older ? undefined : letter] as const;
		untrack(() => seen.see(...now));
	});
	/** The same in words, where there's no chat to say it. */
	const news = $derived(
		fresh
			.map(({ letter, steps }) => ({ version: letter, step: steps.at(-1)?.number ?? 1 }))
			.map((one) => ready(one, undefined, true))
			.join(', '),
	);

	// What didn't come of a message, and why, until it's closed here or the next is sent.
	const told = $derived.by(() => {
		const { trouble, unchanged } = prototype;
		return trouble || unchanged ? `${id} ${JSON.stringify([trouble, unchanged])}` : '';
	});
	let shut = $state('');
	$effect(() => {
		if (!told) shut = '';
	});
</script>

{#snippet which()}
	{#if several}
		<!-- Which one has the last place is of this prototype alone. -->
		{#key id}
			<Versions
				{versions}
				{letter}
				{older}
				fresh={fresh.map((one) => one.letter)}
				comments={prototype.comments}
				most={room.most}
				each={room.each}
				bind:widest
				chips={!narrow.current}
				brief={room.brief}
				off={unopened}
				{onversion}
			/>
		{/key}
	{/if}
	{#if !narrow.current}
		<History
			{prototype}
			{letter}
			{older}
			off={later}
			named={room.past}
			outlined
			{onversion}
			bind:this={past}
		/>
	{/if}
{/snippet}

{#snippet row()}
	<div class={['tools', { two: room.two }]} data-controls="medium">
		<div class="tool">
			<Picker
				legend="Tool"
				options={tools}
				off={drafting ? onceReady : undefined}
				named={room.named}
				bind:value={
					() => (drafting ? 'use' : tool),
					(picked) => {
						tool = picked;
					}
				}
			/>
		</div>
		{#if several || !narrow.current}
			<div class="which">{@render which()}</div>
		{/if}
		{#if !narrow.current}
			<div class="size"><SizePicker bind:size={picked} /></div>
		{/if}
		<div class="end">
			{#if !narrow.current}
				<AllComments {...all} />
			{/if}
			{#key at}
				<Send
					{comments}
					{older}
					{agent}
					by={prototype.working ? (prototype.by ?? 'An agent') : undefined}
					room={room.sends}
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
	{#if alone}
		<p class="sr-only" role="status">{news}</p>
	{/if}
	{#if !narrow.current}
		{@render row()}
	{/if}
	{#key id}
		<Stage
			{prototype}
			{letter}
			{step}
			{size}
			fills={narrow.current}
			{shift}
			standing={feed.now}
			bind:this={stage}
			onheard={(told) => markup?.heard(told)}
		>
			{#snippet over(shown)}
				{#key shown.version}
					<Markup
						{...shown}
						comments={commentsOn(shown.version)}
						{size}
						{drafting}
						{pointed}
						bind:tool
						bind:listed
						bind:shift
						bind:sheetTop
						bind:this={markup}
					/>
				{/key}
				{#if shown.older && shown.version === letter && newest}
					<div
						class="back"
						style:left="{shown.bounds.x + shown.bounds.width / 2}px"
						style:top="{shown.bounds.y + shown.bounds.height}px"
					>
						<Button
							theme="solid"
							size="medium"
							label="Back to {nameOf({ version: letter, step: newest }, several)}"
							off={unopened[letter]}
							class="rounded-full px-4 shadow-lg"
							onclick={() => {
								// This button goes, and would take the focus with it.
								past?.focus();
								onversion({ version: letter });
							}}
						/>
					</div>
				{/if}
				{#if alone && told && told !== shut}
					<Trouble
						trouble={prototype.trouble}
						unchanged={prototype.unchanged}
						bounds={narrow.current ? undefined : shown.bounds}
						{sheetTop}
						{several}
						onclose={() => {
							shut = told;
						}}
					/>
				{/if}
			{/snippet}
		</Stage>
	{/key}
	{#if narrow.current}
		<Reach yields> {@render row()} </Reach>
	{/if}
</section>

<style>
	.view {
		display: grid;
		grid-template-rows: auto minmax(0, 1fr);
		min-width: 0;
		height: 100%;
	}

	/* What picks the page keeps the middle, with room for tools on either side. What doesn't fit in the row goes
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

	.which {
		display: flex;
		flex: none;
		align-items: center;
		gap: 0.5rem;
	}

	/* In a narrow window what picks the page is under the other tools, and nothing wraps by itself. */
	.two {
		display: grid;
		grid-template: "tool end" auto "which size" auto / minmax(0, 1fr) auto;
		column-gap: 0.25rem;
	}

	.two .tool {
		grid-area: tool;
	}

	.two .which {
		grid-area: which;
	}

	.two .size {
		grid-area: size;
		justify-self: end;
	}

	.two .end {
		grid-area: end;
	}

	/* On the stage's foot, over the older step it's the way back from. */
	.back {
		position: absolute;
		z-index: 2;
		translate: -50% calc(-100% - 0.75rem);
		pointer-events: auto;
	}

	@media (pointer: coarse) {
		.which {
			column-gap: 0.375rem;
		}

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
		-webkit-user-select: none;
		user-select: none;
	}

	.phone .tool {
		flex: none;
	}
</style>
