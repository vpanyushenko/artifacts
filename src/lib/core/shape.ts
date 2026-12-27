import type { Point, Rect, Shape } from './types.ts';

const round = (value: number) => Math.round(value * 10_000) / 10_000;

const within = ([x, y]: Point, over: Rect): Point => [
	round((x - over.x) / (over.width || 1)),
	round((y - over.y) / (over.height || 1)),
];

/** `box`, in fractions of `over`. */
export function boxOn(box: Rect, over: Rect): Shape {
	const [x, y] = within([box.x, box.y], over);
	const width = round(box.width / (over.width || 1));
	return { box: { x, y, width, height: round(box.height / (over.height || 1)) } };
}

/** `lines`, in fractions of `over`. */
export const linesOn = (lines: Point[][], over: Rect): { lines: Point[][] } => ({
	lines: lines.map((line) => line.map((point) => within(point, over))),
});

/** The box of a part that was pressed and then drawn on: all of it. */
const whole: Rect = { x: 0, y: 0, width: 1, height: 1 };
const isWhole = ({ x, y, width, height }: Rect) => !x && !y && width === 1 && height === 1;

/** `shape` with `lines` drawn on it in place of those it has, with what it's on at `over`. It keeps its box. */
export function drawOn(shape: Shape | undefined, lines: Point[][], over: Rect): Shape | undefined {
	const box = shape && 'box' in shape ? shape.box : whole;
	if (lines.length) return { box, ...linesOn(lines, over) };
	return isWhole(box) ? undefined : { box };
}

/** What was marked, in a word or two. None is all of what the comment is on. */
export function markOf(shape: Shape | undefined): 'box' | 'lines' | 'box and lines' | undefined {
	const isBoxed = shape && 'box' in shape && !isWhole(shape.box);
	if (!isDrawn(shape)) return isBoxed ? 'box' : undefined;
	return isBoxed ? 'box and lines' : 'lines';
}

const linesOf = (shape: Shape | undefined) => (shape && 'lines' in shape && shape.lines) || [];

/** How many lines are in it. */
export const countLines = (shape: Shape | undefined) => linesOf(shape).length;
export const isDrawn = (shape: Shape | undefined) => countLines(shape) > 0;

/** Whether it's a drawing alone, which is on whatever its lines are over. */
export const isDrawing = (shape: Shape | undefined) => isDrawn(shape) && !(shape && 'box' in shape);

/** The least box that holds every point. */
export function around(points: Point[]): Rect {
	let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
	for (const [x, y] of points) {
		left = Math.min(left, x);
		top = Math.min(top, y);
		right = Math.max(right, x);
		bottom = Math.max(bottom, y);
	}
	return { x: left, y: top, width: right - left, height: bottom - top };
}

/** A drawn line as an SVG path, its corners rounded off. */
export function pathOf(line: Point[]): string {
	const at = ([x, y]: Point) => `${x.toFixed(1)} ${y.toFixed(1)}`;
	const [first, ...rest] = line;
	if (!first) return '';
	const last = rest.pop() ?? first;
	const turns = rest.map((point, index) => {
		const next = rest[index + 1] ?? last;
		return `Q${at(point)} ${at([(point[0] + next[0]) / 2, (point[1] + next[1]) / 2])}`;
	});
	return `M${at(first)}${turns.join('')}L${at(last)}`;
}

/** The lines of a shape, with what it's on at `over`. */
export const linesAt = (shape: Shape | undefined, over: Rect): Point[][] =>
	linesOf(shape).map((line) =>
		line.map(([x, y]): Point => [over.x + x * over.width, over.y + y * over.height]),
	);

/** What's marked: a box, lines as SVG paths, or both, and the least box that holds all of it, `rect`. */
export type Placed = { rect: Rect; box?: Rect; paths: string[] };

/** Where a shape is, with what it's on at `over`. */
export function placeShape(shape: Shape | undefined, over: Rect): Placed {
	if (!shape) return { rect: over, box: over, paths: [] };
	const lines = linesAt(shape, over);
	const paths = lines.map(pathOf);
	if (!('box' in shape)) return { rect: around(lines.flat()), paths };
	const [x, y] = [over.x + shape.box.x * over.width, over.y + shape.box.y * over.height];
	const [width, height] = [shape.box.width * over.width, shape.box.height * over.height];
	const box = { x, y, width, height };
	if (!lines.length) return { rect: box, box, paths };
	return { rect: around([[x, y], [x + width, y + height], ...lines.flat()]), box, paths };
}
