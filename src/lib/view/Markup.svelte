<script lang="ts">
	import { Check } from '@lucide/svelte';
	import { flushSync, onDestroy, type Snippet, untrack } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import { TitleTooltip } from 'tglow-ui';
	import type { PopoverCloseReason } from 'tglow-ui/ui/dropdown/context.svelte.js';
	import { isComposingKey } from 'tglow-ui/utils/composing.js';
	import { isWaiting, lastOf, most, saysAny } from '../core/comment.ts';
	import { leftAfter } from '../core/going.ts';
	import {
		around,
		boxOn,
		countLines,
		drawOn,
		isDrawing,
		linesAt,
		linesOn,
		placeShape,
	} from '../core/shape.ts';
	import type { About, Comment, Unsent as One, Point, Rect, Shape } from '../core/types.ts';
	import type { Found, Picked, Place, Spot, Told } from '../frame/messages.ts';
	import Button from '../kit/Button.svelte';
	import { closeMenus } from '../kit/menus.ts';
	import { narrow, touched } from '../narrow.ts';
	import { aboutOf, whereOf, wordsOf } from './about.ts';
	import CommentList from './CommentList.svelte';
	import CommentMenu from './CommentMenu.svelte';
	import { type Comments, type Leaves, newId } from './comments.svelte.ts';
	import { drawsWith } from './holding.ts';
	import { lineOf as asLine, type Does, doesOf, type How, type Line } from './lines.ts';
	import { type Link, scaled } from './link.svelte.ts';
	import { lookOf, says as looks } from './look.ts';
	import Marks, { type Mark } from './Marks.svelte';
	import Pins from './Pins.svelte';
	import Popover from './Popover.svelte';
	import Sheet from './Sheet.svelte';
	import { say } from './say.ts';
	import { sight } from './sight.svelte.ts';
	import type { ViewSize } from './sizes.ts';
	import { isDoneOn } from './stands.ts';
	import Talk from './Talk.svelte';
	import Undo from './Undo.svelte';
	import Write from './Write.svelte';
	import { isStuck, shortOf, wholeOf } from './waits.ts';

	/** A line of a list or a chat, to show on the step `older`, or on its version's newest. */
	export type Pointed = { line: Line; how: How; older?: number };

	type Props = {
		comments: Comments;
		/** The page that shows, once it can be talked with, its version, and the number of its step. */
		link: Link | undefined;
		version: string;
		step: number;
		/** That same number, when there's a newer one: then its own comments alone show. */
		older: number | undefined;
		/** The number of its version's newest step. */
		newest: number | undefined;
		/** Whether that page is still a draft, which takes no comments. */
		drafting: boolean;
		size: ViewSize;
		/** How big the page's screen is, in its own pixels, and how big it's shown. */
		screen: { width: number; height: number };
		scale: number;
		/** The stage around the screen, from the screen's top left. */
		bounds: Rect;
		/** What of the screen is in sight, on the same ground. */
		view: Rect;
		/** Moves what two fingers are on by how far they went, at a spot on the screen, in shown pixels. */
		pan: (by: Spot & { dx: number; dy: number }) => void;
		/** Whether a press on the prototype comments on it. Off, it works by itself. */
		commenting: boolean;
		/** Whether the next one is drawn with no key held. */
		drawing: boolean;
		/** Whether the list of comments is open. */
		listed: boolean;
		/** How far down the page is to be moved, so what's open on a phone doesn't cover what it's on. */
		shift: number;
		/** Where a phone's sheet starts, from the window's top, while one is open. */
		sheetTop?: number;
		/** One to open where it is, once that step shows. It's taken from here then. */
		pointed?: Pointed;
		/** Opens one of the list's, which can be on another step. */
		onopen: (line: Line, how: How) => void;
	};
	let {
		comments: given,
		link,
		version,
		step,
		older,
		newest,
		drafting,
		size,
		screen,
		scale,
		bounds,
		view,
		pan,
		commenting = $bindable(),
		drawing = $bindable(),
		listed = $bindable(),
		shift = $bindable(),
		sheetTop = $bindable(),
		pointed = $bindable(),
		onopen,
	}: Props = $props();

	// Another prototype has a layer of its own. What this one still sends stays with its own comments.
	const comments = untrack(() => given);

	/** A comment not kept yet. */
	type Draft = {
		id: string;
		about: About;
		/** Whether it was begun by drawing, so it's on whatever is under its lines, however many they are. */
		drawn: boolean;
		/** Where what it's on was. Nothing, when that isn't on the page now. */
		over?: Rect;
		/** The page as it was, for the picture. */
		page?: Promise<string | undefined>;
	};
	type Open =
		/** Pressed just now: the page has still to say what's there. */
		| { kind: 'begun'; drawn: boolean }
		| { kind: 'new'; draft: Draft }
		| { kind: 'read'; comment: Comment }
		/** What was said last on it is being changed, which said `was`. */
		| { kind: 'edit'; comment: Comment; was: string }
		/** One more is being said on it, by the id that has. */
		| { kind: 'reply'; comment: Comment; id: string }
		/** Deleted or resolved here just now, and still to be brought back. */
		| { kind: 'off'; comment: Comment; how: Leaves };
	/** One thing at a time is open on the prototype. */
	let open = $state.raw<Open>();
	let words = $state('');
	let trouble = $state('');
	/** How tall that is, where it's said under what was read. */
	let troubles = $state(0);
	/** Whether what's around the words stays as they scroll, which a sheet has the room to do without. */
	const stays = $derived(!narrow.current);
	/** What there is to know of the words, where they aren't only what was written here. */
	let note = $state('');
	/** Whether the key that has a mouse draw is held. */
	let held = $state(false);

	let root = $state<HTMLElement>();
	/** What moves with the page under it. */
	let ground = $state<HTMLElement>();
	let glass = $state<HTMLElement>();
	let hover = $state.raw<Found>();
	/** Whether the page said that nothing is there. */
	let isBare = false;

	const drafted = $derived(open?.kind === 'new' ? open.draft : undefined);
	const commented = $derived(open && 'comment' in open ? open.comment : undefined);
	/** What's open is about. */
	const subject = $derived(drafted ? { id: drafted.id, ...drafted.about } : commented);
	/** Whether what is open is being written, which says itself when it was not kept. */
	const writes = $derived(open && ['begun', 'new', 'edit', 'reply'].includes(open.kind));
	/** The id that what's being written is kept by. */
	const writesId = $derived(drafted?.id ?? (open?.kind === 'reply' ? open.id : commented?.id));
	/** Whether it's a new comment that's open. */
	const isFresh = $derived(open?.kind === 'begun' || open?.kind === 'new');
	/** Whether there's anything to it. Only what a comment was made with can be a drawing alone. */
	const isSaid = $derived(
		saysAny({
			words,
			about: open?.kind === 'reply' || commented?.replies ? undefined : subject,
		}),
	);
	/** Whether a mouse draws as it's dragged. A finger or a pencil always does. */
	const draws = $derived(held || drawing);
	const on = $derived({ version, step, older: Boolean(older) });
	/** Those that show on this step. */
	const list = $derived(comments.standing(on));
	/** The same, with the one that's open, as it is now. It can be one that's gone from here. */
	const here = $derived.by(() => {
		if (!commented || open?.kind === 'off') return list;
		const now = comments.find(commented.id) ?? commented;
		return list.some(({ id }) => id === now.id) ? list : [...list, now];
	});
	/** New ones still being written, which aren't open here. */
	const unsent = $derived(comments.newOnes(on).filter(({ id }) => id !== drafted?.id));

	/** What the list of them has. */
	const lines = $derived(comments.listed(on));

	$effect(() => {
		link?.follow([
			...here.map(({ id, on }) => ({ id, on })),
			...unsent.map(({ id, about }) => ({ id, on: about.on })),
			...(drafted ? [{ id: drafted.id, on: drafted.about.on }] : []),
			...(open?.kind === 'off' ? [{ id: open.comment.id, on: open.comment.on }] : []),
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
				const { was } = now;
				const { id } = now.comment;
				comments.keep({ id, words: written.trim() === was ? '' : written, was });
			} else if (now?.kind === 'reply') {
				comments.keep({ id: now.id, words: written, to: now.comment.id });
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
			const line = left && comments.draftLine(left);
			if (!line || open || line.about.version !== version) return;
			const one = line.comment ?? left.about;
			if (one && comments.stands(one, on)) goOn(left);
			// Loaded again, the app opens the newest step, and what was open can be on an older one.
			else if (!older) onopen(line, left.to ? 'reply' : 'edit');
		});
	});
	// Changed in another window, with nothing changed here yet.
	$effect(() => {
		if (open?.kind !== 'edit') return;
		const { comment, was } = open;
		const now = comments.find(comment.id);
		const said = now && lastOf(now).words;
		if (said === undefined || said === was || untrack(() => words) !== was) return;
		open = { kind: 'edit', comment: now ?? comment, was: said };
		words = said;
	});
	// The last known places hold until a new step's page has said its own, so no mark blinks.
	let places = $state.raw<Record<string, Place>>({});
	$effect(() => {
		if (link?.places) places = link.places;
	});

	const placeOf = (id: string, shape: Shape | undefined, known?: Rect) => {
		const place = places[id];
		const over = typeof place === 'object' ? place : known;
		return over && placeShape(shape, scaled(over, scale));
	};
	/** Each where it is. `past`: what it's on was changed for it, or it's off this step, so its mark isn't. */
	const kept = $derived(
		here.flatMap((comment) => {
			const past = isDoneOn(comment, step) || !comments.stands(comment, on);
			const placed = placeOf(comment.id, comment.shape);
			if (placed) return [{ comment, past, ...placed }];
			// With its part gone from the page, or out of sight there, the one that's open is where that was. Until
			// the page has said so, it can still be about to say where it is.
			const isAway = comment.id === commented?.id && Boolean(places[comment.id]);
			return isAway && near
				? [{ comment, past: true, box: near, rect: near, paths: [] as string[] }]
				: [];
		}),
	);
	const half = $derived(
		unsent.flatMap((one) => {
			const placed = placeOf(one.id, one.about.shape);
			return placed ? [{ one, ...placed }] : [];
		}),
	);
	const pins = $derived([
		...kept.map(({ comment, box, rect }) => {
			const { id, number } = comment;
			const look = lookOf(comment);
			const going = comments.goingOf(id);
			/** When one that isn't sent yet goes, in a few words. */
			const waits = look ? undefined : shortOf(going);
			return {
				id,
				number,
				look,
				rect: box ?? rect,
				says: `Comment ${number}, ${(waits ?? (look && looks[look]) ?? '').toLowerCase()}: ${wordsOf(lastOf(comment))}`,
				hint: waits,
				going,
				onopen: () => read(comment),
			};
		}),
		...half.map(({ one, box, rect }) => ({
			id: one.id,
			says: `Go on writing: ${wordsOf(one)}`,
			rect: box ?? rect,
			onopen: () => goOn(one),
		})),
	]);

	type Press = {
		id: number;
		touch: boolean;
		from: Spot;
		to: Spot;
		line?: Point[];
		/** Whether that line is for the comment that was open as it was begun. */
		joins: boolean;
	};
	let press = $state.raw<Press>();
	/** The fingers down, by where they are in the window. Two scroll the page, as with one it's drawn on. */
	const fingers = new SvelteMap<number, Spot>();
	/** What was boxed or drawn, until there's a comment on it, so it stays in sight meanwhile. */
	let traced = $state.raw<Press[]>([]);
	const trace = $derived(press ?? traced.at(-1));
	/** How far a press can go and still be on one spot. A finger is less sure of it. */
	const slackOf = (touch: boolean) => (touch ? 12 : 8);
	/** What's drawn, once it's more than a press on one spot. */
	function lineOf({ line, touch }: Press) {
		const { width, height } = around(line ?? []);
		return Math.max(width, height) > slackOf(touch) ? line : undefined;
	}
	/** Whether presses on the prototype come here, and not to it. */
	const covers = $derived(!drafting && (commenting || draws || Boolean(press)));
	const dragged = $derived.by(() => {
		if (!trace || trace.line) return;
		const box = around([
			[trace.from.x, trace.from.y],
			[trace.to.x, trace.to.y],
		]);
		return Math.max(box.width, box.height) > slackOf(trace.touch) ? box : undefined;
	});

	const marks = $derived.by((): Mark[] => {
		const shown: Mark[] = [
			// One of the past shows only while it's open, for where that was.
			...kept
				.filter(({ comment, past }) => !past || comment.id === commented?.id)
				.map(({ comment, past, box, rect, paths }) => ({
					id: comment.id,
					box,
					rect,
					paths,
					past,
					look: past ? undefined : lookOf(comment),
				})),
			...half.map(({ one, box, rect, paths }) => ({ id: one.id, box, rect, paths, unsent: true })),
		];
		// For a moment after it's sent, it's both.
		if (drafted && !list.some(({ id }) => id === drafted.id)) {
			const placed = placeOf(drafted.id, drafted.about.shape, drafted.over);
			const name = aboutOf(drafted.about);
			// By touch the sheet has it, where a finger finds it.
			const onundo = canUndo && !touched.current ? undoLine : undefined;
			if (placed) shown.push({ id: drafted.id, ...placed, name, onundo, live: true });
		} else if (
			(!open || open.kind === 'begun') &&
			!listed &&
			!dragged &&
			!(trace && lineOf(trace)) &&
			hover
		) {
			const box = scaled(hover.rect, scale);
			shown.push({ id: 'hover', box, rect: box, paths: [], name: hover.name, live: true });
		}
		if (dragged) shown.push({ id: 'dragged', box: dragged, rect: dragged, paths: [], live: true });
		const lines = [...traced, press]
			.map((one) => one && lineOf(one))
			.filter((line) => line !== undefined);
		if (lines.length) {
			const { rect, paths } = placeShape({ lines }, unit);
			shown.push({ id: 'drawn', rect, paths });
		}
		return shown;
	});
	const unit = { x: 0, y: 0, width: 1, height: 1 };

	/** Where what's open belongs. A part that's not to be seen now leaves it where it was. */
	let near = $state.raw<Rect>();
	$effect(() => {
		const one = subject;
		const placed = one && placeOf(one.id, one.shape, drafted?.over);
		if (placed) near = placed.rect;
	});

	/** Whether it was a scroll that took what's open is about out of sight, or there was one since. */
	let isScrolled = $state(false);
	/** When the page was last laid out at another size, as by the divider. */
	let laidOut = -Infinity;
	$effect.pre(() => {
		void [screen.width, screen.height];
		laidOut = performance.now();
	});
	const isOut = $derived(
		Boolean(near && (near.y + near.height <= view.y || near.y >= view.y + view.height)),
	);
	// Scrolled away, it's closed, and what was written stays half written. Where the divider or a zoom took
	// it out of sight it stays open, at the edge it's behind.
	$effect(() => {
		if (!isOut) isScrolled = false;
		else if (isScrolled && open && !listed && !narrow.current) {
			const gone = setTimeout(leave, 150);
			return () => clearTimeout(gone);
		}
	});

	/** What's in sight on the ground, which slides, of what a keyboard leaves. */
	const slid = $derived.by(() => {
		const y = Math.max(view.y, within.y);
		const end = Math.min(view.y + view.height, within.y + within.height);
		return { ...view, y: y - shift, height: end - y };
	});
	/** The same, with the name shown over or under a part that's being commented on. */
	const nearby = $derived.by(() => {
		if (!near || !drafted) return near;
		const over = near.y - slid.y < 26 ? 0 : 24;
		return { ...near, y: near.y - over, height: near.height + 24 };
	});

	// What's written on stays in sight, over the sheet and the keyboard.
	$effect(() => {
		const from = root?.getBoundingClientRect().top ?? 0;
		const { top, bottom, isTyping } = sight.now;
		const over = narrow.current ? sheetTop : isTyping ? bottom : undefined;
		if (!open || !near || over === undefined) {
			shift = 0;
			return;
		}
		const room = 12;
		const first = Math.max(view.y, top - from) + room;
		const last = over - from - room;
		const { y } = near;
		const end = y + near.height;
		// The start of what's too tall for all of it.
		if (end > last) shift = Math.round(Math.min(0, Math.max(last - end, first - y)));
		else shift = Math.round(Math.max(0, first - y));
	});

	/** What of `bounds` a tablet's keyboard leaves in sight. */
	let seen = $state.raw<Rect>();
	$effect(() => {
		const { left, top, right, bottom, isTyping } = sight.now;
		const from = root?.getBoundingClientRect();
		if (!from || !isTyping) {
			seen = undefined;
			return;
		}
		const x = Math.max(bounds.x, left - from.left);
		const y = Math.max(bounds.y, top - from.top);
		const width = Math.min(bounds.x + bounds.width, right - from.left) - x;
		const height = Math.min(bounds.y + bounds.height, bottom - from.top) - y;
		seen = { x, y, width, height };
	});
	const within = $derived(seen ?? bounds);

	/** Whether a key was pressed last, not a mouse or a finger. */
	let keyed = false;
	/** Gives it the keyboard, with a ring only when that's in use: Safari shows one after a field anyway. */
	const focusOn = (element: HTMLElement | null | undefined) =>
		element?.focus({ preventScroll: true, focusVisible: keyed });

	/** What opens and closes the list, above the prototype. */
	const listButton = '[aria-controls="comments"]';
	/** What turns commenting on and off, there too. */
	const toolButton = '[data-commenting]';
	const aboveIt = (what: string) => root?.closest('section')?.querySelector<HTMLElement>(what);

	/**
	 * Moves the keyboard off what's about to close, rather than to nowhere: to the list, the
	 * prototype, the comment's number, or with commenting off what's above the prototype.
	 */
	function stepBack() {
		if (!root?.contains(document.activeElement)) return;
		const to =
			(listed && root.querySelector<HTMLElement>('#comments')) ||
			glass ||
			ground?.querySelector<HTMLElement>(':scope > [aria-expanded="true"]') ||
			aboveIt(listButton) ||
			aboveIt(toolButton);
		focusOn(to);
	}

	/** `isKept`: what's being written is for later, not taken back or sent. */
	function close(isKept = false) {
		stepBack();
		if (writesId && writes) comments.leave(writesId, isKept);
		// Its key is for one comment.
		if (isFresh) drawing = false;
		open = undefined;
		near = undefined;
		traced = [];
		words = '';
		trouble = '';
		note = '';
	}

	function closeList() {
		listed = false;
		stepBack();
	}

	const notKept = 'Not saved. Check that artifacts is open, then try again.';
	const closed = $derived(`${comments.sign.says}. ${comments.sign.kept}`);

	/** What was sent on its way to be kept. Whoever would close it meanwhile waits for it too. */
	let keeping = $state.raw<Promise<void>>();
	function keep(): Promise<void> {
		keeping ??= send().finally(() => {
			keeping = undefined;
		});
		return keeping;
	}

	async function send() {
		// What it's on is still looked for, or a line just drawn on it.
		if (finishing) await finishing;
		if (!isSaid || !subject || comments.closed) return;
		const said = words.trim();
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
		} else if (was?.kind === 'edit' && said !== was.was) {
			done = await comments.edit(id, said, was.was);
		} else if (was?.kind === 'reply') {
			done = await comments.reply(id, { id: was.id, words: said });
		}
		// Cancelled meanwhile, or something else is open by now.
		if (open !== was) return;
		if (!done) {
			trouble = notKept;
			return;
		}
		const at = near;
		close();
		const now = comments.find(id);
		if (was?.kind === 'reply' || !now || lastOf(now).words === said || replaced) return;
		// Where it was: what it's on can be out of sight by now, or gone.
		near = at;
		edit(now);
		note = 'It was changed in another window too. Both are here: keep what you want.';
	}

	/** Whether another prototype or version took its place, whose list isn't this one's to open or close. */
	let replaced = false;

	/**
	 * Closes what's open. What was written or drawn stays half written, for later: only who makes it
	 * sends it. Whether it's closed: what was sent and couldn't be kept isn't, to try again.
	 */
	async function settle(): Promise<boolean> {
		// It has no place to be kept at while what it's on is still looked for, nor has a line just drawn on it.
		const isPlaced = () => open?.kind !== 'begun' || !(open.drawn || words.trim());
		if (!isPlaced() || drafted) await finishing;
		if (keeping) await keeping;
		else if (isPlaced()) close(Boolean(words.trim() || (isFresh && isSaid)));
		return !open && !replaced;
	}

	/** Closes what's open and the list. Both stay when what was sent wasn't kept. */
	export async function leave() {
		if ((await settle()) && listed) closeList();
	}

	/**
	 * Whether a press there leaves what's open as it is: on the prototype, where `down` says what it does, and
	 * on what takes a line back, zooms out or opens the history.
	 */
	const keepsOpen = (pressed: Element) => pressed.closest('.keeps-open') !== null;

	/** The kit is closing what's open beside its part. Whether that's over with. */
	async function closing(reason: PopoverCloseReason) {
		// In a field elsewhere Escape can be for that, so nothing is dropped.
		const isElsewhere = document.activeElement?.matches('input, textarea, [contenteditable]');
		if (reason === 'escape' && !isElsewhere) close();
		else await leave();
		return !open;
	}

	/** Opens or closes the list, once what's open is closed. */
	export async function toggleList() {
		const to = !listed;
		quietly = false;
		if (await settle()) listed = to;
	}

	// A comment can be half written as another prototype or version takes its place, and stays so.
	onDestroy(() => {
		if (writes && writesId) comments.leave(writesId, true);
		comments.doing(false);
		comments.open = undefined;
		replaced = true;
	});

	let popover = $state<HTMLElement>();
	// A note takes the keyboard, wherever it's opened from. A field and Undo take it themselves.
	$effect(() => {
		if (open?.kind === 'read') focusOn(popover);
	});
	// For a chat, whose line of it shows which that is.
	$effect(() => {
		comments.open = open?.kind === 'off' ? undefined : commented?.id;
	});
	// What a line says of where its comment is goes by the page that shows.
	$effect(() => {
		comments.shows = { ...on, places };
	});

	async function read(comment: Comment) {
		if (!(await settle())) return;
		listed = false;
		open = { kind: 'read', comment };
	}

	/** Changes what was said last on it, going on with a change that was begun, here or in another window. */
	function edit(comment: Comment) {
		const { words: said } = lastOf(comment);
		const { words: kept = said, was = said } = comments.halfEdit(comment) ?? {};
		words = kept;
		trouble = '';
		note = '';
		open = { kind: 'edit', comment, was };
	}

	/** Says one more thing on it, going on with a reply that was begun. */
	function reply(comment: Comment) {
		const { id = newId(), words: kept = '' } = comments.halfReply(comment) ?? {};
		words = kept;
		trouble = '';
		note = '';
		open = { kind: 'reply', comment, id };
	}

	/** Where something was when it was made, for what's gone from the page, or out of sight there. */
	const wasAt = ({ x, y, ...size }: Rect) =>
		scaled({ ...size, x: Math.min(x, screen.width), y: Math.min(y, screen.height) }, scale);

	/** Opens a comment on the page that shows, scrolled to, or where it was. Whether it's open. */
	async function openOn(comment: Comment): Promise<boolean> {
		const over = await link?.show(comment.on);
		if (!(await settle())) return false;
		listed = false;
		near = over ? placeShape(comment.shape, scaled(over, scale)).rect : wasAt(comment.place);
		open = { kind: 'read', comment };
		return true;
	}

	/** Opens what was left half written, on what it's about. */
	async function goOn({ id, words: written, about, to }: One) {
		if (!about) {
			const comment = comments.find(to ?? id);
			if (!comment || !(await openOn(comment))) return;
			return to ? reply(comment) : edit(comment);
		}
		if (!(await settle())) return;
		const page = link;
		const over = (await page?.show(about.on)) ?? undefined;
		if (open || replaced) return;
		listed = false;
		near = over ? placeShape(about.shape, scaled(over, scale)).rect : wasAt(about.place);
		// The page is as it was then only on the same step and size.
		const isSame =
			about.step === step &&
			about.size.width === screen.width &&
			about.size.height === screen.height;
		words = written;
		const taken = isSame ? page?.take() : undefined;
		open = { kind: 'new', draft: { id, about, drawn: isDrawing(about.shape), over, page: taken } };
	}

	/** Being taken off here. Its note stays until Undo takes its place, whichever says first that it is gone. */
	let removing = $state<string>();
	async function takeOff(comment: Comment, how: Leaves) {
		const was = open;
		removing = comment.id;
		// Said once more, it's read out again.
		trouble = '';
		const isOff = await comments.takeOff(comment, how);
		removing = undefined;
		// Its note is closed by now, so Undo has no place: the shortcut still works.
		if (open !== was) return;
		trouble = isOff ? '' : `Not ${how}. Check that artifacts is open, then try again.`;
		if (isOff) open = { kind: 'off', comment, how };
	}

	/** The Undo that shows, for the shortcut. */
	let offered = $state<ReturnType<typeof Undo>>();
	/** Rejected when it isn't back: the kit's Undo can be pressed again then. */
	async function restore(id?: string) {
		trouble = '';
		const back = comments.find(await comments.restore(id));
		if (!back) {
			if (open) trouble = 'Not brought back. Check that artifacts is open, then try again.';
			throw new Error('Not brought back.');
		}
		// The list has it again, but for one that's of another version, or of a step that isn't the one it lists.
		if (listed && [...lines.here, ...lines.past].some((line) => line.comment?.id === back.id))
			return;
		// Its note's own Undo has it where it was. By the shortcut, it can be one that isn't on this step.
		if (id || comments.stands(back, on)) openOn(back);
		else onopen(asLine(back, lastOf(back), comments.working), 'read');
	}

	// One picked in a list or a chat. Its step can take a moment to be the one that shows.
	$effect(() => {
		if (!link || !pointed) return;
		const { line, how } = pointed;
		if (line.about.version !== version || pointed.older !== older) return;
		pointed = undefined;
		untrack(() => point(line, how));
	});
	async function point({ draft, comment }: Line, how: How) {
		if (draft) return goOn(draft);
		const now = comments.find(comment?.id);
		if (!now || !(await openOn(now))) return;
		if (how === 'edit') edit(now);
		else if (how === 'reply') reply(now);
	}

	/** The version whose page it's laid over. */
	export const of = () => version;
	/** Whether someone's in the middle of something on it. */
	export const isBusy = () => Boolean(open || press);
	/** Whether a comment is being written on it. */
	export const isWriting = () => Boolean(writes);
	/** Whether something is being drawn on it. */
	export const isTracing = () => isDrawn;

	/** Whether a line or a box is being drawn, and not only a finger down, as at the start of a scroll. */
	const isDrawn = $derived(Boolean(press && (lineOf(press) || dragged)));
	/** Whether what's open is still to go, and only being read. */
	const isStill = $derived(here.some((one) => one.id === commented?.id && isWaiting(one)));
	/**
	 * Whether someone's in the middle of something that changes a comment. It's the one place that says so:
	 * while it is, no comment goes to the agent by itself, and the page that shows doesn't change under it.
	 * Reading one that still waits is that too: they may be about to change it. Scrolling isn't.
	 */
	const doing = $derived(
		isDrawn || Boolean(removing || (open && (open.kind !== 'read' || isStill))),
	);
	/** Whether a finger or the mouse is down on it, or just was and the page has still to say on what. */
	const isPressed = $derived(Boolean(press || traced.length || fingers.size));
	/** Left alone for a minute, it holds back neither. */
	let isLeft = $state(false);
	/** Whether the page that shows stays for now. A scroll keeps that as well, though not the comments. */
	export const isHeld = () => (doing || isPressed) && !isLeft;
	$effect(() => {
		// Each of these is going on with it.
		void [open, words, press, fingers.size];
		comments.doing(doing);
		isLeft = false;
		const alone = setTimeout(() => {
			isLeft = true;
		}, leftAfter);
		return () => clearTimeout(alone);
	});

	/** Whether the list opened by itself, so the keyboard stays where it is. */
	let quietly = $state(false);
	/** Whether a finger or the mouse is down on it, for who waits until that's over. */
	export const isDown = () => isPressed;
	/** Opens the list by itself, as once an agent has answered, but not over what someone's doing. */
	export function showList() {
		if (open || isPressed || listed) return;
		quietly = true;
		listed = true;
	}

	/**
	 * What the page finds there. Only just in sight, it can find nothing for a moment, whatever is
	 * there, so it's asked again.
	 */
	async function find(what: Parameters<Link['pick']>[0]) {
		const until = performance.now() + 500;
		for (;;) {
			const picked = await link?.pick(what);
			if (picked || performance.now() > until) return picked;
			await new Promise((done) => setTimeout(done, 80));
		}
	}

	let begun = 0;
	/** The second half of a double click, whose first has just opened it. */
	const isTwice = () => isFresh && !words && performance.now() - begun < 400;
	/** How many were begun: the last one counts. */
	let turns = 0;
	/**
	 * Starts a comment on what was pointed at, boxed or drawn on. With `its`, it's the one that's open
	 * that was drawn on: `stays` is what it's on, unless that's whatever is there now.
	 */
	async function begin(
		what: Parameters<Link['pick']>[0],
		shapeOf: (over: Rect) => Shape | undefined = () => undefined,
		its: { id?: string; drawn: boolean; stays?: Pick<Picked, 'on' | 'over'> } = { drawn: false },
	) {
		turns += 1;
		const turn = turns;
		begun = performance.now();
		const wasOn = commenting;
		// What a drag by the same finger, pencil or mouse would do.
		const how = trace?.line ? 'Draw' : 'Drag a box';
		// As it's pressed, but where nothing is known to be: a phone gives a field its keyboard only then.
		if (!open && !('spot' in what && isBare)) {
			const spot = 'spot' in what ? { ...what.spot, width: 0, height: 0 } : undefined;
			const over = 'box' in what ? what.box : (hover?.rect ?? spot);
			near = over && scaled(over, scale);
			open = { kind: 'begun', drawn: its.drawn };
			flushSync();
		}
		const was = open;
		const found = await find(what);
		// Closed, sent or taken back meanwhile, or another one was begun.
		if (replaced || turn !== turns || open !== was) return;
		if (!was && (listed || commenting !== wasOn)) return;
		const page = link;
		if (!page || !found) {
			if (was?.kind === 'begun') close();
			if (!open) say(`There’s nothing to comment on there. ${how} around what you mean.`);
			return;
		}
		hover = undefined;
		const { on, over } = its.stays ?? found;
		const { scroll } = found;
		const shape = shapeOf(over);
		near = placeShape(shape, scaled(over, scale)).rect;
		const { rect } = placeShape(shape, over);
		const about: About = {
			version,
			step,
			// Made on an older one that was opened, it's for that one.
			...(older && newest && { newest }),
			size: { name: size, width: screen.width, height: screen.height },
			on,
			...(shape && { shape }),
			place: { ...rect, x: rect.x + scroll.x, y: rect.y + scroll.y },
		};
		const { id = newId(), drawn } = its;
		// Where the page last said it is, is where it was with a line less.
		const { [id]: _, ...others } = places;
		places = others;
		open = { kind: 'new', draft: { id, about, drawn, over, page: page.take() } };
	}

	const pointInPage = ([x, y]: Point): Point => [x / scale, y / scale];

	/** Where what the new comment is on is now, or was when that was last seen. */
	const under = $derived.by(() => {
		const place = drafted && places[drafted.id];
		return typeof place === 'object' ? place : drafted?.over;
	});
	const lineCount = $derived(countLines(subject?.shape));

	/** Gives the comment that's open the lines `change` makes of those it has. */
	async function redraw(change: (lines: Point[][]) => Point[][]) {
		if (!drafted || keeping) return;
		const { id, about, drawn } = drafted;
		const lines = change(under ? linesAt(about.shape, under) : []);
		if (lines.length > most.lines) {
			say(`One comment takes ${most.lines} lines. Add it, then go on in another.`);
			return;
		}
		const box = lines.length ? around(lines.flat()) : under;
		if (!box) return;
		// A drawing is on what's under its lines, as is one whose part is gone from the page.
		if (!under || (drawn && lines.length)) {
			return begin({ box }, (over) => linesOn(lines, over), { id, drawn: true });
		}
		const stays = { on: about.on, over: under };
		const shapeOf = (over: Rect) => (drawn ? undefined : drawOn(about.shape, lines, over));
		return begin({ box }, shapeOf, { id, drawn, stays });
	}

	/** The last line, or the last press, until it's part of a comment. */
	let finishing: Promise<unknown> | undefined;
	function follow(done: Promise<unknown>) {
		const mine = done.finally(() => {
			if (finishing === mine) finishing = undefined;
		});
		finishing = mine;
	}

	const undoLine = () =>
		follow(Promise.resolve(finishing).then(() => redraw((lines) => lines.slice(0, -1))));
	const canUndo = $derived(isFresh && lineCount > 0 && Boolean(under));

	/** `before` is the one before it, while that isn't done. */
	async function finish(done: Press, before?: Promise<unknown>) {
		const line = lineOf(done);
		// Pressed beside the comment that's open, that's done.
		if (done.joins && !line) return isTwice() ? undefined : settle();
		if (line) {
			// No more points than a comment takes.
			const each = Math.ceil(line.length / most.points);
			const drawn = line.filter((_, at) => at % each === 0).map(pointInPage);
			if (!done.joins) {
				return begin({ box: around(drawn) }, (over) => linesOn([drawn], over), { drawn: true });
			}
			// What the comment is on can still be looked for.
			await before;
			return redraw((others) => [...others, drawn]);
		}
		if (done.line || !dragged) {
			return begin({ spot: { x: done.from.x / scale, y: done.from.y / scale } });
		}
		const box = scaled(dragged, 1 / scale);
		return begin({ box }, (over) => boxOn(box, over));
	}

	const spotOf = (event: MouseEvent): Spot => {
		const { left = 0, top = 0 } = ground?.getBoundingClientRect() ?? {};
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
			if (!covers || draws || !pointer) continue;
			hover = found;
			isBare = !found;
		}
		looking = false;
	}
	function unmark() {
		hover = undefined;
		isBare = false;
	}
	function forget() {
		pointer = undefined;
		unmark();
	}
	$effect(() => {
		if (!covers) untrack(forget);
		// A mouse that draws points at no part: its lines say what they're on.
		else if (draws) untrack(() => pointer && unmark());
		// It points again, from where it was left.
		else untrack(() => pointer && !press && look());
	});

	// While another page is on its way in place of this one, nothing on it is pressed, reached or read. The
	// keyboard comes back to the prototype once that one's there.
	let hadFocus = false;
	$effect.pre(() => {
		if (link) return;
		untrack(() => {
			hadFocus = Boolean(glass) && document.activeElement === glass;
			press = undefined;
			fingers.clear();
			forget();
		});
	});
	$effect(() => {
		if (!link || !hadFocus) return;
		hadFocus = false;
		if (document.activeElement === document.body) untrack(() => focusOn(glass));
	});

	/** Whether there's gray all around what's in sight, for a ring to stand out on. */
	const hasRoom = $derived(view.width + 8 < bounds.width && view.height + 8 < bounds.height);

	// What's kept in the pixels it's shown at goes along as it's zoomed, moved or laid out at another size.
	let was = untrack(() => ({ scale, x: bounds.x, y: bounds.y }));
	$effect.pre(() => {
		const now = { scale, x: bounds.x, y: bounds.y };
		untrack(() => {
			const by = was.scale ? now.scale / was.scale : 1;
			const went = { x: now.x - was.x, y: now.y - was.y };
			was = now;
			if (by === 1 && !went.x && !went.y) return;
			// The mouse stayed where it was, over whatever is there now.
			if (pointer) {
				pointer = { x: pointer.x + went.x, y: pointer.y + went.y };
				look();
			}
			if (by === 1) return;
			const spot = ({ x, y }: Spot) => ({ x: x * by, y: y * by });
			const again = (one: Press): Press => ({
				...one,
				from: spot(one.from),
				to: spot(one.to),
				...(one.line && { line: one.line.map(([x, y]): Point => [x * by, y * by]) }),
			});
			if (near) near = scaled(near, by);
			if (press) press = again(press);
			// The same ones, as each is taken out once there's a comment on it.
			traced = traced.map((one) => Object.assign(one, again(one)));
		});
	});

	function down(event: PointerEvent) {
		// A right-click closes it, as it does what the kit opens, but a menu over it first, alone.
		if (event.button === 2 && !closeMenus() && (open || listed)) leave();
		if (event.button !== 0) return;
		const from = spotOf(event);
		const touch = event.pointerType === 'touch';
		// A hand that rests on the screen as a pencil draws is no finger.
		if (touch && press && !press.touch) return;
		if (touch) fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
		if (touch && fingers.size > 1) {
			press = undefined;
			forget();
			return;
		}
		// Only what's on top is put away: a menu, then a comment or the list. Nothing begins with that press.
		if (closeMenus()) return;
		// What made the press says what a drag of it does, on any screen: a finger or a pencil draws.
		const isPointed = touch || event.pointerType === 'pen';
		const byLine = isPointed || drawing || drawsWith(event);
		const joins = isFresh && byLine && !keeping;
		if (listed || (open && !joins)) {
			if (!isTwice()) leave();
			return;
		}
		if (!joins) focusOn(glass);
		glass?.setPointerCapture(event.pointerId);
		const line: Point[] | undefined = byLine ? [[from.x, from.y]] : undefined;
		press = { id: event.pointerId, touch, from, to: from, joins, ...(line && { line }) };
		// It comes from nowhere, so what's under it is asked as it lands.
		if (isPointed) {
			forget();
			pointer = from;
			look();
		}
	}

	function move(event: PointerEvent) {
		const to = spotOf(event);
		const was = fingers.get(event.pointerId);
		if (was) fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
		if (was && fingers.size > 1) {
			// Zoomed in on, it's the window that two fingers move, and the browser does that.
			if (sight.now.isZoomed) return;
			// Each finger's half of the way they went together.
			const dx = (was.x - event.clientX) / fingers.size;
			const dy = (was.y - event.clientY) / fingers.size;
			// Zoomed in on, they move that, and at its edge the page.
			pan({ ...to, dx, dy });
		} else if (press?.id === event.pointerId) {
			const line = press.line && [...press.line];
			const between = line ? (event.getCoalescedEvents?.() ?? []) : [];
			for (const one of [...between, event]) {
				const { x, y } = spotOf(one);
				const [lastX, lastY] = line?.at(-1) ?? [x, y];
				if (Math.hypot(x - lastX, y - lastY) > 1.5) line?.push([x, y]);
			}
			press = { ...press, to, ...(line && { line }) };
		} else if (!was && !press) {
			pointer = to;
			if (draws) unmark();
			else look();
		}
	}

	function up(event: PointerEvent) {
		fingers.delete(event.pointerId);
		if (press?.id !== event.pointerId) return;
		const done = press;
		if (event.pointerType !== 'mouse') pointer = undefined;
		traced = [...traced, done];
		press = undefined;
		follow(
			finish(done, finishing).finally(() => {
				traced = traced.filter((one) => one !== done);
				// Lifted, a finger points at nothing.
				if (!pointer) forget();
			}),
		);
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
		// The stage took it, to zoom or to move what's zoomed in on. In a narrow window a pinch is the browser's.
		if (event.defaultPrevented || event.ctrlKey) return;
		event.preventDefault();
		const line = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
		scroll(spotOf(event), event.deltaX * line, event.deltaY * line);
	}

	/** What the keyboard is on, said to who can't see it. */
	let stepped = $state('');
	async function stepOn(event: KeyboardEvent) {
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

	/** Leaves the prototype to work by itself. What had the keyboard here goes, so its button has it. */
	function stopCommenting() {
		if (root?.contains(document.activeElement)) focusOn(aboveIt(toolButton));
		commenting = false;
	}

	/** Whether the view had a use for the key. */
	function shortcut(key: string, undo: boolean) {
		const letter = key.toLowerCase();
		if (undo) {
			if (canUndo) undoLine();
			else if (offered) offered.press();
			else if (comments.canRestore()) restore().catch(() => {});
			else return false;
		} else if (key === 'Escape') {
			if (press) press = undefined;
			else if (open) close();
			else if (listed) {
				listed = false;
				document.querySelector<HTMLElement>(listButton)?.focus();
			} else if (drawing) drawing = false;
			else if (commenting && !drafting) stopCommenting();
			else return false;
		} else if (drafting) return false;
		else if (letter === 'c') {
			if (commenting) stopCommenting();
			else commenting = true;
		} else if (letter === 'd') {
			if (!isFresh) leave();
			drawing = !drawing;
		} else return false;
		return true;
	}

	/** What the page says unasked. */
	export function heard({ key, pressed, held: isHeldThere, scrolls }: Told) {
		if (isHeldThere !== undefined) held = isHeldThere;
		if (scrolls) {
			// Where its parts are now was told ahead of this. A page that's just been laid out at another size
			// is scrolled by the browser, to keep what's read in place: nobody scrolled it away.
			if (isOut && performance.now() - laidOut > 300) isScrolled = true;
			if (pointer) look();
		}
		if (pressed) keyed = false;
		if (pressed && (open || listed)) leave();
		if (key) shortcut(key, key === 'z');
	}

	let wasOn = untrack(() => commenting);
	$effect(() => {
		if (commenting === wasOn) return;
		wasOn = commenting;
		untrack(() => {
			settle();
			forget();
			// What's pressed as that changes is over, though it may never be heard to end.
			fingers.clear();
			press = undefined;
			drawing = false;
			stepped = '';
			// The arrow keys then move between parts, but for who's on the button with the keyboard.
			if (!document.activeElement?.matches(':focus-visible')) focusOn(glass);
		});
	});
	$effect(() => {
		// With none left to list, and none to bring back or about to be.
		if (listed && !lines.here.length && !lines.past.length) untrack(closeList);
	});
	// Another step was opened over what's open: that's put away, unless it's on this one too, and what was
	// written is kept. The next step that comes by itself leaves it be.
	let wasOlder = untrack(() => older);
	$effect(() => {
		if (older === wasOlder) return;
		wasOlder = older;
		untrack(() => {
			const one = comments.find(commented?.id) ?? subject;
			if (one && !comments.stands(one, on)) settle();
		});
	});
	// One deleted in another window meanwhile.
	$effect(() => {
		if (open?.kind !== 'read' || comments.find(open.comment.id)) return;
		if (open.comment.id !== removing) close();
	});
</script>

<svelte:window
	onkeydowncapture={(event) => {
		keyed = true;
		held = drawsWith(event);
		// A line that's still being drawn is taken back alone: the kit, or the field with its words, would
		// close what it's for too. While letters are composed it's for those.
		if (event.key !== 'Escape' || !press || isComposingKey(event)) return;
		press = undefined;
		event.preventDefault();
		event.stopImmediatePropagation();
	}}
	onkeyupcapture={(event) => {
		held = drawsWith(event);
	}}
	onpointermovecapture={(event) => {
		held = drawsWith(event);
	}}
	onpointerdowncapture={() => {
		keyed = false;
	}}
	onblur={() => {
		// It can be let go where nobody hears it.
		held = false;
	}}
	onkeydown={(event) => {
		const { target, metaKey, ctrlKey, altKey, shiftKey } = event;
		if (event.defaultPrevented || event.repeat || altKey || shiftKey) return;
		if (!(target instanceof Element)) return;
		// What's open over the rest has keys of its own, as a menu does, and Escape is the kit's in each.
		const over = target.closest('[data-tg-popover-surface]');
		if (over && (over !== popover || event.key === 'Escape')) return;
		if (target.closest('input, textarea, select, [contenteditable]')) return;
		const undo = event.key === 'z' && (metaKey || ctrlKey);
		if ((metaKey || ctrlKey) && !undo) return;
		if (shortcut(event.key, undo)) event.preventDefault();
	}}
	onpointerdown={({ target }) => {
		// The kit closes its own. The list isn't one, nor is a phone's sheet.
		if (!listed && !(open && narrow.current)) return;
		if (!(target instanceof Element) || root?.contains(target)) return;
		// The list's own button does it when it's clicked.
		if (!target.closest(listButton) && !keepsOpen(target)) leave();
	}}
/>

{#snippet writing(before?: Snippet)}
	<Write
		bind:words
		{trouble}
		{note}
		off={comments.closed ? closed : undefined}
		what={open?.kind === 'reply' ? 'reply' : open?.kind === 'edit' ? 'change' : 'comment'}
		lines={open?.kind === 'reply' || commented?.replies ? 0 : lineCount}
		waits={open?.kind === 'begun' ? open.drawn : drafted?.drawn}
		onsave={keep}
		oncancel={() => {
			const was = commented;
			const at = near;
			close();
			if (!was) return;
			near = at;
			open = { kind: 'read', comment: was };
		}}
		onundo={canUndo ? undoLine : undefined}
		{before}
	/>
{/snippet}

{#snippet about(comment: Comment)}
	{const what = $derived(whereOf(comment, places[comment.id], step))}
	<div class="flex min-w-0 flex-1 items-center gap-2">
		<strong class="text-sm font-semibold">You</strong>
		<TitleTooltip text={what} showWhenTruncated>
			{#snippet children(tooltip)}
				<small class="min-w-0 flex-1 truncate text-xs leading-5" {@attach tooltip}>{what}</small>
			{/snippet}
		</TitleTooltip>
	</div>
{/snippet}

{#snippet troubled(above = 'mb-0.5')}
	{#if trouble}
		<p
			role="alert"
			class={['trouble text-xs text-red-900', above, { stays }]}
			bind:offsetHeight={troubles}
		>
			{trouble}
		</p>
	{/if}
{/snippet}

{#snippet listing()}
	<CommentList
		{comments}
		{...lines}
		bounds={narrow.current ? undefined : { ...bounds, y: within.y, height: within.height }}
		focuses={!quietly}
		{onopen}
	/>
{/snippet}

<!-- How it stands, under what was said, and what can be done about that. -->
{#snippet foot(comment: Comment, does: Does[])}
	{const going = $derived(comments.goingOf(comment.id))}
	{const isBegun = $derived(Boolean(comments.halfEdit(comment)))}
	{#if isBegun}
		<Button
			label="Go on with your unsent change"
			class="mb-0.5 -ml-1.5 w-auto px-1.5 text-blue-900"
			onclick={() => edit(comment)}
		/>
	{/if}
	{#if comment.resolved}
		<p class="mt-0.5 text-xs text-gray-900">Resolved. A reply opens it again.</p>
	{/if}
	<div class="mt-1.5 mb-0.5 flex flex-wrap items-center justify-end gap-2">
		{#if does.includes('reply')}
			<!-- Where the field comes. -->
			<Button
				theme="outline"
				label={comments.halfReply(comment)?.words || 'Reply'}
				align="left"
				class="w-auto min-w-0 flex-1 px-2.5 font-normal text-gray-900"
				onclick={() => {
					// Before the press is over, as a phone gives a field its keyboard only then.
					reply(comment);
					flushSync();
				}}
			/>
		{:else}
			<p class="min-w-32 flex-1 text-xs text-gray-900">
				{!isWaiting(comment) ? 'Sent' : isBegun ? '' : wholeOf(going)}
			</p>
			{#if isStuck(going)}
				<Button
					label="Try again"
					theme="outline"
					off={comments.off}
					class="w-auto"
					onclick={comments.tryAgain}
				/>
			{/if}
		{/if}
		{#if does.includes('resolve')}
			<Button
				theme="outline"
				icon={Check}
				label="Resolve"
				off={comments.off}
				class="w-auto"
				onclick={() => takeOff(comment, 'resolved')}
			/>
		{/if}
	</div>
{/snippet}

<!-- What was said on it. In its box the top row stays over what scrolls. -->
{#snippet told(comment: Comment, does?: Does[])}
	<div class={['told', { stays }]}>
		<header class="flex min-h-8 items-center">
			{@render about(comment)}
			{#if does}
				<CommentMenu
					does={does.filter((one) => one === 'edit' || one === 'delete')}
					off={comments.off}
					onpick={(what) => (what === 'edit' ? edit(comment) : takeOff(comment, 'deleted'))}
				/>
			{/if}
		</header>
		{#key comment.id}
			<Talk
				{comment}
				short={!does}
				onedit={does?.includes('edit') ? () => edit(comment) : undefined}
			/>
		{/key}
	</div>
{/snippet}

{#snippet opened()}
	{#if open?.kind === 'read'}
		{const { comment } = $derived(open)}
		{const now = $derived(comments.find(comment.id) ?? comment)}
		{const does = $derived(doesOf(now, comments.working))}
		{@render told(now, does)}
		<div class={['acts', { stays }]} style:--under="{trouble ? troubles : 0}px">
			{@render foot(now, does)}
		</div>
		{@render troubled()}
	{:else if open?.kind === 'reply'}
		{const { comment } = $derived(open)}
		{#snippet before()}
			<!-- What's written has less room around it, which this makes up for, so nothing moves as a reply begins. -->
			<div class="pt-0.75 pr-3 pointer-coarse:pt-1.25">
				{@render told(comments.find(comment.id) ?? comment)}
			</div>
			<div class="pt-1.5"><div class="border-t border-gray-alpha-300 pt-0.5"></div></div>
		{/snippet}
		{@render writing(before)}
	{:else if open?.kind === 'off'}
		{const { how, comment } = $derived(open)}
		<Undo
			says="Comment {how}"
			focus={focusOn}
			onundo={() => restore(comment.id)}
			onleave={close}
			bind:this={offered}
		/>
		{@render troubled('mt-3.5')}
	{:else}
		{@render writing()}
	{/if}
{/snippet}

<div class="markup" bind:this={root}>
	<div
		class="ground"
		inert={!link}
		style:translate={shift ? `0 ${shift}px` : undefined}
		bind:this={ground}
	>
		{#if covers}
			<!-- The parts are the page's, in its own frame, so what moves between them is one control. What a
			     press on it does to what's open is said by `down`, and not by the kit. -->
			<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
			<div
				class={[
					'glass keeps-open outline-hidden focus-visible:ring-focus focus-visible:ring-primary',
					hasRoom
						? 'rounded-lg focus-visible:ring-offset-2 focus-visible:ring-offset-background-200'
						: 'focus-visible:ring-inset',
					{ pencil: press ? press.line : draws },
				]}
				style:left="{view.x}px"
				style:top="{view.y}px"
				style:width="{view.width}px"
				style:height="{view.height}px"
				style:touch-action={sight.now.isZoomed ? 'pinch-zoom' : 'none'}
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
				ontouchend={(event) => {
					// No click follows a tap then: it would land on what the tap has just opened under it.
					if (event.cancelable) event.preventDefault();
				}}
				onwheel={wheel}
				onkeydown={stepOn}
			></div>
		{/if}
		<p class="sr-only" aria-live="polite">{stepped}</p>
		<Marks {marks} {bounds} view={slid} />
		<Pins {pins} {bounds} {view} open={commented?.id} />
	</div>
	{#if narrow.current}
		{#if listed}
			<Sheet bind:top={sheetTop}>{@render listing()}</Sheet>
		{:else if open}
			<Sheet
				label={commented ? 'Comment' : 'New comment'}
				writing={writes}
				bind:element={popover}
				bind:top={sheetTop}
			>
				{@render opened()}
			</Sheet>
		{/if}
	{:else if listed}
		{@render listing()}
	{:else if open && nearby}
		<Popover
			label={commented ? 'Comment' : 'New comment'}
			of={subject?.id}
			near={nearby}
			{ground}
			bounds={within}
			still={root}
			keepOpenOn={keepsOpen}
			onclose={closing}
			writing={writes}
			isPlaced={open.kind !== 'begun'}
			bind:element={popover}
		>
			{@render opened()}
		</Popover>
	{/if}
</div>

<style>
	/* Two lines of what was said are always left under the top row, which gives way to them: it goes no
	   further down than what it's in, and that ends two lines early. */
	.told.stays {
		display: flow-root;
		margin-bottom: var(--two);
		--two: 2.5rem;
	}

	.told.stays :global(.talk) {
		margin-bottom: calc(-1 * var(--two));
	}

	.acts {
		display: flow-root;
	}

	.told.stays header,
	.acts.stays,
	.trouble.stays {
		position: sticky;
		z-index: 1;
		background: var(--color-background-100);
	}

	/* Over the others, as its menu is in it. */
	.told.stays header {
		z-index: 2;
		top: 0;
		margin-top: calc(-1 * var(--pad, 0px));
		padding-top: var(--pad, 0px);
	}

	/* In the lowest boxes it scrolls with the words, or they'd have no room. */
	.acts.stays {
		bottom: min(var(--under), calc((var(--tg-popover-room, 100rem) - 10rem) * 999));
	}

	.trouble.stays {
		bottom: 0;
	}

	/* With the room under them, as they stand at the end. */
	.acts.stays:last-child,
	.trouble.stays:last-child {
		margin-bottom: calc(-1 * var(--pad, 0px));
		padding-bottom: calc(var(--pad, 0px) + var(--more, 0px));
	}

	.trouble.stays:last-child {
		--more: 0.125rem;
	}

	@media (pointer: coarse) {
		.told.stays {
			--two: 3rem;
		}
	}

	/* What's pressed is the page under it, but on what takes the press itself. */
	.markup,
	.ground {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}

	/* As its page does, in Stage.svelte. */
	.ground {
		transition: translate var(--motion-duration-base) var(--motion-ease-out);
	}

	.glass {
		position: absolute;
		inset: 0;
		cursor: crosshair;
		pointer-events: auto;
		-webkit-user-select: none;
		user-select: none;
		-webkit-touch-callout: none;
	}

	/* A pencil, held by its point. */
	.pencil {
		cursor:
			url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24' fill='white' stroke='%23006bff' stroke-width='2' stroke-linejoin='round'%3E%3Cpath d='M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z'/%3E%3C/svg%3E")
			2 22,
			crosshair;
	}
</style>
