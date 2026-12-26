import { showToast } from 'tglow-ui';

/** Says something for a moment, in the kit's notices at the window's foot. */
export const say = (what: string) => showToast(what, { layout: 'bottom', durationMs: 4000 });
