<script lang="ts">
	import { Maximize, Monitor, Smartphone, Tablet } from '@lucide/svelte';
	import Menu from '../kit/Menu.svelte';
	import { isViewSize, sizes, type ViewSize } from './sizes.ts';

	type Props = {
		size: ViewSize;
		/** Whether there's room for its name beside its icon. */
		named: boolean;
	};
	let { size = $bindable(), named }: Props = $props();

	const icons = { fill: Maximize, phone: Smartphone, tablet: Tablet, desktop: Monitor };
	const names = {
		fill: 'Fill',
		phone: sizes.phone.name,
		tablet: sizes.tablet.name,
		desktop: sizes.desktop.name,
	};
	const all = Object.entries(names).map(([id, name]) => ({ id: id as ViewSize, name }));
	const items = $derived(
		all.map(({ id, name }) => ({ id, label: name, icon: icons[id], checked: id === size })),
	);
	const Icon = $derived(icons[size]);
</script>

{#snippet face()}
	<Icon class="size-4 shrink-0 text-gray-900" />
	{#if named}
		<!-- Every name is there, one over the other, so it's as wide whichever is on. -->
		<span class="ml-2 grid justify-items-start">
			{#each all as { id, name } (id)}
				<span class={['col-start-1 row-start-1', { invisible: id !== size }]}>{name}</span>
			{/each}
		</span>
	{/if}
{/snippet}

<Menu
	name="Size"
	label={names[size]}
	tip={named ? undefined : `Size: ${names[size]}`}
	{face}
	outlined
	{items}
	class="shrink-0"
	onpick={(picked) => {
		if (isViewSize(picked)) size = picked;
	}}
/>
