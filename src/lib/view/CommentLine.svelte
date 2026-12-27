<script lang="ts">
	import { RowButton, UndoButton } from 'tglow-ui';
	import { wordsOf } from './about.ts';
	import Bubble from './Bubble.svelte';
	import CommentMenu from './CommentMenu.svelte';
	import type { Comments } from './comments.svelte.ts';
	import type { How, Line } from './lines.ts';
	import { says } from './look.ts';
	import { isRunning, shortOf } from './waits.ts';

	type Props = {
		line: Line;
		comments: Comments;
		/** Shows its comment where it is on the prototype, to read it or to write in it. */
		onopen: (line: Line, how: How) => void;
	};
	const { line, comments, onopen }: Props = $props();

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

{#snippet bubble()}
	<Bubble {number} {look} gone={now === 'deleted'} {going} />
{/snippet}

<li class="group relative" data-comment={line.comment?.id} bind:this={here}>
	{#if offered}
		<div class={row}>
			{@render bubble()}
			<s
				class="line-clamp-3 min-w-0 flex-1 wrap-anywhere whitespace-pre-wrap text-gray-900"
				dir="auto"
				>{words}</s
			>
			{#key failures}
				<UndoButton
					{id}
					durationMs={6000}
					announcement="Comment {offered.how}"
					onundo={async () => {
						if (!(await comments.putBack(line))) failures += 1;
					}}
					onend={() => comments.forget(line.draft ? line.key : (line.comment?.id ?? line.key))}
				/>
			{/key}
		</div>
	{:else if now === 'deleted'}
		<div class={[row, 'text-gray-900']}>
			{@render bubble()}
			<span class="min-w-0">
				<s class="block wrap-anywhere whitespace-pre-wrap" dir="auto">{words}</s>
				<small class="block text-xs">{under}</small>
			</span>
		</div>
	{:else}
		<RowButton
			theme="ghost"
			class={[row, does.length && 'pointer-coarse:pr-10', isOpen && 'ring-primary']
				.filter(Boolean)
				.join(' ')}
			aria-current={isOpen || undefined}
			onclick={() => onopen(line, 'read')}
		>
			{@render bubble()}
			<span class="min-w-0 flex-1">
				<!-- The same as its number, for who can't see that. -->
				<span class="sr-only">{number ? `Comment ${number}` : 'Comment'}, {stands}:</span>
				<span
					class={[
						'block wrap-anywhere whitespace-pre-wrap',
						{ 'text-gray-900': answer || now === 'resolved' },
					]}
					dir="auto"
					>{words}</span
				>
				{#if answer}
					<span class="block wrap-anywhere whitespace-pre-wrap" dir="auto">{answer.says}</span>
				{/if}
				{#if under}
					<small class={['text-xs wrap-anywhere', line.to === undefined ? 'block' : 'line-clamp-1']}
						>{under}</small
					>
				{/if}
			</span>
		</RowButton>
		{#if does.length}
			<!-- Over the row's end, once a mouse or the keyboard is on it. A finger has it at all times. -->
			<div
				class="absolute top-0 right-0.5 opacity-0 transition-opacity duration-[var(--motion-duration-quick)] group-focus-within:opacity-100 group-hover:opacity-100 has-[[aria-expanded=true]]:opacity-100 pointer-coarse:opacity-100"
			>
				<CommentMenu
					{does}
					off={comments.off}
					class="bg-background-100 shadow-xs ring-1 ring-gray-alpha-400 hover:bg-gray-100 pointer-coarse:bg-transparent pointer-coarse:shadow-none pointer-coarse:ring-0"
					onpick={(what) => {
						if (what === 'delete') comments.takeFrom(line, 'deleted');
						else if (what === 'resolve') comments.takeFrom(line, 'resolved');
						else onopen(line, what);
					}}
				/>
			</div>
		{/if}
	{/if}
</li>
