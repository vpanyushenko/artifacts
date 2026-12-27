<script module lang="ts">
	export type { Item } from './Items.svelte';
</script>

<script lang="ts">
	import type { Component, Snippet } from 'svelte';
	import { DropdownPopover, IconChevronDown } from 'tglow-ui';
	import Button from './Button.svelte';
	import Items, { type Item } from './Items.svelte';
	import { opened } from './menus.ts';

	type Props = {
		/** What it picks, for a screen reader. */
		name: string;
		/** Stands ahead of the button's words, or in their place, which its name says then. */
		icon?: Component<{ class?: string }>;
		/** The button's words. */
		label?: string;
		/** What it shows in place of them, which are then for a screen reader alone. */
		face?: Snippet;
		/** Whether the button has an outline, for one that stands among other controls. */
		outlined?: boolean;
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
		/** Its button's. */
		class?: string;
	};
	const {
		name,
		icon,
		label = '',
		face,
		outlined = false,
		items,
		onpick,
		onopen,
		up = false,
		tip,
		off,
		class: classes = '',
	}: Props = $props();

	let button = $state<HTMLElement>();
	let open = $state(false);
	export const focus = () => button?.focus();
	export const close = () => {
		open = false;
	};
	$effect(() => {
		if (off) close();
	});
	$effect(() => (open ? opened(close) : undefined));

	function toggle() {
		if (!open) onopen?.();
		open = !open;
	}

	/** Whether its words are cut off, so its tooltip says them. */
	let isCut = $state(false);
	function measure({ currentTarget }: { currentTarget: Element }) {
		const words = currentTarget.querySelector('.truncate');
		isCut = Boolean(words && words.scrollWidth > words.clientWidth);
	}
</script>

<Button
	theme={outlined ? 'outline' : 'ghost'}
	icon={face ? undefined : icon}
	label={face ? undefined : label}
	ariaLabel={[name, icon && !face ? undefined : label].filter(Boolean).join(': ')}
	hasMenu
	aria-expanded={open}
	tip={tip ?? (isCut ? label : undefined)}
	{off}
	placement={up ? 'top' : 'bottom'}
	class={[
		'max-w-full aria-expanded:bg-hover',
		outlined
			? `font-medium ${label ? 'px-3' : 'px-2'}`
			: 'px-2 font-normal text-gray-900 hover:text-gray-1000 aria-expanded:text-gray-1000',
		// What it says still holds while it is off, so its arrow alone is dimmed.
		'aria-disabled:opacity-100 aria-disabled:[&_[data-button-menu-chevron]]:opacity-35',
		classes,
	].join(' ')}
	onpointerenter={measure}
	onfocus={measure}
	onclick={toggle}
	onkeydown={(event) => {
		// As a list to pick from has it, besides Enter and Space.
		const isPlain = !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey;
		if (open || !isPlain || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
		event.preventDefault();
		toggle();
	}}
	{@attach (node: HTMLElement) => {
		button = node;
	}}
>
	{#if face}
		<!-- Ahead of its arrow, as the kit draws it. -->
		{@render face()}
		<span class="ml-1.5 flex shrink-0 items-center" data-button-menu-chevron>
			<IconChevronDown class="h-3 w-3 text-gray-900" />
		</span>
	{/if}
</Button>
<DropdownPopover
	anchor={button ?? null}
	bind:isOpen={open}
	role="presentation"
	verticalAlign={up ? 'top' : 'bottom'}
	horizontalAlign={up ? 'left' : 'auto'}
>
	<Items {name} {items} {onpick} />
</DropdownPopover>
