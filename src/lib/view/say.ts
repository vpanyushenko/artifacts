import { showToast } from 'tglow-ui';
import { narrow } from '../narrow.ts';

/**
 * Says something for a moment, in the kit's notices: at the window's foot, or on a phone, where the
 * tools are there, at its top. With an Undo it's there for longer, and shows how long.
 */
export const say = (what: string, onundo?: () => void) =>
	showToast(what, {
		layout: narrow.current ? 'top' : 'bottom',
		durationMs: onundo ? 6000 : 4000,
		action: onundo && { label: 'Undo', onclick: onundo, hasTimeLeft: true },
	});
