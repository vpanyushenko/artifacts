/** The screens a prototype is shown at, in CSS pixels. The server reads them too. */
export const sizes = {
	phone: { name: 'Phone', width: 390, height: 844 },
	tablet: { name: 'Tablet', width: 820, height: 1180 },
	desktop: { name: 'Desktop', width: 1440, height: 900 },
};

export type Size = keyof typeof sizes;

export const isSize = (value: unknown): value is Size =>
	typeof value === 'string' && Object.hasOwn(sizes, value);
