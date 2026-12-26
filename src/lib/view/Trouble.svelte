<script lang="ts">
	import { Banner } from 'tglow-ui';
	import type { Trouble } from '../core/types.ts';

	/** Why nothing came of what was sent, where there's no chat to say so. */
	const { trouble, onclose }: { trouble: Trouble; onclose: () => void } = $props();
</script>

<div class="absolute inset-x-2 top-1.5 z-4 mx-auto max-w-lg rounded-md bg-background-100 shadow-lg">
	<Banner color="amber" class="rounded-md p-2 pl-3" onclick={onclose}>
		<p class="wrap-anywhere text-gray-1000">
			<strong class="font-semibold">Nothing came of that.</strong>
			{trouble.says}
			{#if trouble.command}
				Run
				<code class="rounded-sm bg-background-100 px-1 py-px select-all">{trouble.command}</code>
				in Terminal on the Mac.
			{/if}
			Then send your comments again.
		</p>
	</Banner>
</div>
