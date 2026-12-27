<script lang="ts">
	import { MessageSquare } from '@lucide/svelte';
	import Button from '../kit/Button.svelte';

	type Props = {
		/** How many show on the step that's open. */
		count: number;
		/** Whether there's a list of them: there are any, and no chat that has them. */
		any: boolean;
		/** Whether their list is open. */
		listed: boolean;
		/** Why it can't be opened now. */
		off?: string;
		ontoggle: () => void;
	};
	const { count, any, listed, off, ontoggle }: Props = $props();
</script>

{#if any || listed}
	<Button
		icon={MessageSquare}
		label={String(count)}
		ariaLabel="All comments ({count})"
		aria-controls="comments"
		aria-expanded={listed}
		tip="All comments"
		{off}
		placement="bottom"
		size="medium"
		class="px-2 font-medium tabular-nums text-gray-900 hover:text-gray-1000 aria-expanded:bg-gray-200 aria-expanded:text-gray-1000"
		onclick={ontoggle}
	/>
{/if}
