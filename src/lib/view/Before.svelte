<script lang="ts">
	import { History } from '@lucide/svelte';
	import { stepName } from '../core/step.ts';
	import Button from '../kit/Button.svelte';

	type Props = {
		/** The version before the newest. */
		before: number;
		/** Whether that one shows. */
		on: boolean;
		/** Whether there's room for its name. */
		named: boolean;
		/** Why it can't be flipped now. */
		off?: string;
		onflip: () => void;
	};
	const { before, on, named, off, onflip }: Props = $props();
</script>

<Button
	icon={History}
	label={named ? 'Before' : undefined}
	ariaLabel="Before"
	aria-pressed={on}
	tip={on ? 'Back to the newest' : `See ${stepName(before)} in its place`}
	{off}
	placement="bottom"
	size="medium"
	class="px-2 font-medium text-gray-900 hover:text-gray-1000 aria-pressed:bg-gray-200 aria-pressed:text-gray-1000"
	onclick={onflip}
/>
