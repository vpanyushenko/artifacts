<script module lang="ts">
	import type { Turn } from '#lib/agents/types.ts';

	/** What a turn that made a version says of it: which one it came from, unless that's the one before. */
	export const ready = ({ version, from }: Turn) =>
		`Version ${version} is ready${from && version !== from + 1 ? `, from version ${from}` : ''}`;

	/** Said ahead of what did that, when its page wasn't checked to the end. */
	export const cutShort = 'Its check at every size was cut short.';
</script>

<script lang="ts">
	import { ChatMessage } from 'tglow-ui';
	import { stepName } from '#lib/core/step.ts';
	import type { Comment } from '#lib/core/types.ts';
	import Button from '#lib/kit/Button.svelte';
	import Aside from './Aside.svelte';
	import Problem from './Problem.svelte';
	import SentComments from './SentComments.svelte';

	type Props = {
		turn: Turn;
		/** The version it's for, when it waits and that needs saying. */
		on?: number;
		onagain: () => void;
		ontakeback: () => void;
		onversion: (number: number) => void;
		onshow: (comment: Comment) => void;
	};
	const { turn, on, onagain, ontakeback, onversion, onshow }: Props = $props();

	const { version } = $derived(turn);
	const which = $derived(on ? `, for version ${on}` : '');
	const count = $derived(turn.comments?.length ?? 0);
	const many = $derived(count === 1 ? '1 comment' : `${count} comments`);
	// With words of its own, a message takes along those that were changed since the agent got them.
	const title = $derived(
		turn.ask
			? `With it, ${many} you changed`
			: `${many}${turn.from ? ` on ${stepName(turn.from)}` : ''}`,
	);
	const unsent = $derived(turn.state === 'waiting' || turn.state === 'held');
	// With a message that came to nothing, they're still to be told.
	const told = $derived(
		turn.state === 'failed' || turn.state === 'stopped' ? [] : (turn.gone ?? []),
	);
	/** With words of their own, they can be asked again. Without, the comments are to be sent again. */
	const retry = $derived(turn.ask ? { 'Ask again': onagain } : undefined);
	const isBack = 'Your comments are back on the prototype, to send again.';
	// The last of what it said tells what changed, so it goes with the version.
	const earlier = $derived(version ? turn.said.slice(0, -1) : turn.said);
</script>

{#snippet reply(text: string)}
	<ChatMessage variant="plain">
		<p class="wrap-anywhere whitespace-pre-line" dir="auto">{text}</p>
	</ChatMessage>
{/snippet}

<article class="flex flex-col gap-3">
	{#if turn.ask}
		<ChatMessage side="end" isPending={unsent}>
			<p class="wrap-anywhere whitespace-pre-wrap" dir="auto">{turn.ask}</p>
		</ChatMessage>
	{/if}
	{#if turn.comments}
		<SentComments comments={turn.comments} {title} {unsent} {onshow} />
	{/if}
	{#if turn.pictured}
		<Aside end>Pictures went with {turn.pictured} of them, the most one message takes.</Aside>
	{/if}
	{#each told as one (one.id)}
		<Aside end>Told that you deleted “{one.words}”</Aside>
	{/each}
	{#each earlier as text, at (at)}
		{@render reply(text)}
	{/each}
	{#if version}
		<div class="flex flex-col items-start gap-1.5">
			<Button label={ready(turn)} theme="outline" onclick={() => onversion(version)} />
			{@render reply(turn.said.at(-1) ?? '')}
		</div>
		{#if turn.unchecked}
			<Aside>{cutShort} <Problem problem={turn.unchecked} /></Aside>
		{/if}
	{:else if turn.state === 'done' && !turn.said.length}
		<Aside>Nothing changed.</Aside>
	{:else if turn.state === 'stopped'}
		<Aside does={retry}>You stopped this. {turn.ask ? '' : isBack}</Aside>
	{:else if turn.state === 'failed'}
		<Aside does={retry}>
			{#if turn.problem}
				<Problem problem={turn.problem} />
			{/if}
			{turn.ask ? '' : isBack}
		</Aside>
	{:else if turn.state === 'waiting'}
		<Aside end does={{ 'Take back': ontakeback }}>Waits its turn{which}.</Aside>
	{:else if turn.state === 'held'}
		<Aside end does={{ 'Send now': onagain, 'Take back': ontakeback }}>
			Not sent yet{which}.
		</Aside>
	{/if}
</article>
