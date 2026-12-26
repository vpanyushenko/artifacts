<script lang="ts">
	import type { Prototype } from '#lib/core/types.ts';
	import Menu, { type Item } from '#lib/Menu.svelte';
	import { narrow } from '#lib/narrow.ts';
	import { ago } from './ago.ts';

	type Props = {
		prototypes: Prototype[];
		/** The one that's open, or nothing for one still to be asked for. */
		prototype?: Prototype;
		/** The older version that shows, when it isn't the newest. */
		older?: number;
		/** Called with the one picked. */
		onopen: (id: string) => void;
		/** Asks for a new one, where there's a chat to do that in. */
		onnew?: () => void;
		/** Called with the older version picked, or nothing for the newest. */
		onversion: (number?: number) => void;
	};
	const { prototypes, prototype, older, onopen, onnew, onversion }: Props = $props();

	// No folder's name can be this, so no prototype's id is.
	const fresh = '/new';
	// The menus say how long ago as they open.
	let now = $state(Date.now());
	const look = () => {
		now = Date.now();
	};

	function about({ versions, working, changed }: Prototype) {
		if (working) return 'An agent is at work on it';
		const newest = versions.at(-1);
		return `${newest ? `Version ${newest.number}` : 'No version yet'}, ${ago(changed, now)}`;
	}

	/** The newest is said to be. An older one has its time alone, which then starts the line. */
	function aboutVersion(number: number, saved: number) {
		const then = ago(saved, now);
		if (number === newest) return `The newest, ${then}`;
		return then.charAt(0).toUpperCase() + then.slice(1);
	}

	const newest = $derived(prototype?.versions.at(-1)?.number);
	const title = $derived(prototype?.title ?? (onnew ? 'New prototype' : 'Prototypes'));
	const list = $derived<Item[]>([
		...(onnew ? [{ id: fresh, label: 'New', adds: true, checked: !prototype }] : []),
		...prototypes
			.toSorted((a, b) => Number(b.working) - Number(a.working) || b.changed - a.changed)
			.map((one) => ({
				id: one.id,
				label: one.title,
				checked: one.id === prototype?.id,
				working: one.working,
				detail: about(one),
			})),
	]);
	const versions = $derived<Item[]>(
		(prototype?.versions ?? []).toReversed().map(({ number, saved }) => ({
			id: String(number),
			label: `Version ${number}`,
			checked: number === (older ?? newest),
			detail: aboutVersion(number, saved),
		})),
	);

	let versionMenu = $state<ReturnType<typeof Menu>>();
	const pick = (id: string) => (id === fresh ? onnew?.() : onopen(id));
	const pickVersion = (id: string) => onversion(Number(id) === newest ? undefined : Number(id));

	/** A version's id among the prototypes', in the one menu a phone has room for. No folder's either. */
	const asOne = (id: string) => `/version/${id}`;
	const both = $derived<Item[]>([
		...versions.map((one) => ({ ...one, id: asOne(one.id) })),
		...list.map((one, index) => ({ ...one, apart: index === 0 && versions.length > 0 })),
	]);
	const pickEither = (id: string) => {
		const version = versions.find((one) => asOne(one.id) === id);
		if (version) pickVersion(version.id);
		else pick(id);
	};
</script>

{#if narrow.current}
	<Menu name="Prototype and version" items={both} gives onopen={look} onpick={pickEither}>
		<span class="title">{title}</span>
		{#if newest}
			<span class={{ older }}>· version {older ?? newest}</span>
		{/if}
	</Menu>
{:else}
	<Menu name="Prototype" items={list} gives onopen={look} onpick={pick}>
		<span class="title" title={prototype?.title}>{title}</span>
	</Menu>
	{#if newest}
		<span class="dot" aria-hidden="true">·</span>
		<Menu
			name="Version"
			items={versions}
			onopen={look}
			onpick={pickVersion}
			bind:this={versionMenu}
		>
			{#if older}
				<span class="older">version {older}, an older one</span>
			{:else}
				version {newest}
			{/if}
		</Menu>
		{#if older}
			<button
				type="button"
				onclick={() => {
					onversion();
					// This button goes, and would take the focus with it.
					versionMenu?.focus();
				}}
			>
				Back to version {newest}
			</button>
		{/if}
	{/if}
{/if}

<style>
	.title {
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.dot {
		margin-inline: 2px;
	}

	.older {
		color: var(--text);
	}

	button {
		flex: none;
		height: 26px;
		margin-left: 4px;
		padding: 0 10px;
		border: 1px solid var(--line-strong);
		border-radius: 6px;
		background: var(--background);
		color: var(--text);
		font: inherit;
	}

	button:hover {
		border-color: var(--muted);
	}

	button:focus-visible {
		outline-offset: 0;
	}

	@media (pointer: coarse) {
		button {
			height: 44px;
		}
	}
</style>
