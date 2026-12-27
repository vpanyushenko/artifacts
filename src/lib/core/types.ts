/** What the feed says of a prototype. It crosses HTTP, so it holds plain data only. */
export type Prototype = {
	/** Its folder's name. */
	id: string;
	/** Its first version's newest `<title>`, or its folder's name. */
	title: string;
	/** By letter. Empty until its first is made. */
	versions: Version[];
	/** Its first version while it's being made, once there's something to see. */
	draft?: Step;
	/** Whether an agent is at work on it. */
	working: boolean;
	/** That agent's name. */
	by?: string;
	/** The version it's changing, which can't be removed meanwhile. */
	on?: string;
	/** What came first of the last message to an agent. */
	came?: Came;
	/** When its newest page was saved, in milliseconds. */
	changed: number;
	comments: Comment[];
	/** Why nothing came of the last message, or its version wasn't checked to the end, until the next. */
	trouble?: Trouble;
	/** Which versions the last message was to change and didn't. */
	unchanged?: Unchanged;
};

export type Trouble = {
	says: string;
	/** What to run in Terminal to put it right. */
	command?: string;
	/** The step that came all the same: it's its check that was cut short. */
	at?: At;
};

/** The versions a message was to change and didn't, at least one of them. */
export type Unchanged = {
	/** Those its agent left as they were, at the step they have, with why, as it said that. */
	same: (At & { says?: string })[];
	/** Those that were removed before their turn. */
	removed: string[];
	/** Those it didn't come to, as when it was stopped. */
	left: string[];
};

/** One of several takes on the same thing, to compare. */
export type Version = {
	/** A, B and so on, and AA after Z. No other version ever has it, once this one is removed either. */
	letter: string;
	/** What it is, in its agent's few words: `Big tiles`. */
	is?: string;
	/** Its history, oldest first. Never empty. */
	steps: Step[];
};

/** A step of a version's history: v1, v2 and so on. */
export type Step = {
	number: number;
	/** Where its sealed page is served. It changes when the file is saved again. */
	page: string;
	/** When it was saved, in milliseconds. */
	saved: number;
} & Story;

/** What the history says of a step. There's none of a page that was saved by hand. */
export type Story = {
	/** What was asked for it, or what its version is when several came of one message. */
	asked?: string;
	/** What its agent said it did, in a line. */
	did?: string;
};

/** Which step of which version: v2 of B. */
export type At = { version: string; step: number };

/** What came of a message: `to` is the first step it made, and `from` the one it was asked on. */
export type Came = { of: string; from?: At; to: At };

/** In CSS pixels, or in fractions of another. */
export type Rect = { x: number; y: number; width: number; height: number };

export type Point = [x: number, y: number];

/** A piece of a page someone would point at: a button, a row, a card. */
export type Part = {
	/** What a person would call it: `Button “Check out”`. */
	name: string;
	/** Where it was in its page, as a CSS selector. */
	selector: string;
	/** Its element's name, as `button`. */
	tag: string;
	/** What it said. */
	text: string;
	/** The name of the row or card it's in, when that's one of several alike. */
	within?: string;
};

/**
 * A box, a drawing, or a box that's drawn on, in fractions of what the comment is on. The box is all of
 * that where a part was pressed and then drawn on. No list of lines is empty.
 */
export type Shape = { box: Rect; lines?: Point[][] } | { lines: Point[][] };

export type Comment = {
	id: string;
	/** Empty only where a drawing says it all. */
	words: string;
	/** When it was written and last edited, as ISO dates. */
	made: string;
	edited?: string;
	/** The version and the step it was made on, and the screen that showed it. */
	version: string;
	step: number;
	/**
	 * The newest step there was then, when it was made on an older one that was opened: it's for that
	 * older one. Without it, a comment is for whichever step is the newest once it goes.
	 */
	newest?: number;
	size: { name: string; width: number; height: number };
	/** Never empty. */
	on: Part[];
	/** None is the whole of what it's on. */
	shape?: Shape;
	/** Where it was on the page at that size, in CSS pixels from the page's top left. */
	place: Rect;
	/** A PNG of the area, by its path in the prototype's folder. */
	picture?: string;
	/** The message to the agent it's in, by its id. `begun`: the agent has it. */
	sent?: { in: string; begun?: true };
	answer?: Answer;
};

/** What the agent said came of a comment. `done` is its word for it, too. */
export type Answer = {
	says: string;
	done: boolean;
	/** The step that came of it. None, when the page didn't change. */
	step?: number;
};

/** A comment as the agent gets it: `was`, its words when it had it before, or the same ones `again`. */
export type SentComment = Comment & { was?: string; again?: true };

/** One the agent has that was deleted since. `undo`: before it had said anything of it. */
export type GoneComment = Pick<Comment, 'id' | 'words' | 'on' | keyof At> & {
	undo?: true;
};

/** What's sent to make one. */
export type NewComment = Omit<Comment, 'made' | 'edited' | 'picture' | 'sent' | 'answer'>;

/** What it's on, and where and how that was seen. */
export type About = Omit<NewComment, 'id' | 'words'>;

/**
 * What someone is writing and hasn't sent: a message to the agent, whose id is `chat`; a comment
 * still to be added, with what it's `about`; or a change to one, with the words it had, `was`. With
 * no words, nor a drawing, it was sent or taken back, which a tab that was closed or out of sight then
 * has to hear: it can still have the words.
 */
export type Unsent = {
	id: string;
	words: string;
	/** When it was last typed in, in milliseconds. */
	at: number;
	was?: string;
	about?: About;
};

/** All of it, by prototype, with '' for one still to be asked for. */
export type UnsentNow = Record<string, Unsent[]>;
