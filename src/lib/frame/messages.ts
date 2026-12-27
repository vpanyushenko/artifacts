// What the view and the script in a prototype's page say to each other, over a port of their own.
import type { Part, Rect } from '../core/types.ts';
import type { Zooming } from './zooming.ts';

export type Spot = { x: number; y: number };

/** A part to show as pointed at, in the page's own pixels. */
export type Found = { name: string; rect: Rect };

/** What a click, a box or a drawing is on. */
export type Picked = {
	on: Part[];
	/** The least box that holds all of them. */
	over: Rect;
	/** How far the page is scrolled. */
	scroll: Spot;
};

/** How far each thing that scrolls was scrolled. The page itself has no selector. `main`: most of the screen. */
export type Scrolls = { selector: string; x: number; y: number; main?: boolean }[];

/** Where a followed comment's parts are now. `hidden`: in the page, but not to be seen now. */
export type Place = Rect | 'hidden' | 'gone';

/** What the view asks, each answered. */
export type Asks = {
	/** The part under a spot. */
	at: (spot: Spot) => Found | null;
	/** The next part, or the one before, from the last one pointed at. */
	step: (by: 1 | -1) => Found | null;
	/** What a spot, a box, or the part last stepped to is on. */
	pick: (what: { spot: Spot } | { box: Rect } | { stepped: true }) => Picked | null;
	/** Scrolls what's under a spot. */
	scroll: (by: Spot & { dx: number; dy: number }) => void;
	/** Puts back how far things were scrolled. */
	go: (scrolls: Scrolls) => void;
	/** Scrolls to what a comment is on, and says where that is now, if it can be seen. */
	show: (on: Part[]) => Rect | null;
	/** Whether the view zooms with a pinch, and is zoomed in, so that two fingers move it. */
	zooms: (now: { can: boolean; isIn: boolean }) => void;
	/** Follows these from now on, in place of those before. */
	follow: (comments: { id: string; on: Part[] }[]) => void;
	/** The page as it is now, to draw a picture of. */
	take: () => string;
	/** Answered once it has been drawn from now on, as after it was hidden. */
	painted: () => Promise<void>;
};

/** What the script says unasked. */
export type Told = {
	places?: Record<string, Place>;
	scrolls?: Scrolls;
	/** A link that leads outside the prototype was clicked, or a form sent there. */
	outside?: true;
	/** A pinch, a wheel or a key that the page had no use for, in the page's own pixels. */
	zooming?: Zooming;
	/** Whether the key that has a mouse draw is held. */
	held?: boolean;
	/** The page was pressed, or nothing presses it any more. */
	pressed?: boolean;
	/** A shortcut of the view's was pressed in the page, which had no use for it. */
	key?: string;
};
