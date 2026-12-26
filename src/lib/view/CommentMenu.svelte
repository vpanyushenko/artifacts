<script lang="ts">
	import { Pencil, Trash2 } from '@lucide/svelte';
	import {
		app,
		DropdownPopover,
		DropdownWrapper,
		hideDropdown,
		Menu,
		MenuItem,
		Tooltip,
		toggleDropdown,
	} from 'tglow-ui';
	import Button from '../kit/Button.svelte';

	type Props = {
		/** Why it can't be deleted now. */
		off?: string;
		onedit: () => void;
		ondelete: () => void;
	};
	const { off, onedit, ondelete }: Props = $props();

	const id = $props.id();
	const label = 'Edit or delete';
</script>

<!-- A press in the prototype's frame is out of this page's sight, but takes the focus from it. -->
<svelte:window onblur={() => hideDropdown(id)} />

<DropdownWrapper {id}>
	<Button
		icon="more"
		ariaLabel={label}
		tip={label}
		aria-haspopup="menu"
		aria-expanded={app.dropdownId === id}
		class="rounded-full aria-expanded:bg-hover"
		onclick={() => toggleDropdown(id)}
	/>
	<DropdownPopover role="presentation" horizontalAlign="right" width="10rem" class="min-w-0">
		<Menu class="gap-0.5" aria-label={label}>
			<MenuItem label="Edit" icon={Pencil} class="pointer-coarse:min-h-11" onclick={onedit} />
			<Tooltip label={off ?? ''} placement="left" class="w-full leading-normal">
				<MenuItem
					label="Delete"
					icon={Trash2}
					isDisabled={Boolean(off)}
					class="text-red-900 pointer-coarse:min-h-11 [&_svg]:text-red-900"
					onclick={ondelete}
				/>
			</Tooltip>
		</Menu>
	</DropdownPopover>
</DropdownWrapper>
