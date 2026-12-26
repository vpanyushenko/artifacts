import { showToast } from 'tglow-ui';
import { narrow } from '../narrow.ts';

/**
 * Says something for a moment, in the kit's notices: at the window's foot, or on a phone, where the
 * tools are there, at its top. With something to do about it, for longer.
 */
export const say = (what: string, action?: { label: string; onclick: () => void }) =>
	showToast(what, {
		layout: narrow.current ? 'top' : 'bottom',
		durationMs: action ? 10_000 : 4000,
		action,
	});
