<script lang="ts">
	import { ChatThinking } from 'tglow-ui';
	import { names } from '#lib/agents/names.ts';
	import type { Doing, Turn } from '#lib/agents/types.ts';
	import Button from '#lib/kit/Button.svelte';

	const { turn, onstop }: { turn: Turn; onstop: () => void } = $props();

	/** Which one it's making, when they're several. */
	const one = $derived(
		turn.making ? `${turn.making.version}, ${turn.making.at} of ${turn.making.of}` : 'the page',
	);
	const does = $derived<Record<Doing, string>>({
		thinking: 'is thinking',
		reading: `is reading ${turn.making ? 'the pages' : 'the page'}`,
		writing: `is writing ${one}`,
		working: turn.making
			? `is ${turn.making.changes ? 'changing' : 'making'} ${one}`
			: 'is working',
		retrying: 'got no answer, and is trying again',
	});

	let stopping = $state(false);
	let now = $state(Date.now());
	$effect(() => {
		const timer = setInterval(() => {
			now = Date.now();
		}, 1000);
		return () => clearInterval(timer);
	});
	const seconds = $derived(Math.max(0, Math.floor((now - (turn.began ?? now)) / 1000)));
	const time = $derived(`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`);
</script>

<!-- In the narrowest chat its words are smaller, so they say what it is at. -->
<div class="flex items-center gap-2 pl-1 text-sm text-gray-900 @max-xs:text-xs">
	<ChatThinking
		label={stopping ? 'Stopping' : `${names[turn.agent]} ${does[turn.doing ?? 'working']}`}
		hasHeading={false}
		class="min-w-0 @max-xs:[&_[role=status]]:text-xs"
	/>
	<!-- The kit's own time has a clock ahead of it, which leaves too little room here to say what it is at.
	     Once that can be left out, it takes this one's place. -->
	<span class="tabular-nums">{time}</span>
	<Button
		label="Stop"
		theme="outline"
		isLoading={stopping}
		class="ml-auto"
		onclick={() => {
			stopping = true;
			onstop();
		}}
	/>
</div>
