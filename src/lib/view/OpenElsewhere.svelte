<script lang="ts">
	import { ExternalLink } from '@lucide/svelte';
	import Button from '../kit/Button.svelte';

	/** `href` shows the same prototype on its own. */
	const { href, label }: { href: string; label: string } = $props();
</script>

<Button
	{href}
	hrefNewPage
	draggable="false"
	icon={ExternalLink}
	ariaLabel={label}
	tip={label}
	placement="bottom"
	size="medium"
/>
