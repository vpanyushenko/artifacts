/** `value`, or the nearest there is to it from `least` to `most`. */
export const within = (value: number, least: number, most: number) =>
	Math.max(least, Math.min(most, value));
