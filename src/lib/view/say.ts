import { showToast } from 'tglow-ui';
import { narrow } from '../narrow.ts';

/** Says something for a moment, in the kit's notices: at the window's foot, or on a phone, where the tools are there, at its top. */
export const say = (what: string) =>
	showToast(what, { layout: narrow.current ? 'top' : 'bottom', durationMs: 4000 });
