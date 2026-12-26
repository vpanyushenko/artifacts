<script lang="ts">
	import { TriangleAlert, X } from '@lucide/svelte';
	import { cutShort } from '../core/step.ts';
	import type { Trouble } from '../core/types.ts';
	import Button from '../kit/Button.svelte';
	import { ready } from './ready.ts';

	type Props = {
		/** Why nothing came of what was sent, or its page wasn't checked to the end, where there's no chat to say so. */
		trouble: Trouble;
		/** Whether there are several versions, to say which. */
		several: boolean;
		onclose: () => void;
	};
	const { trouble, several, onclose }: Props = $props();

	const came = $derived(trouble.at && `${ready(trouble.at, undefined, several)}.`);
</script>

<!-- As the kit's notices look, and it stays until it's closed. The kit's banner stands in a page: in
     as little room as this, its × goes under the words. -->
<div
	role="status"
	class="pointer-events-auto absolute inset-x-2 top-1.5 z-4 mx-auto flex max-w-md items-start gap-2.5 rounded-lg bg-background-100 py-1.5 pr-1.5 pl-3 text-sm text-gray-1000 shadow-lg ring-1 ring-gray-alpha-400"
>
	<TriangleAlert class="mt-1.5 size-4 shrink-0 text-amber-900" />
	<p class="min-w-0 flex-1 py-1 wrap-anywhere">
		<strong class="font-semibold">{came ?? 'Nothing came of that.'}</strong>
		{came ? cutShort : ''}
		{trouble.says}
		{#if trouble.command}
			Run
			<code class="rounded-sm bg-gray-alpha-200 px-1 py-px select-all">{trouble.command}</code>
			in Terminal on the Mac.
		{/if}
		{came ? '' : 'Then send your comments again.'}
	</p>
	<Button
		icon={X}
		ariaLabel="Close"
		tip="Close"
		class="h-7 min-w-7 rounded-full"
		onclick={onclose}
	/>
</div>
