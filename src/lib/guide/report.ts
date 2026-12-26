// What the check found, in the words an agent reads, and the pictures it's shown of it.
import { type Size, sizes } from '../view/sizes.ts';
import type { Checked, Finding, Picture } from './check.ts';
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

/** The most pictures of one size it's shown. Each stays in its conversation, and is paid for again. */
const few = 4;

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

/** Whether the page looked just like this there before. */
const isIn = (before: Picture[], { size, screen, png }: Picture) =>
	before.some((one) => one.size === size && one.screen === screen && !Buffer.compare(one.png, png));

/**
 * The pictures worth their price: at first the top of the page, and wherever something was found. After
 * that whatever changed, and what shows something found ahead of the rest.
 */
function pick(now: Picture[], before?: Picture[]) {
	const worth = before
		? now.filter((one) => !isIn(before, one)).sort((a, b) => Number(b.shows) - Number(a.shows))
		: now.filter(({ screen, shows }) => screen === 1 || shows);
	const count = new Map<Size, number>();
	const picked = worth.filter(({ size }) => {
		const already = count.get(size) ?? 0;
		count.set(size, already + 1);
		return already < few;
	});
	return now.filter((one) => picked.includes(one));
}

function pictured(pictures: Picture[], isAgain: boolean) {
	if (!pictures.length) return 'No screen of your page looks different from before.';
	const lines = pictures.map(({ size, screen, of }, at) => {
		const { name, width, height } = sizes[size];
		return `${at + 1}. ${name}, ${width} by ${height}, screen ${screen} of ${of}`;
	});
	const which = isAgain
		? 'The screens of your page that changed'
		: 'The first screen of your page at each size, and those where something was found';
	return `${which}, ${few} a size at most, in these pictures:\n${lines.join('\n')}`;
}

/** What an agent is shown of its page. */
export type Shown = { text: string; pictures: Uint8Array[] };

/**
 * What an agent is shown once its page has been looked over, or again: `before` is what was seen then.
 * `answered` when it has written what it did of the comments it was sent, beside its page, which is `file`.
 */
export function showing(
	{ findings, pictures }: Checked,
	before?: Checked,
	{ answered = false, file = 'index.html' }: { answered?: boolean; file?: string } = {},
): Shown {
	const picked = pick(pictures, before?.pictures);
	const found = Object.entries(kinds).flatMap(([kind, says]) => {
		const lines = listOf(kind, findings);
		return lines.length ? [`${says}:\n${lines.join('\n')}`] : [];
	});
	const text = [
		`This is from the app, not the person. It opened your page, ${file}, at each size, and it isn't shown to them yet.`,
		pictures.length && pictured(picked, before !== undefined),
		found.length
			? `Found broken, each with where it is in the page:\n\n${found.join('\n\n')}`
			: 'Nothing was found broken.',
		`Look at every picture as the person would: what overlaps, what is squeezed or lost, what is empty or unfinished, what does not fit the ask. Put right what was found and what you see, in ${file}. Leave alone what is meant to be that way, and change nothing else. If nothing needs it, change nothing.`,
		answered &&
			'Your answers to their comments, in answers.json, go to them once this is over. What the comments asked for stays done. Where a change makes an answer untrue, put that answer right too, and leave the others as they are.',
		"Nothing you say now reaches the person. They've read what you said when you finished.",
	];
	return { text: text.filter(Boolean).join('\n\n'), pictures: picked.map(({ png }) => png) };
}
