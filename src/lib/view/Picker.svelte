<script lang="ts" generics="Value extends string">
	import type { Component } from 'svelte';
	import { on } from 'svelte/events';
	import { Marker, TabsActive, TabsButton, TabsWrapper } from 'tglow-ui';
	import TitleTooltip from 'tglow-ui/ui/tooltip/TitleTooltip.svelte';
	import Lettered from './Lettered.svelte';
	import Stepped from './Stepped.svelte';

	type Option = {
		name: string;
		/** What its tooltip says, when that's more than its name. */
		hint?: string;
		icon?: Component<{ class?: string }>;
		/** What it shows in place of an icon. */
		text?: string;
		/** What stands beside that, gray, or blue while it's `fresh`. */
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
		/** Names beside the icons. */
		named?: boolean;
		/** How wide each one is, in pixels, where that's worked out from more than what shows. */
		each?: number;
		/** Whether what stands beside a `text` is in a chip. */
		chips?: boolean;
		/** Whether it's closer to it, where there is next to no room around them. */
		close?: boolean;
	};
	let {
		legend,
		options,
		value = $bindable(),
		off = {},
		named = false,
		each,
		chips = false,
		close = false,
	}: Props = $props();

	const group = $props.id();
	const all = $derived(Object.entries(options) as [Value, Option][]);
	const idOf = (option: Value) => `${group}-${option}`;

	/** The kit's switch takes any press, so one on what's off is stopped on its way there. */
	const holdOff = (node: HTMLElement) =>
		on(
			node,
			'click',
			(event) => {
				const { target } = event;
				if (target instanceof Element && target.closest('[aria-disabled="true"]')) {
					event.stopPropagation();
				}
			},
			{ capture: true },
		);
</script>

<!-- As the kit's own: each is as wide as the widest needs, whatever they show. -->
<fieldset aria-label={legend} {@attach holdOff}>
	<TabsWrapper
		class="grid w-fit auto-cols-fr grid-flow-col grid-rows-1 pointer-coarse:h-11"
		bind:activeId={
			() => idOf(value),
			(id) => {
				const picked = all.find(([option]) => idOf(option) === id)?.[0];
				if (picked && picked !== value) value = picked;
			}
		}
	>
		{#each all as [option, { name, hint, icon, text, tail, fresh, dot }] (option)}
			{const why = $derived(off[option])}
			<TitleTooltip text={why ?? hint ?? name} placement="bottom">
				{#snippet children(tooltip)}
					<!-- On a touch screen it's as tall as the switch, to a finger. -->
					<TabsButton
						id={idOf(option)}
						useIdAsLabel={false}
						{icon}
						aria-label={name}
						aria-disabled={why ? 'true' : undefined}
						aria-describedby={why ? `${idOf(option)}-off` : undefined}
						style={each ? `min-width: ${each}px` : undefined}
						class={[
							'min-w-8 aria-disabled:cursor-not-allowed aria-disabled:opacity-50',
							each ? 'px-0' : 'px-2.5',
							// The kit's tab shows no focus. A ring would be under the mark of the one that's picked.
							'focus-visible:outline-focus focus-visible:outline-primary focus-visible:-outline-offset-2 focus-visible:outline-solid',
							'pointer-coarse:min-w-11 pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-1',
						].join(' ')}
						{@attach tooltip}
					>
						{#if text && chips}
							<Stepped letter={text} step={tail} {fresh} />
						{:else if text}
							<Lettered {text} {tail} {fresh} {close} />
						{:else if named}
							<span>{name}</span>
						{/if}
						{#if dot}
							<!-- In the corner, over what's written, so the switch is as wide with it as without. -->
							<Marker color="primary" size="xs" class="absolute top-0.5 right-0.5" />
						{/if}
						{#if why}
							<span id="{idOf(option)}-off" hidden>{why}</span>
						{/if}
					</TabsButton>
				{/snippet}
			</TitleTooltip>
		{/each}
		<TabsActive />
	</TabsWrapper>
</fieldset>
