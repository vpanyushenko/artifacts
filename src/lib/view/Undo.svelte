<script lang="ts">
	type Props = {
		/** What was done. */
		says: string;
		onundo: () => void;
		onleave: () => void;
	};
	const { says, onundo, onleave }: Props = $props();

	/** How long it stays, but for the time it's pointed at. */
	const stays = 6000;

	let left: HTMLElement;
	let button: HTMLElement;
	let time: Animation | undefined;
	// The line running down is the clock itself, so the two never differ. Without motion it's hidden,
	// and still runs.
	$effect(() => {
		const shrink = [{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }];
		const running = left.animate(shrink, { duration: stays, fill: 'forwards' });
		running.onfinish = () => onleave();
		time = running;
		button.focus({ preventScroll: true });
		return () => running.cancel();
	});
</script>

<div role="status" onpointerenter={() => time?.pause()} onpointerleave={() => time?.play()}>
	<span>{says}</span>
	<button type="button" bind:this={button} onclick={onundo}>Undo</button>
	<i bind:this={left}></i>
</div>

<style>
	/* It fills what it's in, so pointing anywhere on it holds the time. */
	div {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin: -9px -12px;
		padding: 7px 8px 7px 12px;
		overflow: hidden;
		border-radius: 11px;
		color: var(--muted);
		font-size: 0.84375rem;
	}

	button {
		padding: 6px 8px;
		border: 0;
		border-radius: 6px;
		background: none;
		color: var(--focus);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}

	button:hover {
		background: var(--surface);
	}

	button:focus-visible {
		outline-offset: -2px;
	}

	i {
		position: absolute;
		inset: auto 0 0;
		height: 2px;
		background: var(--mark);
		transform-origin: 0 50%;
	}

	@media (prefers-reduced-motion: reduce) {
		i {
			visibility: hidden;
		}
	}

	@media (pointer: coarse) {
		button {
			min-width: 60px;
			min-height: 44px;
		}
	}
</style>
