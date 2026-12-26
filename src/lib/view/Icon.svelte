<script lang="ts">
	import { icons } from './icons.ts';

	const { name }: { name: keyof typeof icons } = $props();
</script>

<svg viewBox="0 0 16 16" aria-hidden="true" class={{ dots: name === 'more' }}>
	<path d={icons[name]} />
</svg>

<style>
	svg {
		flex: none;
		width: 16px;
		height: 16px;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 1.6;
	}

	.dots {
		stroke-width: 2.6;
	}
</style>
