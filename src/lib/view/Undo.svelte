<script lang="ts">
	import Button from '../kit/Button.svelte';

	type Props = {
		/** What was done. */
		says: string;
		onundo: () => void;
		onleave: () => void;
	};
	const { says, onundo, onleave }: Props = $props();

	/** How long it stays, but for the time it's pointed at. */
	const stays = 6000;

	const id = $props.id();
	let left: HTMLElement;
	let time: Animation | undefined;
	// The line running down is the clock itself, so the two never differ. Without motion it's hidden,
	// and still runs.
	$effect(() => {
		const shrink = [{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }];
		const running = left.animate(shrink, { duration: stays, fill: 'forwards' });
		running.onfinish = () => onleave();
		time = running;
		document.getElementById(id)?.focus({ preventScroll: true });
		return () => running.cancel();
	});
</script>

<!-- It fills what it's in, so pointing anywhere on it holds the time. The kit's notice stands at the
     window's edge and shows no time left, so this one is ours. -->
<div
	role="status"
	class="relative -mx-3 -my-2 flex items-center justify-between overflow-hidden rounded-md py-1.5 pr-2 pl-3 text-gray-900"
	onpointerenter={() => time?.pause()}
	onpointerleave={() => time?.play()}
>
	<span>{says}</span>
	<Button {id} label="Undo" theme="outline" onclick={onundo} />
	<i
		class="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-primary motion-reduce:invisible"
		bind:this={left}
	></i>
</div>
