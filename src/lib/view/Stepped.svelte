<script lang="ts">
	import { Chip } from 'tglow-ui';
	import { chipClass } from '../kit/chip.ts';

	type Props = {
		/** A version's letter. */
		letter: string;
		/** The step it's at. None, while that's its first, or where that's said beside it. */
		step?: string;
		/** Whether that step is new here. */
		fresh?: boolean;
	};
	/**
	 * A version by its letter, with its step beside it in the kit's chip: gray, or blue while it's new. With
	 * no step beside it, the letter is blue then, with a line under it, so its color alone doesn't say so.
	 */
	const { letter, step, fresh = false }: Props = $props();
</script>

<span class="flex items-center gap-1.5">
	<span
		class={[
			fresh &&
				!step &&
				'relative text-blue-900 after:absolute after:-inset-x-0.5 after:-bottom-0.5 after:h-0.5 after:rounded-full after:bg-blue-700',
		]}
		>{letter}</span
	>
	<!-- The kit pops a chip as it changes, and not as it's first drawn. So it's here before there's a step
	     to say, and pops for the first of those too. -->
	<Chip label={step} color={fresh ? 'blue' : 'gray'} class="{chipClass} {step ? '' : 'hidden'}" />
</span>
