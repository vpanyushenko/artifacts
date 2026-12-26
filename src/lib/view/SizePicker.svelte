<script lang="ts">
	import { type Size, sizes } from './sizes.ts';

	let { size = $bindable() }: { size: Size } = $props();
</script>

<fieldset>
	<legend>Size</legend>
	{#each Object.entries(sizes) as [value, { name, icon }] (value)}
		<label title={name}>
			<input type="radio" name="size" {value} aria-label={name} bind:group={size}>
			<svg viewBox="0 0 16 16" aria-hidden="true"><path d={icon} /></svg>
		</label>
	{/each}
</fieldset>

<style>
	fieldset {
		position: relative;
		display: flex;
		gap: 2px;
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend,
	input {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: 0;
		overflow: hidden;
		clip-path: inset(50%);
	}

	label {
		position: relative;
		display: grid;
		place-items: center;
		width: 32px;
		height: 32px;
		border-radius: 8px;
		color: var(--muted);
	}

	label:hover {
		background: var(--surface);
		color: var(--text);
	}

	label:has(:checked) {
		background: var(--surface);
		box-shadow: inset 0 0 0 1px var(--line-strong);
		color: var(--text);
	}

	label:has(:focus-visible) {
		outline: 2px solid var(--focus);
		outline-offset: 2px;
	}

	svg {
		width: 16px;
		height: 16px;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 1.6;
	}

	@media (pointer: coarse) {
		label {
			width: 44px;
			height: 44px;
		}
	}
</style>
