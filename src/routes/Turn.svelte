<script lang="ts">
	import { ChatMessage } from 'tglow-ui';
	import { canAskAgain } from '#lib/agents/turns.ts';
	import type { Made, Turn } from '#lib/agents/types.ts';
	import { atName, cutShort, listOf, stepName } from '#lib/core/step.ts';
	import type { Version } from '#lib/core/types.ts';
	import Button from '#lib/kit/Button.svelte';
	import type { Comments } from '#lib/view/comments.svelte.ts';
	import type { How, Line } from '#lib/view/lines.ts';
	import type { Opened } from '#lib/view/opened.ts';
	import { goneBefore, notChanged, ready, still } from '#lib/view/ready.ts';
	import Aside from './Aside.svelte';
	import Problem from './Problem.svelte';
	import SaidComments from './SaidComments.svelte';

	type Props = {
		turn: Turn;
		/** What was sent with it of the prototype's comments, as it stands now. */
		lines: Line[];
		comments?: Comments;
		/** The prototype's versions as they are now. */
		versions: Version[];
		/** Whether a step is told with its version. */
		named: boolean;
		/** What it's for, when it waits and that needs saying. */
		which?: string;
		onagain: () => void;
		ontakeback: () => void;
		onversion: (to: Opened) => void;
		onopen: (line: Line, how: How) => void;
	};
	const {
		turn,
		lines,
		comments,
		versions,
		named,
		which,
		onagain,
		ontakeback,
		onversion,
		onopen,
	}: Props = $props();

	const isFor = $derived(which ? `, for ${which}` : '');
	const many = $derived(lines.length === 1 ? '1 comment' : `${lines.length} comments`);
	const where = $derived(turn.on && (named ? atName(turn.on) : stepName(turn.on.step)));
	// With words of its own, a message takes along those that were changed since the agent got them.
	const title = $derived(
		turn.ask ? `With it, ${many} you changed` : `${many}${where ? ` on ${where}` : ''}`,
	);
	const unsent = $derived(turn.state === 'waiting' || turn.state === 'held');
	// With a message that came to nothing, they're still to be told.
	const told = $derived(
		turn.state === 'failed' || turn.state === 'stopped' ? [] : (turn.gone ?? []),
	);
	/** Whether it ended with nothing to tell: no words, no step, and no version left as it was or gone. */
	const isEmpty = $derived(
		turn.state === 'done' &&
			![turn.said, turn.made, turn.same, turn.removed].some((some) => some?.length),
	);
	/** Comments alone that nothing came of wait again instead, at the chat's end. */
	const retry = $derived(canAskAgain(turn) ? { 'Ask again': onagain } : undefined);
	/** What stays of one that was cut short, which versions it never came to, and where its comments are. */
	const stays = $derived.by(() => {
		const { made = [], left = [] } = turn;
		const all = named ? made.map((one) => one.version) : made.map(({ step }) => stepName(step));
		return [
			all.length && `${listOf(all)} ${all.length > 1 ? 'stay' : 'stays'}.`,
			left.length && notChanged(left),
			!retry && 'Your comments wait again, at the end.',
		]
			.filter(Boolean)
			.join(' ');
	});

	/** A step that was made, or that a version it was to change still has. */
	type Came = Made & { isSame?: boolean };
	/**
	 * What was said, in parts: the last piece before a page was ready, or a version was left as it was,
	 * tells of that.
	 */
	const parts = $derived.by(() => {
		const all: { made: Came[]; earlier: string[]; last?: string }[] = [];
		const same = (turn.same ?? []).map((one) => ({ ...one, isSame: true }));
		const came: Came[] = [...(turn.made ?? []), ...same].sort((a, b) => a.said - b.said);
		let from = 0;
		for (const one of came) {
			const before = all.at(-1);
			// Several that were ready at once are told of together.
			if (before && one.said === from) before.made.push(one);
			else {
				const said = turn.said.slice(from, one.said);
				all.push({ made: [one], earlier: said.slice(0, -1), last: said.at(-1) });
			}
			from = one.said;
		}
		return [...all, { made: [], earlier: turn.said.slice(from) }];
	});

	const isThere = (letter: string) => versions.some((one) => one.letter === letter);
	/** The version it's for, when that was removed: it waits for that to be back, and the rest go on. */
	const aside = $derived(
		unsent && turn.on && !isThere(turn.on.version) ? turn.on.version : undefined,
	);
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
	{#if lines.length && comments}
		<SaidComments
			{lines}
			{comments}
			{title}
			on={named && !turn.ask ? where : undefined}
			waits={unsent}
			{onopen}
		/>
	{/if}
	{#if turn.pictured}
		<Aside end>Pictures went with {turn.pictured} of them, the most one message takes.</Aside>
	{/if}
	{#each told as one (one.id)}
		<Aside end>
			Told that you {one.resolved ? 'resolved' : 'deleted'}
			{one.words ? `“${one.words}”` : 'a drawing'}
		</Aside>
	{/each}
	{#each parts as { made, earlier, last }, part (part)}
		{#each earlier as text, at (at)}
			{@render reply(text)}
		{/each}
		{#if made.length}
			<div class="flex flex-col items-start gap-1.5">
				<div class="flex flex-wrap gap-1.5">
					{#each made as one (atName(one))}
						<Button
							label={one.isSame ? still(one) : ready(one, turn.on, named)}
							theme="outline"
							off={isThere(one.version) ? undefined : `${one.version} was removed`}
							onclick={() => onversion({ version: one.version, step: one.step })}
						/>
					{/each}
				</div>
				{#if last}
					{@render reply(last)}
				{/if}
			</div>
			{#each made as { unchecked, version, step } (atName({ version, step }))}
				{#if unchecked}
					<Aside>{cutShort} <Problem problem={unchecked} /></Aside>
				{/if}
			{/each}
		{/if}
	{/each}
	{#if turn.removed?.length}
		<Aside>{goneBefore(turn.removed)}</Aside>
	{/if}
	{#if isEmpty}
		<Aside>Nothing changed.</Aside>
	{:else if turn.state === 'stopped'}
		<Aside does={retry}>You stopped this. {stays}</Aside>
	{:else if turn.state === 'failed'}
		<Aside does={retry}>
			{#if turn.problem}
				<Problem problem={turn.problem} />
			{/if}
			{stays}
		</Aside>
	{:else if aside}
		<Aside end does={{ 'Take back': ontakeback }}>Set aside, as {aside} was removed.</Aside>
	{:else if turn.state === 'waiting'}
		<Aside end does={{ 'Take back': ontakeback }}>Waits its turn{isFor}.</Aside>
	{:else if turn.state === 'held'}
		<Aside end does={{ 'Send now': onagain, 'Take back': ontakeback }}>
			Not sent yet{isFor}.
		</Aside>
	{/if}
</article>
