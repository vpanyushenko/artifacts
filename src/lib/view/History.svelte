<script lang="ts">
	import { History as HistoryIcon } from '@lucide/svelte';
	import { untrack } from 'svelte';
	import { stepName } from '../core/step.ts';
	import type { Prototype } from '../core/types.ts';
	import Menu, { type Item } from '../kit/Menu.svelte';
	import { ago } from './ago.ts';
	import type { Opened } from './opened.ts';
	import { removeVersion } from './removing.ts';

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
		onversion: (to: Opened) => void;
	};
	const { prototype, letter, older, off, named = false, onversion }: Props = $props();

	const { versions } = $derived(prototype);
	const steps = $derived(versions.find((one) => one.letter === letter)?.steps ?? []);
	const newest = $derived(steps.at(-1)?.number);
	const several = $derived(versions.length > 1);
	// It says how long ago as it opens.
	let now = $state(Date.now());

	/** No step's number is this. */
	const remove = 'remove';
	const items = $derived<Item[][]>([
		steps.toReversed().map(({ number, saved, asked, did }) => ({
			id: String(number),
			label: stepName(number),
			caption: ago(saved, now),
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
	<!-- Among several, the switch says which step it is. -->
	<Menu
		name={several ? `History of ${letter}` : 'History'}
		icon={several ? HistoryIcon : undefined}
		label={several ? (named ? 'History' : undefined) : stepName(older ?? newest)}
		{items}
		{off}
		tip={several && named ? undefined : 'History'}
		class="shrink-0"
		onopen={() => {
			now = Date.now();
		}}
		onpick={pick}
		bind:this={menu}
	/>
{/if}
