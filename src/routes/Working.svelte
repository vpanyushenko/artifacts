<script lang="ts">
	import { ChatThinking, ChatTurnStats } from 'tglow-ui';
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
	const seconds = $derived((now - (turn.began ?? now)) / 1000);
</script>

<!-- In the narrowest chat its words are smaller, with less around them, so they say what it is at. What's
     measured is around this alone: the kit takes that for a layer of its own, and the agents' menu, if it
     were in it, for one under an open comment. -->
<div class="@container">
	<div
		class="flex items-center gap-2 pl-1 text-sm text-gray-900 @max-xs:gap-1.5 @max-xs:pl-0 @max-xs:text-xs"
	>
		<ChatThinking
			label={stopping ? 'Stopping' : `${names[turn.agent]} ${does[turn.doing ?? 'working']}`}
			hasHeading={false}
			class="min-w-0 @max-xs:[&_[role=status]]:text-xs"
		/>
		<ChatTurnStats elapsedSeconds={seconds} isShort />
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
</div>
