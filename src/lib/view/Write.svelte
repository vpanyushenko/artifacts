<script lang="ts">
	import { ArrowUp, Check, Undo2, X } from '@lucide/svelte';
	import { tick, untrack } from 'svelte';
	import { TextareaInput } from 'tglow-ui';
	import Button from '../kit/Button.svelte';
	import { touched } from '../narrow.ts';
	import { sight } from './sight.svelte.ts';

	type Props = {
		words: string;
		/** A new comment is sent; one that's there is saved. */
		fresh: boolean;
		/** How many lines are drawn on it. With any it can do without words. */
		lines: number;
		/** Whether it leaves the keyboard down until the words are pressed, on a touch screen. */
		waits?: boolean;
		/** Why it wasn't kept. */
		trouble?: string;
		/** What there is to know of the words. */
		note?: string;
		/** Why it can't be kept now. The words stay. */
		off?: string;
		onsave: () => void;
		oncancel: () => void;
		/** Takes its last line off. None, where that can't be done. */
		onundo?: () => void;
	};
	let {
		words = $bindable(),
		fresh,
		lines,
		waits = false,
		trouble,
		note,
		off,
		onsave,
		oncancel,
		onundo,
	}: Props = $props();

	const hint = 'What should change?';
	const Save = $derived(fresh ? ArrowUp : Check);
	const save = $derived(fresh ? 'Add comment (Enter)' : 'Save (Enter)');
	const missing = $derived(
		words.trim() || lines ? undefined : `Write ${fresh ? 'or draw ' : ''}what should change first`,
	);
	let field: HTMLTextAreaElement | undefined;
	function take() {
		field?.focus({ preventScroll: true });
		field?.setSelectionRange(field.value.length, field.value.length);
	}
	$effect(() => {
		// A finger that has begun to draw goes on with that, and a keyboard would be over the page.
		if (untrack(() => waits && touched.current)) return;
		// At once, as a phone gives a field its keyboard only in the press itself. Then once more: a menu
		// it was opened from gives the keyboard back to its button as it closes.
		take();
		tick().then(take);
	});

	/** What it said as its last line was drawn. While it says that, the line is what came last. */
	let then = '';
	$effect(() => {
		void lines;
		then = untrack(() => words);
	});

	// What scrolls around it, a sheet or the list, has less room once a keyboard is up.
	$effect(() => {
		const { isTyping, height } = sight.now;
		if (!isTyping || !height) return;
		tick().then(() => {
			const holds = field?.closest('[data-scrolls]');
			if (!field || !holds) return;
			const room = 12;
			const { top, bottom } = holds.getBoundingClientRect();
			const at = field.getBoundingClientRect();
			if (at.bottom > bottom - room) holds.scrollTop += at.bottom - bottom + room;
			else if (at.top < top + room) holds.scrollTop -= top + room - at.top;
		});
	});

	function press(event: KeyboardEvent) {
		// Enter also picks a word where letters are composed, as in Japanese: 229 is Safari's.
		const composing = event.isComposing || event.keyCode === 229;
		if (event.key === 'Enter' && !event.shiftKey && !composing) {
			event.preventDefault();
			if (!missing && !off) onsave();
		} else if (event.key === 'Escape' && !composing) {
			event.stopPropagation();
			oncancel();
		} else if (event.key === 'z' && (event.metaKey || event.ctrlKey) && !event.shiftKey) {
			if (!onundo || words !== then) return;
			event.preventDefault();
			onundo();
		}
	}
</script>

{#if touched.current}
	<!-- Escape does this where there's a keyboard, and a press beside it keeps what's written. -->
	<header class="flex items-center justify-between">
		<small class="text-sm">{fresh ? 'New comment' : 'Edit comment'}</small>
		<Button
			icon={X}
			ariaLabel="Cancel"
			class="-mt-1.5 -mr-1.5 -mb-1 rounded-full"
			onclick={oncancel}
		/>
	</header>
{/if}
<div class="field max-h-32 overflow-auto pr-1.5 pb-1.5 text-sm pointer-coarse:text-base">
	<!-- The same words unseen behind the field give it its height, in every browser, with room after the
	     last of them for what stands there. -->
	<p class="same" dir="auto" aria-hidden="true">
		{words || hint}<span class={{ both: onundo }}></span>
	</p>
	<TextareaInput
		rows={1}
		dir="auto"
		aria-label="Your comment"
		placeholder={hint}
		maxlength={10000}
		enterkeyhint="done"
		bind:value={words}
		onkeydown={press}
		class={[
			'h-full resize-none overflow-hidden rounded-none bg-transparent px-0 py-1 wrap-anywhere shadow-none pointer-coarse:py-2',
			'ring-0 focus:ring-0 focus-visible:ring-0',
			'text-[length:inherit] leading-[inherit] sm:text-[length:inherit] sm:leading-[inherit]',
		].join(' ')}
		{@attach (node: HTMLTextAreaElement) => {
			field = node;
		}}
	/>
	<div class="does">
		{#if onundo}
			<Button
				icon={Undo2}
				ariaLabel="Undo the last line"
				tip="Undo the last line"
				class="does-one"
				onclick={() => {
					onundo();
					// It goes with the last line, and the keyboard would go with it.
					if (!touched.current) take();
				}}
			/>
		{/if}
		<Button
			theme="solid"
			ariaLabel={save}
			tip={save}
			off={off ?? missing}
			class="does-one"
			onclick={onsave}
		>
			<Save class="size-3.5" />
		</Button>
	</div>
</div>
{#if off || note}
	<p class="mr-1.5 mb-2 text-xs text-gray-900" role="status">{off || note}</p>
{/if}
{#if trouble && !off}
	<p class="mr-1.5 mb-2 text-xs text-red-900" role="alert">{trouble}</p>
{/if}

<style>
	.field {
		--above: 0.25rem;
		--between: 0.25rem;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
	}

	/* The kit's field is in a box of its own. */
	.same,
	.does,
	.field :global(div:has(> textarea)) {
		grid-area: 1 / 1;
	}

	.same {
		padding-block: var(--above);
		visibility: hidden;
		overflow-wrap: anywhere;
		white-space: pre-wrap;
	}

	.same span {
		display: inline-block;
		width: 1.75rem;
		height: 1px;
	}

	.same .both {
		width: calc(3.25rem + var(--between));
	}

	/* At the end of the last line, or where there are more than show, of the last one in sight. */
	.does {
		display: flex;
		align-items: center;
		align-self: end;
		justify-self: end;
		gap: var(--between);
		position: sticky;
		z-index: 1;
		bottom: 0;
		height: calc(1lh + 2 * var(--above));
	}

	.field:has(:global(textarea:dir(rtl))) .does {
		flex-direction: row-reverse;
		justify-self: start;
	}

	/* 24 px to look at, and more around it to press. */
	.does :global(.does-one) {
		width: 1.5rem;
		min-width: 1.5rem;
		height: 1.5rem;
		min-height: 1.5rem;
		border-radius: 50%;
	}

	.does :global(.does-one::after) {
		position: absolute;
		inset: -4px -2px;
		content: "";
	}

	@media (pointer: coarse) {
		.field {
			--above: 0.5rem;
			--between: 1.25rem;
		}

		.does :global(.does-one::after) {
			inset: -10px;
		}
	}
</style>
