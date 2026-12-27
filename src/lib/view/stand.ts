// Where each step's page stands in History: the one in front as a card, those before it behind that one,
// each smaller and higher, and those after it flown past. All of it is in the stage's own pixels.
import { within } from './within.ts';

type Size = { width: number; height: number };

export type Room = {
	stage: Size;
	/** How big the whole of the prototype's screen is shown when it isn't zoomed in on. */
	whole: Size;
	/** Where the page's own place is, and how many times as big as `whole` that is. */
	place: { x: number; y: number; by: number };
};

export type Stand = {
	x: number;
	y: number;
	/** How many times as big as `whole` it is. */
	by: number;
	/** How much of it shows, of 1. */
	shows: number;
	/** How dim it is with the distance, of 1. */
	dim: number;
	/** Whether only its top is to be seen, over the one in front of it. */
	isStrip: boolean;
};

/** As much of the top of one that's all but behind another is drawn, in pixels of `whole`. */
export const strip = 120;

/** As many stand behind the one in front. */
export const behind = 4;

/** Whether there's so little room that what's at History's foot takes two rows. */
export const isTight = ({ width }: Size) => width < 480;

/** What that takes, with the space around it. */
const footOf = (stage: Size) => (isTight(stage) ? 144 : 76);
/** The least there is on either side of the one in front. */
const beside = 16;

/** How much of the stage's top those behind have. */
const topOf = ({ height }: Size) => within(height * 0.13, 28, 72);

const between = (from: number, to: number, part: number) => from + (to - from) * part;

/**
 * Where the page `back` steps behind the one in front stands. Less than 0, it's on its way past. `out` is how
 * far they are from the page's own place, where all of them are one behind the other at 0.
 */
export function stand(back: number, out: number, { stage, whole, place }: Room): Stand {
	const top = topOf(stage);
	const room = { width: stage.width - 2 * beside, height: stage.height - top - footOf(stage) };
	const fits = Math.min(0.9, room.width / whole.width, room.height / whole.height);
	// Its sides and its top are on whole pixels, so its edges are sharp once it's still.
	const side = Math.round((stage.width - whole.width * fits) / 2);
	const front = (stage.width - 2 * side) / whole.width;
	const far = Math.max(0, back);
	const past = within(-back, 0, 1);
	// As things at even distances look: they shrink toward a line over the stage.
	const near = past ? 1 / (1 - 0.34 * past) : 1 / (1 + 0.123 * far);
	const line = top * 2.9;
	const over = Math.round(top + (room.height - whole.height * front) / 2) - line;
	const by = front * near;
	const card = {
		x: (stage.width - whole.width * by) / 2,
		y: over + (line + past * stage.height * 0.28) * near,
	};
	return {
		x: between(place.x, card.x, out),
		y: between(place.y, card.y, out),
		by: between(place.by, by, out),
		// Nearly in its place, the one in front covers all but a line of them. It can still be on its way there
		// itself, less than a step behind.
		shows:
			far >= 1 && out < 0.05 ? 0 : within(1 - past * 1.6, 0, 1) * within(behind + 0.5 - far, 0, 1),
		dim: Math.min(0.72, far * 0.15) * out,
		isStrip: far >= 1,
	};
}
