<script module lang="ts">
	import type { Component } from 'svelte';

	export type Item = {
		id: string;
		icon?: Component<{ class?: string }>;
		/** None, for one that its chip names. */
		label?: string;
		/** A chip after the label, gray, or blue while it's `fresh`. */
		chip?: string;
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
		/** Whether it has a dot at its end. Its caption says what that stands for. */
		dot?: boolean;
		/** Whether an agent is at work on it. */
		working?: boolean;
	};
</script>

<script lang="ts">
	import { Trash2 } from '@lucide/svelte';
	import { Divider, IconPlus, Menu, MenuItem } from 'tglow-ui';

	type Props = {
		/** What they're for, for a screen reader. */
		name: string;
		/** One list, or several with a line between. */
		items: Item[] | Item[][];
		onpick: (id: string) => void;
	};
	/** What a menu holds, wherever that opens. */
	const { name, items, onpick }: Props = $props();

	const lists = $derived(
		((Array.isArray(items[0]) ? items : [items]) as Item[][]).filter((list) => list.length),
	);
</script>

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
				label={item.label ?? ''}
				chip={item.chip}
				chipColor={item.fresh ? 'blue' : 'gray'}
				caption={item.caption}
				description={item.off ?? item.detail}
				icon={item.icon ?? (item.adds ? IconPlus : item.removes ? Trash2 : undefined)}
				badge={item.working || item.dot || undefined}
				badgeColor="blue"
				isPicked={item.checked}
				isDisabled={Boolean(item.off)}
				class={[
					item.removes && 'text-red-900 [&_svg]:text-red-900',
					// The captions line up, with a dot after them or not.
					!item.dot && list.some((one) => one.dot) && 'pr-9.5',
					// With no label ahead of it, it starts where the line under it does.
					item.chip && !item.label && '[&_[data-menu-item-chip]]:ml-0',
				]
					.filter(Boolean)
					.join(' ')}
				onclick={() => onpick(item.id)}
			/>
		{/each}
	</Menu>
{/each}
