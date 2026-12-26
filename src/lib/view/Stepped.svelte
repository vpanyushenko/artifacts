<script lang="ts">
	import { Chip } from 'tglow-ui';
	import { chipClass } from '../kit/chip.ts';

	type Props = {
		/** A version's letter. */
		letter: string;
		/** The step it's at. None, while that's its first. */
		step?: string;
		/** Whether that step is new here. */
		fresh?: boolean;
	};
	/** A version by its letter, with its step beside it in the kit's chip: gray, or blue while it's new. */
	const { letter, step, fresh = false }: Props = $props();
</script>

<span class="flex items-center gap-1.5">
	<span>{letter}</span>
	<!-- The kit pops a chip as it changes, and not as it's first drawn. So it's here before there's a step
	     to say, and pops for the first of those too. -->
	<Chip label={step} color={fresh ? 'blue' : 'gray'} class="{chipClass} {step ? '' : 'hidden'}" />
</span>
