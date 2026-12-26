<script lang="ts">
	import { ArrowUp, Check, X } from '@lucide/svelte';
	import { tick } from 'svelte';
	import { TextareaInput } from 'tglow-ui';
	import Button from '../kit/Button.svelte';
	import { sight } from './sight.svelte.ts';

	type Props = {
		words: string;
		/** A new comment is sent; one that's there is saved. */
		fresh: boolean;
		/** Why it wasn't kept. */
		trouble?: string;
		/** What there is to know of the words. */
		note?: string;
		/** Why it can't be kept now. The words stay. */
		off?: string;
		onsave: () => void;
		oncancel: () => void;
	};
	let { words = $bindable(), fresh, trouble, note, off, onsave, oncancel }: Props = $props();

	const hint = 'What should change?';
	const Save = $derived(fresh ? ArrowUp : Check);
	const save = $derived(fresh ? 'Add comment (Enter)' : 'Save (Enter)');
	let field: HTMLTextAreaElement | undefined;
	function take() {
		field?.focus({ preventScroll: true });
		field?.setSelectionRange(field.value.length, field.value.length);
	}
	$effect(() => {
		// At once, as a phone gives a field its keyboard only in the press itself. Then once more: a menu
		// it was opened from gives the keyboard back to its button as it closes.
		take();
		tick().then(take);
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
			if (words.trim() && !off) onsave();
		} else if (event.key === 'Escape' && !composing) {
			event.stopPropagation();
			oncancel();
		}
	}
</script>

<div class="flex items-end gap-1 pointer-coarse:items-center">
	<!-- The same words unseen behind the field give it its height, in every browser. -->
	<div
		class="field max-h-30 min-w-0 flex-1 overflow-auto text-sm pointer-coarse:text-base"
		data-words="{words || hint} "
	>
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
				'h-full resize-none overflow-hidden rounded-none bg-transparent px-0 py-1 wrap-anywhere shadow-none',
				'ring-0 focus:ring-0 focus-visible:ring-0',
				'text-[length:inherit] leading-[inherit] sm:text-[length:inherit] sm:leading-[inherit]',
			].join(' ')}
			{@attach (node: HTMLTextAreaElement) => {
				field = node;
			}}
		/>
	</div>
	<Button
		icon={X}
		ariaLabel="Cancel (Esc)"
		tip="Cancel (Esc)"
		class="h-7 min-w-7 rounded-full"
		onclick={oncancel}
	/>
	<Button
		theme="solid"
		ariaLabel={save}
		tip={save}
		off={off ?? (words.trim() ? undefined : 'Write what should change first')}
		class="h-7 min-w-7 rounded-full"
		onclick={onsave}
	>
		<Save class="size-4" />
	</Button>
</div>
{#if off || note}
	<p class="mt-0.5 mr-1.5 mb-1 text-xs text-gray-900" role="status">{off || note}</p>
{/if}
{#if trouble && !off}
	<p class="mt-0.5 mr-1.5 mb-1 text-xs text-red-900" role="alert">{trouble}</p>
{/if}

<style>
	.field {
		display: grid;
	}

	/* The kit's field is in a box of its own. */
	.field::after,
	.field :global(div:has(> textarea)) {
		grid-area: 1 / 1;
	}

	.field::after {
		padding-block: 0.25rem;
		visibility: hidden;
		content: attr(data-words);
		overflow-wrap: anywhere;
		white-space: pre-wrap;
	}
</style>
