<script lang="ts">
	import { Check, Pencil, Reply, Trash2 } from '@lucide/svelte';
	import type { Component } from 'svelte';
	import { DropdownPopover, Menu, MenuItem, Tooltip } from 'tglow-ui';
	import Button from '../kit/Button.svelte';
	import { opened } from '../kit/menus.ts';
	import type { Does } from './lines.ts';

	type Props = {
		/** What can be done with the comment, in this order. */
		does: Does[];
		/** Why it can't be resolved or deleted now. */
		off?: string;
		onpick: (what: Does) => void;
		class?: string;
	};
	const { does, off, onpick, class: classes = '' }: Props = $props();

	const items: Record<Does, { label: string; icon: Component<{ class?: string }> }> = {
		reply: { label: 'Reply', icon: Reply },
		edit: { label: 'Edit', icon: Pencil },
		resolve: { label: 'Resolve', icon: Check },
		delete: { label: 'Delete', icon: Trash2 },
	};
	const label = 'More actions';
	let button = $state<HTMLElement>();
	let open = $state(false);
	const close = () => {
		open = false;
	};
	$effect(() => (open ? opened(close) : undefined));
	/** What's written is kept until the app is back, so that can always be done. */
	const isOff = (one: Does) => Boolean(off) && (one === 'resolve' || one === 'delete');
</script>

<Button
	icon="more"
	ariaLabel={label}
	tip={label}
	aria-haspopup="menu"
	aria-expanded={open}
	class="rounded-full aria-expanded:bg-hover {classes}"
	onclick={() => {
		open = !open;
	}}
	{@attach (node: HTMLElement) => {
		button = node;
	}}
/>
<DropdownPopover
	anchor={button ?? null}
	bind:isOpen={open}
	role="presentation"
	horizontalAlign="right"
	width="10rem"
	class="min-w-0"
>
	<Menu class="gap-0.5" aria-label={label}>
		{#each does as one (one)}
			<Tooltip label={isOff(one) ? (off ?? '') : ''} placement="left" class="w-full leading-normal">
				<MenuItem
					label={items[one].label}
					icon={items[one].icon}
					isDisabled={isOff(one)}
					class={one === 'delete' ? 'text-red-900 [&_svg]:text-red-900' : ''}
					onclick={() => onpick(one)}
				/>
			</Tooltip>
		{/each}
	</Menu>
</DropdownPopover>
