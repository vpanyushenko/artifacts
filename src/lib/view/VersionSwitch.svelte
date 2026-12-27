<script lang="ts">
	import { untrack } from 'svelte';
	import { Chip } from 'tglow-ui';
	import { stepName } from '../core/step.ts';
	import type { Comment, Version } from '../core/types.ts';
	import { chipClass } from '../kit/chip.ts';
	import Menu from '../kit/Menu.svelte';
	import type { Opened } from './opened.ts';
	import Picker from './Picker.svelte';
	import Stepped from './Stepped.svelte';
	import { newsOf, optionsOf, othersOff, rowsOf, shownOf } from './shown.ts';

	type Props = {
		/** Two at least. */
		versions: Version[];
		/** The one that's open, by its letter. */
		letter: string;
		/** The older step of it that shows, when it isn't the newest. */
		older?: number;
		/** Those with a step that's new here, by letter. */
		fresh: string[];
		/** The comments on all of them. */
		comments: Comment[];
		/** Whether one button lists them, and not a place for each side by side. */
		isList: boolean;
		/** How wide each of those places is, in pixels. */
		each: number;
		/** Told back: how wide the widest letter with its chip is, whichever of the two shows. */
		widest: number;
		/** Those that can't be opened now, by letter, each with why. */
		off?: Record<string, string>;
		onversion: (to: Opened) => void;
	};
	let {
		versions,
		letter,
		older,
		fresh,
		comments,
		isList,
		each,
		widest = $bindable(),
		off = {},
		onversion,
	}: Props = $props();

	const all = $derived(shownOf(versions, { letter, older, fresh, comments }));
	const open = $derived(all.find((one) => one.letter === letter));
	const others = $derived(othersOff(off, letter));
	const newCount = $derived(all.filter((one) => one.isNew).length);
	const news = $derived(newsOf(all));
	/** What “9 new” takes with the gap ahead of it, in pixels. */
	const newRoom = 54;
	const says = $derived([letter, open?.step, open?.comments].filter(Boolean).join(', '));

	/** The open one picked again stays as it is, at an older step too. */
	const pick = (picked: string) => {
		if (picked !== letter) onversion({ version: picked });
	};

	// A fourth version can come, or one can go, while the focus is here: what takes the place of the one
	// that had it has it then.
	let here = $state<HTMLElement>();
	let isHeld = false;
	$effect.pre(() => {
		void isList;
		isHeld = untrack(() => Boolean(here?.contains(document.activeElement)));
	});
	$effect(() => {
		const its = isList ? '[aria-haspopup="menu"]' : '[role="tab"][aria-selected="true"]';
		if (isHeld) here?.querySelector<HTMLElement>(its)?.focus();
		isHeld = false;
	});
</script>

<div class="relative flex shrink-0 items-center" bind:this={here}>
	<!-- Every letter there is with its chip, in one place and out of sight. One still at its first step has
	     room for the next, so nothing moves as that comes. -->
	<div
		class="pointer-events-none invisible absolute grid text-sm font-medium whitespace-nowrap"
		aria-hidden="true"
		bind:offsetWidth={widest}
	>
		{#each versions as { letter: one, steps } (one)}
			<div class="col-start-1 row-start-1">
				<Stepped letter={one} step={stepName(Math.max(2, steps.at(-1)?.number ?? 1))} />
			</div>
		{/each}
	</div>
	{#if isList}
		<Menu
			name="Version"
			label={news ? `${says}. ${news}` : says}
			tip={[open?.hint, news].filter(Boolean).join('. ')}
			outlined
			items={rowsOf(all, letter, others)}
			class="px-2.5"
			onpick={pick}
		>
			{#snippet face()}
				<!-- As wide whichever is open, and however many are new once one is, so nothing beside it moves as
				     one is picked. The widest was measured in whole pixels, and can be a part of one more. -->
				<span class="flex items-center" style:min-width="{widest + 1 + (newCount ? newRoom : 0)}px">
					{#key letter}
						<Stepped {letter} step={open?.step} />
					{/key}
					<!-- Here before there's any, as the letter's own is, so it pops for the first too. -->
					<Chip
						label={newCount ? `${newCount} new` : undefined}
						color="blue"
						class="{chipClass} ml-1.5 {newCount ? '' : 'hidden'}"
					/>
				</span>
			{/snippet}
		</Menu>
	{:else}
		<Picker
			legend="Version"
			options={optionsOf(all)}
			{each}
			off={others}
			bind:value={() => letter, pick}
		/>
	{/if}
</div>
