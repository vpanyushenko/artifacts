import type { Comment } from '../core/types.ts';
import type { Place } from '../frame/messages.ts';

/** What a comment is on, in a few words: `Drawing on Picture “Map”`. */
export function aboutOf({ on, shape }: Pick<Comment, 'on' | 'shape'>): string {
	const [first, ...more] = on;
	const name = first?.selector === 'body' ? 'the page' : (first?.name ?? '');
	const all = more.length ? `${name} and ${more.length} more` : name;
	if (!shape) return all;
	return `${'lines' in shape ? 'Drawing' : 'Box'} on ${all}`;
}

/** The same, or why the prototype can't show it, with `version` the one that shows. */
export function whereOf(
	comment: Pick<Comment, 'on' | 'shape' | 'version'>,
	place: Place | undefined,
	version: number,
): string {
	const about = aboutOf(comment);
	if (place === 'hidden') return `${about} · not showing now`;
	if (place !== 'gone') return about;
	const [first] = comment.on;
	return comment.version > version
		? `${first?.name} isn’t in version ${version} yet`
		: `${first?.name} is gone in version ${version}`;
}
