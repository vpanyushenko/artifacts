<script lang="ts">
	import { goesIn } from '../core/going.ts';
	import type { Rect } from '../core/types.ts';
	import Button from '../kit/Button.svelte';
	import Over from './Over.svelte';

	type Props = {
		/** The name of the agent they go to, if that's known. */
		to?: string;
		/** Where it is: see Over.svelte. */
		bounds?: Rect;
		sheetTop?: number;
		onend?: (end?: number) => void;
		ontold: () => void;
	};
	const { to = 'your agent', bounds, sheetTop, onend, ontold }: Props = $props();
</script>

<!-- Said once, ahead of the first that go: each time is a turn on the person's own plan. -->
<Over {bounds} {sheetTop} {onend}>
	<div class="flex items-center gap-3">
		<p class="min-w-0 flex-1 py-1">
			Comments send themselves to {to}, {goesIn} after your last one. Each time uses a turn of your
			plan.
		</p>
		<Button label="OK" theme="outline" onclick={ontold} />
	</div>
</Over>
