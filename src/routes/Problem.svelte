<script lang="ts">
	import type { Problem } from '#lib/agents/types.ts';

	const { problem }: { problem: Problem } = $props();
</script>

{problem.says}
{#if problem.command}
	Run <code>{problem.command}</code> in Terminal, then come back here.
{/if}

<style>
	code {
		padding: 1px 4px;
		border-radius: 4px;
		background: var(--surface);
		color: var(--text);
		font-size: 0.75rem;
		overflow-wrap: anywhere;
		user-select: all;
	}
</style>
