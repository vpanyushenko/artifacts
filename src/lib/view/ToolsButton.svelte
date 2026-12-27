<script lang="ts" module>
	/** How big the round button is, in pixels. */
	export const across = 44;
	/** What's left of it at the edge once it's tucked away. A finger finds it from a little further in. */
	const tab = { width: 20, height: 48 };
	/** How far it stands from the window's edges. */
	export const edge = 8;
</script>

<script lang="ts">
	import {
		ArrowDown,
		ArrowLeft,
		ArrowLeftToLine,
		ArrowRight,
		ArrowRightToLine,
		ArrowUp,
		ChevronLeft,
		ChevronRight,
		MessageSquare,
		Unplug,
	} from '@lucide/svelte';
	import { tick } from 'svelte';
	import { Button, Marker, TooltipPopover, TooltipWrapper } from 'tglow-ui';
	import type { Item } from '../kit/Items.svelte';
	import { drags } from './drags.ts';
	import { Placed } from './place.svelte.ts';
	import ReachMenu from './ReachMenu.svelte';
	import { sight } from './sight.svelte.ts';

	type Props = {
		/** The open version's letter. None, where there's no other to tell it from. */
		letter?: string;
		/** All there is to know of it, for a screen reader. */
		says: string;
		/** Whether commenting is on. */
		isOn: boolean;
		/** Whether another version has a new step. */
		isNew: boolean;
		/** Whether the app isn't heard. */
		isCut: boolean;
		/** What it can stand in, in pixels, and how far down that starts for it. */
		room: { width: number; height: number };
		least: number;
		/** Told back: the side it's at. */
		side: 'left' | 'right';
		/** Whether it's out of sight, as while its panel is open. */
		isHidden: boolean;
		/** Whether a key was pressed last. */
		keyed: boolean;
		onopen: () => void;
	};
	let {
		letter,
		says,
		isOn,
		isNew,
		isCut,
		room,
		least,
		side = $bindable(),
		isHidden,
		keyed,
		onopen,
	}: Props = $props();

	const placed = new Placed();
	const place = $derived(placed.now);
	$effect.pre(() => {
		side = place.side;
	});

	const within = (at: number, from: number, to: number) => Math.max(from, Math.min(to, at));
	const lowest = $derived(Math.max(0, room.height - across));
	/** What it's over at the top it stays clear of, but it's never out of sight for that. */
	const highest = $derived(Math.min(lowest, Math.max(0, least)));

	/** Where a finger has it, and whether that's past the edge. */
	let drag = $state.raw<{ x: number; y: number; isPast: boolean }>();
	const isTab = $derived(drag ? drag.isPast : place.isAway);
	const isLeft = $derived(drag ? drag.x + across / 2 < room.width / 2 : place.side === 'left');
	const at = $derived.by(() => {
		const y = drag?.y ?? within(place.down * lowest, highest, lowest);
		if (isTab) {
			const x = isLeft ? -edge : room.width + edge - tab.width;
			return { x, y: y - (tab.height - across) / 2 };
		}
		return { x: drag?.x ?? (isLeft ? 0 : room.width - across), y };
	});

	let from = { x: 0, y: 0 };
	const dragging = drags({
		onmove: (by, { clientX }) => {
			if (!drag) {
				places = undefined;
				const x = isTab ? at.x + (tab.width - across) / 2 : at.x;
				from = { x, y: within(place.down * lowest, highest, lowest) };
			}
			const { left, right } = sight.now;
			const past = across / 2 + edge;
			const x = within(from.x + by.x, -past, room.width - across + past);
			const y = within(from.y + by.y, highest, lowest);
			// Its middle is all but at the edge, or the finger is: that can go no further.
			const middle = x + across / 2;
			const isPast =
				middle < 4 || middle > room.width - 4 || clientX < left + 4 || clientX > right - 4;
			drag = { x, y, isPast };
		},
		onend: () => {
			if (!drag) return;
			const down = lowest ? drag.y / lowest : place.down;
			placed.put({ side: isLeft ? 'left' : 'right', down, isAway: drag.isPast });
			drag = undefined;
		},
		oncancel: () => {
			drag = undefined;
		},
		onhold: () => openPlaces(false),
	});

	let button = $state<HTMLElement>();
	export const focus = (isSeen: boolean) =>
		button?.focus({ preventScroll: true, focusVisible: isSeen });

	// Where it can go with no dragging.
	let places = $state<{ keyed: boolean }>();
	function openPlaces(keyed: boolean) {
		if (!isHidden) places = { keyed };
	}
	// They go with the button, and don't come back with it.
	$effect.pre(() => {
		if (isHidden) places = undefined;
	});
	async function closePlaces() {
		const had = places;
		places = undefined;
		await tick();
		if (had) focus(had.keyed);
	}
	const other = $derived(place.side === 'left' ? 'right' : 'left');
	const items = $derived<Item[]>([
		{
			id: other,
			label: `Move to the ${other}`,
			icon: other === 'left' ? ArrowLeft : ArrowRight,
		},
		...(place.down > 0.05 ? [{ id: 'top', label: 'Move to the top', icon: ArrowUp }] : []),
		...(place.down < 0.95 ? [{ id: 'foot', label: 'Move to the bottom', icon: ArrowDown }] : []),
		place.isAway
			? { id: 'back', label: 'Bring it back', icon: isLeft ? ArrowRight : ArrowLeft }
			: {
					id: 'away',
					label: 'Tuck it away',
					icon: isLeft ? ArrowLeftToLine : ArrowRightToLine,
				},
	]);
	function pick(id: string) {
		if (id === 'left' || id === 'right') placed.put({ side: id, isAway: false });
		else if (id === 'top') placed.put({ down: 0, isAway: false });
		else if (id === 'foot') placed.put({ down: 1, isAway: false });
		else placed.put({ isAway: id === 'away' });
	}

	const id = $props.id();
	/** What it does besides, for who points at it or is on it with the keyboard. */
	const moves = 'Drag it out of your way\nHold it for places to put it';

	/** While the places are open, a press puts those away alone. */
	function press() {
		if (places) closePlaces();
		else if (place.isAway) placed.put({ isAway: false });
		else onopen();
	}

	/** Up and down by so much. To the side it's at, it's tucked away there. */
	function keydown(event: KeyboardEvent) {
		if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
		const { key } = event;
		if (key === 'ArrowUp' || key === 'ArrowDown') {
			const by = key === 'ArrowUp' ? -0.1 : 0.1;
			placed.put({ down: within(place.down + by, 0, 1) });
		} else if (key === 'ArrowLeft' || key === 'ArrowRight') {
			const to = key === 'ArrowLeft' ? 'left' : 'right';
			if (to === place.side) placed.put({ isAway: true });
			else placed.put(place.isAway ? { isAway: false } : { side: to });
		} else return;
		places = undefined;
		event.preventDefault();
		event.stopPropagation();
	}
</script>

{#if places}
	<!-- A press beside it closes it, and presses nothing there. The button is over this, for the finger
	     that held it. -->
	<div class="pointer-events-auto fixed inset-0" aria-hidden="true" onclick={closePlaces}></div>
	{const isLow = $derived(at.y > room.height / 2)}
	{const over = $derived(isLow ? room.height - at.y : at.y + across)}
	<ReachMenu
		name="Move the tools"
		{items}
		keyed={places.keyed}
		origin="{isLow ? 'bottom' : 'top'} {isLeft ? 'left' : 'right'}"
		class="absolute z-1 {isLeft ? 'left-0' : 'right-0'}"
		style="{isLow ? 'bottom' : 'top'}: {over + 8}px; max-height: {room.height - over - 8}px"
		onpick={pick}
		onclose={closePlaces}
	/>
{/if}
<!-- The kit's tooltip finds its place by the window, so it's beside what moves the button, not in it. -->
<TooltipWrapper class="contents" warmUp placement="left" describedBy="{id}-moves">
	<div class={['place', { dragged: drag }]} style:translate="{at.x}px {at.y}px">
		<Button
			theme={isOn ? 'solid' : 'outline'}
			color="blue"
			size="medium"
			ariaLabel={says}
			aria-haspopup="dialog"
			aria-expanded={false}
			data-commenting
			class={[
				'shrink-0 touch-none text-base font-semibold shadow-lg select-none',
				isOn
					? '[&_svg]:text-white'
					: 'bg-background-100 ring-gray-alpha-400 hover:bg-gray-100 [&_svg]:text-gray-1000',
				isTab
					? `h-12 w-5 min-w-5 px-0 ${isLeft ? 'rounded-l-none rounded-r-lg' : 'rounded-l-lg rounded-r-none'}`
					: 'h-11 w-11 min-w-11 rounded-full px-0',
			].join(' ')}
			onclick={press}
			onkeydown={keydown}
			oncontextmenu={(event) => {
				event.preventDefault();
				openPlaces(keyed);
			}}
			{@attach dragging}
			{@attach (node: HTMLElement) => {
				button = node;
			}}
		>
			{#if isTab}
				{const Way = $derived(isLeft ? ChevronRight : ChevronLeft)}
				<Way class="size-4 shrink-0" />
			{:else if isCut}
				<Unplug class="size-5 shrink-0" />
			{:else if letter}
				{letter}
			{:else}
				<MessageSquare class="size-5 shrink-0" />
			{/if}
		</Button>
		{#if isCut || isNew}
			<!-- On the corner of it, with a line around it, so it's seen on the blue too. -->
			<Marker
				color={isCut ? 'amber' : 'primary'}
				size="md"
				class="pointer-events-none absolute rounded-full ring-2 ring-background-100 {isTab
					? `-top-1 ${isLeft ? '-right-1' : '-left-1'}`
					: 'top-0 right-0'}"
			/>
		{/if}
	</div>
	<span id="{id}-moves" hidden data-tooltip-description>{moves}</span>
	{#if !places && !drag}
		<TooltipPopover><p class="whitespace-pre-line">{moves}</p></TooltipPopover>
	{/if}
</TooltipWrapper>

<style>
	/* It goes to its place as the kit's own springs do: at once, with less motion. */
	.place {
		position: absolute;
		top: 0;
		left: 0;
		pointer-events: auto;
		transition: translate var(--motion-spring-snappy-duration) var(--motion-spring-snappy);
	}

	.dragged {
		transition: none;
	}
</style>
