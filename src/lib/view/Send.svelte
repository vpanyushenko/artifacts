<script lang="ts">
	import { ArrowUp } from '@lucide/svelte';
	import { Marker } from 'tglow-ui';
	import Button from '../kit/Button.svelte';
	import type { Comments } from './comments.svelte.ts';

	type Props = {
		comments: Comments;
		/** The older step that's open, whose comments alone show, and which the change starts from. */
		older?: number;
		/** Who gets them. Whoever was last asked, when it isn't picked here. */
		agent?: string;
		/** Who's at work on the prototype. */
		by?: string;
		/** How much room there's for its words: `least` for the fewest, and `none` for the chat's arrow. */
		room: 'all' | 'some' | 'least' | 'none';
		/** Called with what there is to say of it. */
		onsaid: (says: string) => void;
	};
	const { comments, older, agent, by, room, onsaid }: Props = $props();

	const ready = $derived(comments.ready(older));
	const unfinished = $derived(comments.unfinished(older));
	const left = $derived(unfinished === 1 ? '1 is' : `${unfinished} are`);
	const many = $derived(ready.length === 1 ? '1 comment' : `${ready.length} comments`);
	const isTight = $derived(room === 'least' || room === 'none');
	let sending = $state(false);

	async function send() {
		if (sending) return;
		sending = true;
		const isLeft = unfinished > 0 ? ` ${left} still unfinished.` : '';
		const count = await comments.send(ready, { agent, step: older });
		sending = false;
		if (count === undefined) onsaid('Not sent. Check that artifacts is open, then try again.');
		else if (isLeft) onsaid(`Sent.${isLeft}`);
	}
</script>

{#if ready.length}
	{#if unfinished && room === 'all'}
		<small class="whitespace-nowrap">{unfinished} unfinished</small>
	{/if}
	<Button
		data-keeps-open
		theme="solid"
		size="medium"
		icon={room === 'none' ? ArrowUp : undefined}
		label="{room === 'none' ? '' : 'Send '}{isTight ? ready.length : many}"
		ariaLabel="Send {many}"
		aria-busy={sending}
		tip={unfinished
			? `${left} still unfinished, and ${unfinished === 1 ? 'stays' : 'stay'} here`
			: undefined}
		off={comments.closed ? `${comments.sign.says}. You can send ${comments.sign.once}.` : undefined}
		placement="bottom"
		class={['h-8 tabular-nums', room === 'none' ? 'mx-0.5 px-2' : 'mx-1'].join(' ')}
		onclick={send}
	/>
{:else if by}
	<p role="status" class="flex items-center gap-2 px-1.5 text-sm whitespace-nowrap text-gray-900">
		<Marker color="primary" animation="pulse" />
		{isTight ? 'On it' : `${by} is on it`}
	</p>
{/if}
