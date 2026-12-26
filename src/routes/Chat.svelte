<script lang="ts">
	import { onMount } from 'svelte';
	import { Agents, again, ask, Chat, stop, takeBack } from '#lib/agents/chat.svelte.ts';
	import { isAgent, names } from '#lib/agents/names.ts';
	import type { AgentId, Turn as TurnOf } from '#lib/agents/types.ts';
	import type { Comment } from '#lib/core/types.ts';
	import Menu from '#lib/Menu.svelte';
	import Notice from '#lib/Notice.svelte';
	import type { Unsent } from '#lib/view/unsent.svelte.ts';
	import Problem from './Problem.svelte';
	import Turn, { cutShort, ready } from './Turn.svelte';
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
		return `${version ? ready(latest) : ''} ${said.at(-1) ?? ''} ${cut}`;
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

	let box: HTMLTextAreaElement;
	export const focus = () => box.focus();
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
	let failed = $state(false);
	/** Whether it's known yet what a message would be about. */
	const known = $derived(Boolean(id) || fresh);

	async function send() {
		if (!text.trim() || problem || sending || !known) return;
		const to = about;
		const words = text;
		sending = true;
		write(to, '');
		const sent = await ask(id, { ask: words, agent, from });
		sending = false;
		failed = !sent;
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

<section aria-label="Chat with your agent" aria-busy={!chat.turns || !agents.now}>
	{#if fresh}
		<div class="empty">
			<Notice title="What do you want to make?">
				An app, a site, a presentation: say what it's for, and {names[agent]} makes it on the right.
			</Notice>
		</div>
	{:else if chat.turns && !chat.turns.length}
		<div class="empty">
			<Notice title="Ask for a change">
				{names[agent]} makes the next version. The one you have stays.
			</Notice>
		</div>
	{:else}
		<div class="talk">
			<div>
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
			</div>
		</div>
	{/if}

	<p class="news" role="status">{news}</p>

	<form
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
			<p class="problem"><Problem {problem} /></p>
		{:else if failed}
			<p class="problem">That wasn't sent. Try again.</p>
		{/if}
		<div class="box">
			<textarea
				rows="1"
				aria-label="Message to {names[agent]}"
				placeholder={fresh
					? 'Ask for a prototype…'
					: `Ask for a change${from ? ` to version ${from}` : ''}…`}
				bind:this={box}
				bind:value={
					() => text,
					(now) => {
						write(about, now);
					}
				}
				onkeydown={press}
			></textarea>
			<button
				type="submit"
				aria-label="Send"
				title="Send"
				disabled={!text.trim() || Boolean(problem) || sending || !known}
			>
				<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 12.5v-9M4 7.5l4-4 4 4" /></svg>
			</button>
		</div>
		<div class="agent">
			<Menu
				name="Agent"
				{items}
				up
				onopen={agents.look}
				onpick={(one) => {
					if (isAgent(one)) onpick(one);
				}}
			>
				{names[agent]}
			</Menu>
		</div>
	</form>
</section>

<style>
	section {
		display: grid;
		grid-template-rows: minmax(0, 1fr) auto;
		grid-template-columns: minmax(0, 1fr);
		height: 100%;
		font-size: 0.84375rem;
	}

	.empty {
		display: grid;
		overflow: auto;
		padding: 1.5rem;
		font-size: 1rem;
	}

	/* Upside down, it keeps to its end as more is said, and stays put once it's scrolled up. */
	.talk {
		display: flex;
		flex-direction: column-reverse;
		overflow: auto;
	}

	.talk > div {
		display: grid;
		gap: 18px;
		margin-bottom: auto;
		padding: 14px;
	}

	.news {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: 0;
		overflow: hidden;
		clip-path: inset(50%);
	}

	form {
		display: grid;
		gap: 8px;
		grid-template-columns: minmax(0, 1fr);
		padding: 8px 12px 6px;
	}

	.problem {
		margin: 0;
		padding-inline: 4px;
		color: var(--muted);
		font-size: 0.78125rem;
	}

	.box {
		display: flex;
		align-items: end;
		gap: 4px;
		padding: 4px;
		border: 1px solid var(--line-strong);
		border-radius: 12px;
		background: var(--background);
	}

	.box:has(textarea:focus) {
		border-color: var(--focus);
		box-shadow: 0 0 0 1px var(--focus);
	}

	textarea {
		flex: 1;
		field-sizing: content;
		min-width: 0;
		max-height: 200px;
		padding: 4px 4px 4px 8px;
		border: 0;
		outline: none;
		background: none;
		color: inherit;
		font: inherit;
		resize: none;
	}

	textarea::placeholder {
		color: var(--muted);
		opacity: 1;
	}

	.box button {
		display: grid;
		flex: none;
		place-items: center;
		width: 28px;
		height: 28px;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: var(--mark);
		color: #fff;
	}

	.box button:disabled {
		background: var(--surface);
		color: var(--muted);
	}

	svg {
		width: 16px;
		height: 16px;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 1.8;
	}

	.agent {
		display: flex;
		color: var(--muted);
		font-size: 0.78125rem;
	}

	@media (pointer: coarse) {
		textarea {
			padding-block: 12px;
			font-size: 1rem;
		}

		.box button {
			width: 44px;
			height: 44px;
		}
	}
</style>
