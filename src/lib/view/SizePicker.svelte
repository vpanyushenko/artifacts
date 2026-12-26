<script lang="ts">
	import Picker from './Picker.svelte';
	import { type Size, sizes } from './sizes.ts';

	let { size = $bindable() }: { size: Size } = $props();
</script>

<Picker legend="Size" options={sizes} bind:value={size} />
