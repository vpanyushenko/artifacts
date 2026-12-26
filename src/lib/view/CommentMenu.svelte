<script lang="ts">
	import Icon from './Icon.svelte';
	import RoundButton from './RoundButton.svelte';

	type Props = {
		/** Why it can't be deleted now. */
		off?: string;
		onedit: () => void;
		ondelete: () => void;
	};
	const { off, onedit, ondelete }: Props = $props();

	const id = $props.id();
	let menu: HTMLElement;
	let open = $state(false);

	const items = () => [...menu.querySelectorAll<HTMLButtonElement>('button:enabled')];
	function press(event: KeyboardEvent) {
		// The note under it stays open.
		if (event.key === 'Escape') event.stopPropagation();
		const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
		if (!by) return;
		event.preventDefault();
		const all = items();
		const at = all.indexOf(document.activeElement as HTMLButtonElement);
		all[(at + by + all.length) % all.length]?.focus();
	}
	function pick(act: () => void) {
		menu.hidePopover();
		act();
	}
</script>

<RoundButton
	icon="more"
	label="Edit or delete"
	popovertarget={id}
	aria-haspopup="menu"
	aria-expanded={open}
/>
<div
	{id}
	role="menu"
	tabindex="-1"
	popover="auto"
	bind:this={menu}
	onkeydown={press}
	ontoggle={(event) => {
		open = event.newState === 'open';
		if (open) items()[0]?.focus({ preventScroll: true });
	}}
>
	<button type="button" role="menuitem" onclick={() => pick(onedit)}>
		<Icon name="draw" />Edit
	</button>
	<button
		type="button"
		role="menuitem"
		class="delete"
		disabled={Boolean(off)}
		title={off}
		onclick={() => pick(ondelete)}
	>
		<Icon name="delete" />Delete
	</button>
</div>

<style>
	div {
		position-area: block-end span-inline-start;
		position-try-fallbacks: flip-block;
		inset: auto;
		width: 150px;
		margin: 4px 0;
		padding: 4px;
		border: 1px solid var(--line-strong);
		border-radius: 10px;
		background: var(--background);
		box-shadow: 0 8px 28px rgb(0 0 0 / 22%);
		color: var(--text);
	}

	button {
		display: flex;
		align-items: center;
		gap: 9px;
		width: 100%;
		padding: 8px;
		border: 0;
		border-radius: 6px;
		background: none;
		color: var(--text);
		font: inherit;
		font-size: 0.84375rem;
		line-height: 1.2;
		text-align: start;
		cursor: pointer;
	}

	button:hover,
	button:focus {
		background: var(--surface);
	}

	button:focus-visible {
		outline-offset: -2px;
	}

	button:disabled {
		background: none;
		color: var(--muted);
		cursor: default;
	}

	.delete:enabled {
		color: var(--bad);
	}

	@media (pointer: coarse) {
		button {
			min-height: 44px;
		}
	}
</style>
