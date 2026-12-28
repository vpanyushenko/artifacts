<script lang="ts">
	import { ArrowUp, Check, Undo2, X } from '@lucide/svelte';
	import { tick, untrack } from 'svelte';
	import { TextareaInput } from 'tglow-ui';
	import { isComposingKey } from 'tglow-ui/utils/composing.js';
	import Button from '../kit/Button.svelte';
	import { touched } from '../narrow.ts';
	import { atFoot } from './foot.ts';
	import { sight } from './sight.svelte.ts';

	type What = 'comment' | 'change' | 'reply';
	type Props = {
		words: string;
		/** What it is that's written: a comment, a change to what was said last on one, or a reply. */
		what: What;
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
		what,
		lines,
		waits = false,
		trouble,
		note,
		off,
		onsave,
		oncancel,
		onundo,
	}: Props = $props();

	const all = {
		comment: {
			title: 'New comment',
			hint: 'What should change?',
			icon: ArrowUp,
			save: 'Add comment (Enter)',
			missing: 'Write or draw what should change first',
		},
		change: {
			title: 'Edit comment',
			hint: 'What should change?',
			icon: Check,
			save: 'Save (Enter)',
			missing: 'Write what should change first',
		},
		reply: {
			title: 'Reply',
			hint: 'Reply',
			icon: ArrowUp,
			save: 'Reply (Enter)',
			missing: 'Write your reply first',
		},
	};
	const its = $derived(all[what]);
	const { icon: Save, save } = $derived(its);
	const missing = $derived(words.trim() || lines ? undefined : its.missing);
	let whole: HTMLElement | undefined;
	let lined: HTMLElement | undefined;
	let said: HTMLElement | undefined;
	let field: HTMLTextAreaElement | undefined;
	const isAtEnd = () =>
		document.activeElement === field && field?.selectionStart === field?.value.length;
	const around = () => whole?.closest<HTMLElement>('[data-scrolls]');
	/** The line the caret is on, from the same words behind the field. At their end there's none. */
	function lineUp() {
		const text = said?.firstChild;
		if (!field || !text || isAtEnd()) return;
		const line = document.createRange();
		line.setStart(text, field.selectionStart);
		line.setEnd(text, field.selectionStart + 1);
		return line.getClientRects()[0];
	}
	/**
	 * What's to be in sight in what scrolls around it, from that one's top: all of it, the arrow and why it
	 * can't be kept too. With room for less that's its foot, or the line further up that's being changed. In the
	 * pixels that one scrolls by: pinched in, or as the kit has it grow in, it's drawn at another size.
	 */
	function due(holds: HTMLElement) {
		if (!whole) return;
		const box = holds.getBoundingClientRect();
		const drawn = box.height / holds.offsetHeight || 1;
		const all = whole.getBoundingClientRect();
		const isUp = all.height > box.height && document.activeElement === field && !isAtEnd();
		const at = isUp ? lineUp() : all;
		if (!at) return;
		const end = (at.bottom - box.top) / drawn;
		return { start: Math.max((at.top - box.top) / drawn, end - holds.offsetHeight), end };
	}
	/** Brings that into sight. The page itself stays. */
	function reach() {
		const holds = around();
		const at = holds && due(holds);
		if (!holds || !at) return;
		const height = holds.offsetHeight;
		const room = Math.min(12, (height - at.end + at.start) / 2);
		if (at.end + room > height) holds.scrollTop += at.end + room - height;
		else if (at.start < room) holds.scrollTop -= room - at.start;
	}
	function toEnd() {
		lined?.scrollTo({ top: lined.scrollHeight });
		reach();
	}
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

	/** How tall each of what scrolls was, and all that's in it, when that was last looked at. */
	const sizes = new Map<HTMLElement, { height: number; all: number }>();
	/** Whether what ends this far under its top now was in sight in it then, not scrolled away over it or under. */
	function wasSeen(one: HTMLElement, end: number) {
		const was = sizes.get(one);
		const now = { height: one.offsetHeight, all: one.scrollHeight };
		sizes.set(one, now);
		if (!was) return true;
		const more = now.all - was.all;
		return end - Math.max(0, more) <= was.height + 8 && end - Math.min(0, more) > 0;
	}
	/**
	 * What was in sight of it stays so as any of that takes another size: the window, the divider or a
	 * keyboard gives it less room, or its words take more lines. What was scrolled out of sight stays out.
	 */
	function follow() {
		if (lined && wasSeen(lined, lined.scrollHeight - lined.scrollTop) && isAtEnd()) {
			lined.scrollTo({ top: lined.scrollHeight });
		}
		const holds = around();
		const at = holds && due(holds);
		if (holds && at && wasSeen(holds, at.end)) reach();
	}
	$effect(() => {
		const holds = around();
		if (!holds) return;
		const sees = new ResizeObserver(follow);
		for (let one = whole; one && holds.contains(one); one = one.parentElement ?? undefined) {
			sees.observe(one);
		}
		return () => sees.disconnect();
	});

	/** Whether there are more lines than show at once. Those scroll, and the arrow is under them. */
	let isLong = $state(false);
	/** Whether there's a line right over the arrow's own, whose end a finger can mean. */
	let isUnder = $state(false);
	/** Whether the words go from right to left, and end at the left. */
	let isRtl = $state(false);
	function measure() {
		if (!said) return;
		// A keyboard on the screen leaves room for fewer.
		const most = touched.current ? 4 : 5;
		const { lineHeight, direction } = getComputedStyle(said);
		isLong = said.offsetHeight > most * Number.parseFloat(lineHeight);
		isUnder =
			!isLong && (said.parentElement?.clientHeight ?? 0) > 2.5 * Number.parseFloat(lineHeight);
		isRtl = direction === 'rtl';
	}
	$effect(() => {
		void words;
		measure();
		// The browser looks for the last line before there's room for it.
		if (isAtEnd()) tick().then(toEnd);
	});
	// Before it's seen with the arrow under them.
	$effect(() => {
		void isLong;
		follow();
	});

	/** What it said as its last line was drawn. While it says that, the line is what came last. */
	let then = '';
	$effect(() => {
		void lines;
		then = untrack(() => words);
	});

	// Out of sight or not, it's what a keyboard comes up for.
	const { isTyping } = $derived(sight.now);
	$effect(() => {
		if (isTyping) tick().then(reach);
	});

	function press(event: KeyboardEvent) {
		// Where letters are composed, as in Japanese, Enter picks a word and Escape drops it.
		if (isComposingKey(event)) return;
		if (event.key === 'Enter' && !event.shiftKey) {
			event.preventDefault();
			if (!missing && !off) onsave();
		} else if (event.key === 'Escape') {
			// Heard by the kit, it would put away what this is in, and keep the words.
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
	<header class="flex items-center gap-5 py-2.5 pr-2.5">
		<small class="flex-1 text-[13px]">{its.title}</small>
		{#if onundo}
			<Button icon={Undo2} ariaLabel="Undo the last line" onclick={onundo} />
		{/if}
		<Button icon={X} ariaLabel="Cancel" onclick={oncancel} />
	</header>
{/if}
<div bind:this={whole}>
	<div class={['field tg-touch-text text-sm', { long: isLong, under: isUnder, rtl: isRtl }]}>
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
				<span bind:this={said}>{words || its.hint}</span><i></i>
			</div>
			<TextareaInput
				rows={1}
				dir="auto"
				aria-label={what === 'reply' ? 'Your reply' : 'Your comment'}
				placeholder={its.hint}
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
		<!-- Its room is told to the kit, whose layer for a finger goes no further. -->
		<div class="save flex px-2 py-1.75 pointer-coarse:p-2.5">
			<Button
				theme="solid"
				icon={Save}
				iconClass="size-3.5"
				ariaLabel={save}
				tip={save}
				off={off ?? missing}
				class="pointer-events-auto rounded-full"
				onclick={onsave}
			/>
		</div>
	</div>
	{#if off || note}
		<p class="mr-1.5 mb-2 text-xs text-gray-900" role="status">{off || note}</p>
	{/if}
	{#if trouble && !off}
		<p class="mr-1.5 mb-2 text-xs text-red-900" role="alert" {@attach atFoot}>{trouble}</p>
	{/if}
</div>

<style>
	.field {
		--above: 0.25rem;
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

	/* As wide as the arrow, and a little more. */
	.same i {
		display: inline-block;
		width: 1.875rem;
		height: 1px;
	}

	.long .same i {
		width: 0;
	}

	/* At the end of the last line, or under them all where they scroll. What's around the arrow is the field's. */
	.save {
		position: absolute;
		z-index: 1;
		right: 0;
		bottom: 0;
		pointer-events: none;
	}

	.rtl .save {
		right: auto;
		left: 0;
		padding-left: 0;
	}

	/* A finger on the end of the line over the arrow means the words. */
	.under .save :global(button::after) {
		top: 0;
	}

	/* The kit's field is taller then. */
	@media (pointer: coarse) {
		.field {
			--above: 0.625rem;
			padding-bottom: 0;
		}

		.long .lines {
			max-height: calc(var(--above) + 4.4lh);
		}
	}
</style>
