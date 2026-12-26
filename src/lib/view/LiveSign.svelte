<script lang="ts">
	import type { Standing } from '../live.svelte.ts';
	import { narrow } from '../narrow.ts';

	const { now }: { now: Standing } = $props();

	/** What each says, with room for it and on a phone, and what there is to know besides. */
	const signs: Record<Standing, { says: string; short: string; hint?: string }> = {
		opening: { says: '', short: '' },
		live: { says: 'Live with the app', short: 'Live' },
		closed: {
			says: 'The app is closed',
			short: 'App closed',
			hint: 'What you write is kept here. It goes on by itself once the app is open again.',
		},
		refused: {
			says: 'Open this again from the app',
			short: 'Old link',
			hint: 'This link has stopped working. Open the prototype again from the app: what you wrote is there.',
		},
	};
	const sign = $derived(signs[now]);
</script>

<p role="status" class={now} title={sign.hint}>{narrow.current ? sign.short : sign.says}</p>

<style>
	p {
		display: inline-flex;
		flex: none;
		align-items: center;
		gap: 6px;
		margin: 0;
		padding-inline: 6px;
		color: var(--muted);
		font-size: 0.78125rem;
		white-space: nowrap;
	}

	p::before {
		flex: none;
		width: 7px;
		height: 7px;
		border-radius: 50%;
		content: "";
	}

	.live::before {
		background: light-dark(#16a34a, #22c55e);
	}

	.closed,
	.refused {
		color: var(--text);
	}

	/* A ring, so it isn't told by its color alone. */
	:is(.closed, .refused)::before {
		box-shadow: inset 0 0 0 1.5px light-dark(#b45309, #f59e0b);
	}
</style>
