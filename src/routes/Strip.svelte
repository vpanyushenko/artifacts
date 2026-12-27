<script lang="ts">
	import { stepName } from '#lib/core/step.ts';
	import type { Prototype } from '#lib/core/types.ts';
	import Menu, { type Item } from '#lib/kit/Menu.svelte';
	import { ago } from '#lib/view/ago.ts';

	type Props = {
		prototypes: Prototype[];
		/** The one that's open, or nothing for one still to be asked for. */
		prototype?: Prototype;
		/** Why another one can't be opened now. */
		off?: string;
		/** Called with the one picked. */
		onopen: (id: string) => void;
		/** Asks for a new one, where there's a chat to do that in. */
		onnew?: () => void;
	};
	const { prototypes, prototype, off, onopen, onnew }: Props = $props();

	// No folder's name can be this, so no prototype's id is.
	const fresh = '/new';
	// The menu says how long ago as it opens.
	let now = $state(Date.now());

	function about({ versions, working, changed }: Prototype) {
		if (working) return 'An agent is at work on it';
		const [first] = versions;
		if (!first) return `Nothing made yet, ${ago(changed, now)}`;
		const what =
			versions.length > 1
				? `${versions.length} versions`
				: stepName(first.steps.at(-1)?.number ?? 1);
		return `${what}, ${ago(changed, now)}`;
	}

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
</script>

<Menu
	name="Prototype"
	label={title}
	items={list}
	{off}
	class="min-w-0 shrink"
	onopen={() => {
		now = Date.now();
	}}
	onpick={(id) => (id === fresh ? onnew?.() : onopen(id))}
/>
