import { isDrawn, markOf } from '../core/shape.ts';
import { stepName } from '../core/step.ts';
import type { Comment } from '../core/types.ts';
import type { Place } from '../frame/messages.ts';

/** What a comment is on, in a few words: `Drawing on Picture “Map”`. */
export function aboutOf({ on, shape }: Pick<Comment, 'on' | 'shape'>): string {
	const [first, ...more] = on;
	const name = first?.selector === 'body' ? 'the page' : (first?.name ?? '');
	const all = more.length ? `${name} and ${more.length} more` : name;
	if (!markOf(shape)) return all;
	return `${isDrawn(shape) ? 'Drawing' : 'Box'} on ${all}`;
}

/** What a comment says. A drawing can say it all, with no words beside it. */
export const wordsOf = ({ words }: Pick<Comment, 'words'>) => words || 'A drawing';

/** What a comment is on, or why the prototype can't show it, with `step` the one that shows. */
export function whereOf(
	comment: Pick<Comment, 'on' | 'shape' | 'step'>,
	place: Place | undefined,
	step: number,
): string {
	const about = aboutOf(comment);
	if (place === 'hidden') return `${about} · not showing now`;
	if (place !== 'gone') return about;
	const [first] = comment.on;
	return comment.step > step
		? `${first?.name} isn’t in ${stepName(step)} yet`
		: `${first?.name} is gone in ${stepName(step)}`;
}
