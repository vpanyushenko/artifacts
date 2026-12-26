<script lang="ts">
	import { Monitor, Smartphone, Tablet } from '@lucide/svelte';
	import Picker from './Picker.svelte';
	import { type Size, sizes } from './sizes.ts';

	let { size = $bindable() }: { size: Size } = $props();

	const options = {
		phone: { ...sizes.phone, icon: Smartphone },
		tablet: { ...sizes.tablet, icon: Tablet },
		desktop: { ...sizes.desktop, icon: Monitor },
	};
</script>

<Picker legend="Size" {options} bind:value={size} />
