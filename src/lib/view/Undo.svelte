<script lang="ts">
	import { UndoButton } from 'tglow-ui';

	type Props = {
		/** What was done. */
		says: string;
		/** Gives it the keyboard: what was pressed for it is gone. */
		focus: (undo: HTMLElement | null) => void;
		/** Rejected when it couldn't be undone, so it can be pressed again. */
		onundo: () => Promise<unknown>;
		onleave: () => void;
	};
	const { says, focus, onundo, onleave }: Props = $props();

	const id = $props.id();
	/** Undoes it by a key, as a press on it does. */
	export const press = () => document.getElementById(id)?.click();
	$effect(() => focus(document.getElementById(id)));
</script>

<div class="flex items-center justify-between gap-2 text-gray-900">
	<span>{says}</span>
	<UndoButton {id} durationMs={6000} announcement={says} {onundo} onend={onleave} />
</div>
