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
		/** Takes the last line drawn on it off. None, where that can't be done. */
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
	let whole: HTMLElement | undefined;
	let lined: HTMLElement | undefined;
	let said: HTMLElement | undefined;
	let field: HTMLTextAreaElement | undefined;
	const toEnd = () => lined?.scrollTo({ top: lined.scrollHeight });
	function take() {
		field?.focus({ preventScroll: true });
		field?.setSelectionRange(field.value.length, field.value.length);
		toEnd();
	}
	$effect(() => {
		// A finger that has begun to draw goes on with that, and a keyboard would be over the page.
		if (untrack(() => waits && touched.current)) return;
		// At once, as a phone gives a field its keyboard only in the press itself. Then once more: a menu
		// it was opened from gives the keyboard back to its button as it closes.
		take();
		tick().then(take);
	});

	/** Whether there are more lines than show at once. Those scroll, and the arrow is under them. */
	let isLong = $state(false);
	/** Whether the words go from right to left, and end at the left. */
	let isRtl = $state(false);
	function measure() {
		if (!said) return;
		// A keyboard on the screen leaves room for fewer.
		const most = touched.current ? 4 : 5;
		const { lineHeight, direction } = getComputedStyle(said);
		isLong = said.getBoundingClientRect().height > most * Number.parseFloat(lineHeight);
		isRtl = direction === 'rtl';
	}
	$effect(() => {
		void words;
		measure();
		// The browser looks for the last line before there's room for it.
		const isLast = document.activeElement === field && field?.selectionStart === words.length;
		if (isLast) tick().then(toEnd);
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
			const holds = whole?.closest('[data-scrolls]');
			if (!whole || !holds) return;
			const room = 12;
			const { top, bottom } = holds.getBoundingClientRect();
			const at = whole.getBoundingClientRect();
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
	<!-- With a keyboard Escape does this, ⌘Z takes a line back, and so does the drawing's own label. -->
	<header class="flex items-center pr-0.5">
		<small class="flex-1 text-[13px]">{fresh ? 'New comment' : 'Edit comment'}</small>
		{#if onundo}
			<Button icon={Undo2} ariaLabel="Undo the last line" onclick={onundo} />
		{/if}
		<Button icon={X} ariaLabel="Cancel" onclick={oncancel} />
	</header>
{/if}
<div
	class={['field text-sm pointer-coarse:text-base', { long: isLong, rtl: isRtl }]}
	bind:this={whole}
>
	<div class="lines pr-2" bind:this={lined}>
		<!-- The same words unseen behind the field give it its height, in every browser, with room after the
		     last of them for the arrow. The kit gives a paragraph a size of its own. -->
		<div
			class="same"
			dir="auto"
			aria-hidden="true"
			{@attach (node) => {
				const sees = new ResizeObserver(measure);
				sees.observe(node);
				return () => sees.disconnect();
			}}
		>
			<span bind:this={said}>{words || hint}</span><i></i>
		</div>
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
				'h-full resize-none overflow-hidden rounded-none bg-transparent px-0 py-(--above) wrap-anywhere shadow-none',
				'ring-0 focus:ring-0 focus-visible:ring-0',
				'text-[length:inherit] leading-[inherit] sm:text-[length:inherit] sm:leading-[inherit]',
			].join(' ')}
			{@attach (node: HTMLTextAreaElement) => {
				field = node;
			}}
		/>
	</div>
	<div class="save">
		<Button theme="solid" ariaLabel={save} tip={save} off={off ?? missing} onclick={onsave}>
			<Save class="size-3.5 pointer-coarse:size-4" />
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
		--arrow: 1.5rem;
		/* What's left under the arrow, beside the middle of the last line. */
		--under: 7px;
		position: relative;
		padding-bottom: 5px;
	}

	.lines {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
	}

	/* Part of a line says that there are more. */
	.long .lines {
		max-height: calc(var(--above) + 5.4lh);
		margin-bottom: calc(var(--above) + 1lh);
		overflow: auto;
	}

	/* The kit's field is in a box of its own. */
	.same,
	.lines :global(div:has(> textarea)) {
		grid-area: 1 / 1;
	}

	.same {
		padding-block: var(--above);
		visibility: hidden;
		overflow-wrap: anywhere;
		white-space: pre-wrap;
	}

	.same i {
		display: inline-block;
		width: calc(var(--arrow) + 0.375rem);
		height: 1px;
	}

	.long .same i {
		width: 0;
	}

	/* At the end of the last line, or under them all where they scroll. */
	.save {
		display: flex;
		position: absolute;
		z-index: 1;
		right: 0.5rem;
		bottom: var(--under);
	}

	.rtl .save {
		right: auto;
		left: 0;
	}

	/* It's small to look at, and there's more around it to press. */
	.save :global(button) {
		width: var(--arrow);
		min-width: 0;
		height: var(--arrow);
		min-height: 0;
		border-radius: 50%;
	}

	.save :global(button::after) {
		position: absolute;
		/* Not up, where the line before it is, and no further down than the box goes, which would scroll. */
		inset: 0 -8px calc(-1 * var(--under)) -6px;
		content: "";
	}

	.rtl .save :global(button::after) {
		inset-inline: -8px -6px;
	}

	@media (pointer: coarse) {
		.field {
			--above: 0.5rem;
			--arrow: 1.875rem;
			--under: 14px;
			padding-bottom: 9px;
		}

		.long .lines {
			max-height: calc(var(--above) + 4.4lh);
		}
	}
</style>
