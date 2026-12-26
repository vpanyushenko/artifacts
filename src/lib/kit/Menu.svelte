<script module lang="ts">
	export type Item = {
		id: string;
		label: string;
		/** What stands beside the label in gray, or in blue while it's `fresh`. */
		tail?: string;
		fresh?: boolean;
		/** A line under its label, or several, each on its own. */
		detail?: string;
		/** What stands at the label's end. */
		caption?: string;
		/** Whether it's the one that's picked. None, for one that does something instead. */
		checked?: boolean;
		/** Has a plus, for one that starts something. */
		adds?: boolean;
		/** Has a bin, for one that takes something away. */
		removes?: boolean;
		/** Why it can't be picked now, said in place of its detail. */
		off?: string;
		/** Whether an agent is at work on it. */
		working?: boolean;
	};
</script>

<script lang="ts">
	import { Trash2 } from '@lucide/svelte';
	import type { Component } from 'svelte';
	import {
		app,
		Divider,
		DropdownPopover,
		DropdownWrapper,
		hideDropdown,
		IconChevronDown,
		IconPlus,
		Menu,
		MenuItem,
		toggleDropdown,
	} from 'tglow-ui';
	import Button from './Button.svelte';

	type Props = {
		/** What it picks, for a screen reader. */
		name: string;
		/** Stands ahead of the button's words, or in their place. Its name says it all then. */
		icon?: Component;
		/** The button's words. */
		label?: string;
		/** What follows them, and shows whole however little room there is. */
		tail?: string;
		/** Its items, or several lists of them with a line between. */
		items: Item[] | Item[][];
		onpick: (id: string) => void;
		onopen?: () => void;
		/** Opens above its button. */
		up?: boolean;
		/** What there is to know of it besides its words. */
		tip?: string;
		/** Why nothing can be picked now. */
		off?: string;
		class?: string;
	};
	const {
		name,
		icon,
		label = '',
		tail = '',
		items,
		onpick,
		onopen,
		up = false,
		tip,
		off,
		class: classes = '',
	}: Props = $props();

	const id = $props.id();
	export const focus = () => document.getElementById(`${id}-opens`)?.focus();
	export const close = () => hideDropdown(id);
	const open = $derived(app.dropdownId === id);
	const lists = $derived(
		((Array.isArray(items[0]) ? items : [items]) as Item[][]).filter((list) => list.length),
	);

	$effect(() => {
		if (off && open) hideDropdown(id);
	});

	/** Whether its words are cut off, so its tooltip says them. */
	let isCut = $state(false);
	function measure({ currentTarget }: { currentTarget: Element }) {
		const words = currentTarget.querySelector('.truncate');
		isCut = Boolean(words && words.scrollWidth > words.clientWidth);
	}
</script>

<!-- A press in a prototype's frame is out of this page's sight, but takes the focus from it. -->
<svelte:window onblur={() => hideDropdown(id)} />

<DropdownWrapper {id} class={classes}>
	<Button
		id="{id}-opens"
		{icon}
		label={tail ? undefined : label}
		ariaLabel={icon ? name : `${name}: ${label}${tail}`}
		hasMenu
		tip={tip ?? (isCut ? label : undefined)}
		{off}
		placement={up ? 'top' : 'bottom'}
		class={[
			'max-w-full px-2 font-normal text-gray-900 hover:text-gray-1000 aria-expanded:bg-hover aria-expanded:text-gray-1000',
			// What it says still holds while it is off, so its arrow alone is dimmed.
			'aria-disabled:opacity-100 aria-disabled:[&_[data-button-menu-chevron]]:opacity-35',
		].join(' ')}
		onpointerenter={measure}
		onfocus={measure}
		onclick={() => {
			if (!open) onopen?.();
			toggleDropdown(id);
		}}
	>
		{#if tail}
			<!-- As the kit draws a label and its arrow, with the tail between them. -->
			<span class="truncate">{label}</span>
			<span class="shrink-0 whitespace-pre">{tail}</span>
			<span class="ml-1.5 flex shrink-0 items-center" data-button-menu-chevron>
				<IconChevronDown class="h-3 w-3" />
			</span>
		{/if}
	</Button>
	<DropdownPopover
		role="presentation"
		verticalAlign={up ? 'top' : 'bottom'}
		horizontalAlign={up ? 'left' : 'auto'}
	>
		{#each lists as list, index (index)}
			{#if index}
				<Divider class="my-2 shrink-0" />
			{/if}
			<!-- With captions its labels are short, so a caption keeps to one line. On a phone it's as wide as
			     there's room for beside its button, which can be less than on a desktop. -->
			<Menu
				class={[
					'max-w-80 gap-0.5 [&_[data-menu-item-description]]:whitespace-pre-line [&_[data-menu-item-description]]:[unicode-bidi:plaintext]',
					list.some((one) => one.caption) &&
						'sm:min-w-60 [&_[data-menu-item-caption]]:max-w-none [&_[data-menu-item-caption]]:whitespace-nowrap',
				]
					.filter(Boolean)
					.join(' ')}
				aria-label={name}
			>
				{#each list as item (item.id)}
					<MenuItem
						label={item.label}
						chip={item.tail}
						chipColor={item.fresh ? 'blue' : 'gray'}
						caption={item.caption}
						description={item.off ?? item.detail}
						icon={item.adds ? IconPlus : item.removes ? Trash2 : undefined}
						badge={item.working || undefined}
						badgeColor="blue"
						isPicked={item.checked}
						isDisabled={Boolean(item.off)}
						class={[
							'pointer-coarse:py-3',
							item.removes && 'text-red-900 [&_svg]:text-red-900',
							// The kit's chip, without its box: as the switch between versions shows it.
							item.tail &&
								'[&_[data-menu-item-chip]]:ml-0 [&_[data-menu-item-chip]]:bg-transparent [&_[data-menu-item-chip]]:px-0 [&_[data-menu-item-chip]]:align-baseline [&_[data-menu-item-chip]]:text-sm [&_[data-menu-item-chip]]:leading-5 [&_[data-menu-item-chip]]:tabular-nums [&_[data-menu-item-chip]]:ring-0',
							item.tail && !item.fresh && '[&_[data-menu-item-chip]]:font-normal',
						]
							.filter(Boolean)
							.join(' ')}
						onclick={() => onpick(item.id)}
					/>
				{/each}
			</Menu>
		{/each}
	</DropdownPopover>
</DropdownWrapper>
