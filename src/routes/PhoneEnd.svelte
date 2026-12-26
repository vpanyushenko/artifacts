<script lang="ts">
	import type { Snippet } from 'svelte';
	import AllComments from '#lib/view/AllComments.svelte';
	import type PrototypeView from '#lib/view/PrototypeView.svelte';

	/** What stands at the end of a phone's one row, over the prototype. */
	type Props = {
		/** What shows the prototype, whose comments are counted here. */
		view?: ReturnType<typeof PrototypeView>;
		children?: Snippet;
	};
	const { view, children }: Props = $props();
</script>

{#if view}
	<AllComments {...view.all} />
{/if}
{@render children?.()}
