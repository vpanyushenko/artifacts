<script module lang="ts">
	export type Item = {
		id: string;
		label: string;
		detail?: string;
		checked: boolean;
		/** Has a plus where the others are ticked, for one that starts something. */
		adds?: boolean;
		/** Whether an agent is at work on it. */
		working?: boolean;
		/** Has a line above it, where another kind of item starts. */
		apart?: boolean;
	};
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';

	type Props = {
		/** What it picks, for a screen reader. */
		name: string;
		items: Item[];
		onpick: (id: string) => void;
		onopen?: () => void;
		/** Opens above its button. */
		up?: boolean;
		/** Its button gives way where there's no room for all its words. */
		gives?: boolean;
		/** Why nothing can be picked now. */
		off?: string;
		/** The button's words. */
		children: Snippet;
	};
	const { name, items, onpick, onopen, up = false, gives = false, off, children }: Props = $props();

	const id = $props.id();
	let button: HTMLElement;
	export const focus = () => button.focus();
	let list: HTMLElement;
	let open = $state(false);

	$effect(() => {
		if (off && open) list.hidePopover();
	});

	const rows = () => [...list.querySelectorAll('button')];

	function toggled(event: ToggleEvent) {
		open = event.newState === 'open';
		if (!open) return;
		onopen?.();
		(rows().find((row) => row.getAttribute('aria-checked') === 'true') ?? rows()[0])?.focus();
	}

	const steps: Record<string, (at: number, last: number) => number> = {
		ArrowDown: (at, last) => (at === last ? 0 : at + 1),
		ArrowUp: (at, last) => (at <= 0 ? last : at - 1),
		Home: () => 0,
		End: (_, last) => last,
	};
	function press(event: KeyboardEvent) {
		// It closes this alone, not what's being written under it.
		if (event.key === 'Escape') event.stopPropagation();
		if (event.key === 'Tab') return list.hidePopover();
		const step = steps[event.key];
		if (!step) return;
		event.preventDefault();
		const all = rows();
		const at = all.indexOf(document.activeElement as HTMLButtonElement);
		all[step(at, all.length - 1)]?.focus();
	}
</script>

<!-- A click in a prototype's frame is out of this page's sight, but takes the focus from it. -->
<svelte:window onblur={() => open && list.hidePopover()} />

<button
	class={['opens', { gives }]}
	type="button"
	popovertarget={id}
	aria-haspopup="menu"
	aria-expanded={open}
	disabled={Boolean(off)}
	title={off}
	style:anchor-name="--{id}"
	bind:this={button}
>
	<span class="hidden">{name}: </span>
	{@render children()}
	<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2.5 4 5 6.5 7.5 4" /></svg>
</button>
<div
	{id}
	class={['list', { up }]}
	popover="auto"
	role="menu"
	tabindex="-1"
	aria-label={name}
	style:position-anchor="--{id}"
	bind:this={list}
	ontoggle={toggled}
	onkeydown={press}
>
	{#each items as item (item.id)}
		<button
			type="button"
			role="menuitemradio"
			class={{ apart: item.apart }}
			aria-checked={item.checked}
			tabindex="-1"
			onclick={() => {
				list.hidePopover();
				onpick(item.id);
			}}
		>
			<svg viewBox="0 0 16 16" aria-hidden="true">
				{#if item.adds}
					<path d="M8 3.5v9M3.5 8h9" />
				{:else if item.checked}
					<path d="m3.5 8.5 3 3 6-7" />
				{/if}
			</svg>
			<span class="label">{item.label}</span>
			{#if item.detail}
				<span class={['detail', { working: item.working }]}>{item.detail}</span>
			{/if}
		</button>
	{/each}
</div>

<style>
	button {
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
	}

	svg {
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 1.6;
	}

	.hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}

	.opens {
		display: flex;
		flex: none;
		align-items: center;
		gap: 4px;
		height: 26px;
		padding: 0 6px;
		border-radius: 6px;
		white-space: nowrap;
	}

	.gives {
		flex: 0 1 auto;
		min-width: 0;
	}

	.opens:hover,
	.opens[aria-expanded="true"] {
		background: color-mix(in srgb, currentColor 9%, transparent);
		color: var(--text);
	}

	.opens:disabled {
		background: none;
		color: inherit;
	}

	.opens:focus-visible {
		outline-offset: 0;
	}

	.opens svg {
		flex: none;
		width: 10px;
		height: 10px;
	}

	.list {
		position: fixed;
		inset: auto;
		position-area: block-end span-all;
		justify-self: anchor-center;
		overflow: auto;
		width: max-content;
		min-width: 200px;
		max-width: min(340px, calc(100vw - 16px));
		max-height: min(420px, calc(100dvh - 60px));
		margin: 4px 8px;
		padding: 4px;
		border: 1px solid var(--line-strong);
		border-radius: 10px;
		background: var(--background);
		box-shadow: 0 8px 28px rgb(0 0 0 / 22%);
		color: var(--text);
		font-size: 0.84375rem;
	}

	.up {
		position-area: block-start span-inline-end;
		justify-self: start;
		margin-inline: 0;
	}

	.list button {
		display: grid;
		position: relative;
		grid-template-columns: 16px minmax(0, 1fr);
		column-gap: 8px;
		align-items: center;
		width: 100%;
		padding: 6px 10px 6px 6px;
		border-radius: 6px;
	}

	.list .apart {
		margin-top: 9px;
	}

	.list .apart::before {
		position: absolute;
		inset: -5px -4px auto;
		border-top: 1px solid var(--line);
		content: "";
	}

	.list button:hover,
	.list button:focus {
		background: var(--surface);
	}

	.list button:focus-visible {
		outline-offset: -2px;
	}

	.list svg {
		width: 16px;
		height: 16px;
	}

	/* What it says still holds, so its arrow alone is dimmed. */
	.opens:disabled svg {
		opacity: 0.35;
	}

	.label {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.detail {
		grid-column: 2;
		color: var(--muted);
		font-size: 0.75rem;
	}

	.detail::first-letter {
		text-transform: uppercase;
	}

	.working::before {
		display: inline-block;
		width: 6px;
		height: 6px;
		margin-right: 5px;
		border-radius: 50%;
		background: var(--mark);
		content: "";
		vertical-align: 1px;
	}

	@media (pointer: coarse) {
		.opens,
		.list button {
			min-height: 44px;
		}
	}
</style>
