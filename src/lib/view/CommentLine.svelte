<script lang="ts">
	import { untrack } from 'svelte';
	import { Chip, RowButton, UndoButton } from 'tglow-ui';
	import { atName } from '../core/step.ts';
	import { chipClass } from '../kit/chip.ts';
	import { wordsOf } from './about.ts';
	import Bubble from './Bubble.svelte';
	import CommentMenu from './CommentMenu.svelte';
	import type { Comments } from './comments.svelte.ts';
	import type { How, Line } from './lines.ts';
	import { says } from './look.ts';
	import { nameOf } from './opened.ts';
	import { isRunning, shortOf } from './waits.ts';

	type Props = {
		line: Line;
		comments: Comments;
		/** Where the heading over it says it is, as `B` or `B v2`: that isn't said again. */
		heading?: string;
		/** Shows its comment where it is on the prototype, to read it or to write in it. */
		onopen: (line: Line, how: How) => void;
	};
	const { line, comments, heading, onopen }: Props = $props();

	const { state: now, number, does, answer } = $derived(line);
	const going = $derived(now === 'waits' ? comments.goingOf(line.comment?.id) : undefined);
	/** Whether its note is open on the prototype. */
	const isOpen = $derived(does.length > 0 && !line.draft && comments.open === line.comment?.id);
	const offered = $derived(does.length ? comments.offered(line) : undefined);
	const words = $derived(wordsOf(line));
	const look = $derived(now === 'waits' || now === 'draft' || now === 'deleted' ? undefined : now);

	/** How it stands, for who can't see its number. */
	const stands = $derived.by(() => {
		if (now === 'draft') return 'not added yet';
		if (now === 'waits') return shortOf(going).toLowerCase();
		return now === 'deleted' ? now : says[now];
	});
	/** Under its words: where that is, unless its answer tells, and what the number doesn't show. */
	const under = $derived.by(() => {
		const where = comments.whereOf(line);
		const on = line.to === undefined ? where : `Reply to ${line.to ? `“${line.to}”` : 'a drawing'}`;
		if (now === 'deleted') return 'Deleted';
		if (now === 'resolved') return `Resolved · ${on}`;
		if (now === 'draft') return `Not added yet · ${on}`;
		if (now === 'waits') return isRunning(going) ? on : `${shortOf(going)} · ${on}`;
		if (answer) return line.to === undefined ? undefined : on;
		return line.changed ? `Changed · ${on}` : on;
	});
	/** The step it's for, as `v3` or `B v3`, while another one shows. */
	const place = $derived.by(() => {
		const at = comments.elsewhere(line);
		if (!at) return;
		// Under “On B” it's the newest of B, but not for who has an older one of that open.
		const isNewest =
			at.isNewest && heading === at.version && comments.shows?.version !== at.version;
		return isNewest || heading === atName(at) ? undefined : nameOf(at, comments.several);
	});

	// It's offered back for as long as its line is there: not once the list is closed, or another chat opens.
	$effect(() => {
		if (!offered) return;
		// Its line is made anew with each word of the feed, and that isn't the end of it.
		const [from, its] = untrack(() => [comments, line] as const);
		return () => from.forget(its);
	});

	const row = 'flex items-start gap-2 px-1.5 py-1 text-start';

	/** How many times bringing it back failed. The kit's Undo is pressed once: then there's another. */
	let failures = $state(0);
	const id = $props.id();
	let here: HTMLElement;
	$effect(() => {
		void failures;
		// What was pressed for it is gone, and the keyboard was on that.
		if (!offered) return;
		const had = document.activeElement;
		if (!had || had === document.body || here.contains(had)) {
			document.getElementById(id)?.focus({ preventScroll: true });
		}
	});
</script>

{#snippet what()}
	{const isOff = $derived(offered || now === 'deleted')}
	<Bubble number={now === 'draft' ? undefined : number} {look} gone={now === 'deleted'} {going} />
	<span class="min-w-0 flex-1">
		<!-- The same as its number, for who can't see that. -->
		<span class="sr-only">{number ? `Comment ${number}` : 'Comment'}, {stands}:</span>
		<svelte:element
			this={isOff ? 's' : 'span'}
			class={[
				'block wrap-anywhere whitespace-pre-wrap',
				{ 'text-gray-900': answer || isOff || now === 'resolved' },
			]}
			dir="auto"
			>{words}</svelte:element
		>
		{#if answer}
			<span
				class={['block wrap-anywhere whitespace-pre-wrap', { 'text-gray-900': isOff }]}
				dir="auto"
				>{answer.says}</span
			>
		{/if}
		{#if under || place}
			<!-- What it's a reply to is cut short, and never the step. -->
			<small class={['text-xs', line.to === undefined ? 'block wrap-anywhere' : 'flex gap-1']}>
				{#if under}
					<span class={{ 'min-w-0 truncate': line.to !== undefined }}>{under}</span>
				{/if}
				{#if place}
					<!-- One of its own for each step: the kit's pops as its words change. -->
					{#key place}
						<span class="inline-block shrink-0 whitespace-nowrap">
							on <Chip label={place} class={chipClass} />
						</span>
					{/key}
				{/if}
			</small>
		{/if}
	</span>
{/snippet}

<li class="group relative" data-comment={line.comment?.id} bind:this={here}>
	{#if offered || now === 'deleted'}
		<!-- As tall as it was, so nothing under it moves. -->
		<div class="tg-touch-row relative {row}">{@render what()}</div>
	{:else}
		<RowButton
			theme="ghost"
			class={[row, does.length && 'pointer-coarse:pr-10', isOpen && 'ring-primary']
				.filter(Boolean)
				.join(' ')}
			aria-current={isOpen || undefined}
			onclick={() => onopen(line, 'read')}
		>
			{@render what()}
		</RowButton>
	{/if}
	{#if offered}
		<div class="absolute top-0.5 right-1 rounded-md bg-background-100 pointer-coarse:top-2.5">
			{#key failures}
				<UndoButton
					{id}
					durationMs={6000}
					announcement="Comment {offered.how}"
					onundo={async () => {
						if (!(await comments.putBack(line))) failures += 1;
					}}
					onend={() => comments.forget(line)}
				/>
			{/key}
		</div>
	{:else if does.length}
		<!-- Over the row's end, once a mouse or the keyboard is on it. A finger has it at all times. -->
		<div
			class="absolute top-0.5 right-1 opacity-0 transition-opacity duration-[var(--motion-duration-quick)] group-focus-within:opacity-100 group-hover:opacity-100 has-[[aria-expanded=true]]:opacity-100 pointer-coarse:top-2.5 pointer-coarse:opacity-100"
		>
			<CommentMenu
				{does}
				off={line.draft ? undefined : comments.off}
				class="bg-background-100 shadow-xs ring-1 ring-gray-alpha-400 hover:bg-gray-100 pointer-coarse:bg-transparent pointer-coarse:shadow-none pointer-coarse:ring-0"
				onpick={(picked) => {
					if (picked === 'delete') comments.takeFrom(line, 'deleted');
					else if (picked === 'resolve') comments.takeFrom(line, 'resolved');
					else onopen(line, picked);
				}}
			/>
		</div>
	{/if}
</li>
