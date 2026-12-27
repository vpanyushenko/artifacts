<script lang="ts">
	import { type Snippet, untrack } from 'svelte';
	import { Marker } from 'tglow-ui';
	import { firstLetter } from '../core/letters.ts';
	import type { Comment, Prototype, Step } from '../core/types.ts';
	import Button from '../kit/Button.svelte';
	import { narrow, touched } from '../narrow.ts';
	import AllComments from './AllComments.svelte';
	import CommentButton from './CommentButton.svelte';
	import { Comments } from './comments.svelte.ts';
	import FirstTime from './FirstTime.svelte';
	import type { Feed } from './feed.svelte.ts';
	import History from './History.svelte';
	import Markup from './Markup.svelte';
	import { leaves } from './Over.svelte';
	import { nameOf, type Opened } from './opened.ts';
	import { ready } from './ready.ts';
	import SizePicker from './SizePicker.svelte';
	import Stage from './Stage.svelte';
	import Steps from './Steps.svelte';
	import { say } from './say.ts';
	import { Seen } from './seen.svelte.ts';
	import { shownOf } from './shown.ts';
	import type { ViewSize } from './sizes.ts';
	import Tools from './Tools.svelte';
	import Trouble from './Trouble.svelte';
	import { Timeline } from './timeline.svelte.ts';
	import VersionSwitch from './VersionSwitch.svelte';
	import { nextOf, toldOf } from './waits.ts';

	type Props = {
		prototype: Prototype;
		/** The version to show, by its letter, and its step, or the draft of the first. */
		letter?: string;
		step: Step;
		/** The feed it came from. */
		feed: Feed;
		size: ViewSize;
		onversion: (to: Opened) => void;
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
				goings: feed.going,
			});
		kept.set(key, its);
		return its;
	}
	const comments = $derived(commentsOn(letter));
	const later = $derived(closed ? `You can do this ${comments.sign.once}` : undefined);
	/** How those that aren't sent yet stand, on all of its versions: they go by themselves. */
	const going = $derived(feed.going.of(id));
	/** That in words, said once: not again each time the wait starts over. */
	let wait = $state('');
	$effect(() => {
		wait = going ? (toldOf(going) ?? untrack(() => wait)) : '';
	});
	async function change(done: Promise<boolean>) {
		if (!(await done)) say('That wasn’t done. Check that artifacts is open, then try again.');
	}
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
	let commenting = $state(true);
	/** Whether the next comment is drawn with no key held. It's for the version that's open. */
	let drawing = $derived.by(() => {
		void at;
		return false;
	});
	/** A comment belongs to a finished page, so a draft can only be looked at and used. */
	const drafting = $derived(!newest);
	let markup = $state<ReturnType<typeof Markup>>();
	let past = $state<ReturnType<typeof History>>();
	/** Its history, as the pages of its steps, one behind the other. */
	const timeline = new Timeline();
	let steps = $state<ReturnType<typeof Steps>>();
	/** That, for the button that opens it. */
	const history = {
		/** The step in front, while it's open. */
		get front() {
			const its = versions.find((one) => one.letter === letter)?.steps;
			return timeline.isOpen ? its?.[timeline.front]?.number : undefined;
		},
		toggle: () => steps?.toggle(),
	};
	// What's opened over the page wants it in its place.
	$effect(() => {
		void [commenting, listed, pointed];
		untrack(() => steps?.back());
	});
	// Another prototype has a stage of its own.
	$effect.pre(() => {
		void id;
		untrack(() => timeline.end());
	});
	/** Where a phone's sheet starts, from the window's top, while one is open. */
	let sheetTop = $state<number>();
	/** On a phone, the round button and its panel: where that one starts, while it's open. */
	let tools = $state<ReturnType<typeof Tools>>();
	let toolsTop = $state<number>();
	/** Where a notice over the prototype ends, from the window's top, while there's one. */
	let noticeEnd = $state<number>();
	let view = $state<HTMLElement>();
	/** How far down the prototype is moved, so what's written on isn't behind that sheet. */
	let shift = $derived.by(() => {
		void id;
		return 0;
	});

	/** Whether a finger or the mouse is down on the prototype itself. */
	let isPressed = $state(false);
	$effect(() => {
		if (!isPressed) return;
		// That it's up again may never be heard, as when the prototype keeps it to itself.
		const over = setTimeout(() => {
			isPressed = false;
		}, 10_000);
		return () => clearTimeout(over);
	});
	/** Whether someone's in the middle of something on the page that shows, so it doesn't change now. */
	const holds = $derived(isPressed || (markup?.isHeld() ?? false));

	/** How wide the widest label in the switch between versions is, as it's drawn. */
	let widest = $state(0);

	/**
	 * Whether the tools take two rows, and whether the versions stand side by side, `each` as wide, or one
	 * button lists them: `isList`. It's by the width alone, so nothing moves as comments wait and go. What's
	 * left is for words: first the names of the Comment button, the size and the history, and then who's at
	 * work, `says`.
	 */
	const room = $derived.by(() => {
		// In pixels: a button that's its icon alone, a number of comments with “On it”, the row but for the
		// versions, and in two rows the second but for them. Then what a name adds to its button.
		const [button, state, row, under] = touched.current ? [44, 130, 316, 128] : [36, 126, 318, 136];
		const names = { comment: 78, size: 65, past: 66 };
		// The least a version takes, and what it has with the kit's 10 px on either side of the widest.
		const least = touched.current ? 44 : 32;
		const full = Math.max(least, widest + 20);
		// Two or three stand side by side where each is whole. The button has its sides, its arrow and how many
		// are new beside the widest. With one version, the history has its step, up to three digits of it.
		const all = versions.length * full + 8;
		const isList = several && (versions.length > 3 || all > width - under);
		const its = several ? (isList ? widest + 93 : all) : 48;
		const ends = alone ? (end ? 160 : 0) : 76;
		const spare = width - row - ends - its;
		const two = spare < 0;
		const first = two ? width - button - state - ends - 20 : spare;
		const second = two ? width - under - its : spare - names.comment;
		const named = {
			comment: first >= names.comment,
			size: second >= names.size,
			past: second >= names.size + names.past,
		};
		const says = !two && second - names.size - names.past > 100;
		return { each: full, isList, two, named, says };
	});

	const noList = $derived(closed && !markup ? `You can see them ${comments.sign.once}` : undefined);
	/** All its comments, and their list. */
	const all = {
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
	// message. While more wait to go the person is still at it, and the list would be in their way.
	const answersIn = (all: Comment[]) =>
		all.filter(({ answer }) => answer).map((one) => `${one.id} ${one.sent?.in}`);
	const answers = $derived(answersIn(comments.of(older)));
	let known: { of: string; answers: Set<string> } | undefined;
	$effect(() => {
		// Those there as it opens are seen on every version, not only on the one that's open.
		const seen =
			known?.of === id ? known.answers : new Set(untrack(() => answersIn(prototype.comments)));
		known = { of: id, answers: seen };
		// Under the history or a phone's panel it would be in the way, so it waits for those.
		if (markup?.of() !== letter || timeline.isShown || toolsTop !== undefined) return;
		const isNews = answers.some((one) => !seen.has(one));
		for (const one of answers) seen.add(one);
		if (isNews) untrack(() => !going && markup?.showList());
	});

	// On to what came first of a message, from the step it was asked on, wherever that was done: what
	// came of an older step, or a new version. Not while something's being written about this one: then
	// it goes on from an older step once that's done, and stays on a version. Nor under a finger.
	let met: { of: string; came?: string } | undefined;
	let next = $state.raw<{ from: string; version: string }>();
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
			if (isNew ? !isWriting : older) next = { from: `${at} ${older}`, version: to.version };
		});
	});
	$effect(() => {
		if (!next || holds || timeline.isShown) return;
		const { from, version } = next;
		next = undefined;
		untrack(() => from === `${at} ${older}` && onversion({ version }));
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
	// Why comments couldn't go, where no message says it: with nobody signed in, none was sent.
	const unsent = $derived.by(() => {
		const { why } = going ?? {};
		return closed || !why || why.inChat || why.byPerson ? '' : `${id} ${why.says}`;
	});
	let shut = $state('');
	$effect(() => {
		if (!told && !unsent) shut = '';
	});

	/** What a phone's tools stay clear of at the top. A notice gives way to their panel, as far as it can. */
	const start = $derived.by(() => {
		// The bar over it goes as the window gets narrow.
		void width;
		return view?.getBoundingClientRect().top ?? 0;
	});
	const above = $derived(Math.max(noticeEnd ?? 0, start));
	/** What they have over the prototype's foot, in pixels. The way back to the newest step is over that. */
	const lift = $derived(toolsTop === undefined ? 0 : innerHeight - toolsTop);
</script>

{#snippet row()}
	<div class={['tools', { two: room.two }]} data-controls="medium">
		<div class="tool">
			<CommentButton
				bind:commenting
				{drawing}
				named={room.named.comment}
				off={drafting ? 'You can comment once it’s ready' : undefined}
			/>
		</div>
		<div class="which">
			<!-- Another prototype's step isn't a new one of this. -->
			{#key id}
				{#if several}
					<VersionSwitch
						{versions}
						{letter}
						{older}
						fresh={fresh.map((one) => one.letter)}
						comments={prototype.comments}
						each={room.each}
						isList={room.isList}
						off={unopened}
						{onversion}
						bind:widest
					/>
				{/if}
				<History
					{prototype}
					{letter}
					{older}
					off={timeline.isOpen ? undefined : later}
					front={history.front}
					onback={history.toggle}
					named={room.named.past}
					outlined
					{onversion}
					bind:this={past}
				/>
			{/key}
		</div>
		<div class="size"><SizePicker bind:size={picked} named={room.named.size} /></div>
		<div class="end">
			{#if prototype.working}
				<!-- First, so nothing beside it moves as it comes and goes. -->
				<p
					role="status"
					class="flex items-center gap-2 px-1.5 text-sm whitespace-nowrap text-gray-900"
				>
					<Marker color="primary" animation="pulse" />
					{room.says ? `${prototype.by ?? 'An agent'} is on it` : 'On it'}
				</p>
			{/if}
			<AllComments {...all} />
			{@render end?.()}
		</div>
	</div>
{/snippet}

<section
	aria-label="Prototype"
	class={['view', { phone: narrow.current }]}
	bind:clientWidth={width}
	bind:this={view}
>
	{#if alone}
		<p class="sr-only" role="status">{news}</p>
	{/if}
	<p class="sr-only" role="status">{wait}</p>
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
			{holds}
			{timeline}
			bind:this={stage}
			onheard={(told) => {
				if (told.pressed !== undefined) isPressed = told.pressed;
				markup?.heard(told);
			}}
		>
			{#snippet around(its)}
				<Steps
					{prototype}
					{letter}
					asked={step}
					{...its}
					{timeline}
					scrolled={() => stage?.scrolled() ?? []}
					has={(page) => stage?.has(page) ?? false}
					off={later}
					closes={narrow.current}
					onversion={(to) => {
						// What's being written is on the step it was begun on, and is kept there.
						markup?.leave();
						onversion(to);
					}}
					onleave={() => (tools ?? past)?.focus()}
					bind:this={steps}
				/>
			{/snippet}
			{#snippet over(shown)}
				{#key shown.version}
					<Markup
						{...shown}
						comments={commentsOn(shown.version)}
						newest={versions.find((one) => one.letter === shown.version)?.steps.at(-1)?.number}
						{size}
						{drafting}
						{pointed}
						bind:commenting
						bind:drawing
						bind:listed
						bind:shift
						bind:sheetTop
						bind:this={markup}
					/>
				{/key}
				{#if shown.older && shown.version === letter && newest}
					<div
						class={['back', { over: lift }]}
						style:left="{shown.bounds.x + shown.bounds.width / 2}px"
						style:top="{shown.bounds.y + shown.bounds.height}px"
						style:--lift="{lift}px"
					>
						<Button
							theme="solid"
							size="medium"
							label="Back to {nameOf({ version: letter, step: newest }, several)}"
							off={unopened[letter]}
							class="rounded-full px-4 shadow-lg"
							onclick={() => {
								// This button goes, and would take the focus with it.
								(tools ?? past)?.focus();
								onversion({ version: letter });
							}}
						/>
					</div>
				{/if}
				{const place = $derived({
					bounds: narrow.current ? undefined : shown.bounds,
					sheetTop: sheetTop ?? toolsTop,
					onend: (end?: number) => {
						noticeEnd = end;
					},
				})}
				{#if going?.is === 'new' && !closed && !markup?.isWriting()}
					<FirstTime {...place} to={going.to} ontold={() => change(feed.going.told())} />
				{:else if unsent && unsent !== shut}
					<Trouble
						{...place}
						trouble={going?.why}
						title="Not sent."
						then={going?.why && nextOf(going.why)}
						{several}
						onclose={() => {
							shut = unsent;
						}}
					/>
				{:else if alone && told && told !== shut}
					<Trouble
						{...place}
						trouble={prototype.trouble}
						unchanged={prototype.unchanged}
						then={going?.why && nextOf(going.why)}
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
		{#key id}
			<Tools
				{prototype}
				all={shownOf(versions, {
					letter,
					older,
					fresh: fresh.map((one) => one.letter),
					comments: prototype.comments,
				})}
				{letter}
				{older}
				off={unopened}
				closed={later}
				whyNot={({ page }) => (stage?.has(page) ? undefined : later)}
				bind:commenting
				{drawing}
				{drafting}
				comments={all}
				standing={feed.now}
				isAway={sheetTop !== undefined || timeline.isOpen || (markup?.isTracing() ?? false)}
				{above}
				free={start + leaves}
				bind:top={toolsTop}
				bind:this={tools}
				{onversion}
				onhistory={history.toggle}
			/>
		{/key}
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
		translate: -50% calc(-100% - 0.75rem - var(--lift));
		transition: translate var(--motion-spring-snappy-duration) var(--motion-spring-snappy);
		pointer-events: auto;
	}

	/* A phone's panel is under it, and what closes that isn't over it. */
	.over {
		z-index: 4;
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

	/* On a phone the prototype has all of it, and its tools are over that. */
	.phone {
		grid-template-rows: minmax(0, 1fr);
	}
</style>
