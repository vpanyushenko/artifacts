import { SvelteSet } from 'svelte/reactivity';

/** What closes each menu that's open. */
const open = new SvelteSet<() => void>();

/** Says that one is open, until what it gives is called: for an effect. */
export function opened(close: () => void) {
	open.add(close);
	return () => {
		open.delete(close);
	};
}

export const isMenuOpen = () => open.size > 0;

/** Closes them, as for a press that's for that alone. Whether there was one. */
export function closeMenus(): boolean {
	const all = [...open];
	for (const close of all) close();
	return all.length > 0;
}
