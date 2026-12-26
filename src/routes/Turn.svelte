<script module lang="ts">
	import type { Turn } from '#lib/agents/types.ts';

	/** What a turn that made a version says of it: which one it came from, unless that's the one before. */
	export const ready = ({ version, from }: Turn) =>
		`Version ${version} is ready${from && version !== from + 1 ? `, from version ${from}` : ''}.`;

	/** Said ahead of what did that, when its page wasn't checked to the end. */
	export const cutShort = 'Its check at every size was cut short.';
</script>

<script lang="ts">
	import Problem from './Problem.svelte';

	type Props = {
		turn: Turn;
		/** The version it's for, when it waits and that needs saying. */
		on?: number;
		onagain: () => void;
		ontakeback: () => void;
		onversion: (number: number) => void;
	};
	const { turn, on, onagain, ontakeback, onversion }: Props = $props();

	const { version } = $derived(turn);
	const which = $derived(on ? `, for version ${on}` : '');
	const unsent = $derived(turn.state === 'waiting' || turn.state === 'held');
	// The last of what it said tells what changed, so it goes with the version.
	const earlier = $derived(version ? turn.said.slice(0, -1) : turn.said);
</script>

<article>
	<p class={['you', { unsent }]}>{turn.ask}</p>
	{#each earlier as text, at (at)}
		<p>{text}</p>
	{/each}
	{#if version}
		<p>
			<button type="button" onclick={() => onversion(version)}>{ready(turn)}</button>
			{turn.said.at(-1)}
		</p>
		{#if turn.unchecked}
			<p class="aside">{cutShort} <Problem problem={turn.unchecked} /></p>
		{/if}
	{:else if turn.state === 'done' && !turn.said.length}
		<p class="aside">Nothing changed.</p>
	{:else if turn.state === 'stopped'}
		<p class="aside">
			You stopped this. <button type="button" onclick={onagain}>Ask again</button>
		</p>
	{:else if turn.state === 'failed'}
		<p class="aside">
			{#if turn.problem}
				<Problem problem={turn.problem} />
			{/if}
			<button type="button" onclick={onagain}>Ask again</button>
		</p>
	{:else if turn.state === 'waiting'}
		<p class="aside end">
			Waits its turn{which}.
			<button type="button" onclick={ontakeback}>Take back</button>
		</p>
	{:else if turn.state === 'held'}
		<p class="aside end">
			Not sent yet{which}.
			<button type="button" onclick={onagain}>Send now</button>
			<button type="button" onclick={ontakeback}>Take back</button>
		</p>
	{/if}
</article>

<style>
	article {
		display: grid;
		gap: 10px;
	}

	p {
		margin: 0;
		overflow-wrap: anywhere;
		white-space: pre-line;
	}

	.you {
		justify-self: end;
		max-width: 92%;
		padding: 8px 11px;
		border-radius: 12px;
		background: var(--surface);
		white-space: pre-wrap;
	}

	.unsent {
		background: none;
		box-shadow: inset 0 0 0 1px var(--line-strong);
		color: var(--muted);
	}

	.aside {
		color: var(--muted);
		font-size: 0.78125rem;
		white-space: normal;
	}

	.end {
		justify-self: end;
	}

	button {
		padding: 0;
		border: 0;
		background: none;
		color: var(--text);
		font: inherit;
		font-weight: 500;
	}

	button:hover {
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	.aside button {
		margin-right: 6px;
		text-decoration: underline;
		text-decoration-color: var(--line-strong);
		text-underline-offset: 3px;
	}

	.aside button:last-child {
		margin-right: 0;
	}

	.aside button:hover {
		text-decoration-color: currentColor;
	}

	@media (pointer: coarse) {
		button {
			min-height: 44px;
		}
	}
</style>
