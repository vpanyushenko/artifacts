<script lang="ts">
	import type { ComponentProps } from 'svelte';
	import { Button, TooltipPopover, TooltipWrapper } from 'tglow-ui';

	type Props = ComponentProps<typeof Button> & {
		/** What there is to know of it that it doesn't show, as the name of one that's only an icon. */
		tip?: string;
		/** Why it can't be pressed now. The keyboard still reaches it, and hears this. */
		off?: string;
		placement?: ComponentProps<typeof TooltipWrapper>['placement'];
	};
	const {
		tip,
		off,
		placement,
		theme = 'ghost',
		size = 'small',
		class: classes = '',
		...rest
	}: Props = $props();

	const id = $props.id();
	const says = $derived(off ?? tip);
</script>

<!-- The kit's button, with a tooltip of its own and room for a finger. -->
<TooltipWrapper
	class="contents"
	warmUp
	{placement}
	describedBy={says && says !== rest.ariaLabel ? `${id}-says` : undefined}
>
	{#if says}
		<span id="{id}-says" hidden data-tooltip-description>{says}</span>
		<TooltipPopover><p>{says}</p></TooltipPopover>
	{/if}
	<Button
		{theme}
		{size}
		isDisabled={Boolean(off)}
		class="shrink-0 pointer-coarse:min-h-11 pointer-coarse:min-w-11 {classes}"
		{...rest}
	/>
</TooltipWrapper>
