<script lang="ts">
	import { MessageSquare, Pencil } from '@lucide/svelte';
	import Button from '../kit/Button.svelte';
	import { drawKey } from './holding.ts';

	type Props = {
		/** Whether a press on the prototype comments on it. */
		commenting: boolean;
		/** Whether the next one is drawn with no key held. */
		drawing: boolean;
		/** Whether there's room for its name beside its icon. */
		named: boolean;
		/** Whether it takes all the width there is. */
		wide?: boolean;
		/** Why nothing can be commented on now. */
		off?: string;
	};
	let { commenting = $bindable(), drawing, named, wide = false, off }: Props = $props();

	const isOn = $derived(commenting && !off);
</script>

<!-- While it's on its icon is filled too, so it isn't its color alone that says so. -->
<Button
	theme="outline"
	size="medium"
	icon={drawing ? Pencil : MessageSquare}
	label={named ? 'Comment' : undefined}
	ariaLabel="Comment"
	data-commenting
	aria-pressed={isOn}
	tip={`Click to comment (C)\nDrag for a box\nHold ${drawKey} and drag to draw`}
	{off}
	placement="bottom"
	class={[
		'font-medium',
		wide ? 'flex-1' : '',
		'aria-pressed:bg-blue-100 aria-pressed:text-blue-900 aria-pressed:ring-blue-400 aria-pressed:hover:bg-blue-200',
		'aria-pressed:[&_svg]:fill-current aria-pressed:[&_svg]:text-blue-900',
	].join(' ')}
	onclick={() => {
		commenting = !commenting;
	}}
/>
