// What there is to know of a prototype's versions besides their pages, by letter. It's in the
// prototype's folder, as versions.json.
import { isLetter } from './letters.ts';

export type Note = {
	/** What it is, in its agent's few words. */
	is?: string;
	/** When it was removed, as an ISO date. Its pages and comments stay, to bring it back. */
	removed?: string;
};
export type Notes = Record<string, Note>;

export const notesFile = 'versions.json';

/** A few words, on one line. */
export function readIs(value: unknown): string | undefined {
	if (typeof value !== 'string') return;
	const is = value.replace(/\s+/g, ' ').trim();
	return is.length > 60 ? `${is.slice(0, 59)}…` : is || undefined;
}

export function parseNotes(text: string): Notes {
	const notes: Notes = {};
	for (const [letter, value] of Object.entries(Object(JSON.parse(text)))) {
		if (!isLetter(letter)) continue;
		const { is, removed } = Object(value);
		notes[letter] = { is: readIs(is), ...(typeof removed === 'string' && { removed }) };
	}
	return notes;
}
