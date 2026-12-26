import type { Standing } from '../live.svelte.ts';

type Sign = {
	says: string;
	/** The same, where there's no room for that. */
	short: string;
	/** What there is to know besides, for the sign over a prototype. */
	hint?: string;
	/** What to do about it, where nothing can show. */
	next?: string;
};

/** What to say of whether the app is heard, in the same words wherever it's said. */
export const signs: Record<Standing, Sign> = {
	opening: { says: '', short: '' },
	live: { says: 'Live with the app', short: 'Live' },
	closed: {
		says: 'The app is closed',
		short: 'App closed',
		hint: 'What you write is kept here. It goes on by itself once the app is open again.',
		next: 'Open artifacts, and this goes on by itself.',
	},
	refused: {
		says: 'Open this again from the app',
		short: 'Old link',
		hint: 'This link has stopped working. Open the prototype again from the app: what you wrote is there.',
		next: 'This link has stopped working. What you wrote is there.',
	},
};
