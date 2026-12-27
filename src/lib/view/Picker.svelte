<script lang="ts" generics="Value extends string">
	import { Marker, TabsActive, TabsButton, TabsWrapper, TitleTooltip } from 'tglow-ui';
	import Stepped from './Stepped.svelte';

	type Option = {
		name: string;
		/** What its tooltip says, when that's more than its name. */
		hint?: string;
		/** What it shows. */
		text: string;
		/** What stands in a chip beside that, gray, or blue while it's `fresh`. With none, the text is blue then. */
		tail?: string;
		fresh?: boolean;
		/** Whether it has a dot. Its name says what that stands for. */
		dot?: boolean;
	};
	type Props = {
		/** What it picks, for a screen reader. */
		legend: string;
		options: Record<Value, Option>;
		value: Value;
		/** Those that can't be picked now, each with why. */
		off?: { [option in Value]?: string };
		/** How wide each one is, in pixels, where that's worked out from more than what shows. */
		each?: number;
		/** Whether they take all the width there is, on the ground of what they stand in. */
		wide?: boolean;
	};
	let { legend, options, value = $bindable(), off = {}, each, wide = false }: Props = $props();

	const group = $props.id();
	const all = $derived(Object.entries(options) as [Value, Option][]);
	const idOf = (option: Value) => `${group}-${option}`;
</script>

<!-- As the kit's own: each is as wide as the widest needs, whatever they show. -->
<TabsWrapper
	ariaLabel={legend}
	class={[
		'grid auto-cols-fr grid-flow-col grid-rows-1',
		wide ? 'w-full overflow-visible rounded-lg bg-transparent p-0 shadow-none ring-0' : 'w-fit',
	].join(' ')}
	bind:activeId={
		() => idOf(value),
		(id) => {
			const picked = all.find(([option]) => idOf(option) === id)?.[0];
			if (picked && picked !== value) value = picked;
		}
	}
>
	{#each all as [option, { name, hint, text, tail, fresh, dot }] (option)}
		{const why = $derived(off[option])}
		<!-- One that's off says why in place of this. -->
		<TitleTooltip text={why ? '' : (hint ?? name)} placement={wide ? 'top' : 'bottom'}>
			{#snippet children(tooltip)}
				<TabsButton
					id={idOf(option)}
					useIdAsLabel={false}
					aria-label={name}
					isDisabled={Boolean(why)}
					disabledReason={why}
					style={each ? `min-width: ${each}px` : undefined}
					class={['min-w-8', each ? 'px-0' : 'px-2.5'].join(' ')}
					{@attach tooltip}
				>
					<Stepped letter={text} step={tail} {fresh} />
					{#if dot}
						<!-- In the corner, over what's written, so the switch is as wide with it as without. -->
						<Marker color="primary" size="xs" class="absolute top-0.5 right-0.5" />
					{/if}
				</TabsButton>
			{/snippet}
		</TitleTooltip>
	{/each}
	<TabsActive class={wide ? 'top-0 bottom-0' : ''} />
</TabsWrapper>
