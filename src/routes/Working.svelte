<script lang="ts">
	import { ChatThinking } from 'tglow-ui';
	import { names } from '#lib/agents/names.ts';
	import type { Doing, Turn } from '#lib/agents/types.ts';
	import Button from '#lib/kit/Button.svelte';

	const { turn, onstop }: { turn: Turn; onstop: () => void } = $props();

	const does: Record<Doing, string> = {
		thinking: 'is thinking',
		reading: 'is reading the page',
		writing: 'is writing the page',
		working: 'is working',
		retrying: 'got no answer, and is trying again',
	};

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

<div class="flex items-center gap-2 pl-1 text-gray-900">
	<ChatThinking
		label={stopping ? 'Stopping' : `${names[turn.agent]} ${does[turn.doing ?? 'working']}`}
		hasHeading={false}
		class="min-w-0 [&_[role=status]>span:last-child]:truncate"
	/>
	<!-- The kit's own count of a turn's time comes with one of its tool calls, which isn't told here. -->
	<span class="text-sm tabular-nums">{time}</span>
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
