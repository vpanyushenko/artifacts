<script lang="ts">
	import { Marker } from 'tglow-ui';
	import { listOf, stepName } from '../core/step.ts';
	import type { Comment, Version } from '../core/types.ts';
	import Menu from '../kit/Menu.svelte';
	import Lettered from './Lettered.svelte';
	import type { Opened } from './opened.ts';
	import Picker from './Picker.svelte';
	import Stepped from './Stepped.svelte';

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
		/** How many there's room for. With more versions, the rest are in a menu beside them. */
		most: number;
		/** How wide each one is, in pixels. */
		each: number;
		/** Told back: how wide the widest label is, as it's drawn. */
		widest: number;
		/** Whether each one's step is in a chip. */
		chips?: boolean;
		/** Whether there's little room for that menu's words. */
		brief?: boolean;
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
		most,
		each,
		widest = $bindable(),
		chips = false,
		brief = false,
		off = {},
		onversion,
	}: Props = $props();

	const close = $derived(each - widest < 8);
	const letters = $derived(versions.map((one) => one.letter));
	/** The last one opened that has no place of its own. It has the last place, so it's as near as the others. */
	let guest: string | undefined;
	const near = $derived.by(() => {
		if (letters.length <= most) return letters;
		const own = letters.slice(0, most - 1);
		if (!own.includes(letter)) guest = letter;
		const isThere = guest && letters.includes(guest) && !own.includes(guest);
		return [...own, isThere ? guest : letters[most - 1]];
	});

	const inWords = (count: number) => (count === 1 ? '1 comment' : `${count} comments`);
	/** What there is to show of each. Its step is the one that's open, or its newest: none while that's its first. */
	const all = $derived(
		versions.map(({ letter: one, is, steps }) => {
			const open = one === letter ? older : undefined;
			const step = open ?? steps.at(-1)?.number ?? 1;
			const count = comments.filter(({ version }) => version === one).length;
			return {
				letter: one,
				is,
				step: open || step > 1 ? stepName(step) : undefined,
				isNew: fresh.includes(one),
				comments: count ? inWords(count) : undefined,
			};
		}),
	);

	const options = $derived(
		Object.fromEntries(
			all
				.filter((one) => near.includes(one.letter))
				.map(({ letter: one, is, step, isNew, comments }) => {
					const news = isNew && `${step} is new`;
					const name = [`Version ${one}`, news || step, is, comments].filter(Boolean).join(', ');
					const hint = is ? [`${one}: ${is}`, news].filter(Boolean).join(', ') : name;
					return [one, { name, hint, text: one, tail: step, fresh: isNew, dot: Boolean(comments) }];
				}),
		),
	);
	const rest = $derived(all.filter((one) => !near.includes(one.letter)));
	const items = $derived(
		rest.map(({ letter: one, is, step, isNew, comments }) => ({
			id: one,
			label: one,
			chip: step,
			fresh: isNew,
			detail: is,
			caption: [isNew && 'New', comments].filter(Boolean).join(' · ') || undefined,
			off: off[one],
		})),
	);
	/** The open one is there, whatever becomes of its page. */
	const others = $derived(
		Object.fromEntries(Object.entries(off).filter(([one]) => one !== letter)),
	);
	const isDotted = $derived(rest.some((one) => one.comments));
	const isFresh = $derived(rest.some((one) => one.isNew));
	const holds = $derived([...(isFresh ? ['new steps'] : []), ...(isDotted ? ['comments'] : [])]);
</script>

<div class="relative flex shrink-0 items-center">
	<!-- Every label there is, in one place and out of sight. One still at its first step has room for the
	     next, so nothing moves as that comes. -->
	<div
		class="pointer-events-none invisible absolute grid text-sm font-medium whitespace-nowrap"
		aria-hidden="true"
		bind:offsetWidth={widest}
	>
		{#each versions as { letter: one, steps } (one)}
			{const step = $derived(stepName(Math.max(2, steps.at(-1)?.number ?? 1)))}
			<div class="col-start-1 row-start-1">
				{#if chips}
					<Stepped letter={one} {step} />
				{:else}
					<Lettered text={one} tail={step} fresh />
				{/if}
			</div>
		{/each}
	</div>
	<Picker
		legend="Version"
		{options}
		{each}
		{chips}
		{close}
		off={others}
		bind:value={() => letter, (picked) => onversion({ version: picked })}
	/>
	{#if rest.length}
		<div class="relative shrink-0">
			<!-- Where there's little room it's as wide as a letter, without the arrow. -->
			<Menu
				name={holds.length ? `More versions, with ${listOf(holds)}` : 'More versions'}
				label={brief ? `+${rest.length}` : `${rest.length} more`}
				{items}
				class={[
					brief && '[&_[data-button-menu-chevron]]:hidden',
					isFresh && '[&_[aria-haspopup=menu]]:font-medium [&_[aria-haspopup=menu]]:text-blue-900',
				]
					.filter(Boolean)
					.join(' ')}
				onpick={(picked) => onversion({ version: picked })}
			/>
			{#if isDotted}
				<!-- In the corner of its words, level with those on the letters: with an arrow, between the two. -->
				<Marker
					color="primary"
					size="xs"
					class="pointer-events-none absolute top-1.5 {brief ? 'right-1' : 'right-5'}"
				/>
			{/if}
		</div>
	{/if}
</div>
