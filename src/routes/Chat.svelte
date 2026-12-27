<script lang="ts">
	import { ArrowUp } from '@lucide/svelte';
	import { onMount, untrack } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { ChatComposer, ChatThread, TextareaInput } from 'tglow-ui';
	import { Agents, again, ask, Chat, stop, takeBack } from '#lib/agents/chat.svelte.ts';
	import { isAgent, names } from '#lib/agents/names.ts';
	import type { AgentId, Turn as TurnOf } from '#lib/agents/types.ts';
	import { firstLetter } from '#lib/core/letters.ts';
	import { atName, cutShort, stepName } from '#lib/core/step.ts';
	import type { Comment, Version } from '#lib/core/types.ts';
	import Button from '#lib/kit/Button.svelte';
	import Menu from '#lib/kit/Menu.svelte';
	import Notice from '#lib/Notice.svelte';
	import type { Goings } from '#lib/view/going.svelte.ts';
	import { nameOf, type Opened } from '#lib/view/opened.ts';
	import { goneBefore, notChanged, ready, still } from '#lib/view/ready.ts';
	import type { Unsent } from '#lib/view/unsent.svelte.ts';
	import Problem from './Problem.svelte';
	import Turn from './Turn.svelte';
	import Working from './Working.svelte';

	type Props = {
		/** The prototype it's about. Undefined for a new one, or while they're still being read. */
		id?: string;
		/** Whether what's asked for makes a new prototype. */
		fresh: boolean;
		/** Its versions, once there's one. */
		versions: Version[];
		/** The one that's open, which a change goes to, and its step when that's an older one. */
		opened?: Opened;
		/** Where what's written and not sent yet is kept. */
		unsent: Unsent;
		/** Hears that a message is being written, which holds back the comments on what it's about, and who's asked. */
		going: Goings;
		/** The agent picked the last time, if one was. */
		picked?: AgentId;
		onpick: (agent: AgentId) => void;
		/** Called with a new prototype's id, once it's been asked for. */
		onasked: (id: string) => void;
		/** Called with what to show. */
		onversion: (to: Opened) => void;
		/** Called with a comment to show where it was. */
		onshow: (comment: Comment) => void;
	};
	const {
		id,
		fresh,
		versions,
		opened,
		unsent,
		going,
		picked,
		onpick,
		onasked,
		onversion,
		onshow,
	}: Props = $props();

	const chat = new Chat(() => id);
	const agents = new Agents();

	const working = $derived(chat.turns?.find(({ state }) => state === 'working'));
	const latest = $derived(chat.turns?.findLast(({ began }) => began));
	const several = $derived(versions.length > 1);
	/**
	 * Whether what came of each message names its version. That's so once there were ever several, as
	 * what was said of one doesn't change when it's removed, and from the first of those being made.
	 */
	const named = $derived(
		several ||
			chat.turns?.some(({ on, made = [], making }) => {
				const isOther = [on, ...made].some((at) => at && at.version !== firstLetter);
				return Boolean(making) || isOther;
			}) === true,
	);
	/** What a message is for, as far as that has to be told. */
	const target = $derived(opened && nameOf(opened, several));
	/** For a screen reader, once a turn ends: what it says as it goes would be read over itself. */
	const news = $derived.by(() => {
		if (!latest || working) return working ? `${names[working.agent]} is at work.` : '';
		const { made = [], same = [], removed = [], left = [], said, problem, on } = latest;
		const is = [
			...made.map((one) => `${ready(one, on, named)}.`),
			...same.map((one) => `${still(one)}.`),
			...(removed.length ? [goneBefore(removed)] : []),
			...(left.length ? [notChanged(left)] : []),
		];
		if (problem) return [...is, problem.says].join(' ');
		const cut = made.find(({ unchecked }) => unchecked)?.unchecked;
		return [...is, said.at(-1), cut && `${cutShort} ${cut.says}`].filter(Boolean).join(' ');
	});

	/**
	 * What a turn that isn't sent yet is for, when that isn't plain: which of several versions, and its
	 * step when that's not the one the turn ahead of it starts from, or with nothing ahead, the newest.
	 */
	function forWhich({ id: of, on }: TurnOf) {
		if (!on) return;
		const all = chat.turns ?? [];
		const ahead = all
			.slice(
				0,
				all.findIndex((one) => one.id === of),
			)
			.findLast(
				(one) =>
					(one.state === 'working' || one.state === 'waiting') && one.on?.version === on.version,
			);
		const newest = versions.find(({ letter }) => letter === on.version)?.steps.at(-1)?.number;
		const isPlain = on.step === (ahead?.on?.step ?? newest);
		if (!several) return isPlain ? undefined : stepName(on.step);
		return isPlain ? on.version : atName(on);
	}

	const problemOf = (one: AgentId) => agents.now?.find((agent) => agent.id === one)?.problem;
	// Until one is picked: Claude Code, or the other when only that can be asked.
	const agent = $derived(
		picked ?? (problemOf('claude') && !problemOf('codex') ? 'codex' : 'claude'),
	);
	// Comments go to who's asked here, too. Until they've been looked up, that isn't known.
	$effect(() => {
		if (picked || agents.now) going.pick(agent);
	});
	const problem = $derived(problemOf(agent));
	const items = $derived(
		Object.entries(names).map(([one, label]) => ({
			id: one,
			label,
			checked: one === agent,
			detail: isAgent(one) ? problemOf(one)?.says : undefined,
		})),
	);

	let box: HTMLTextAreaElement | undefined;
	export const focus = () => box?.focus();
	onMount(() => {
		agents.look();
		focus();
	});

	/** Changes a turn here. The button pressed for it goes, and would take the focus with it. */
	function change(does: (id: string) => void) {
		if (!id) return;
		does(id);
		focus();
	}

	/** What's written and not sent yet is kept with the prototype it's for. */
	const about = $derived(id ?? '');
	const keptFor = (prototype: string) =>
		unsent.of(prototype).find((one) => one.id === 'chat')?.words ?? '';
	const write = (prototype: string, words: string) =>
		unsent.write(prototype, { id: 'chat', words });
	const writes = (is: boolean) => id && going.doing(id, 'chat', is, opened?.version);
	// What's being written is about another version once that's opened. Another prototype has its own words.
	$effect(() => {
		const version = opened?.version;
		if (id) untrack(() => going.about(id, version));
	});
	$effect(() => {
		const of = id;
		return () => {
			if (of) going.doing(of, 'chat', false);
		};
	});
	const text = $derived(keptFor(about));
	let sending = $state(false);
	/**
	 * Whether the chat keeps to its end: until it's scrolled up, and again with each message sent.
	 * Another prototype's chat opens at its end.
	 */
	let following = $derived.by(() => {
		void about;
		return true;
	});
	/** The prototypes whose last message wasn't sent. */
	const failed = new SvelteSet<string>();
	/** Why nothing can be sent now. */
	const off = $derived.by(() => {
		if (problem) return problem.says;
		if (!known) return 'The chat is still opening';
		return text.trim() ? undefined : 'Write a message first';
	});
	/** Whether it's known yet what a message would be about. */
	const known = $derived(Boolean(id) || fresh);
	const hint = $derived(
		fresh ? 'Ask for a prototype…' : `Ask for a change${target ? ` to ${target}` : ''}…`,
	);

	async function send() {
		if (off || sending) return;
		const to = about;
		const words = text;
		sending = true;
		write(to, '');
		writes(false);
		following = true;
		const sent = await ask(id, { ask: words, agent, ...opened });
		sending = false;
		if (sent) failed.delete(to);
		else failed.add(to);
		if (!sent) {
			if (!keptFor(to)) write(to, words);
		} else if (!to) onasked(sent);
	}

	function press(event: KeyboardEvent) {
		if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
		event.preventDefault();
		send();
	}
</script>

<svelte:window
	onfocus={() => {
		// It can have been put right in the meantime.
		if (agents.now?.some((one) => one.problem)) agents.look();
	}}
/>

<section
	class="chat h-full bg-background-100"
	aria-label="Chat with your agent"
	aria-busy={!chat.turns || !agents.now}
>
	{#if fresh}
		<div class="grid overflow-auto p-6">
			<Notice title="What do you want to make?">
				An app, a site, a presentation: say what it's for, and {names[agent]} makes it on the right.
			</Notice>
		</div>
	{:else if chat.turns && !chat.turns.length}
		<div class="grid overflow-auto p-6">
			<Notice title="Ask for a change">
				{names[agent]} makes its next step, or more versions to compare. What you have stays.
			</Notice>
		</div>
	{:else}
		{#key about}
			<ChatThread bind:isFollowing={following} contentClass="flex flex-col gap-5">
				{#each chat.turns as turn (turn.id)}
					<Turn
						{turn}
						{versions}
						{named}
						{onversion}
						{onshow}
						which={forWhich(turn)}
						onagain={() => change((id) => again(id, turn.id, { agent, ...opened }))}
						ontakeback={() => change((id) => takeBack(id, turn.id))}
					/>
				{/each}
			</ChatThread>
		{/key}
	{/if}

	<p class="sr-only" role="status">{news}</p>

	<form
		class="@container grid grid-cols-[minmax(0,1fr)] gap-2 px-3 pt-2 pb-1.5"
		onsubmit={(event) => {
			event.preventDefault();
			send();
		}}
	>
		{#if working}
			{#key working.id}
				<Working turn={working} onstop={() => change(stop)} />
			{/key}
		{/if}
		{#if problem}
			<p class="px-1 text-gray-900"><Problem {problem} /></p>
		{:else if failed.has(about)}
			<p class="px-1 text-gray-900">That wasn't sent. Try again.</p>
		{/if}
		<ChatComposer>
			<div class="flex items-end gap-1 p-1">
				<TextareaInput
					rows={1}
					aria-label="Message to {names[agent]}"
					bind:value={
						() => text,
						(now) => {
							write(about, now);
							writes(Boolean(now.trim()));
						}
					}
					onkeydown={press}
					class={[
						'field-sizing-content max-h-50 resize-none bg-transparent px-2 py-1 shadow-none',
						'ring-0 focus:ring-0 focus-visible:ring-0',
						'pointer-coarse:py-2.5 pointer-coarse:text-base',
					].join(' ')}
					{@attach (node: HTMLTextAreaElement) => {
						box = node;
					}}
					{@attach (node: HTMLTextAreaElement) => {
						// The kit's field would keep the first one it's given.
						node.placeholder = hint;
					}}
				/>
				<Button
					type="submit"
					theme="solid"
					ariaLabel="Send"
					tip={several && target ? `Change ${target} (Enter)` : 'Send (Enter)'}
					{off}
					class="h-8 min-w-8 rounded-full"
				>
					<ArrowUp class="size-4" />
				</Button>
			</div>
		</ChatComposer>
		<Menu
			name="Agent"
			label={names[agent]}
			{items}
			up
			onopen={agents.look}
			onpick={(one) => {
				if (isAgent(one)) onpick(one);
			}}
		/>
	</form>
</section>

<style>
	.chat {
		display: grid;
		grid-template-rows: minmax(0, 1fr) auto;
		grid-template-columns: minmax(0, 1fr);
	}
</style>
