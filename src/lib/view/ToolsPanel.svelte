<script lang="ts">
	import { ChevronDown, ChevronLeft, ChevronRight } from '@lucide/svelte';
	import { tick, untrack } from 'svelte';
	import { Chip, Marker } from 'tglow-ui';
	import { isPullClosing } from 'tglow-ui/ui/drawer/pull-to-close.js';
	import { stepName } from '../core/step.ts';
	import type { Prototype, Step } from '../core/types.ts';
	import Button from '../kit/Button.svelte';
	import { chipClass } from '../kit/chip.ts';
	import type { Standing } from '../live.svelte.ts';
	import AllComments from './AllComments.svelte';
	import { ago } from './ago.ts';
	import CommentButton from './CommentButton.svelte';
	import { drags } from './drags.ts';
	import type { Opened } from './opened.ts';
	import Picker from './Picker.svelte';
	import ReachMenu from './ReachMenu.svelte';
	import { newsOf, optionsOf, othersOff, rowsOf, type Shown } from './shown.ts';
	import { signs } from './standing.ts';

	type Props = {
		prototype: Prototype;
		/** What there is to show of each version. */
		all: Shown[];
		/** The version that's open, by its letter, and the older step of it that shows. */
		letter: string;
		older?: number;
		/** Those that can't be opened now, by letter, each with why. */
		off: Record<string, string>;
		/** Why the history can't be: the app is closed. */
		closed?: string;
		/** Why a step can't be opened now. */
		whyNot: (step: Step) => string | undefined;
		commenting: boolean;
		/** Whether the next comment is drawn. */
		drawing: boolean;
		/** Whether it's still a draft, which takes no comments. */
		drafting: boolean;
		/** Its comments, and what opens their list. */
		comments: { count: number; listed: boolean; off?: string; ontoggle: () => void };
		/** Whether the app is heard. */
		standing: Standing;
		/** Whether a key was pressed last. */
		keyed: boolean;
		onversion: (to: Opened) => void;
		/** Opens the history, whose step this one shows. */
		onhistory: () => void;
		onclose: () => void;
	};
	let {
		prototype,
		all,
		letter,
		older,
		off,
		closed,
		whyNot,
		commenting = $bindable(),
		drawing,
		drafting,
		comments,
		standing,
		keyed,
		onversion,
		onhistory,
		onclose,
	}: Props = $props();

	const sign = $derived(signs[standing]);
	const open = $derived(all.find((one) => one.letter === letter));
	const news = $derived(newsOf(all));
	const others = $derived(othersOff(off, letter));
	const pick = (picked: string) => {
		if (picked !== letter) onversion({ version: picked });
	};

	const steps = $derived(prototype.versions.find((one) => one.letter === letter)?.steps ?? []);
	const at = $derived(older ? steps.findIndex(({ number }) => number === older) : steps.length - 1);
	const step = $derived(steps[at]);
	/** What was asked for it. A page saved by hand has only when that was. */
	const asked = $derived(step && (step.asked ?? step.did ?? ago(step.saved, Date.now())));
	/** Why there's no going there from this one: there's none, or it can't be opened now. */
	const whyNotTo = (to: number, none: string) => {
		const other = steps[to];
		return other ? whyNot(other) : none;
	};
	function go(by: number) {
		const to = steps[at + by];
		if (to) onversion({ version: letter, step: to.number });
	}

	/** Whether there are too many versions to stand side by side, so one button lists them. */
	const isMany = $derived(all.length > 3);
	let isListed = $state(false);
	let select = $state<HTMLElement>();
	async function closeList() {
		if (!isListed) return;
		isListed = false;
		await tick();
		const on = select ?? panel?.closest<HTMLElement>('[role="dialog"]');
		on?.focus({ preventScroll: true, focusVisible: keyed });
	}
	// One removed in another window can leave few enough to need no list.
	$effect(() => {
		if (!isMany) untrack(closeList);
	});

	// Pulled down, it follows the finger, and closes or springs back once that lets go.
	let panel = $state<HTMLElement>();
	let pull = $state(0);
	let isPulled = $state(false);
	const pulling = drags({
		takes: ({ x, y }) => y > Math.abs(x),
		onmove: ({ y }) => {
			isPulled = true;
			pull = Math.max(0, y);
		},
		onend: (speed) => {
			isPulled = false;
			const its = { distance: pull, sheet_height: panel?.offsetHeight ?? 0, speed, rest_ms: 0 };
			if (isPullClosing(its)) onclose();
			else pull = 0;
		},
		oncancel: () => {
			isPulled = false;
			pull = 0;
		},
	});
</script>

{#if isListed}
	<!-- A press beside it closes it alone. -->
	<div class="pointer-events-auto fixed inset-0" aria-hidden="true" onclick={closeList}></div>
	<ReachMenu
		name="Version"
		items={rowsOf(all, letter, others)}
		{keyed}
		origin="bottom"
		class="relative mx-1 mb-1.5 min-h-0 [&>*]:max-w-none"
		onpick={pick}
		onclose={closeList}
	/>
{/if}
<div
	class={['panel relative flex flex-none flex-col gap-2 px-2 pb-2', { pulled: isPulled }]}
	style:translate={pull ? `0 ${pull}px` : undefined}
	bind:this={panel}
	{@attach pulling}
>
	<button
		type="button"
		class="grab outline-hidden focus-visible:ring-focus focus-visible:ring-primary"
		aria-label="Close"
		onclick={onclose}
	></button>
	{#if sign.hint}
		<div class="px-2 pb-1" role="status">
			<strong class="flex items-center gap-2 font-medium">
				<Marker color="amber" variant="ring" class="[&>span]:border-amber-900" />{sign.says}
			</strong>
			<p class="text-xs text-pretty text-gray-900">{sign.hint}</p>
		</div>
	{:else if prototype.working}
		<p class="flex items-center gap-2 px-2 pb-1 text-gray-900" role="status">
			<Marker color="primary" animation="pulse" />{prototype.by ?? 'An agent'} is on it
		</p>
	{/if}
	{#if step}
		<!-- So far apart that a finger has 44 px of each. -->
		<div class="box flex flex-col gap-2 p-1">
			{#if isMany}
				<Button
					theme="outline"
					size="medium"
					aria-haspopup="menu"
					aria-expanded={isListed}
					ariaLabel={[open?.name, news].filter(Boolean).join('. ')}
					class="w-full justify-start bg-background-100 px-3 font-medium hover:bg-gray-100"
					onclick={() => {
						isListed = !isListed;
					}}
					{@attach (node: HTMLElement) => {
						select = node;
						return () => {
							select = undefined;
						};
					}}
				>
					<span class="shrink-0 font-semibold">{letter}</span>
					<span
						class="ml-2.5 min-w-0 flex-1 truncate text-start font-normal text-gray-900"
						dir="auto"
					>
						{open?.is ?? ''}
					</span>
					{const fresh = $derived(all.filter((one) => one.isNew).length)}
					<Chip
						label={fresh ? `${fresh} new` : undefined}
						color="blue"
						class="{chipClass} ml-1.5 {fresh ? '' : 'hidden'}"
					/>
					<ChevronDown class="ml-1.5 size-4 shrink-0 text-gray-900" />
				</Button>
			{:else if all.length > 1}
				<Picker
					legend="Version"
					options={optionsOf(all, false)}
					off={others}
					wide
					bind:value={() => letter, pick}
				/>
			{/if}
			<fieldset class="flex min-w-0 items-center gap-1" aria-label="Steps of {letter}">
				<Button
					icon={ChevronLeft}
					size="medium"
					ariaLabel="Back a step"
					off={whyNotTo(at - 1, 'This is the first step')}
					onclick={() => go(-1)}
				/>
				<Button
					size="medium"
					ariaLabel="History{all.length > 1 ? ` of ${letter}` : ''}: {stepName(
						step.number,
					)}, {asked}"
					data-history
					off={closed}
					class="min-w-0 flex-1 px-2 font-normal"
					onclick={onhistory}
				>
					<!-- One of its own for each step: the kit's pops as its words change. -->
					{#key step.number}
						<Chip
							label={stepName(step.number)}
							class="{chipClass} bg-background-100 text-gray-1000"
						/>
					{/key}
					<span class="ml-2 min-w-0 truncate text-gray-900" dir="auto">{asked}</span>
				</Button>
				<Button
					icon={ChevronRight}
					size="medium"
					ariaLabel="Forward a step"
					off={whyNotTo(at + 1, 'This is the newest step')}
					onclick={() => go(1)}
				/>
			</fieldset>
			<p class="sr-only" aria-live="polite">{stepName(step.number)}: {asked}</p>
		</div>
	{/if}
	<div class="flex items-center gap-1.5">
		<CommentButton
			bind:commenting
			{drawing}
			named
			wide
			off={drafting ? 'You can comment once it’s ready' : undefined}
		/>
		<AllComments {...comments} />
	</div>
</div>

<style>
	.panel {
		border-radius: 1.125rem;
		background: var(--color-background-100);
		box-shadow:
			0 0 0 1px var(--color-gray-alpha-400),
			0 6px 20px rgb(0 0 0 / 28%);
		color: var(--color-gray-1000);
		font-size: 0.875rem;
		line-height: 1.25rem;
		pointer-events: auto;
		touch-action: none;
		-webkit-user-select: none;
		user-select: none;
		transition: translate var(--motion-spring-snappy-duration) var(--motion-spring-snappy);
	}

	.pulled {
		transition: none;
	}

	/* What pulls it down, and closes it when it's pressed. */
	.grab {
		display: grid;
		place-items: center;
		height: 1.125rem;
		margin-bottom: -0.375rem;
		border-radius: 0.5rem;
		cursor: pointer;
	}

	.grab::before {
		content: "";
		width: 2.125rem;
		height: 0.25rem;
		border-radius: 0.125rem;
		background: var(--color-gray-400);
	}

	/* The version and its step are one thing, so they share a ground. */
	.box {
		border-radius: 0.6875rem;
		background: var(--color-gray-100);
	}
</style>
