import type { Standing } from '../live.svelte.ts';

type Sign = {
	says: string;
	/** The same, where there's no room for that. */
	short: string;
	/** What there is to know besides, for the sign over a prototype. */
	hint: string;
	/** What to do about it, where nothing can show. */
	next: string;
	/** When it's over, for what can't be done until then: `You can do this once the app is back`. */
	once: string;
	/** What becomes of the words in a field. */
	kept: string;
};
type Signs = Record<Standing, Sign>;

const none: Sign = { says: '', short: '', hint: '', next: '', once: '', kept: '' };

const onMac: Signs = {
	opening: none,
	live: { ...none, says: 'Live with the app', short: 'Live' },
	closed: {
		says: 'The app is closed',
		short: 'App closed',
		hint: 'What you write is kept here. It goes on by itself once the app is open again.',
		next: 'Open artifacts, and this goes on by itself.',
		once: 'once the app is back',
		kept: 'Your words are kept until it is back.',
	},
	refused: {
		says: 'Open this again from the app',
		short: 'Old link',
		hint: 'This link has stopped working. Open the prototype again from the app: what you wrote is there.',
		next: 'This link has stopped working. What you wrote is there.',
		once: 'once you open this again from the app',
		kept: 'Your words are kept.',
	},
};

/** On a phone or a tablet, which can lose the Mac in more ways, and finds it again by its code. */
const onPhone: Signs = {
	...onMac,
	closed: {
		says: 'Your Mac can’t be reached',
		short: 'Offline',
		hint: 'What you write is kept here. Check that this is on the Mac’s Wi-Fi, and that artifacts is open there. It goes on by itself.',
		next: 'Check that this is on the Mac’s Wi-Fi, and that artifacts is open there. This goes on by itself.',
		once: 'once your Mac is back',
		kept: 'Your words are kept until it is back.',
	},
	refused: {
		says: 'Scan the code again',
		short: 'Turned off',
		hint: 'This was turned off on the Mac. Press “Open on a phone” there, and scan the new code: what you wrote is kept.',
		next: 'This was turned off on the Mac. Press “Open on a phone” there, and scan the new code.',
		once: 'once you scan the code again',
		kept: 'Your words are kept.',
	},
};

/** The app and the browser on its Mac find the server here, and nobody else does. */
const isOnMac = typeof location === 'undefined' || location.hostname === '127.0.0.1';

/** What to say of whether the app is heard, in the same words wherever it's said. */
export const signs = isOnMac ? onMac : onPhone;
