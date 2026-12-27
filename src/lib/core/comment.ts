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
	Shape,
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

function readSent(value: unknown): Comment['sent'] {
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

export function readComment(value: unknown): Comment | undefined {
	const comment = readNewComment(value);
	if (!comment || !isFields(value)) return;
	const edited = readDate(value.edited);
	const picture = readText(value.picture, 200);
	const sent = readSent(value.sent);
	const answer = readAnswer(value.answer);
	return {
		...comment,
		made: readDate(value.made) ?? new Date(0).toISOString(),
		...(edited && { edited }),
		...(picture && { picture }),
		...(sent && { sent }),
		...(answer && { answer }),
	};
}

/** Whether it's still the person's to send. */
export const isNew = ({ sent, answer }: Pick<Comment, 'sent' | 'answer'>) => !sent && !answer;
