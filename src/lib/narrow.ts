import { MediaQuery } from 'svelte/reactivity';

/** Whether the window is a phone's, or as narrow: it has room for one row over the prototype, and shows it at a phone's size. */
export const narrow = new MediaQuery('(max-width: 639px)', false);

/** Whether the tools leave room for more at their end. Half a laptop's screen or a tablet doesn't. */
export const roomy = new MediaQuery('(min-width: 1000px)', true);
