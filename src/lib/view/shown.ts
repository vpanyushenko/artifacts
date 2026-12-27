import { isOpen } from '../core/comment.ts';
import { listOf, stepName } from '../core/step.ts';
import type { Comment, Version } from '../core/types.ts';
import type { Item } from '../kit/Items.svelte';

type Open = {
	/** The one that's open, by its letter. */
	letter: string;
	/** The older step of it that shows, when it isn't the newest. */
	older?: number;
	/** Those with a step that's new here, by letter. */
	fresh: string[];
	/** The comments on all of them. */
	comments: Comment[];
};

const inWords = (count: number) => `${count} open comment${count === 1 ? '' : 's'}`;

/**
 * What there is to show of each version, in whatever picks one. Its step is the one that's open, or its
 * newest: none while that's its first.
 */
export const shownOf = (versions: Version[], { letter, older, fresh, comments }: Open) =>
	versions.map(({ letter: one, is, steps }) => {
		const open = one === letter ? older : undefined;
		const at = open ?? steps.at(-1)?.number ?? 1;
		const count = comments.filter((each) => each.version === one && isOpen(each)).length;
		const step = open || at > 1 ? stepName(at) : undefined;
		const isNew = fresh.includes(one);
		const said = count ? inWords(count) : undefined;
		const news = isNew && `${step} is new`;
		const name = [`Version ${one}`, news || step, is, said].filter(Boolean).join(', ');
		return {
			letter: one,
			is,
			step,
			isNew,
			comments: said,
			/** For a screen reader, where its letter alone shows. */
			name,
			/** For its tooltip there. */
			hint: is ? [`${one}: ${is}`, news].filter(Boolean).join(', ') : name,
		};
	});

export type Shown = ReturnType<typeof shownOf>[number];

/** Them side by side, by their letters, each with its step beside it unless that's said elsewhere. */
export const optionsOf = (all: Shown[], hasSteps = true) =>
	Object.fromEntries(
		all.map(({ letter, step, isNew, comments, name, hint }) => [
			letter,
			{
				name,
				hint,
				text: letter,
				tail: hasSteps ? step : undefined,
				fresh: isNew,
				dot: Boolean(comments),
			},
		]),
	);

/** Them in a menu, with the one that's open picked. `off` is why one can't be opened now: see `othersOff`. */
export const rowsOf = (all: Shown[], open: string, off: Record<string, string>): Item[] =>
	all.map(({ letter, is, step, isNew, comments }) => ({
		id: letter,
		label: letter,
		chip: step,
		fresh: isNew,
		detail: is,
		caption: [isNew && 'New', comments].filter(Boolean).join(' · ') || undefined,
		dot: Boolean(comments),
		checked: letter === open,
		off: off[letter],
	}));

/** Which of them have a step that's new here, in words. */
export function newsOf(all: Shown[]): string | undefined {
	const news = all.filter((one) => one.isNew).map((one) => one.letter);
	if (!news.length) return;
	return `${listOf(news)} ${news.length > 1 ? 'have new steps' : 'has a new step'}`;
}

/** Why each can't be opened now, by letter, but for the open one: that's there, whatever becomes of its page. */
export const othersOff = (off: Record<string, string>, open: string) =>
	Object.fromEntries(Object.entries(off).filter(([letter]) => letter !== open));
