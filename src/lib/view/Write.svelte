<script lang="ts">
	import { ArrowUp, Check, Undo2, X } from '@lucide/svelte';
	import { type Snippet, tick, untrack } from 'svelte';
	import { TextareaInput, TitleTooltip } from 'tglow-ui';
	import { isComposingKey } from 'tglow-ui/utils/composing.js';
	import Button from '../kit/Button.svelte';
	import { touched } from '../narrow.ts';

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
		/** What was said before it, over the words. */
		before?: Snippet;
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
		before,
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
	let holds: HTMLElement | undefined;
	let lined: HTMLElement | undefined;
	let row: HTMLElement | undefined;
	let said: HTMLElement | undefined;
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

	/** Whether there are more lines than show at once. Those scroll, and the arrow is under them. */
	let isLong = $state(false);
	/** Whether what it's in has less room than that. The arrow is beside every line then, and they scroll. */
	let isShort = $state(false);
	/** Whether there's a line right over the arrow's own, whose end a finger can mean. */
	let isUnder = $state(false);
	/** Whether the words go from right to left, and end at the left. */
	let isRtl = $state(false);
	const px = (size: string) => Number.parseFloat(size);
	function measure() {
		if (!whole || !holds || !lined || !row || !said) return;
		// A keyboard on the screen leaves room for fewer.
		const most = touched.current ? 4 : 5;
		const { lineHeight, direction } = getComputedStyle(said);
		const line = px(lineHeight);
		isLong = said.offsetHeight > most * line;
		isUnder = !isLong && (said.parentElement?.clientHeight ?? 0) > 2.5 * line;
		isRtl = direction === 'rtl';
		const all = lined.firstElementChild?.clientHeight ?? 0;
		const shown = Math.min(all, px(getComputedStyle(lined).maxHeight) || all);
		const lacks = shown + px(getComputedStyle(row).flexBasis) - holds.clientHeight;
		isShort = lacks > 1;
		whole.style.setProperty('--spare', `${(lined.clientHeight - line) / 2}px`);
		// What's said is whole where that leaves a line of words, or else a line of each.
		whole.classList.remove('cut');
		let takes = px(getComputedStyle(holds).minHeight);
		for (const one of whole.querySelectorAll('.says')) takes += one.scrollHeight;
		const room = px(getComputedStyle(whole).getPropertyValue('--tg-popover-room'));
		whole.classList.toggle('cut', takes > room);
		let unseen = isShort ? lacks : 0;
		for (const one of whole.querySelectorAll('.before, .says')) {
			unseen += one.scrollHeight - one.clientHeight;
		}
		whole.style.setProperty('--unseen', `${unseen}px`);
	}
	$effect(() => {
		void [words, trouble, note, off];
		measure();
	});
	$effect(() => {
		void before;
		const sees = new ResizeObserver(measure);
		const read = whole?.querySelector('.before > div');
		for (const one of [whole, read, holds, said?.parentElement]) if (one) sees.observe(one);
		return () => sees.disconnect();
	});
	$effect(() => {
		void words;
		// WebKit can leave the last line out of sight as it's written.
		if (document.activeElement === field && field?.selectionStart === words.length) {
			lined?.scrollTo({ top: 0 });
		}
	});

	/** What it said as its last line was drawn. While it says that, the line is what came last. */
	let then = '';
	$effect(() => {
		void lines;
		then = untrack(() => words);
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

{#snippet tells(says: string, role: 'status' | 'alert', all = says)}
	<TitleTooltip text={all} showWhenTruncated>
		{#snippet children(tooltip)}
			<p
				class={['says mr-1.5 text-xs', role === 'alert' ? 'text-red-900' : 'text-gray-900']}
				{role}
				{@attach tooltip}
			>
				{says}
			</p>
		{/snippet}
	</TitleTooltip>
	<i class="space"></i>
{/snippet}

<!-- A column, as tall as there's room for. Only what was said before and the words scroll, so the arrow and
     what's said under it are always in sight. -->
<div class="write" bind:this={whole}>
	{#if before}
		<div class="before" data-scrolls><div>{@render before()}</div></div>
	{/if}
	{#if touched.current}
		<!-- With a keyboard Escape does this, ⌘Z takes a line back, and so does the drawing's own label. -->
		<header class="flex items-center gap-5 pr-2.5">
			<small class="flex-1 text-[13px]">{its.title}</small>
			{#if onundo}
				<Button icon={Undo2} ariaLabel="Undo the last line" onclick={onundo} />
			{/if}
			<Button icon={X} ariaLabel="Cancel" onclick={oncancel} />
		</header>
	{/if}
	<div
		class={[
			'field tg-touch-text text-sm',
			{ long: isLong, short: isShort, under: isUnder, rtl: isRtl },
		]}
		bind:this={holds}
	>
		<div class="lines pr-2" bind:this={lined}>
			<div class="both">
				<!-- The same words unseen behind the field give it its height, in every browser, with room after
				     the last of them for the arrow. The kit gives a paragraph a size of its own. -->
				<div class="same" dir="auto" aria-hidden="true">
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
						'h-full resize-none overflow-hidden rounded-none bg-transparent px-0 wrap-anywhere shadow-none',
						'ring-0 focus:ring-0 focus-visible:ring-0',
						'text-[length:inherit] leading-[inherit] sm:text-[length:inherit] sm:leading-[inherit]',
					].join(' ')}
					{@attach (node: HTMLTextAreaElement) => {
						field = node;
					}}
				/>
			</div>
		</div>
		<i class="row" bind:this={row}></i>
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
	<i class="space edge"></i>
	{#if off || note}
		{@render tells(off || note || '', 'status')}
	{/if}
	{#if trouble && !off}
		{@render tells(trouble, 'alert', note ? `${note} ${trouble}` : trouble)}
	{/if}
</div>

<style>
	/* What gives way first where there's too little room is its edge, then what was said before, the words
	   down to a line, the space around what's said, and what's over the words on a touch screen. */
	.write {
		display: flex;
		position: relative;
		flex-direction: column;
		min-height: 0;
	}

	.write::before {
		flex: 0 10000000000 var(--edge, 0px);
		content: "";
	}

	/* In the kit's box, which goes by how tall all of it is: as tall as what's out of sight in it. */
	.write::after {
		position: absolute;
		bottom: 100%;
		height: calc(var(--unseen, 0px) * var(--counts, 0));
		content: "";
	}

	/* Laid out from its end, it opens there and stays there as its room or what's in it changes. */
	.before,
	.lines {
		display: flex;
		flex-direction: column-reverse;
		min-height: 0;
		overflow: hidden auto;
		overflow-anchor: none;
	}

	.before {
		flex: 0 100000000 auto;
	}

	.before > div,
	.both {
		flex: none;
	}

	header {
		flex: 0 100 2.75rem;
		min-height: 0;
		overflow: hidden;
	}

	/* No lower than the arrow. */
	.field {
		--above: 0.25rem;
		--below: clamp(0px, var(--spare, 1rem), var(--above));
		display: flex;
		position: relative;
		flex: 0 1000000 auto;
		flex-direction: column;
		min-height: 1.5rem;
	}

	.both {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
	}

	/* Part of a line says that there are more. */
	.long .lines {
		max-height: calc(var(--above) + 5.4lh);
	}

	/* The arrow's own, under the lines. */
	.row {
		flex: 0 1000000 0px;
	}

	.long .row {
		flex-basis: calc(var(--above) + 1lh);
	}

	.space {
		flex: 0 10000 0.5rem;
	}

	.edge {
		flex-basis: 0.3125rem;
	}

	/* The kit's field is in a box of its own. */
	.same,
	.both :global(div:has(> textarea)) {
		grid-area: 1 / 1;
	}

	/* The last line is whole, and beside the arrow, in a field as low as that. All of it is as tall as ever. */
	.same,
	.both :global(textarea) {
		padding-top: calc(2 * var(--above) - var(--below));
		padding-bottom: var(--below);
	}

	.same {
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

	.long .same i,
	.short .same i {
		width: 0;
	}

	.short .same,
	.short :global(textarea) {
		padding-inline-end: 1.875rem;
	}

	/* At the end of the last line, or under them all where they scroll. What's around the arrow is the field's. */
	.save {
		position: absolute;
		z-index: 1;
		right: 0;
		bottom: min(-0.3125rem, calc(50% - 1.1875rem));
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

	.says {
		flex: none;
	}

	/* Why it wasn't kept is what stays, where there's room for one line of all that's said. */
	.says[role="status"] {
		flex: 0 1 auto;
		min-height: 0;
		overflow: hidden;
	}

	.write:global(.cut) .says {
		overflow: hidden;
		line-height: 0.875rem;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	/* The kit's field is taller then. */
	@media (pointer: coarse) {
		.field {
			--above: 0.625rem;
		}

		.long .lines {
			max-height: calc(var(--above) + 4.4lh);
		}

		.edge {
			flex-basis: 0;
		}

		.save {
			bottom: min(0px, calc(50% - 1.375rem));
		}
	}
</style>
