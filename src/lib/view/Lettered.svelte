<script lang="ts">
	type Props = {
		text: string;
		tail?: string;
		fresh?: boolean;
		/** Whether they stand closer, where there's next to no room around them. */
		close?: boolean;
	};
	/** `text`, with its `tail` beside it in gray, or in blue while that's `fresh`. */
	const { text, tail, fresh, close = false }: Props = $props();
</script>

<span class={['flex items-baseline', close ? 'gap-0.5' : 'gap-1']}>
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
