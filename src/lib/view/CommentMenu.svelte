<script lang="ts">
	import { Pencil, Trash2 } from '@lucide/svelte';
	import { DropdownPopover, Menu, MenuItem, Tooltip } from 'tglow-ui';
	import Button from '../kit/Button.svelte';

	type Props = {
		/** Why it can't be deleted now. */
		off?: string;
		onedit: () => void;
		ondelete: () => void;
	};
	const { off, onedit, ondelete }: Props = $props();

	const label = 'Edit or delete';
	let button = $state<HTMLElement>();
	let open = $state(false);
</script>

<Button
	icon="more"
	ariaLabel={label}
	tip={label}
	aria-haspopup="menu"
	aria-expanded={open}
	class="rounded-full aria-expanded:bg-hover"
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
		<MenuItem label="Edit" icon={Pencil} onclick={onedit} />
		<Tooltip label={off ?? ''} placement="left" class="w-full leading-normal">
			<MenuItem
				label="Delete"
				icon={Trash2}
				isDisabled={Boolean(off)}
				class="text-red-900 [&_svg]:text-red-900"
				onclick={ondelete}
			/>
		</Tooltip>
	</Menu>
</DropdownPopover>
