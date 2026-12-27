<script lang="ts">
	import { ChevronLeft, ChevronRight } from '@lucide/svelte';
	import { Chip } from 'tglow-ui';
	import TitleTooltip from 'tglow-ui/ui/tooltip/TitleTooltip.svelte';
	import { stepName } from '../core/step.ts';
	import type { Step } from '../core/types.ts';
	import Button from '../kit/Button.svelte';
	import { chipClass } from '../kit/chip.ts';
	import { ago } from './ago.ts';

	type Props = {
		/** The step in front. */
		step: Step;
		isNew: boolean;
		/** Whether there's one before it, and one after it. */
		isFirst: boolean;
		isNewest: boolean;
		now: number;
		/** Whether there's so little room that its words have a row of their own. */
		tight: boolean;
		/** Why it can't be opened now. */
		off?: string;
		/** Whether its words are said as they change, where nothing else says them. */
		says: boolean;
		onstep: (by: 1 | -1) => void;
		onopen: () => void;
	};
	const { step, isNew, isFirst, isNewest, now, tight, off, says, onstep, onopen }: Props = $props();

	const name = $derived(stepName(step.number));
	const when = $derived(ago(step.saved, now));
	/** What was asked for it, what its agent did, and when. A page saved by hand has only that. */
	const lines = $derived([step.asked, step.did].filter((line) => line !== undefined));
	const main = $derived(lines[0] ?? when);
	const rest = $derived(
		[isNew && 'New', lines.length && when, lines[1]].filter(Boolean).join(' · '),
	);
</script>

{#snippet line(text: string, look: string)}
	<TitleTooltip {text} showWhenTruncated>
		{#snippet children(tooltip)}
			<span class="block truncate {look}" dir="auto" {@attach tooltip}>{text}</span>
		{/snippet}
	</TitleTooltip>
{/snippet}

<div
	class={[
		'mx-auto flex max-w-2xl items-center gap-x-1 rounded-xl bg-background-100 p-1.5 text-sm text-gray-1000 shadow-lg ring-1 ring-gray-alpha-400',
		{ 'flex-wrap': tight },
	]}
>
	<div
		class={[
			'flex min-w-0 flex-1 gap-2 leading-5',
			tight ? 'h-17 basis-full items-start px-1.5 pt-1' : 'order-1 ml-1 items-center',
		]}
		aria-live={says ? 'polite' : 'off'}
	>
		<!-- One of its own for each step: the kit's pops as its words change. -->
		{#key name}
			<Chip label={name} color={isNew ? 'blue' : 'gray'} class={chipClass} />
		{/key}
		<div class={['min-w-0 flex-1', { 'line-clamp-3': tight }]}>
			{#if tight}
				<span class="block" dir="auto">{main}</span>
				<span class="block text-xs leading-5 text-gray-900" dir="auto">{rest}</span>
			{:else}
				{@render line(main, '')}
				{#if rest}
					{@render line(rest, 'text-xs leading-5 text-gray-900')}
				{/if}
			{/if}
		</div>
	</div>
	<Button
		icon={ChevronLeft}
		size="medium"
		ariaLabel="Back a step"
		off={isFirst ? 'This is the first step' : undefined}
		tip="Back a step"
		onclick={() => onstep(-1)}
	/>
	<Button
		icon={ChevronRight}
		size="medium"
		ariaLabel="Forward a step"
		off={isNewest ? 'This is the newest step' : undefined}
		tip="Forward a step"
		onclick={() => onstep(1)}
	/>
	<Button
		theme="solid"
		size="medium"
		label="Open {name}"
		{off}
		class="order-2 ml-auto px-3 tabular-nums"
		onclick={onopen}
	/>
</div>
