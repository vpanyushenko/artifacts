<script lang="ts">
	import { Marker, Tooltip } from 'tglow-ui';
	import type { Standing } from '../live.svelte.ts';
	import { signOf } from './standing.ts';

	const { now }: { now: Standing } = $props();

	const sign = $derived(signOf(now));
	const isLive = $derived(now === 'live' && !sign.hint);
</script>

<Tooltip label={sign.hint ?? ''} placement="bottom" class="shrink-0 leading-normal">
	<p
		role="status"
		class={[
			'flex items-center gap-2 px-1.5 text-sm whitespace-nowrap',
			isLive ? 'text-gray-900' : 'text-gray-1000',
		]}
	>
		{#if sign.says}
			<!-- A ring, so it isn't told by its color alone. -->
			<Marker
				color={isLive ? 'green' : 'amber'}
				variant={isLive ? 'fill' : 'ring'}
				class={isLive ? '' : '[&>span]:border-amber-900'}
			/>
			{sign.says}
		{/if}
	</p>
</Tooltip>
