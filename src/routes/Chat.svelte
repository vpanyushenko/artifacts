<script lang="ts">
	import { ArrowUp } from '@lucide/svelte';
	import { onMount } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { ChatComposer, ChatThread, TextareaInput } from 'tglow-ui';
	import { Agents, again, ask, Chat, stop, takeBack } from '#lib/agents/chat.svelte.ts';
	import { isAgent, names } from '#lib/agents/names.ts';
	import type { AgentId, Turn as TurnOf } from '#lib/agents/types.ts';
	import { cutShort } from '#lib/core/step.ts';
	import type { Comment } from '#lib/core/types.ts';
	import Button from '#lib/kit/Button.svelte';
	import Menu from '#lib/kit/Menu.svelte';
	import Notice from '#lib/Notice.svelte';
	import type { Unsent } from '#lib/view/unsent.svelte.ts';
	import Problem from './Problem.svelte';
	import Turn, { ready } from './Turn.svelte';
	import Working from './Working.svelte';

	type Props = {
		/** The prototype it's about. Undefined for a new one, or while they're still being read. */
		id?: string;
		/** Whether what's asked for makes a new prototype. */
		fresh: boolean;
		/** The older version that's open, which a change starts from. Nothing for the newest. */
		from?: number;
		/** The number of the newest version, once there's one. */
		newest?: number;
		/** Where what's written and not sent yet is kept. */
		unsent: Unsent;
		/** The agent picked the last time, if one was. */
		picked?: AgentId;
		onpick: (agent: AgentId) => void;
		/** Called with a new prototype's id, once it's been asked for. */
		onasked: (id: string) => void;
		/** Called with the version to show, or nothing for the newest. */
		onversion: (number?: number) => void;
		/** Called with a comment to show where it was. */
		onshow: (comment: Comment) => void;
	};
	const { id, fresh, from, newest, unsent, picked, onpick, onasked, onversion, onshow }: Props =
		$props();

	const chat = new Chat(() => id);
	const agents = new Agents();

	const working = $derived(chat.turns?.find(({ state }) => state === 'working'));
	const latest = $derived(chat.turns?.findLast(({ began }) => began));
	/** For a screen reader, once a turn ends: what it says as it goes would be read over itself. */
	const news = $derived.by(() => {
		if (!latest || working) return working ? `${names[working.agent]} is at work.` : '';
		if (latest.problem) return latest.problem.says;
		const { version, said, unchecked } = latest;
		const cut = version && unchecked ? `${cutShort} ${unchecked.says}` : '';
		return `${version ? `${ready(latest)}.` : ''} ${said.at(-1) ?? ''} ${cut}`;
	});

	/**
	 * The version a turn that isn't sent yet is for, when that isn't plain: it's for the same one as
	 * the turn right ahead of it, or with nothing ahead, for the newest.
	 */
	function forVersion(turn: TurnOf) {
		const all = chat.turns ?? [];
		const ahead = all
			.slice(0, all.indexOf(turn))
			.findLast(({ state }) => state === 'working' || state === 'waiting');
		return turn.from === (ahead ? ahead.from : newest) ? undefined : turn.from;
	}

	const problemOf = (one: AgentId) => agents.now?.find((agent) => agent.id === one)?.problem;
	// Until one is picked: Claude Code, or the other when only that can be asked.
	const agent = $derived(
		picked ?? (problemOf('claude') && !problemOf('codex') ? 'codex' : 'claude'),
	);
	/** Who a message goes to now, as it says under the box. */
	export const asks = () => agent;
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
		fresh ? 'Ask for a prototype…' : `Ask for a change${from ? ` to version ${from}` : ''}…`,
	);

	async function send() {
		if (off || sending) return;
		const to = about;
		const words = text;
		sending = true;
		write(to, '');
		following = true;
		const sent = await ask(id, { ask: words, agent, from });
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
				{names[agent]} makes the next version. The one you have stays.
			</Notice>
		</div>
	{:else}
		{#key about}
			<ChatThread bind:isFollowing={following} contentClass="flex flex-col gap-5">
				{#each chat.turns as turn (turn.id)}
					<Turn
						{turn}
						{onversion}
						{onshow}
						on={forVersion(turn)}
						onagain={() => change((id) => again(id, turn.id, { agent, from }))}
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
					tip="Send (Enter)"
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
