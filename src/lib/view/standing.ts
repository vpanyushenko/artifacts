import type { Standing } from '../live.svelte.ts';
import { signing } from '../signing.svelte.ts';

type Sign = {
	says: string;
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

const none: Sign = { says: '', hint: '', next: '', once: '', kept: '' };

const onMac: Signs = {
	opening: none,
	live: { ...none, says: 'Live with the app' },
	closed: {
		says: 'The app is closed',
		hint: 'What you write is kept here. It goes on by itself once the app is open again.',
		next: 'Open artifacts, and this goes on by itself.',
		once: 'once the app is back',
		kept: 'Your words are kept until it is back.',
	},
	refused: {
		says: 'Open this again from the app',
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
		hint: 'What you write is kept here. Check that this is on the Mac’s Wi-Fi, and that artifacts is open there. It goes on by itself.',
		next: 'Check that this is on the Mac’s Wi-Fi, and that artifacts is open there. This goes on by itself.',
		once: 'once your Mac is back',
		kept: 'Your words are kept until it is back.',
	},
	refused: {
		says: 'Scan the code again',
		hint: 'This was turned off on the Mac. Press “Open on a phone” there, and scan the new code: what you wrote is kept.',
		next: 'This was turned off on the Mac. Press “Open on a phone” there, and scan the new code.',
		once: 'once you scan the code again',
		kept: 'Your words are kept.',
	},
};

/**
 * On one that has only a part of the code's link, as when that was copied without its end, or when what
 * its browser kept was cleared. It shows all there is, and can change none of it.
 */
const looksOnly: Sign = {
	says: 'Scan the code again to comment',
	hint: 'This shows the prototype, but can’t comment on it. Press “Open on a phone” on the Mac, and scan the code there: what you write is kept.',
	next: '',
	once: 'once you scan the code again',
	kept: 'Your words are kept.',
};

/** The app and the browser on its Mac find the server here, and nobody else does. */
const isOnMac = typeof location === 'undefined' || location.hostname === '127.0.0.1';

/** What to say of whether the app is heard, in the same words wherever it's said. */
export const signs = isOnMac ? onMac : onPhone;

/** The same, where it matters whether something can be changed too. */
export const signOf = (now: Standing): Sign =>
	now === 'live' && !signing.can ? looksOnly : signs[now];
