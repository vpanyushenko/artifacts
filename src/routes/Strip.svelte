<script lang="ts">
	import type { Prototype } from '#lib/core/types.ts';
	import Menu, { type Item } from '#lib/Menu.svelte';
	import { narrow } from '#lib/narrow.ts';
	import { ago } from './ago.ts';
	import VersionMenu from './VersionMenu.svelte';
	import { versionItems } from './versions.ts';

	type Props = {
		prototypes: Prototype[];
		/** The one that's open, or nothing for one still to be asked for. */
		prototype?: Prototype;
		/** The older version that shows, when it isn't the newest. */
		older?: number;
		/** Why another one can't be opened now, a version or a prototype. */
		off?: string;
		/** Called with the one picked. */
		onopen: (id: string) => void;
		/** Asks for a new one, where there's a chat to do that in. */
		onnew?: () => void;
		/** Called with the older version picked, or nothing for the newest. */
		onversion: (number?: number) => void;
	};
	const { prototypes, prototype, older, off, onopen, onnew, onversion }: Props = $props();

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

	const versions = $derived(prototype?.versions ?? []);
	const newest = $derived(versions.at(-1)?.number);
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
	const pick = (id: string) => (id === fresh ? onnew?.() : onopen(id));

	/** A version's id among the prototypes', in the one menu a phone has room for. No folder's either. */
	const asOne = '/version/';
	const both = $derived<Item[]>([
		...versionItems(versions, older, now).map((one) => ({ ...one, id: asOne + one.id })),
		...list.map((one, index) => ({ ...one, apart: index === 0 && versions.length > 0 })),
	]);
	const pickEither = (id: string) => {
		if (!id.startsWith(asOne)) return pick(id);
		const number = Number(id.slice(asOne.length));
		onversion(number === newest ? undefined : number);
	};
</script>

{#if narrow.current}
	<Menu name="Prototype and version" items={both} gives {off} onopen={look} onpick={pickEither}>
		<span class="title">{title}</span>
		{#if newest}
			<span class={{ older }}>· version {older ?? newest}</span>
		{/if}
	</Menu>
{:else}
	<Menu name="Prototype" items={list} gives {off} onopen={look} onpick={pick}>
		<span class="title" title={off ?? prototype?.title}>{title}</span>
	</Menu>
	{#if newest}
		<span class="dot" aria-hidden="true">·</span>
		<VersionMenu {versions} {older} {off} {onversion} />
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
</style>
