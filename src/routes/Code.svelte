<script lang="ts">
	import { encode } from 'uqr';

	/** A link as a code for a phone's camera. Black on white in the dark too, or many can't read it. */
	const { link, label }: { link: string; label: string } = $props();

	const code = $derived(encode(link, { ecc: 'M', border: 0 }));
	const path = $derived(
		code.data.flatMap((row, y) => row.map((is, x) => (is ? `M${x} ${y}h1v1h-1z` : ''))).join(''),
	);
</script>

<svg
	viewBox="0 0 {code.size} {code.size}"
	role="img"
	aria-label={label}
	shape-rendering="crispEdges"
>
	<path d={path} />
</svg>

<style>
	svg {
		display: block;
		width: 100%;
		height: 100%;
		fill: #000;
	}
</style>
