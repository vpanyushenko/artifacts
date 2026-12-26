<script lang="ts">
	import { Check, Pencil } from '@lucide/svelte';
	import type { Look } from './look.ts';

	type Props = {
		/** None for one still being written. */
		number?: number;
		look?: Look;
		/** Its part isn't on the page that shows. */
		gone?: boolean;
	};
	const { number, look, gone = false }: Props = $props();

	const color = $derived.by(() => {
		if (look === 'done') return 'bg-mark-done text-white';
		if (look === 'undone') return 'bg-mark-undone text-white';
		if (!number) return 'text-mark ring-mark ring-[1.5px] ring-inset';
		if (look === 'sent' || gone) return 'text-gray-900 ring-gray-700 ring-[1.5px] ring-inset';
		return 'bg-mark text-white';
	});
</script>

<!-- A comment's number in a list, which turns as its pin on the prototype does. -->
<span
	class="grid size-5 shrink-0 place-items-center rounded-full text-[11px] leading-none font-semibold {color}"
	aria-hidden="true"
>
	{#if look === 'done'}
		<Check class="size-3 stroke-3" />
	{:else if look === 'undone'}
		!
	{:else if number}
		{number}
	{:else}
		<Pencil class="size-2.5" />
	{/if}
</span>
