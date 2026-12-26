<script lang="ts">
	import type { Comment, Rect } from '../core/types.ts';

	type Props = {
		/** Each comment that can be seen, with its number and where it is. */
		pins: { comment: Comment; number: number; rect: Rect }[];
		width: number;
		height: number;
		/** The one that's open. */
		open?: string;
		onopen: (comment: Comment) => void;
	};
	const { pins, width, height, open, onopen }: Props = $props();

	/** Each on its mark's corner, within the screen, and beside any other already there. */
	const placed = $derived.by(() => {
		const taken: { x: number; y: number }[] = [];
		return pins
			.filter(
				({ rect }) =>
					rect.x < width && rect.x + rect.width > 0 && rect.y < height && rect.y + rect.height > 0,
			)
			.map((pin) => {
				let x = Math.min(pin.rect.x + pin.rect.width, width);
				const y = Math.max(0, pin.rect.y);
				while (taken.some((at) => Math.abs(at.x - x) < 24 && Math.abs(at.y - y) < 24)) x -= 26;
				taken.push({ x, y });
				return { ...pin, x, y };
			});
	});
</script>

{#each placed as { comment, number, x, y } (comment.id)}
	<button
		type="button"
		aria-label="Comment {number}: {comment.words}"
		aria-expanded={comment.id === open}
		style:left="{x}px"
		style:top="{y}px"
		onclick={() => onopen(comment)}
	>
		{number}
	</button>
{/each}

<style>
	button {
		--size: 22px;
		position: absolute;
		z-index: 1;
		pointer-events: auto;
		width: var(--size);
		height: var(--size);
		margin: calc(var(--size) / -2);
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: var(--mark);
		box-shadow: 0 0 0 1.5px #fff;
		color: #fff;
		font:
			600 0.71875rem / 1 system-ui,
			sans-serif;
		cursor: pointer;
	}

	button:hover,
	button[aria-expanded="true"] {
		background: color-mix(in srgb, var(--mark), #000 18%);
	}

	button:focus-visible {
		border-radius: 50%;
	}

	/* Easy to hit with a finger, and no bigger to look at. */
	@media (pointer: coarse) {
		button {
			--size: 28px;
			font-size: 0.8125rem;
		}

		button::before {
			position: absolute;
			inset: -8px;
			content: "";
		}
	}
</style>
