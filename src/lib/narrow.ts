import { MediaQuery } from 'svelte/reactivity';

/**
 * Whether the window is a phone's, held either way, or as narrow: the prototype has all of it, and its
 * tools are in one button over that. src/routes/open/[id]/+page.svelte has it too.
 */
export const narrow = new MediaQuery(
	'(max-width: 639px), ((max-height: 479px) and (pointer: coarse))',
	false,
);

/** Whether the tools leave room for more at their end. Half a laptop's screen or a tablet doesn't. */
export const roomy = new MediaQuery('(min-width: 1000px)', true);

/** Whether it's worked with a finger. */
export const touched = new MediaQuery('(pointer: coarse)', false);
