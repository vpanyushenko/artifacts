<script lang="ts">
	/** `text`, with its `tail` beside it in gray, or in blue while that's `fresh`. */
	const { text, tail, fresh }: { text: string; tail?: string; fresh?: boolean } = $props();
</script>

<span class="flex items-baseline gap-1">
	<span>{text}</span>
	{#if tail}
		<!-- Its color changes as the letter's does. -->
		<span
			class={[
				'tabular-nums transition-colors duration-[var(--motion-duration-gentle)] ease-[var(--motion-ease-out)]',
				fresh ? 'text-blue-900' : 'font-normal text-gray-900',
			]}
		>
			{tail}
		</span>
	{/if}
</span>
