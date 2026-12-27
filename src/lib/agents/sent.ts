// What an agent is sent of the person's comments, and what it answers of each. Both are JSON, so
// nothing in a comment can be taken for the words around it.
import { lastOf, readAnswer, saidOn } from '../core/comment.ts';
import { markOf } from '../core/shape.ts';
import { atName, stepName } from '../core/step.ts';
import type { Answer, Comment, GoneComment, SentComment } from '../core/types.ts';

const marks = {
	all: 'all of it',
	box: 'a box drawn on it',
	lines: 'lines drawn on it',
	'box and lines': 'a box and lines drawn on it',
};

/** How it was seen. A page that filled the space it had was no device's size, so that's said whole. */
const screenOf = ({ name, width, height }: Comment['size']) =>
	name === 'fill'
		? `a window ${width} px wide and ${height} px tall`
		: `${name}, ${width} × ${height}`;

/** Where a comment is. What else tells two places apart belongs here, beside `version` and `step`. */
const seenAt = ({
	version,
	step,
	size,
	place,
}: Pick<Comment, 'version' | 'step' | 'size' | 'place'>) => ({
	version,
	step: stepName(step),
	screen: screenOf(size),
	place: {
		left: Math.round(place.x),
		top: Math.round(place.y),
		width: Math.round(place.width),
		height: Math.round(place.height),
	},
});

/** `pictured` lists the comments that have a picture with the message, in the pictures' order. */
const tell = (comment: SentComment, pictured: string[]) => {
	const { id, was, on, shape } = comment;
	const picture = pictured.indexOf(id) + 1;
	const earlier = saidOn(comment).slice(0, -1);
	return {
		comment: id,
		says: lastOf(comment).words,
		...(was !== undefined && { before: was }),
		...(earlier.length && {
			earlier: earlier.map(({ words, answer }) => ({
				they: words,
				...(answer && { answer: answer.says, done: answer.done }),
			})),
		}),
		on: on.map(({ name, within, tag, selector, text }) => ({ name, within, tag, selector, text })),
		marked: marks[markOf(shape) ?? 'all'],
		...seenAt(comment),
		...(picture && { picture }),
	};
};

const inJson = (what: unknown) => `\`\`\`json\n${JSON.stringify(what, null, 2)}\n\`\`\``;

const many = (count: number) => (count === 1 ? '1 comment' : `${count} comments`);

export function tellComments(comments: SentComment[], pictured: string[]) {
	return [
		`They sent ${many(comments.length)} on the page:`,
		inJson(comments.map((one) => tell(one, pictured))),
		`Do what each one says, and leave the rest of the page as it is. It was made on that step of that version, at that screen size and place in its page's own pixels, so in index.html now, what it's on can have moved or changed: go by its name and text where the selector finds nothing.${
			pictured.length
				? ' `picture` counts the pictures sent with this, each the page around it as it was, with the mark in blue.'
				: ''
		}${
			comments.some((one) => !lastOf(one).words)
				? ' With nothing in `says`, the lines they drew say it all: read what they want off the picture, and where you can’t tell, answer that with `done` false.'
				: ''
		} \`before\` is what the same comment said when you had it last.${
			comments.some(({ replies }) => replies)
				? ' One with `earlier` has been answered, and `says` is their reply to that: what came of it isn’t what they want yet, or they want more. `earlier` is all that was said there before, oldest first. Go by the whole of it, do what the reply asks, and answer the reply.'
				: ''
		}`,
		`When you're done with the page, write answers.json beside index.html, with one of these for each comment:`,
		inJson([{ comment: comments[0]?.id, done: true, says: 'What you changed for it.' }]),
		`\`comment\` is its id, as above. \`says\` is one short, plain sentence to the person, shown at their comment. With \`done\` false it says why you didn't, or what you need from them. Say only what's true of the page as you leave it. Each is about the version it's on and changes that one alone, unless its own words, or the message with it, plainly name others. The two files are all you may write, but for a new version one of them asks for, or others it names.`,
	].join('\n\n');
}

export function tellGone(gone: GoneComment[]) {
	const told = gone.map(({ id, words, on, version, step, undo, resolved }) => ({
		comment: id,
		said: words,
		on: on.map(({ name }) => name),
		version,
		step: stepName(step),
		...(undo && { undo }),
		...(resolved && { resolved }),
	}));
	const [its, them] = gone.length === 1 ? ['a comment', 'it'] : ['comments', 'them'];
	return [
		`They deleted or resolved ${its} you had from them, so nothing more is wanted for ${them}:`,
		inJson(told),
		`\`undo\` is one deleted before you had answered it: if the page was changed for it, put that back. \`resolved\` is one they settled themselves: leave the page as it is.`,
	].join('\n\n');
}

/** Comments of an earlier message, and what came of each, in a line each. */
export const recall = (
	comments: Pick<Comment, 'id' | 'words' | 'on' | 'version' | 'step' | 'answer' | 'replies'>[],
) =>
	comments
		.map(({ on, version, step, words: first, answer: its, replies }) => {
			const reply = replies?.at(-1);
			const { words, answer } = reply ?? { words: first, answer: its };
			const said = words ? `“${words}”` : 'lines they drew, with no words.';
			const about = `- On ${on[0]?.name}, ${atName({ version, step })}: ${reply ? 'the reply ' : ''}${said}`;
			return answer
				? `${about} The answer (${answer.done ? 'done' : 'not done'}): ${answer.says}`
				: about;
		})
		.join('\n');

/** What answers.json says of `comments`. What isn't an answer to one of them is left out. */
export function readAnswers(
	text: string | undefined,
	comments: Pick<Comment, 'id'>[],
	step?: number,
): Map<string, Answer> {
	const answers = new Map<string, Answer>();
	let all: unknown;
	try {
		all = JSON.parse(text ?? '[]');
	} catch {
		return answers;
	}
	if (!Array.isArray(all)) return answers;
	for (const one of all) {
		const { comment, done, says } = Object(one);
		const answer = readAnswer({ done, says, step });
		if (answer && comments.some(({ id }) => id === comment)) answers.set(comment, answer);
	}
	return answers;
}
