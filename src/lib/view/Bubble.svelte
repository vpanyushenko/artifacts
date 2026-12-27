<script lang="ts">
	import { Check, Pencil, X } from '@lucide/svelte';
	import type { Look } from './look.ts';
	import Ring from './Ring.svelte';
	import { isRunning, type Waiting } from './waits.ts';

	type Props = {
		/** None for one still being written. */
		number?: number;
		look?: Look;
		/** Its comment was deleted. */
		gone?: boolean;
		/** When it goes to the agent, while it waits for that. */
		going?: Waiting;
	};
	const { number, look, gone = false, going }: Props = $props();

	const color = $derived.by(() => {
		if (look === 'done') return 'bg-mark-done text-white';
		if (look === 'undone') return 'bg-mark-undone text-white';
		if (look || gone) return 'text-gray-900 ring-gray-700 ring-[1.5px] ring-inset';
		return number ? 'bg-mark text-white' : 'text-mark ring-mark ring-[1.5px] ring-inset';
	});
</script>

<!-- A comment's number in a line of its own, which turns as its pin on the prototype does. -->
<span
	class={[
		'relative grid size-5 shrink-0 place-items-center rounded-full leading-none font-semibold',
		Number(number) > 99 ? 'text-[9px]' : 'text-[11px]',
		color,
	]}
	aria-hidden="true"
>
	{#if going && isRunning(going)}
		<Ring {going} bare />
	{/if}
	{#if look === 'done' || look === 'resolved'}
		<Check class="size-3 stroke-3" />
	{:else if look === 'undone'}
		!
	{:else if number}
		{number}
	{:else if gone}
		<X class="size-3" />
	{:else}
		<Pencil class="size-2.5" />
	{/if}
</span>
