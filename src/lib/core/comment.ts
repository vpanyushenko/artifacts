// Reads a comment out of what a page, a file or a request holds. None of the three is trusted: a
// prototype's own script can send anything, and an agent can write anything in its folder.
import { readAt } from './letters.ts';
import { isDrawn } from './shape.ts';
import type {
	About,
	Answer,
	Comment,
	NewComment,
	Part,
	Point,
	Rect,
	Said,
	Shape,
	Step,
	Unsent,
} from './types.ts';

type Fields = Record<string, unknown>;

const isFields = (value: unknown): value is Fields => typeof value === 'object' && value !== null;

const readText = (value: unknown, most: number) =>
	typeof value === 'string' ? value.slice(0, most) : undefined;

const readDate = (value: unknown) =>
	typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? value : undefined;

const isNumber = (value: unknown): value is number =>
	typeof value === 'number' && Math.abs(value) < 1e7;

/** A comment's id names its picture's file, so it holds nothing a path could use. */
export const isId = (value: unknown): value is string =>
	typeof value === 'string' && /^[\w-]{8,64}$/.test(value);

export function readRect(value: unknown): Rect | undefined {
	if (!isFields(value)) return;
	const { x, y, width, height } = value;
	if (!isNumber(x) || !isNumber(y) || !isNumber(width) || !isNumber(height)) return;
	if (width < 0 || height < 0) return;
	return { x, y, width, height };
}

const readPoint = (value: unknown): Point | undefined =>
	Array.isArray(value) && isNumber(value[0]) && isNumber(value[1])
		? [value[0], value[1]]
		: undefined;

/** The most a comment can have of each. */
export const most = { parts: 20, lines: 50, points: 4000 };

function readPart(value: unknown): Part | undefined {
	if (!isFields(value)) return;
	const name = readText(value.name, 120);
	const selector = readText(value.selector, 1000);
	const tag = readText(value.tag, 60);
	if (!name || !selector || !tag) return;
	const within = readText(value.within, 120);
	return { name, selector, tag, text: readText(value.text, 300) ?? '', ...(within && { within }) };
}

/** Nothing when any of them isn't one, or there are none. */
export function readParts(value: unknown): Part[] | undefined {
	if (!Array.isArray(value) || !value.length || value.length > most.parts) return;
	const parts = value.map(readPart).filter((part) => part !== undefined);
	return parts.length === value.length ? parts : undefined;
}

function readShape(value: unknown): Shape | undefined {
	if (!isFields(value)) return;
	const box = readRect(value.box);
	if (box && value.lines === undefined) return { box };
	if (!Array.isArray(value.lines) || value.lines.length > most.lines) return;
	const lines = value.lines.map((line) =>
		Array.isArray(line) && line.length <= most.points
			? line.map(readPoint).filter((point) => point !== undefined)
			: [],
	);
	if (!lines.length || !lines.every((line) => line.length)) return;
	return { ...(box && { box }), lines };
}

/** What a person wrote, or nothing when that's only spaces. */
export const readWords = (value: unknown) => readText(value, 10_000)?.trim() || undefined;

/** Whether there's anything to it: words, or a drawing, which can do without. */
export const saysAny = ({ words, about }: Pick<Unsent, 'words' | 'about'>) =>
	Boolean(words.trim()) || isDrawn(about?.shape);

/** What a comment is on, and where and how that was seen. */
export function readAbout(value: unknown): About | undefined {
	if (!isFields(value) || !isFields(value.size)) return;
	const { width, height } = value.size;
	const on = readParts(value.on);
	const place = readRect(value.place);
	const shape = readShape(value.shape);
	if (!on || !place || (value.shape !== undefined && !shape)) return;
	const at = readAt(value);
	if (!at || !isNumber(width) || !isNumber(height)) return;
	const { newest } = value;
	return {
		...at,
		...(isNumber(newest) && newest > at.step && { newest }),
		size: { name: readText(value.size.name, 40) ?? '', width, height },
		on,
		...(shape && { shape }),
		place,
	};
}

export function readNewComment(value: unknown): NewComment | undefined {
	if (!isFields(value) || !isId(value.id)) return;
	const words = readWords(value.words) ?? '';
	const about = readAbout(value);
	return about && saysAny({ words, about }) ? { id: value.id, words, ...about } : undefined;
}

function readSent(value: unknown): Said['sent'] {
	if (!isFields(value)) return;
	const message = readText(value.in, 100);
	if (!message) return;
	return { in: message, ...(value.begun === true && { begun: true }) };
}

/** Nothing when it says nothing, or not whether it's done. */
export function readAnswer(value: unknown): Answer | undefined {
	if (!isFields(value) || typeof value.done !== 'boolean') return;
	const says = readText(value.says, 2000)?.trim();
	if (!says) return;
	const { done, step } = value;
	return { says, done, ...(Number.isSafeInteger(step) && { step: step as number }) };
}

/** What there is to know of something that was said, besides its words. */
function readSaid(value: Fields): Omit<Said, 'id' | 'words'> {
	const edited = readDate(value.edited);
	const sent = readSent(value.sent);
	const answer = readAnswer(value.answer);
	return {
		made: readDate(value.made) ?? new Date(0).toISOString(),
		...(edited && { edited }),
		...(sent && { sent }),
		...(answer && { answer }),
	};
}

/** What's sent to add a reply. One always has words. */
export function readNewReply(value: unknown): Pick<Said, 'id' | 'words'> | undefined {
	if (!isFields(value) || !isId(value.id)) return;
	const words = readWords(value.words);
	return words ? { id: value.id, words } : undefined;
}

export function readReply(value: unknown): Said | undefined {
	const reply = readNewReply(value);
	return reply && { ...reply, ...readSaid(value as Fields) };
}

/** The number the file has for it. */
export function numberOf(value: unknown): number | undefined {
	const number = isFields(value) ? value.number : undefined;
	return Number.isSafeInteger(number) && Number(number) > 0 ? Number(number) : undefined;
}

/** Nothing for one without its number, which the file's reader gives each. */
export function readComment(value: unknown): Comment | undefined {
	const comment = readNewComment(value);
	const number = numberOf(value);
	if (!comment || !number || !isFields(value)) return;
	const { replies: all } = value;
	const picture = readText(value.picture, 200);
	const replies = Array.isArray(all) ? all.map(readReply).filter((one) => one !== undefined) : [];
	// It was called closed before there were replies.
	const resolved = readDate(value.resolved) ?? readDate(value.closed);
	return {
		...comment,
		...readSaid(value),
		number,
		...(picture && { picture }),
		...(replies.length && { replies }),
		...(resolved && { resolved }),
	};
}

type Talk = Said & { replies?: Said[] };

/** All that was said on a comment, oldest first: what it was made with, and each reply. */
export const saidOn = (comment: Talk): Said[] => [comment, ...(comment.replies ?? [])];

/** What was said on it last, which is how it stands. */
export const lastOf = (comment: Talk): Said => comment.replies?.at(-1) ?? comment;

/** Whether what was said last is still to go to the agent. A resolved one stays here. */
export function isWaiting(comment: Talk & Pick<Comment, 'resolved'>) {
	const { sent, answer } = lastOf(comment);
	return !comment.resolved && !sent && !answer;
}

/** Whether there's something left to do of it: it isn't resolved, nor done by its agent's word. */
export const isOpen = (comment: Talk & Pick<Comment, 'resolved'>) =>
	!comment.resolved && !lastOf(comment).answer?.done;

/**
 * The older step a comment is for, or a new one that's half written, by the `steps` of its version.
 * Nothing is the newest, whichever that is by then. One made on an older step is for that until it's
 * answered, and one made as an agent was changing that step for what came of it. So it never takes away
 * what a newer step has, unless the person went back for that.
 */
export function olderOf(
	{ step, newest, answer }: Pick<Comment, 'step' | 'newest' | 'answer'>,
	steps: Step[],
): number | undefined {
	if (!newest || answer) return;
	const hasNext = steps.some(({ number, from }) => number > newest && from === step);
	return hasNext ? undefined : step;
}

/** It as it goes to the agent: with nothing yet of what comes of what was said last. */
export function asSent<One extends Talk>(comment: One): One {
	const bare = <Any extends Said>({ sent, answer, ...said }: Any) => said as Any;
	const { replies } = comment;
	const last = replies?.at(-1);
	return replies && last
		? { ...comment, replies: [...replies.slice(0, -1), bare(last)] }
		: bare(comment);
}
