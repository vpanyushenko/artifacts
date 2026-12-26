<script lang="ts">
	import { Marker } from 'tglow-ui';
	import type { Comment, Version } from '../core/types.ts';
	import Menu from '../kit/Menu.svelte';
	import type { Opened } from './opened.ts';
	import Picker from './Picker.svelte';

	type Props = {
		/** Two at least. */
		versions: Version[];
		/** The one that's open, by its letter. */
		letter: string;
		/** The comments on all of them. */
		comments: Comment[];
		/** How many letters there's room for. With more versions, the rest are in a menu beside them. */
		most: number;
		/** Whether there's little room for that menu's words too. */
		tight?: boolean;
		/** Those that can't be opened now, by letter, each with why. */
		off?: Record<string, string>;
		onversion: (to: Opened) => void;
	};
	const { versions, letter, comments, most, tight = false, off = {}, onversion }: Props = $props();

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

	const manyOn = (one: string) => comments.filter(({ version }) => version === one).length;
	const inWords = (count: number) => (count === 1 ? '1 comment' : `${count} comments`);

	const options = $derived(
		Object.fromEntries(
			versions
				.filter((one) => near.includes(one.letter))
				.map(({ letter: one, is }) => {
					const count = manyOn(one);
					const about = [`Version ${one}`, is, count && inWords(count)].filter(Boolean).join(', ');
					return [
						one,
						{ name: about, hint: is ? `${one}: ${is}` : about, text: one, dot: count > 0 },
					];
				}),
		),
	);
	const rest = $derived(
		versions
			.filter((one) => !near.includes(one.letter))
			.map(({ letter: one, is }) => {
				const count = manyOn(one);
				return {
					id: one,
					label: one,
					detail: is,
					caption: count ? inWords(count) : undefined,
					off: off[one],
				};
			}),
	);
	/** The open one is there, whatever becomes of its page. */
	const others = $derived(
		Object.fromEntries(Object.entries(off).filter(([one]) => one !== letter)),
	);
	const isDotted = $derived(rest.some((one) => one.caption));
</script>

<div class="flex shrink-0 items-center">
	<Picker
		legend="Version"
		{options}
		off={others}
		bind:value={() => letter, (picked) => onversion({ version: picked })}
	/>
	{#if rest.length}
		<div class="relative shrink-0">
			<!-- Where there's little room it's as wide as a letter, without the arrow. -->
			<Menu
				name={isDotted ? 'More versions, with comments' : 'More versions'}
				label={tight ? `+${rest.length}` : `${rest.length} more`}
				items={rest}
				class={tight ? '[&_[data-button-menu-chevron]]:hidden' : ''}
				onpick={(picked) => onversion({ version: picked })}
			/>
			{#if isDotted}
				<!-- In the corner of its words, as on a letter: with an arrow, between the two. -->
				<Marker
					color="primary"
					size="xs"
					class="pointer-events-none absolute top-1 {tight ? 'right-1' : 'right-5'}"
				/>
			{/if}
		</div>
	{/if}
</div>
