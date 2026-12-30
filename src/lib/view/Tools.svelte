<script lang="ts">
	import { type ComponentProps, tick, untrack } from 'svelte';
	import { holdDialogFocus } from 'tglow-ui/utils/dialog-focus.js';
	import { motionFade, motionScale } from 'tglow-ui/utils/motion.js';
	import { claimOverlayEscape, registerOverlay } from 'tglow-ui/utils/overlay-stack.js';
	import { drags } from './drags.ts';
	import Reach from './Reach.svelte';
	import { newsOf } from './shown.ts';
	import { sight } from './sight.svelte.ts';
	import { signOf } from './standing.ts';
	import ToolsButton, { edge } from './ToolsButton.svelte';
	import ToolsPanel from './ToolsPanel.svelte';

	type Props = Omit<ComponentProps<typeof ToolsPanel>, 'keyed' | 'onclose'> & {
		/** Whether something else has the screen: a comment, a line being drawn, the history. */
		isAway: boolean;
		/** Where what the button stays clear of at the top ends, from the window's top. */
		above: number;
		/** The same for the panel and the list over it, which can be less. */
		free: number;
		/** Told back: where the panel starts, from the window's top, while it's open. */
		top?: number;
	};
	let {
		isAway,
		above,
		free,
		top = $bindable(),
		commenting = $bindable(),
		comments,
		onhistory,
		...rest
	}: Props = $props();
	const { all, letter, drafting, standing } = $derived(rest);

	let isOpen = $state(false);
	let panel = $state<HTMLElement>();
	let button = $state<ReturnType<typeof ToolsButton>>();
	/** Whether a key was pressed last, not a mouse or a finger: only then does the focus show. */
	let keyed = $state(false);

	export async function focus() {
		await tick();
		if (isOpen) panel?.focus({ preventScroll: true });
		else button?.focus(keyed);
	}
	function close() {
		isOpen = false;
		focus();
	}
	// Whatever takes the screen takes it from the panel too.
	$effect.pre(() => {
		if (isAway) isOpen = false;
	});
	// What had the focus over the prototype is gone, as a comment that was closed.
	let wasAway = false;
	$effect(() => {
		const isBack = wasAway && !isAway;
		wasAway = isAway;
		if (isBack && document.activeElement === document.body) untrack(focus);
	});

	// As the kit's own dialogs do: the focus goes in, and round in it.
	const owner = Symbol('tools');
	$effect.pre(() => {
		if (isOpen) return untrack(() => holdDialogFocus(() => panel));
	});
	$effect(() => {
		if (isOpen) return registerOverlay(owner, { getElement: () => panel });
	});

	const now = $derived(sight.now);
	let room = $state<HTMLElement>();
	let width = $state(0);
	let height = $state(0);
	let side = $state<'left' | 'right'>('right');
	/** The same as `above`, from the top of what the button can stand in. */
	const least = $derived((above - now.top) * now.scale - (room?.offsetTop ?? 0) + edge);

	/** And from the top of what's in sight. Zoomed in on, that would soon be most of it. */
	const over = $derived(Math.max(0, Math.min((free - now.top) * now.scale, now.height / 3)));

	let taken = $state(0);
	$effect(() => {
		void taken;
		top = isOpen && panel ? now.top + panel.offsetTop / now.scale : undefined;
	});
	$effect(() => () => {
		top = undefined;
	});

	const sign = $derived(signOf(standing));
	const isOn = $derived(commenting && !drafting);
	const says = $derived(
		[
			`Tools. ${all.find((one) => one.letter === letter)?.name ?? ''}`,
			isOn && 'Commenting is on',
			newsOf(all),
			sign.hint && sign.says,
		]
			.filter(Boolean)
			.join('. '),
	);

	/** A drag beside the panel closes it, as a press there does, and moves nothing. */
	const beside = drags({ onmove: () => {}, onend: close, oncancel: close });
</script>

<svelte:window
	onkeydowncapture={(event) => {
		keyed = true;
		if (isOpen && claimOverlayEscape(event, owner)) close();
	}}
	onpointerdowncapture={() => {
		keyed = false;
	}}
/>

<p class="sr-only" role="status">{sign.hint && sign.says}</p>
<Reach yields>
	<div
		class={['room', { away: isAway || isOpen }]}
		bind:this={room}
		bind:clientWidth={width}
		bind:clientHeight={height}
	>
		{#if width && height}
			<ToolsButton
				letter={all.length > 1 ? letter : undefined}
				{says}
				{isOn}
				isNew={all.some((one) => one.isNew)}
				isCut={Boolean(sign.hint)}
				room={{ width, height }}
				{least}
				isHidden={isAway || isOpen}
				{keyed}
				bind:side
				bind:this={button}
				onopen={() => {
					isOpen = true;
				}}
			/>
		{/if}
	</div>
	{#if isOpen}
		<div class="beside" aria-hidden="true" onclick={close} {@attach beside}></div>
		<!-- As the kit marks what opens over the rest, so the view's keys don't work on what's under it. -->
		<div
			class={['tools outline-hidden', side]}
			data-tg-popover-surface
			role="dialog"
			aria-modal="true"
			aria-label="Tools"
			tabindex="-1"
			bind:this={panel}
			bind:offsetHeight={taken}
			style:transform-origin="bottom {side}"
			style:--over="{over}px"
			in:motionScale={{ spring: 'snappy' }}
			out:motionFade={{ duration: 'quick' }}
		>
			<ToolsPanel
				{...rest}
				{keyed}
				bind:commenting={
					() => commenting,
					(to) => {
						commenting = to;
						close();
					}
				}
				comments={{
					...comments,
					ontoggle: () => {
						isOpen = false;
						comments.ontoggle();
					},
				}}
				onhistory={() => {
					isOpen = false;
					onhistory();
				}}
				onclose={close}
			/>
		</div>
	{/if}
</Reach>

<style>
	/* What the round button can stand in: all that's in sight, but for a line at its edges, a phone's notch
	   and its home bar. */
	.room {
		position: absolute;
		inset: calc(env(safe-area-inset-top, 0px) + 0.5rem)
			calc(env(safe-area-inset-right, 0px) + 0.5rem) calc(env(safe-area-inset-bottom, 0px) + 0.5rem)
			calc(env(safe-area-inset-left, 0px) + 0.5rem);
		transition: opacity var(--motion-duration-quick) var(--motion-ease-out);
	}

	.away {
		visibility: hidden;
		opacity: 0;
	}

	.beside {
		position: absolute;
		inset: 0;
		pointer-events: auto;
		touch-action: pinch-zoom;
	}

	/* At the foot, whichever side the button is at, where a thumb is. In a wide window it's on that side. */
	.tools {
		display: flex;
		position: relative;
		flex-direction: column;
		/* With too little room for it, its foot is what stays in reach. */
		justify-content: flex-end;
		width: min(24rem, 100% - 1rem);
		max-height: calc(100% - var(--over) - var(--under));
		margin: 0 0.5rem var(--under);
		--under: calc(env(safe-area-inset-bottom, 0px) + 0.5rem);
	}

	.left {
		align-self: flex-start;
	}

	.right {
		align-self: flex-end;
	}
</style>
