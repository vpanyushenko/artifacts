// What the check found, in the words an agent reads.
import { sizes } from '../view/sizes.ts';
import { type Checked, type Finding, few, type Picture } from './check.ts';
import type { Kind } from './page.ts';

/** Each kind of thing found, in the order they're put right. */
export const kinds: Record<Kind, string> = {
	error: 'A script failed',
	network: 'Asked for from outside the page, where nothing comes from',
	taken: "Taken out: a prototype can't hold a page within itself, or a shadow written in its HTML",
	wide: 'Wider than the screen',
	cut: 'Text cut off, with no way to see the rest',
	small: 'Too small to press with a finger: it takes 44 by 44 px',
	out: "Leads out of the prototype, where its frame can't go",
};

/** The most of one kind that are listed. The rest are likely more of the same. */
const most = 12;

/** Where it was found: `phone and tablet`, or nothing when it's everywhere. */
export function whereFor(finding: Finding) {
	if (finding.sizes.length === Object.keys(sizes).length) return '';
	return finding.sizes.map((size) => sizes[size].name.toLowerCase()).join(' and ');
}

function listOf(kind: string, findings: Finding[]) {
	const of = findings.filter((finding) => finding.kind === kind);
	const lines = of.slice(0, most).map((finding) => {
		const where = whereFor(finding);
		return `- ${finding.what}${where && ` [${where}]`}`;
	});
	if (of.length > most) lines.push(`- and ${of.length - most} more`);
	return lines;
}

function pictured(pictures: Picture[]) {
	const count = new Map<string, number>();
	return pictures.map(({ size }, at) => {
		const { name, width, height } = sizes[size];
		const number = (count.get(size) ?? 0) + 1;
		count.set(size, number);
		return `${at + 1}. ${name}, ${width} by ${height}, screen ${number}`;
	});
}

/** What an agent is told once its page has been looked over, with the pictures. */
export function report({ findings, pictures }: Checked): string {
	const found = Object.entries(kinds).flatMap(([kind, says]) => {
		const lines = listOf(kind, findings);
		return lines.length ? [`${says}:\n${lines.join('\n')}`] : [];
	});
	return [
		"This is from the app, not the person. It opened your page at each size, and the version isn't shown to them yet.",
		pictures.length &&
			`Your page as each size draws it, a screenful at a time and ${few} at most, in these pictures:\n${pictured(pictures).join('\n')}`,
		found.length
			? `Found broken, each with where it is in the page:\n\n${found.join('\n\n')}`
			: 'Nothing was found broken.',
		'Look at every picture as the person would: what overlaps, what is squeezed or lost, what is empty or unfinished, what does not fit the ask. Put right what was found and what you see, in index.html. Leave alone what is meant to be that way, and change nothing else. If nothing needs it, change nothing.',
		"Nothing you say now reaches the person. They've read what you said when you finished.",
	]
		.filter(Boolean)
		.join('\n\n');
}
