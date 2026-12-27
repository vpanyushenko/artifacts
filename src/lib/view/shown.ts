import { isOpen } from '../core/comment.ts';
import { stepName } from '../core/step.ts';
import type { Comment, Version } from '../core/types.ts';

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
