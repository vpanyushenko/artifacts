<script lang="ts">
	import { History as HistoryIcon } from '@lucide/svelte';
	import { untrack } from 'svelte';
	import { Chip } from 'tglow-ui';
	import { stepName } from '../core/step.ts';
	import type { Prototype } from '../core/types.ts';
	import { chipClass } from '../kit/chip.ts';
	import Menu, { type Item } from '../kit/Menu.svelte';
	import { ago } from './ago.ts';
	import type { Opened } from './opened.ts';
	import { removeVersion } from './removing.ts';
	import { Seen } from './seen.svelte.ts';

	type Props = {
		prototype: Prototype;
		/** The version that's open, by its letter. */
		letter: string;
		/** The older step of it that shows, when it isn't the newest. */
		older?: number;
		/** Why nothing can be opened or removed now. */
		off?: string;
		/** Whether there's room for its name beside its icon. */
		named?: boolean;
		/** Whether it's an outlined button, for the row of controls over the prototype. */
		outlined?: boolean;
		onversion: (to: Opened) => void;
	};
	const {
		prototype,
		letter,
		older,
		off,
		named = false,
		outlined = false,
		onversion,
	}: Props = $props();

	const { versions } = $derived(prototype);
	const version = $derived(versions.find((one) => one.letter === letter));
	const steps = $derived(version?.steps ?? []);
	const newest = $derived(steps.at(-1)?.number);
	const several = $derived(versions.length > 1);
	const seen = new Seen();
	/** Those that came while an older one was open, which stay new until the newest is. */
	const isNew = (step: number) =>
		Boolean(version && older && step !== older && seen.isNew(prototype.id, version, step));
	// It says how long ago as it opens.
	let now = $state(Date.now());

	/** No step's number is this. */
	const remove = 'remove';
	const items = $derived<Item[][]>([
		steps.toReversed().map(({ number, saved, asked, did }) => ({
			id: String(number),
			chip: stepName(number),
			fresh: isNew(number),
			caption: [isNew(number) && 'New', ago(saved, now)].filter(Boolean).join(' · '),
			detail: [asked, did].filter(Boolean).join('\n'),
			checked: number === (older ?? newest),
		})),
		several
			? [
					{
						id: remove,
						label: `Remove ${letter}`,
						removes: true,
						off: prototype.on === letter ? 'An agent is changing it' : undefined,
					},
				]
			: [],
	]);

	let menu = $state<ReturnType<typeof Menu>>();
	export const focus = () => menu?.focus();
	/** Whose history it is, as one value: it changes only when that does, and not with each word of the feed. */
	const whose = $derived(`${prototype.id} ${letter}`);
	// Removed in another window as this is open, it would be another version's, to remove by mistake.
	$effect(() => {
		void whose;
		untrack(() => menu?.close());
	});

	function pick(id: string) {
		if (id !== remove) {
			const step = Number(id);
			return onversion({ version: letter, step: step === newest ? undefined : step });
		}
		// Both are others by the time it's undone: the version beside it is open, or another prototype.
		const { id: of } = prototype;
		const gone = letter;
		removeVersion(of, gone, () => {
			if (prototype.id === of) onversion({ version: gone });
		});
	}
</script>

{#if newest}
	{const step = $derived(stepName(older ?? newest))}
	{const isIcon = $derived(several || outlined)}
	{const isFaced = $derived(outlined && !several)}
	{#snippet face()}
		<HistoryIcon class="mr-2 h-4 w-4 shrink-0 text-gray-900" />
		{#if named}
			<span class="mr-1.5">History</span>
		{/if}
		<Chip label={step} class={chipClass} />
	{/snippet}
	<!-- Among several, the switch says which step it is. With one, it's said here: in a chip, or in place of
	     the icon where there's little room. -->
	<Menu
		name={several ? `History of ${letter}` : 'History'}
		icon={isIcon ? HistoryIcon : undefined}
		label={isIcon && !isFaced ? (named ? 'History' : undefined) : step}
		face={isFaced ? face : undefined}
		{outlined}
		{items}
		{off}
		tip={isIcon && named ? undefined : 'History'}
		class="shrink-0"
		onopen={() => {
			now = Date.now();
		}}
		onpick={pick}
		bind:this={menu}
	/>
{/if}
