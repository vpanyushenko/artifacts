<script lang="ts">
	import type { Problem } from '#lib/agents/types.ts';

	const { problem }: { problem: Problem } = $props();
</script>

{problem.says}
{#if problem.command}
	Run
	<code class="rounded-sm bg-gray-alpha-200 px-1 py-px wrap-anywhere text-gray-1000 select-all"
		>{problem.command}</code
	>
	in Terminal, then come back here.
{/if}
