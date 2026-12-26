/** The screens a prototype is shown at, in CSS pixels, each with its icon's path in a box of 16. */
export const sizes = {
	phone: {
		name: 'Phone',
		width: 390,
		height: 844,
		icon: 'M6.4 2h3.2A1.4 1.4 0 0 1 11 3.4v9.2A1.4 1.4 0 0 1 9.6 14H6.4A1.4 1.4 0 0 1 5 12.6V3.4A1.4 1.4 0 0 1 6.4 2z',
	},
	tablet: {
		name: 'Tablet',
		width: 820,
		height: 1180,
		icon: 'M4.8 2h6.4a1.4 1.4 0 0 1 1.4 1.4v9.2a1.4 1.4 0 0 1-1.4 1.4H4.8a1.4 1.4 0 0 1-1.4-1.4V3.4A1.4 1.4 0 0 1 4.8 2z',
	},
	desktop: {
		name: 'Desktop',
		width: 1440,
		height: 900,
		icon: 'M3 3h10a1.2 1.2 0 0 1 1.2 1.2v5.6A1.2 1.2 0 0 1 13 11H3a1.2 1.2 0 0 1-1.2-1.2V4.2A1.2 1.2 0 0 1 3 3zM5.5 13.5h5',
	},
};

export type Size = keyof typeof sizes;

export const isSize = (value: unknown): value is Size =>
	typeof value === 'string' && Object.hasOwn(sizes, value);
