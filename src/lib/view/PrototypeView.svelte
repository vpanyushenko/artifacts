<script lang="ts">
	import type { Prototype, Version } from '../core/types.ts';
	import { Comments } from './comments.svelte.ts';
	import Icon from './Icon.svelte';
	import Markup from './Markup.svelte';
	import Picker from './Picker.svelte';
	import SizePicker from './SizePicker.svelte';
	import Stage from './Stage.svelte';
	import type { Size } from './sizes.ts';
	import { type Tool, tools } from './tools.ts';

	type Props = {
		prototype: Prototype;
		/** The one of its versions to show, or its draft. */
		version: Version;
		size: Size;
	};
	let { prototype, version, size = $bindable() }: Props = $props();

	// Each prototype's comments have their own Undo, and their list starts closed.
	const id = $derived(prototype.id);
	const comments = $derived(new Comments(id, () => prototype.comments));
	let listed = $derived.by(() => {
		void id;
		return false;
	});
	const newest = $derived(prototype.versions.at(-1)?.number);
	const count = $derived(
		comments.of(version.number === newest ? undefined : version.number).length,
	);
	let tool = $state<Tool>('comment');
	/** A comment belongs to a finished version, so a draft can only be used. */
	const drafting = $derived(!newest);
	const later = {
		comment: 'You can comment once version 1 is ready',
		draw: 'You can draw on it once version 1 is ready',
	};
	let markup = $state<ReturnType<typeof Markup>>();
</script>

<section aria-label="Prototype">
	<div class="tools">
		<Picker
			legend="Tool"
			options={tools}
			off={drafting ? later : undefined}
			named
			bind:value={
				() => (drafting ? 'use' : tool),
				(picked) => {
					tool = picked;
				}
			}
		/>
		<div class="sizes"><SizePicker bind:size /></div>
		{#if count || listed}
			<button
				type="button"
				class="list"
				title="All comments"
				aria-label="All comments ({count})"
				aria-controls="comments"
				aria-expanded={listed}
				onclick={() => markup?.toggleList()}
			>
				<Icon name="comment" />{count}
			</button>
		{/if}
	</div>
	{#key id}
		<Stage {prototype} {version} {size} onheard={(told) => markup?.heard(told)}>
			{#snippet over(shown)}
				<Markup {...shown} {comments} {size} {drafting} bind:tool bind:listed bind:this={markup} />
			{/snippet}
		</Stage>
	{/key}
</section>

<style>
	section {
		container-type: inline-size;
		display: grid;
		grid-template-rows: auto minmax(0, 1fr);
		min-width: 0;
		height: 100%;
	}

	/* The sizes keep the middle, with room for tools on either side. */
	.tools {
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		align-items: center;
		min-height: 46px;
		padding: 4px 8px;
		border-bottom: 1px solid var(--line);
	}

	.sizes {
		grid-column: 2;
	}

	.list {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		justify-self: end;
		gap: 5px;
		min-width: 32px;
		height: 32px;
		padding: 0 8px;
		border: 0;
		border-radius: 8px;
		background: none;
		color: var(--muted);
		font: inherit;
		font-size: 0.78125rem;
		font-variant-numeric: tabular-nums;
		font-weight: 500;
		cursor: pointer;
	}

	.list:hover {
		background: var(--surface);
		color: var(--text);
	}

	.list[aria-expanded="true"] {
		background: var(--surface);
		box-shadow: inset 0 0 0 1px var(--line-strong);
		color: var(--text);
	}

	.list:focus-visible {
		border-radius: 8px;
		outline-offset: 2px;
	}

	@media (pointer: coarse) {
		.list {
			min-width: 44px;
			height: 44px;
		}

		/* A small phone has no room for the sizes in the middle. */
		.tools {
			grid-template-columns: auto auto 1fr;
			column-gap: 6px;
			padding-inline: 4px;
		}
	}
</style>
