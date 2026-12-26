<script lang="ts">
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
		/** Why another one can't be opened now. */
		off?: string;
		onversion: (to: Opened) => void;
	};
	const { versions, letter, comments, most, tight = false, off, onversion }: Props = $props();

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
				return { id: one, label: one, detail: is, caption: count ? inWords(count) : undefined };
			}),
	);
	const others = $derived(
		off ? Object.fromEntries(letters.filter((one) => one !== letter).map((one) => [one, off])) : {},
	);
</script>

<div class="flex shrink-0 items-center">
	<Picker
		legend="Version"
		{options}
		off={others}
		bind:value={() => letter, (picked) => onversion({ version: picked })}
	/>
	{#if rest.length}
		<Menu
			name="More versions"
			label={tight ? `+${rest.length}` : `${rest.length} more`}
			items={rest}
			{off}
			class="shrink-0"
			onpick={(picked) => onversion({ version: picked })}
		/>
	{/if}
</div>
