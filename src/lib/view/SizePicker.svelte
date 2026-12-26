<script lang="ts">
	import { Maximize, Monitor, Smartphone, Tablet } from '@lucide/svelte';
	import Picker from './Picker.svelte';
	import { sizes, type ViewSize } from './sizes.ts';

	let { size = $bindable() }: { size: ViewSize } = $props();

	const options = {
		fill: { name: 'Fill', hint: 'Fill the space', icon: Maximize },
		phone: { ...sizes.phone, icon: Smartphone },
		tablet: { ...sizes.tablet, icon: Tablet },
		desktop: { ...sizes.desktop, icon: Monitor },
	};
</script>

<Picker legend="Size" {options} bind:value={size} />
