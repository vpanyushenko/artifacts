/** The screens a prototype is shown at, in CSS pixels. The server reads them too. */
export const sizes = {
	phone: { name: 'Phone', width: 390, height: 844 },
	tablet: { name: 'Tablet', width: 820, height: 1180 },
	desktop: { name: 'Desktop', width: 1440, height: 900 },
};

export type Size = keyof typeof sizes;

/** What a person sees it at: one of those screens, or `fill`, all of the space there is for it. */
export type ViewSize = 'fill' | Size;

export const isViewSize = (value: unknown): value is ViewSize =>
	value === 'fill' || (typeof value === 'string' && Object.hasOwn(sizes, value));
