<script module lang="ts">
	export type Item = {
		id: string;
		label: string;
		detail?: string;
		checked: boolean;
		/** Has a plus, for one that starts something. */
		adds?: boolean;
		/** Whether an agent is at work on it. */
		working?: boolean;
	};
</script>

<script lang="ts">
	import {
		app,
		Divider,
		DropdownPopover,
		DropdownWrapper,
		hideDropdown,
		IconPlus,
		Menu,
		MenuItem,
		toggleDropdown,
	} from 'tglow-ui';
	import Button from './Button.svelte';

	type Props = {
		/** What it picks, for a screen reader. */
		name: string;
		/** The button's words. */
		label: string;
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
		label,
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
	const open = $derived(app.dropdownId === id);
	const lists = $derived(
		((Array.isArray(items[0]) ? items : [items]) as Item[][]).filter((list) => list.length),
	);

	$effect(() => {
		if (off && open) hideDropdown(id);
	});
</script>

<!-- A press in a prototype's frame is out of this page's sight, but takes the focus from it. -->
<svelte:window onblur={() => hideDropdown(id)} />

<DropdownWrapper {id} class={classes}>
	<Button
		id="{id}-opens"
		{label}
		ariaLabel="{name}: {label}"
		hasMenu
		{tip}
		{off}
		placement={up ? 'top' : 'bottom'}
		class={[
			'max-w-full px-2 font-normal text-gray-900 hover:text-gray-1000 aria-expanded:bg-hover aria-expanded:text-gray-1000',
			// What it says still holds while it is off, so its arrow alone is dimmed.
			'aria-disabled:opacity-100 aria-disabled:[&_[data-button-menu-chevron]]:opacity-35',
		].join(' ')}
		onclick={() => {
			if (!open) onopen?.();
			toggleDropdown(id);
		}}
	/>
	<DropdownPopover
		role="presentation"
		verticalAlign={up ? 'top' : 'bottom'}
		horizontalAlign={up ? 'left' : 'auto'}
	>
		{#each lists as list, index (index)}
			{#if index}
				<Divider class="my-2 shrink-0" />
			{/if}
			<Menu class="max-w-80 gap-0.5" aria-label={name}>
				{#each list as item (item.id)}
					<MenuItem
						label={item.label}
						description={item.detail}
						icon={item.adds ? IconPlus : undefined}
						badge={item.working || undefined}
						badgeColor="blue"
						isPicked={item.checked}
						class="pointer-coarse:py-3"
						onclick={() => onpick(item.id)}
					/>
				{/each}
			</Menu>
		{/each}
	</DropdownPopover>
</DropdownWrapper>
