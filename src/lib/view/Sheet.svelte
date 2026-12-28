<script lang="ts">
	import type { Snippet } from 'svelte';
	import Reach from './Reach.svelte';
	import { sight } from './sight.svelte.ts';

	type Props = {
		label?: string;
		writing?: boolean;
		/** Itself on the page, to give it the keyboard. */
		element?: HTMLElement;
		/** Where it starts, from the window's top. */
		top?: number;
		children: Snippet;
	};
	let {
		label,
		writing = false,
		element = $bindable(),
		top = $bindable(),
		children,
	}: Props = $props();

	let height = $state(0);
	const now = $derived(sight.now);
	$effect(() => {
		void height;
		void now;
		top = element?.getBoundingClientRect().top;
	});
	$effect(() => () => {
		top = undefined;
	});
</script>

<!-- What a popover holds, at the foot of a phone's screen, or right on its keyboard. -->
<Reach>
	<section
		class={[
			'sheet text-sm text-gray-1000 outline-hidden focus-visible:ring-focus focus-visible:ring-primary',
			writing ? 'writing pt-1 pb-1.5 pl-3.5' : 'px-3 py-2.5',
			{ typing: now.isTyping, ends: label },
		]}
		data-scrolls
		aria-label={label}
		tabindex="-1"
		bind:this={element}
		bind:offsetHeight={height}
	>
		<div class={writing ? 'flex min-h-0 flex-col' : 'shrink-0'}>{@render children()}</div>
	</section>
</Reach>

<style>
	.sheet {
		display: flex;
		flex: none;
		flex-direction: column;
		/* Some of the prototype stays in sight over it, with the row above. */
		max-height: min(70%, calc(100% - 7rem));
		overflow: auto;
		border-top: 1px solid var(--color-gray-400);
		border-radius: 0.75rem 0.75rem 0 0;
		background: var(--color-background-100);
		box-shadow: 0 -8px 24px rgb(0 0 0 / 14%);
		overscroll-behavior: contain;
		pointer-events: auto;
		animation: comes var(--motion-duration-base) var(--motion-ease-out);
	}

	/* A comment is laid out from its end, so a long talk opens at what was said last. */
	.ends {
		flex-direction: column-reverse;
		overflow-anchor: none;
	}

	.writing {
		border-color: var(--color-primary);
	}

	/* Its tools are behind the keyboard. */
	.typing {
		max-height: 100%;
		margin-bottom: 0;
	}

	@keyframes comes {
		from {
			opacity: 0;
		}
	}
</style>
