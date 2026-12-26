<script lang="ts" generics="Value extends string">
	type Option = {
		name: string;
		/** What its tooltip says, when that's more than its name. */
		hint?: string;
		/** Its icon's path in a box of 16. */
		icon: string;
	};
	type Props = {
		legend: string;
		options: Record<Value, Option>;
		value: Value;
		/** Those that can't be picked now, each with why. */
		off?: { [option in Value]?: string };
		/** Names beside the icons, where there's room, and the picked one filled. */
		named?: boolean;
	};
	let { legend, options, value = $bindable(), off = {}, named = false }: Props = $props();

	const group = $props.id();
	const all = $derived(Object.entries(options) as [Value, Option][]);
</script>

<fieldset class={{ named }}>
	<legend>{legend}</legend>
	{#each all as [option, { name, hint, icon }] (option)}
		<label title={off[option] ?? hint ?? name}>
			<input
				type="radio"
				name={group}
				value={option}
				aria-label={name}
				aria-description={off[option]}
				disabled={Boolean(off[option])}
				bind:group={value}
			>
			<svg viewBox="0 0 16 16" aria-hidden="true"><path d={icon} /></svg>
			{#if named}
				<span aria-hidden="true">{name}</span>
			{/if}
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
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		min-width: 32px;
		height: 32px;
		border-radius: 8px;
		color: var(--muted);
		font-size: 0.78125rem;
		font-weight: 500;
	}

	.named label {
		padding-inline: 8px;
	}

	label:hover {
		background: var(--surface);
		color: var(--text);
	}

	label:has(:disabled) {
		opacity: 0.45;
		background: none;
		color: var(--muted);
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

	.named label:has(:checked) {
		background: var(--mark);
		box-shadow: none;
		color: #fff;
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

	/* In a narrow half there's room for the icons alone. */
	@container (max-width: 620px) {
		span {
			display: none;
		}
	}

	@media (pointer: coarse) {
		label {
			min-width: 44px;
			height: 44px;
		}
	}
</style>
