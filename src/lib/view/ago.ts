const units = [
	['day', 86_400_000],
	['hour', 3_600_000],
	['minute', 60_000],
] as const;

const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

/** "5 minutes ago", "yesterday", or the date once it's more than a week. */
export function ago(then: number, now: number): string {
	const past = now - then;
	if (past > 7 * units[0][1]) {
		return new Date(then).toLocaleDateString('en', { dateStyle: 'medium' });
	}
	for (const [unit, length] of units) {
		if (past >= length) return relative.format(-Math.floor(past / length), unit);
	}
	return 'just now';
}
