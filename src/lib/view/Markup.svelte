<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { around, boxOn, linesAt, linesOn, placeShape } from '../core/shape.ts';
	import type { About, Comment, Unsent as One, Point, Rect, Shape } from '../core/types.ts';
	import type { Found, Picked, Place, Spot, Told } from '../frame/messages.ts';
	import { aboutOf } from './about.ts';
	import CommentList from './CommentList.svelte';
	import CommentMenu from './CommentMenu.svelte';
	import { type Comments, newId } from './comments.svelte.ts';
	import { type Link, scaled } from './link.svelte.ts';
	import Marks, { type Mark } from './Marks.svelte';
	import Pins from './Pins.svelte';
	import Popover from './Popover.svelte';
	import { type Size, sizes } from './sizes.ts';
	import { type Tool, toolFor } from './tools.ts';
	import Undo from './Undo.svelte';
	import Write from './Write.svelte';

	type Props = {
		comments: Comments;
		/** The page that shows, once it can be talked with, and its version. */
		link: Link | undefined;
		version: number;
		/** That same number, when there's a newer one: then its own comments alone show. */
		older: number | undefined;
		/** Whether that page is still a draft, which takes no comments. */
		drafting: boolean;
		size: Size;
		scale: number;
		/** The stage around the screen, from the screen's top left. */
		bounds: Rect;
		tool: Tool;
		/** Whether the list of comments is open. */
		listed: boolean;
	};
	let {
		comments: given,
		link,
		version,
		older,
		drafting,
		size,
		scale,
		bounds,
		tool = $bindable(),
		listed = $bindable(),
	}: Props = $props();

	// Another prototype has a layer of its own. What this one still sends stays with its own comments.
	const comments = untrack(() => given);

	const screen = $derived(sizes[size]);
	const width = $derived(screen.width * scale);
	const height = $derived(screen.height * scale);

	/** A comment not kept yet. */
	type Draft = {
		id: string;
		about: About;
		/** Where what it's on was. Nothing, when that isn't on the page now. */
		over?: Rect;
		/** The page as it was, for the picture. */
		page?: Promise<string | undefined>;
	};
	type Open =
		| { kind: 'new'; draft: Draft }
		| { kind: 'read' | 'edit'; comment: Comment }
		| { kind: 'deleted'; comment: Comment; at: number };
	/** One thing at a time is open, on the prototype or in the list. */
	let open = $state.raw<Open>();
	let words = $state('');
	let trouble = $state('');
	/** What there is to know of the words, where they aren't only what was written here. */
	let note = $state('');

	let root: HTMLElement | undefined;
	let glass = $state<HTMLElement>();
	let hover = $state.raw<Found>();

	const drafted = $derived(open?.kind === 'new' ? open.draft : undefined);
	const commented = $derived(open && open.kind !== 'new' ? open.comment : undefined);
	/** What's open is about. */
	const subject = $derived(drafted ? { id: drafted.id, ...drafted.about } : commented);
	/** Whether what is open is being written, which says itself when it was not kept. */
	const writes = $derived(open?.kind === 'new' || open?.kind === 'edit');
	const list = $derived(comments.of(older));
	/** New ones still being written, which aren't open here. */
	const unsent = $derived(comments.newOnes(older).filter(({ id }) => id !== drafted?.id));

	$effect(() => {
		link?.follow([
			...list.map(({ id, on }) => ({ id, on })),
			...unsent.map(({ id, about }) => ({ id, on: about.on })),
			...(drafted ? [{ id: drafted.id, on: drafted.about.on }] : []),
			...(open?.kind === 'deleted' ? [{ id: open.comment.id, on: open.comment.on }] : []),
		]);
	});

	// Every word is kept as it's typed.
	$effect(() => {
		const now = open;
		const written = words;
		untrack(() => {
			if (now?.kind === 'new') {
				comments.keep({ id: now.draft.id, words: written, about: now.draft.about });
			} else if (now?.kind === 'edit') {
				const { id, words: was } = now.comment;
				comments.keep({ id, words: written === was ? '' : written, was });
			}
		});
	});
	// What this window had open when it was closed or loaded again.
	let looked = false;
	$effect(() => {
		if (!link || looked) return;
		looked = true;
		untrack(() => {
			const { left } = comments;
			if (left && !open && !(older && left.about && left.about.version !== older)) goOn(left);
		});
	});
	// Changed in another window, with nothing changed here yet.
	$effect(() => {
		if (open?.kind !== 'edit') return;
		const { comment } = open;
		const now = list.find(({ id }) => id === comment.id);
		if (!now || now.words === comment.words || untrack(() => words) !== comment.words) return;
		open = { kind: 'edit', comment: now };
		words = now.words;
	});
	// The last known places hold until a new version's page has said its own, so no mark blinks.
	let places = $state.raw<Record<string, Place>>({});
	$effect(() => {
		if (link?.places) places = link.places;
	});

	const placeOf = (id: string, shape: Shape | undefined, known?: Rect) => {
		const place = places[id];
		const over = typeof place === 'object' ? place : known;
		return over && placeShape(shape, scaled(over, scale));
	};
	const kept = $derived(
		list.flatMap((comment, index) => {
			const placed = placeOf(comment.id, comment.shape);
			return placed ? [{ comment, number: index + 1, ...placed }] : [];
		}),
	);
	const half = $derived(
		unsent.flatMap((one) => {
			const placed = placeOf(one.id, one.about.shape);
			return placed ? [{ one, ...placed }] : [];
		}),
	);
	const pins = $derived([
		...kept.map(({ comment, number, rect }) => ({
			id: comment.id,
			number,
			says: `Comment ${number}: ${comment.words}`,
			rect,
			onopen: () => read(comment),
		})),
		...half.map(({ one, rect }) => ({
			id: one.id,
			says: `Go on writing: ${one.words}`,
			rect,
			onopen: () => goOn(one),
		})),
	]);

	let press = $state.raw<{ id: number; touch: boolean; from: Spot; to: Spot; line?: Point[] }>();
	const slack = $derived(press?.touch ? 12 : 8);
	const dragged = $derived.by(() => {
		if (!press || press.line) return;
		const box = around([
			[press.from.x, press.from.y],
			[press.to.x, press.to.y],
		]);
		return Math.max(box.width, box.height) > slack ? box : undefined;
	});

	const marks = $derived.by((): Mark[] => {
		const shown: Mark[] = [
			...kept.map(({ comment, rect, paths }) => ({ id: comment.id, rect, paths })),
			...half.map(({ one, rect, paths }) => ({ id: one.id, rect, paths, unsent: true })),
		];
		// For a moment after it's sent, it's both.
		if (drafted && !list.some(({ id }) => id === drafted.id)) {
			const placed = placeOf(drafted.id, drafted.about.shape, drafted.over);
			const name = aboutOf(drafted.about);
			if (placed) shown.push({ id: drafted.id, ...placed, name, live: true });
		} else if (!open && !listed && !dragged && !press?.line && hover) {
			const { name, rect } = hover;
			shown.push({ id: 'hover', rect: scaled(rect, scale), paths: [], name, live: true });
		}
		if (dragged) shown.push({ id: 'dragged', rect: dragged, paths: [], live: true });
		if (press?.line) {
			const { rect, paths } = placeShape({ lines: [press.line] }, unit);
			shown.push({ id: 'drawn', rect, paths });
		}
		return shown;
	});
	const unit = { x: 0, y: 0, width: 1, height: 1 };

	/** Where what's open belongs. A part that's scrolled away leaves it where it was. */
	let near = $state.raw<Rect>();
	$effect(() => {
		const one = subject;
		const placed = one && placeOf(one.id, one.shape, drafted?.over);
		if (placed) near = placed.rect;
	});

	/** The same, with the name shown over or under a part that's being commented on. */
	const nearby = $derived.by(() => {
		if (!near || !drafted) return near;
		const over = near.y < 26 ? 0 : 24;
		return { ...near, y: near.y - over, height: near.height + 24 };
	});

	/** Whether a key was pressed last, not a mouse or a finger. */
	let keyed = false;
	/** Gives it the keyboard, with a ring only when that's in use: Safari shows one after a field anyway. */
	const focusOn = (element: HTMLElement | null | undefined) =>
		element?.focus({ preventScroll: true, focusVisible: keyed });

	/** What opens and closes the list, above the prototype. */
	const listButton = '[aria-controls="comments"]';

	/**
	 * Moves the keyboard off what's about to close, rather than to nowhere: to the list, the
	 * prototype, the comment's number, or with Use what's above the prototype.
	 */
	function stepBack() {
		if (!root?.contains(document.activeElement)) return;
		const to =
			(listed && root.querySelector<HTMLElement>('#comments')) ||
			glass ||
			root.querySelector<HTMLElement>(':scope > [aria-expanded="true"]') ||
			root
				.closest('section')
				?.querySelector<HTMLElement>(list.length || unsent.length ? listButton : 'input:checked');
		focusOn(to);
	}

	/** `isKept`: what's being written is for later, not taken back or sent. */
	function close(isKept = false) {
		stepBack();
		if (subject && writes) comments.leave(subject.id, isKept);
		open = undefined;
		near = undefined;
		words = '';
		trouble = '';
		note = '';
	}

	function closeList() {
		listed = false;
		stepBack();
	}

	const notKept = 'Not saved. Check that artifacts is open, then try again.';
	const closed = 'The app is closed. Your words are kept until it is back.';
	const noDelete = $derived(comments.closed ? 'It can be deleted once the app is back' : undefined);

	/** What was written on its way to be kept. Whoever would close it meanwhile waits for it too. */
	let keeping = $state.raw<Promise<void>>();
	function keep(): Promise<void> {
		keeping ??= send().finally(() => {
			keeping = undefined;
		});
		return keeping;
	}

	async function send() {
		const said = words.trim();
		if (!said || !subject || comments.closed) return;
		trouble = '';
		const { id } = subject;
		const was = open;
		let done = true;
		if (was?.kind === 'new') {
			const { about, over, page } = was.draft;
			done = await comments.add({ id, words: said, ...about });
			// Its picture follows by itself.
			if (done && over) {
				page?.then((taken) => (taken ? comments.picture(id, taken, over) : undefined));
			}
		} else if (was?.kind === 'edit' && said !== was.comment.words) {
			done = await comments.edit(id, said, was.comment.words);
		}
		// Cancelled meanwhile, or something else is open by now.
		if (open !== was) return;
		if (!done) {
			trouble = notKept;
			return;
		}
		const at = near;
		close();
		const now = comments.list.find((one) => one.id === id);
		if (!now || now.words === said || replaced) return;
		// Where it was: what it's on can be out of sight by now, or gone.
		near = at;
		edit(now);
		note = 'It was changed in another window too. Both are here: keep what you want.';
	}

	/** Whether another prototype took its place, whose list isn't this one's to open or close. */
	let replaced = false;

	/** Closes what's open, keeping what was written. Whether it's closed: it isn't if that failed. */
	async function settle(): Promise<boolean> {
		if (!writes || !words.trim()) close();
		else if (comments.closed) close(true);
		else await keep();
		return !open && !replaced;
	}

	/** Closes what's open and the list. Both stay when what was written wasn't kept, to try again. */
	async function leave() {
		if ((await settle()) && listed) closeList();
	}

	/** Opens or closes the list, once what was written is kept. */
	export async function toggleList() {
		const to = !listed;
		if (await settle()) listed = to;
	}

	// A comment can be half written as another prototype takes its place.
	onDestroy(() => {
		if (writes) keep();
		replaced = true;
	});

	let popover = $state<HTMLElement>();
	// A note takes the keyboard, wherever it's opened from. A field and Undo take it themselves.
	$effect(() => {
		if (open?.kind === 'read') focusOn(popover);
	});

	async function read(comment: Comment) {
		if (!(await settle())) return;
		listed = false;
		open = { kind: 'read', comment };
	}

	/** A change to a comment that was begun and not sent, here or in another window. */
	const begunOn = ({ id }: Comment) =>
		comments.unsent.find((one) => one.id === id && one.was !== undefined);

	function edit(comment: Comment) {
		const { words: kept = comment.words, was = comment.words } = begunOn(comment) ?? {};
		words = kept;
		trouble = '';
		note = '';
		open = { kind: 'edit', comment: { ...comment, words: was } };
	}

	/** Opens what was left half written, on what it's about. */
	async function goOn({ id, words: written, about }: One) {
		if (!(await settle())) return;
		if (!about) {
			const comment = list.find((one) => one.id === id);
			if (!comment) return;
			if (!(await show(comment))) listed = true;
			edit(comment);
			return;
		}
		const page = link;
		const over = (await page?.show(about.on)) ?? undefined;
		if (open || replaced) return;
		listed = false;
		// With its part gone, it's where that was.
		const { x, y } = about.place;
		const there = { ...about.place, x: Math.min(x, screen.width), y: Math.min(y, screen.height) };
		near = over ? placeShape(about.shape, scaled(over, scale)).rect : scaled(there, scale);
		// The page is as it was then only on the same version and size.
		const isSame = about.version === version && about.size.name === size;
		words = written;
		open = { kind: 'new', draft: { id, about, over, page: isSame ? page?.take() : undefined } };
	}

	/** Being deleted here. Its note stays until Undo takes its place, whichever says first that it is gone. */
	let removing = $state<string>();
	async function remove(comment: Comment) {
		const at = list.findIndex(({ id }) => id === comment.id);
		const was = open;
		const inList = listed;
		removing = comment.id;
		const done = await comments.remove(comment.id);
		removing = undefined;
		// Where it was deleted is closed by now, so Undo has no place: the shortcut still works.
		if (open !== was || listed !== inList) return;
		if (!done) {
			trouble = 'Not deleted. Check that artifacts is open, then try again.';
			return;
		}
		trouble = '';
		open = { kind: 'deleted', comment, at };
	}

	async function restore(id?: string) {
		const back = await comments.restore(id);
		if (!back) {
			if (open) trouble = 'Not brought back. Check that artifacts is open, then try again.';
			return;
		}
		if (!(await settle())) return;
		const comment = list.find((one) => one.id === back);
		// One whose part is gone shows in the list alone.
		if (comment && !listed && !(await show(comment)) && !open) listed = true;
	}

	/** Opens a comment on the prototype, scrolled to. Whether it could: some have no place there now. */
	async function show(comment: Comment): Promise<boolean> {
		const over = await link?.show(comment.on);
		if (!over || !(await settle())) return false;
		near = placeShape(comment.shape, scaled(over, scale)).rect;
		listed = false;
		open = { kind: 'read', comment };
		return true;
	}

	let begun = 0;
	/** Starts a comment on what was pointed at, boxed or drawn on. */
	async function begin(
		what: Parameters<Link['pick']>[0],
		shapeOf: (picked: Picked) => Shape | undefined = () => undefined,
		id = newId(),
	) {
		const page = link;
		const picked = await page?.pick(what);
		if (!page || !picked) return;
		hover = undefined;
		const { on, over, scroll } = picked;
		const shape = shapeOf(picked);
		near = placeShape(shape, scaled(over, scale)).rect;
		begun = performance.now();
		const { rect } = placeShape(shape, over);
		const about: About = {
			version,
			size: { name: size, width: screen.width, height: screen.height },
			on,
			...(shape && { shape }),
			place: { ...rect, x: rect.x + scroll.x, y: rect.y + scroll.y },
		};
		open = { kind: 'new', draft: { id, about, over, page: page.take() } };
	}

	const inPage = (rect: Rect) => scaled(rect, 1 / scale);

	/** Another line drawn while a drawing's comment is open is part of that drawing. */
	const adding = $derived(
		tool === 'draw' && !keeping && drafted?.about.shape && 'lines' in drafted.about.shape,
	);

	function finish({ from, line }: NonNullable<typeof press>) {
		const tapped = { spot: { x: from.x / scale, y: from.y / scale } };
		if (!line) {
			if (!dragged) return begin(tapped);
			const box = inPage(dragged);
			return begin({ box }, ({ over }) => boxOn(box, over));
		}
		const drawn = around(line);
		if (Math.max(drawn.width, drawn.height) <= slack) return adding ? settle() : begin(tapped);
		const place = drafted && places[drafted.id];
		const over = typeof place === 'object' ? place : drafted?.over;
		const before = adding && over ? linesAt(drafted?.about.shape, over) : [];
		const lines = [...before, line.map(([x, y]): Point => [x / scale, y / scale])];
		const box = around(lines.flat());
		return begin({ box }, ({ over }) => linesOn(lines, over), adding ? drafted?.id : undefined);
	}

	const spotOf = (event: MouseEvent): Spot => {
		const { left = 0, top = 0 } = root?.getBoundingClientRect() ?? {};
		return { x: event.clientX - left, y: event.clientY - top };
	};

	/** Where the mouse is, to look again once the page under it has scrolled. */
	let pointer: Spot | undefined;
	let looking = false;
	async function look() {
		if (looking) return;
		looking = true;
		let at: Spot | undefined;
		while (pointer && at !== pointer) {
			at = pointer;
			const found = await link?.at({ x: at.x / scale, y: at.y / scale });
			if (tool !== 'use' && pointer) hover = found;
		}
		looking = false;
	}
	function forget() {
		pointer = undefined;
		hover = undefined;
	}

	/** The fingers down. Two scroll the page, as with one it's drawn or boxed on. */
	const fingers = new Map<number, Spot>();

	function down(event: PointerEvent) {
		if (event.button !== 0) return;
		const from = spotOf(event);
		const touch = event.pointerType === 'touch';
		if (touch) fingers.set(event.pointerId, from);
		if (fingers.size > 1) {
			press = undefined;
			forget();
			return;
		}
		if (listed || (open && !adding)) {
			// The second half of a double click, whose first has just opened it.
			if (open?.kind === 'new' && !words && performance.now() - begun < 400) return;
			leave();
			return;
		}
		if (!adding) focusOn(glass);
		glass?.setPointerCapture(event.pointerId);
		const line: Point[] | undefined = tool === 'draw' ? [[from.x, from.y]] : undefined;
		press = { id: event.pointerId, touch, from, to: from, ...(line && { line }) };
		if (touch && !line) {
			pointer = from;
			look();
		}
	}

	function move(event: PointerEvent) {
		const to = spotOf(event);
		const was = fingers.get(event.pointerId);
		if (was) fingers.set(event.pointerId, to);
		if (was && fingers.size > 1) {
			// Each finger's half of the way they went together.
			const by = { dx: (was.x - to.x) / fingers.size, dy: (was.y - to.y) / fingers.size };
			scroll(to, by.dx, by.dy);
		} else if (press?.id === event.pointerId) {
			const line = press.line && [...press.line];
			const between = line ? (event.getCoalescedEvents?.() ?? []) : [];
			for (const one of [...between, event]) {
				const { x, y } = spotOf(one);
				const [lastX, lastY] = line?.at(-1) ?? [x, y];
				if (Math.hypot(x - lastX, y - lastY) > 1.5) line?.push([x, y]);
			}
			press = { ...press, to, ...(line && { line }) };
		} else if (!was && !press && tool === 'comment') {
			pointer = to;
			look();
		}
	}

	function up(event: PointerEvent) {
		fingers.delete(event.pointerId);
		if (press?.id !== event.pointerId) return;
		const done = press;
		if (done.touch) pointer = undefined;
		finish(done);
		press = undefined;
	}

	function cancel(event: PointerEvent) {
		forget();
		fingers.delete(event.pointerId);
		if (press?.id === event.pointerId) press = undefined;
	}

	function scroll({ x, y }: Spot, dx: number, dy: number) {
		link?.scroll({ x: x / scale, y: y / scale, dx: dx / scale, dy: dy / scale });
	}

	function wheel(event: WheelEvent) {
		// A pinch comes as a wheel with Control held, and zooms.
		if (event.ctrlKey) return;
		event.preventDefault();
		const line = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
		scroll(spotOf(event), event.deltaX * line, event.deltaY * line);
	}

	/** What the keyboard is on, said to who can't see it. */
	let stepped = $state('');
	async function step(event: KeyboardEvent) {
		if (event.metaKey || event.ctrlKey || event.altKey) return;
		const by = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
		if (by) {
			event.preventDefault();
			if (listed || !(await settle())) return;
			pointer = undefined;
			hover = await link?.step(by === 1 ? 1 : -1);
			stepped = hover?.name ?? '';
		} else if (event.key === 'Enter' && hover && !open) {
			event.preventDefault();
			begin({ stepped: true });
		}
	}

	/** Whether the view had a use for the key. */
	function shortcut(key: string, undo: boolean) {
		const picked = toolFor(key);
		if (undo) {
			if (!comments.canRestore) return false;
			restore();
		} else if (key === 'Escape') {
			if (!open && !listed) return false;
			if (open) close();
			else {
				listed = false;
				document.querySelector<HTMLElement>(listButton)?.focus();
			}
		} else if (picked && !drafting) tool = picked;
		else return false;
		return true;
	}

	/** What the page says unasked. */
	export function heard({ key, pressed, scrolls }: Told) {
		if (scrolls && pointer) look();
		if (pressed) keyed = false;
		if (pressed && (open || listed)) leave();
		if (key) shortcut(key, key === 'z');
	}

	let picked = untrack(() => tool);
	$effect(() => {
		if (tool === picked) return;
		picked = tool;
		untrack(() => {
			settle();
			forget();
			stepped = '';
			// The arrow keys then move between parts, but for who's moving between the tools with them.
			if (!document.activeElement?.matches(':focus-visible')) {
				focusOn(glass);
			}
		});
	});
	$effect(() => {
		// With none left to list, and none to bring back or about to be.
		if (listed && !list.length && !unsent.length && !open && !removing) untrack(closeList);
	});
	// An older version opened over what's open for another. What was written is kept, on its own.
	$effect(() => {
		const one = subject;
		if (older && one && one.version !== older) untrack(settle);
	});
	// One deleted in another window meanwhile.
	$effect(() => {
		if (open?.kind !== 'read' || list.some(({ id }) => id === commented?.id)) return;
		if (commented?.id !== removing) close();
	});
</script>

<svelte:window
	onkeydowncapture={() => {
		keyed = true;
	}}
	onpointerdowncapture={() => {
		keyed = false;
	}}
	onkeydown={(event) => {
		const { target, metaKey, ctrlKey, altKey, shiftKey } = event;
		if (event.defaultPrevented || event.repeat || altKey || shiftKey) return;
		if (
			target instanceof Element &&
			target.closest('input:not([type="radio"]), textarea, select, [contenteditable]')
		) {
			return;
		}
		const undo = event.key === 'z' && (metaKey || ctrlKey);
		if ((metaKey || ctrlKey) && !undo) return;
		if (shortcut(event.key, undo)) event.preventDefault();
	}}
	onpointerdown={({ target }) => {
		if (!open && !listed) return;
		if (!(target instanceof Element) || root?.contains(target)) return;
		// The list's own button does it when it's clicked.
		if (!target.closest(listButton)) leave();
	}}
/>

{#snippet writing()}
	<Write
		bind:words
		{trouble}
		{note}
		off={comments.closed ? closed : undefined}
		fresh={open?.kind === 'new'}
		onsave={keep}
		oncancel={() => {
			const was = commented;
			const at = near;
			close();
			if (!was || listed) return;
			near = at;
			open = { kind: 'read', comment: was };
		}}
	/>
{/snippet}

{#snippet undoing()}
	<Undo onundo={() => restore(commented?.id)} onleave={close} />
{/snippet}

<div class="markup" bind:this={root}>
	{#if tool !== 'use' && !drafting}
		<!-- The parts are the page's, in its own frame, so what moves between them is one control. -->
		<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
		<div
			class="glass"
			tabindex={0}
			role="application"
			aria-label="Prototype. Arrow keys move between its parts, Enter comments on one."
			bind:this={glass}
			onpointerdown={down}
			onpointermove={move}
			onpointerup={up}
			onpointercancel={cancel}
			onpointerleave={() => !press && forget()}
			onmousedown={(event) => event.preventDefault()}
			onwheel={wheel}
			onkeydown={step}
		></div>
	{/if}
	<p class="said" aria-live="polite">{stepped}</p>
	<Marks {marks} />
	<Pins {pins} {width} {height} open={commented?.id} />
	{#if listed}
		<CommentList
			comments={list}
			{places}
			{version}
			{bounds}
			editing={open?.kind === 'edit' ? open.comment.id : undefined}
			editor={writing}
			deleted={open?.kind === 'deleted' ? open.at : undefined}
			undo={undoing}
			{unsent}
			ongoon={goOn}
			off={noDelete}
			trouble={writes ? undefined : trouble}
			onshow={show}
			onedit={async (comment) => (await settle()) && edit(comment)}
			ondelete={async (comment) => (await settle()) && remove(comment)}
		/>
	{:else if open && nearby}
		<Popover
			label={open.kind === 'new' ? 'New comment' : 'Comment'}
			near={nearby}
			{bounds}
			writing={writes}
			bind:element={popover}
		>
			{#if open.kind === 'read'}
				{const { comment } = $derived(open)}
				{const now = $derived(list.find(({ id }) => id === comment.id) ?? comment)}
				<header>
					<strong>You</strong>
					<small title={aboutOf(now)}>{aboutOf(now)}</small>
					<CommentMenu off={noDelete} onedit={() => edit(now)} ondelete={() => remove(now)} />
				</header>
				<button type="button" class="words" title="Edit" dir="auto" onclick={() => edit(now)}>
					{now.words}
				</button>
				{#if begunOn(now)}
					<button type="button" class="begun" onclick={() => edit(now)}>
						Go on with your unsent change
					</button>
				{/if}
				{#if trouble}
					<p role="alert">{trouble}</p>
				{/if}
			{:else if open.kind === 'deleted'}
				{@render undoing()}
				{#if trouble}
					<p role="alert" class="under">{trouble}</p>
				{/if}
			{:else}
				{@render writing()}
			{/if}
		</Popover>
	{/if}
</div>

<style>
	/* What's pressed is the page under it, but on what takes the press itself. */
	.markup {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}

	.glass {
		position: absolute;
		inset: 0;
		cursor: crosshair;
		pointer-events: auto;
		touch-action: none;
	}

	.glass:focus-visible {
		outline-offset: 2px;
		border-radius: 10px;
	}

	.said {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: 0;
		overflow: hidden;
		clip-path: inset(50%);
	}

	header {
		display: flex;
		align-items: center;
		gap: 7px;
		font-size: 0.8125rem;
	}

	strong {
		font-weight: 600;
	}

	small {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		color: var(--muted);
		font-size: 0.75rem;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.words {
		display: block;
		width: 100%;
		max-height: 240px;
		margin: 3px 0 2px;
		padding: 0;
		overflow: auto;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		overflow-wrap: anywhere;
		text-align: start;
		white-space: pre-wrap;
		cursor: text;
	}

	.begun {
		margin: 0 0 2px -6px;
		padding: 4px 6px;
		border: 0;
		border-radius: 6px;
		background: none;
		color: var(--focus);
		font: inherit;
		font-size: 0.8125rem;
		font-weight: 600;
		cursor: pointer;
	}

	.begun:hover {
		background: var(--surface);
	}

	[role="alert"] {
		margin: 2px 0;
		color: var(--bad);
		font-size: 0.78125rem;
	}

	.under {
		margin-top: 14px;
	}

	@media (pointer: coarse) {
		.begun {
			min-height: 44px;
		}

		.words {
			font-size: 1rem;
		}
	}
</style>
