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
export const linesOn = (lines: Point[][], over: Rect): Shape => ({
	lines: lines.map((line) => line.map((point) => within(point, over))),
});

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

/** A drawing's lines, with what it's on at `over`. */
export const linesAt = (shape: Shape | undefined, over: Rect): Point[][] =>
	shape && 'lines' in shape
		? shape.lines.map((line) =>
				line.map(([x, y]): Point => [over.x + x * over.width, over.y + y * over.height]),
			)
		: [];

/** Where a shape is, with what it's on at `over`, and a drawing's lines there as SVG paths. */
export function placeShape(shape: Shape | undefined, over: Rect): { rect: Rect; paths: string[] } {
	if (!shape) return { rect: over, paths: [] };
	if ('box' in shape) {
		const { x, y, width, height } = shape.box;
		return {
			rect: {
				x: over.x + x * over.width,
				y: over.y + y * over.height,
				width: width * over.width,
				height: height * over.height,
			},
			paths: [],
		};
	}
	const lines = linesAt(shape, over);
	return { rect: around(lines.flat()), paths: lines.map(pathOf) };
}
