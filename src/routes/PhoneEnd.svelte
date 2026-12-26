<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Prototype } from '#lib/core/types.ts';
	import AllComments from '#lib/view/AllComments.svelte';
	import Before from '#lib/view/Before.svelte';
	import type PrototypeView from '#lib/view/PrototypeView.svelte';

	/** What stands at the end of a phone's one row, over the prototype. */
	type Props = {
		prototype?: Prototype;
		/** The older version that shows, when it isn't the newest. */
		older?: number;
		/** Why another one can't be opened now. */
		off?: string;
		onversion: (number?: number) => void;
		/** What shows the prototype, whose comments are counted here. */
		view?: ReturnType<typeof PrototypeView>;
		children?: Snippet;
	};
	const { prototype, older, off, onversion, view, children }: Props = $props();

	const before = $derived(prototype?.versions.at(-2)?.number);
</script>

{#if before && (!older || older === before)}
	<Before
		{before}
		on={older === before}
		named={false}
		{off}
		onflip={() => onversion(older ? undefined : before)}
	/>
{/if}
{#if view}
	<AllComments {...view.all} />
{/if}
{@render children?.()}
