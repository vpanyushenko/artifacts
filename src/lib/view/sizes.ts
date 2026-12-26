import { Monitor, Smartphone, Tablet } from '@lucide/svelte';

/** The screens a prototype is shown at, in CSS pixels. */
export const sizes = {
	phone: { name: 'Phone', width: 390, height: 844, icon: Smartphone },
	tablet: { name: 'Tablet', width: 820, height: 1180, icon: Tablet },
	desktop: { name: 'Desktop', width: 1440, height: 900, icon: Monitor },
};

export type Size = keyof typeof sizes;

export const isSize = (value: unknown): value is Size =>
	typeof value === 'string' && Object.hasOwn(sizes, value);
