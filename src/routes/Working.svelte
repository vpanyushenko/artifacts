<script lang="ts">
	import { names } from '#lib/agents/names.ts';
	import type { Doing, Turn } from '#lib/agents/types.ts';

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

<div>
	<span class="dot"></span>
	<span class="says">
		{stopping ? 'Stopping' : `${names[turn.agent]} ${does[turn.doing ?? 'working']}`}
	</span>
	<span class="time">{time}</span>
	<button
		type="button"
		disabled={stopping}
		onclick={() => {
			stopping = true;
			onstop();
		}}
	>
		Stop
	</button>
</div>

<style>
	div {
		display: flex;
		align-items: center;
		gap: 8px;
		padding-left: 4px;
		color: var(--muted);
		font-size: 0.78125rem;
	}

	.dot {
		flex: none;
		width: 7px;
		height: 7px;
		border-radius: 50%;
		background: var(--accent);
		animation: breathe 1.6s ease-in-out infinite;
	}

	@keyframes breathe {
		50% {
			opacity: 0.3;
		}
	}

	.says {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.time {
		font-variant-numeric: tabular-nums;
	}

	button {
		height: 26px;
		margin-left: auto;
		padding: 0 10px;
		border: 1px solid var(--line-strong);
		border-radius: 6px;
		background: var(--background);
		color: var(--text);
		font: inherit;
	}

	button:hover {
		background: var(--surface);
	}

	button:disabled {
		color: var(--muted);
	}

	@media (pointer: coarse) {
		button {
			height: 44px;
		}
	}
</style>
