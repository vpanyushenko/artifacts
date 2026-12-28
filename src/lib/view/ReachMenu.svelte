<script lang="ts">
	import { initPopoverContext } from 'tglow-ui/ui/dropdown/context.svelte.js';
	import { motionFade, motionScale } from 'tglow-ui/utils/motion.js';
	import { claimOverlayEscape, registerOverlay } from 'tglow-ui/utils/overlay-stack.js';
	import Items, { type Item } from '../kit/Items.svelte';

	type Props = {
		/** What it picks, for a screen reader. */
		name: string;
		items: Item[];
		/** Whether a key opened it, so the keys' light is on the first of them. */
		keyed: boolean;
		/** Where it grows from, as CSS has it. */
		origin: string;
		class?: string;
		style?: string;
		onpick: (id: string) => void;
		onclose: () => void;
	};
	const {
		name,
		items,
		keyed,
		origin,
		class: classes = '',
		style,
		onpick,
		onclose,
	}: Props = $props();

	let surface = $state<HTMLElement>();
	const owner = Symbol('reach-menu');
	// Escape is its own until it closes, not until it has faded. Opened again meanwhile, it's the same one.
	let release: (() => void) | undefined;
	const claim = () => {
		release?.();
		release = registerOverlay(owner, { getElement: () => surface });
	};
	$effect(() => {
		claim();
		return () => release?.();
	});
	/** Whether Tab was pressed last. A finger that held what opened this gives that the focus as it lifts. */
	let isTabbed = false;
	initPopoverContext({
		isActive: () => true,
		getOpenSource: () => (keyed ? 'keyboard' : 'pointer'),
		close: () => onclose(),
		getBoundary: () => undefined,
	});
</script>

<svelte:window
	onkeydowncapture={(event) => {
		isTabbed = event.key === 'Tab';
		if (!claimOverlayEscape(event, owner)) return;
		release?.();
		onclose();
	}}
/>

<!-- A menu in Reach.svelte. The kit's popover is placed in the window's pixels, which Reach has its own of
     while a phone is zoomed in on. This one stands where it's written. -->
<div
	class={[
		'pointer-events-auto flex min-w-56 flex-col overflow-y-auto overscroll-contain rounded-md bg-background-100 p-2 text-sm text-gray-1000 shadow-lg ring-1 ring-gray-alpha-400',
		classes,
	]}
	role="presentation"
	data-tg-popover-surface
	{style}
	style:transform-origin={origin}
	bind:this={surface}
	in:motionScale={{ spring: 'snappy' }}
	out:motionFade={{ duration: 'quick' }}
	onintrostart={claim}
	onoutrostart={() => release?.()}
	onfocusout={({ relatedTarget }) => {
		// Tab leads on from it, as from any menu.
		if (!isTabbed || !(relatedTarget instanceof Node)) return;
		if (!surface?.contains(relatedTarget)) onclose();
	}}
>
	<Items {name} {items} {onpick} />
</div>
