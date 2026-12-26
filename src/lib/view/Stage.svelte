<script lang="ts">
	import { type Snippet, untrack } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { byLetter } from '../core/letters.ts';
	import { stepName } from '../core/step.ts';
	import type { Prototype, Rect, Step } from '../core/types.ts';
	import type { Scrolls, Told } from '../frame/messages.ts';
	import type { Standing } from '../live.svelte.ts';
	import Notice from '../Notice.svelte';
	import { Link } from './link.svelte.ts';
	import { say } from './say.ts';
	import { type Size, sizes } from './sizes.ts';
	import { signs } from './standing.ts';

	/** What's laid over the screen is told of it. */
	type Shown = {
		link: Link | undefined;
		/** The version whose page shows, by its letter, and the number of its step. */
		version: string;
		step: number;
		/** That same number, when there's a newer one. */
		older: number | undefined;
		/** How big the screen is, in the prototype's own pixels. */
		screen: { width: number; height: number };
		scale: number;
		bounds: Rect;
	};
	type Props = {
		prototype: Prototype;
		/** The version to show, by its letter, and its step, or the draft of the first. */
		letter: string;
		step: Step;
		size: Size;
		/** Whether its screen is the whole stage, as on a phone, and not one of that size on it. */
		fills?: boolean;
		/** How far down it's moved, in pixels. */
		shift?: number;
		/** Whether the app is heard: when it isn't, no page can come. */
		standing: Standing;
		/** Whether someone's in the middle of something on the page that shows. Its next step waits then. */
		holds?: boolean;
		over: Snippet<[Shown]>;
		/** Hears what the page that shows says unasked. */
		onheard: (told: Told) => void;
	};
	const {
		prototype,
		letter,
		step,
		size,
		fills = false,
		shift = 0,
		standing,
		holds = false,
		over,
		onheard,
	}: Props = $props();
	const closed = $derived(standing === 'closed' || standing === 'refused');

	let width = $state(0);
	let height = $state(0);
	const pad = $derived(fills ? 0 : 18);
	const screen = $derived(fills ? { width, height } : sizes[size]);
	const scale = $derived(fills ? 1 : Math.min(1, width / screen.width, height / screen.height));
	/** The whole stage, from the screen's top left. */
	const bounds = $derived({
		x: -(width - screen.width * scale) / 2 - pad,
		y: -(height - screen.height * scale) / 2 - pad,
		width: width + 2 * pad,
		height: height + 2 * pad,
	});

	/** A step's page, and the letter of its version. */
	type Page = { letter: string; step: Step };
	let loaded = $state.raw<Page>();
	const shown = $derived(loaded?.step.page);

	/** The most pages that are kept ready besides the one that shows. */
	const most = 8;
	/**
	 * Every version's newest, out of sight and already loaded, so another one shows at once and as it
	 * was left. They come after the first that shows, and the nearest first when they're many. With the
	 * app closed nothing more can come, so those that are here stay, near or not.
	 */
	const beside = $derived.by((): Page[] => {
		if (!shown) return [];
		const { versions } = prototype;
		const newest = versions.flatMap(({ letter, steps }, place) => {
			const step = steps.at(-1);
			return step ? [{ letter, step, place }] : [];
		});
		if (closed) return newest.filter((one) => ready.has(one.step.page));
		const at = versions.findIndex((one) => one.letter === letter);
		const far = ({ place }: { place: number }) => Math.abs(place - at);
		return newest.sort((a, b) => far(a) - far(b)).slice(0, most);
	});
	// The next one loads out of sight over the one that shows, so nothing blanks between them. They keep
	// one order: a frame that's moved in the page loads again.
	const pages = $derived.by(() => {
		const all = [...beside, ...(loaded ? [loaded] : []), { letter, step }];
		const each = new Map(all.map((one) => [one.step.page, one]));
		return [...each.values()].sort(
			(a, b) => byLetter(a.letter, b.letter) || a.step.number - b.step.number,
		);
	});
	// It changes as the page does, not as that's asked for, and so does what's laid over the page.
	let older = $state<number>();
	$effect.pre(() => {
		if (shown !== step.page) return;
		const steps = prototype.versions.find((one) => one.letter === letter)?.steps;
		const newest = steps?.at(-1)?.number ?? step.number;
		older = step.number === newest ? undefined : step.number;
	});

	/**
	 * Whether the page that shows stays for now, with its next step there: that came by itself, and
	 * someone's in the middle of something. One they picked shows at once.
	 */
	const stays = $derived(
		holds &&
			!older &&
			loaded?.letter === letter &&
			loaded.step.page !== step.page &&
			loaded.step.number <= step.number,
	);

	const frames = new Map<string, HTMLIFrameElement>();
	let links = $state.raw<Record<string, Link>>({});
	/** The pages whose script has said hello since they last loaded, and those that loaded before. */
	const greeted = new Set<string>();
	const opened = new Set<string>();
	/** Those that can show. */
	const ready = new SvelteSet<string>();
	/** Whether that page is here already, so it opens with the app closed too. */
	export const has = (page: string) => ready.has(page);
	/** How far the page that shows is scrolled, where the next one opens, whatever it is. */
	let scrolls: Scrolls = [];

	function greet({ data, ports: [port], source }: MessageEvent) {
		const [page] = [...frames].find(([, frame]) => frame.contentWindow === source) ?? [];
		if (data !== 'artifacts' || !port || !page) return;
		links[page]?.close();
		greeted.add(page);
		const link = new Link(port, (told) => {
			if (page !== shown) return;
			if (told.scrolls) scrolls = told.scrolls;
			if (told.outside) say('That leads outside the prototype.');
			onheard(told);
		});
		links = { ...links, [page]: link };
		// Later than it's waited for, on a slow machine.
		if (missed.has(page)) arrive(page, frames.get(page));
	}

	async function arrive(page: string, frame: HTMLIFrameElement | undefined) {
		if (!greeted.has(page)) await new Promise((done) => setTimeout(done, 300));
		// It was loaded once more meanwhile, in a frame of its own.
		if (frames.get(page) !== frame) return;
		if (!greeted.delete(page)) return opened.has(page) ? openAgain(page) : miss(page);
		missed.delete(page);
		opened.add(page);
		ready.add(page);
		if (page === step.page) show(page);
	}

	/** Shows a page that's ready, where the one before it was. One that's busy shows where it is. */
	async function show(page: string) {
		if (stays) return;
		const late = new Promise((done) => setTimeout(done, 300));
		if (scrolls.length) await Promise.race([links[page]?.go(scrolls), late]);
		if (page !== step.page || !ready.has(page) || stays) return;
		// Nobody hears where the last one's comments are now.
		if (shown && shown !== page) links[shown]?.follow([]);
		loaded = { letter, step };
	}
	$effect(() => {
		const { page } = step;
		if (stays) return;
		untrack(() => {
			if (page !== shown && ready.has(page)) show(page);
		});
	});

	/** How many times each page was loaded once more. */
	let turns = $state.raw<Record<string, number>>({});
	function loadAgain(page: string) {
		missed.delete(page);
		opened.delete(page);
		ready.delete(page);
		links[page]?.close();
		turns = { ...turns, [page]: (turns[page] ?? 0) + 1 };
	}

	// A script that sends the page elsewhere leaves the browser's own error in the frame, as nothing
	// but the prototype opens there. The prototype is put back, but for one that leaves each time.
	let left: { page: string; at: number }[] = [];
	function openAgain(page: string) {
		left = [...left.filter(({ at }) => at > Date.now() - 10_000), { page, at: Date.now() }];
		if (left.filter((one) => one.page === page).length > 3) return;
		loadAgain(page);
		if (page === step.page) say('That leads outside the prototype, so it was opened again.');
	}

	// With the app closed there's the browser's own error in place of the page. It never shows: what
	// did stays until the page has come.
	const missed = new Set<string>();
	function miss(page: string) {
		missed.add(page);
		// Closed for less than anyone noticed. For longer, it's loaded once the app is back.
		setTimeout(() => {
			if (missed.has(page) && frames.has(page) && !closed) loadAgain(page);
		}, 1000);
	}
	let wasClosed = false;
	$effect(() => {
		if (wasClosed && !closed) {
			untrack(() => {
				for (const { page } of pages.map((one) => one.step)) {
					if (missed.has(page) || (page === step.page && !ready.has(page))) loadAgain(page);
				}
			});
		}
		wasClosed = closed;
	});

	$effect(() => {
		const showing = pages.map((one) => one.step.page);
		untrack(() => {
			for (const [page, link] of Object.entries(links)) {
				if (showing.includes(page)) continue;
				link.close();
				const { [page]: _, ...rest } = links;
				links = rest;
			}
		});
	});
</script>

<svelte:window onmessage={greet} />

<div
	class="relative min-h-0 overflow-hidden bg-background-200"
	style:padding="{pad}px"
	aria-busy={shown !== step.page && !stays}
>
	<div
		class="grid size-full place-items-center"
		bind:clientWidth={width}
		bind:clientHeight={height}
	>
		<div
			class="relative"
			style:width="{screen.width * scale}px"
			style:height="{screen.height * scale}px"
		>
			<div
				class={[
					'screen absolute inset-0 overflow-hidden bg-background-100',
					{ 'rounded-lg shadow-md ring-1 ring-gray-alpha-300': !fills },
				]}
				style:translate={shift ? `0 ${shift}px` : undefined}
			>
				{#each pages as { letter: of, step: { page, number } } (`${page} ${turns[page] ?? 0}`)}
					{const waits = $derived(page !== shown)}
					<!-- One out of sight can't take the keyboard, whatever its page does as it opens. -->
					<iframe
						src={page}
						title="{prototype.title}, version {of}, {stepName(number)}"
						sandbox="allow-scripts allow-forms"
						referrerpolicy="no-referrer"
						class={{ waiting: waits }}
						inert={waits}
						style:width="{screen.width}px"
						style:height="{screen.height}px"
						style:scale
						{@attach (frame: HTMLIFrameElement) => {
							// It's the same for as long as the frame is there, however often the pages are gone through.
							const its = untrack(() => page);
							frames.set(its, frame);
							return () => {
								if (frames.get(its) !== frame) return;
								frames.delete(its);
								// Opened again later, as an older step can be, it's new.
								for (const all of [opened, ready, missed]) all.delete(its);
							};
						}}
						onload={({ currentTarget }) => arrive(page, currentTarget as HTMLIFrameElement)}
					></iframe>
				{/each}
				{#if closed && !loaded}
					<div class="absolute inset-0 grid p-6">
						<Notice title={signs[standing].says}>{signs[standing].next}</Notice>
					</div>
				{/if}
			</div>
			{#if loaded}
				{@render over({
					link: links[loaded.step.page],
					version: loaded.letter,
					step: loaded.step.number,
					older,
					screen,
					scale,
					bounds,
				})}
			{/if}
		</div>
	</div>
</div>

<style>
	/* The prototype's own page. Nothing of the app's reaches into it. */
	iframe {
		position: absolute;
		inset: 0 auto auto 0;
		max-width: none;
		border: 0;
		transform-origin: 0 0;
	}

	/* What's laid over it moves with it, in Markup.svelte. */
	.screen {
		transition: translate var(--motion-duration-base) var(--motion-ease-out);
	}

	.waiting {
		visibility: hidden;
	}
</style>
