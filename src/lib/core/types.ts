/** What the feed says of a prototype. It crosses HTTP, so it holds plain data only. */
export type Prototype = {
	/** Its folder's name. */
	id: string;
	/** Its newest page's `<title>`, or its folder's name. */
	title: string;
	/** Oldest first. Empty until its first is made. */
	versions: Version[];
	/** Its first version while it's being made, once there's something to see. */
	draft?: Version;
	/** Whether an agent is at work on it. */
	working: boolean;
	/** That agent's name. */
	by?: string;
	/** The version it started from. */
	from?: number;
	/** When its newest page was saved, in milliseconds. */
	changed: number;
	comments: Comment[];
	/** Why nothing came of the last message, or its version wasn't checked to the end, until the next. */
	trouble?: Trouble;
};

export type Trouble = {
	says: string;
	/** What to run in Terminal to put it right. */
	command?: string;
	/** The version that came all the same: it's its check that was cut short. */
	version?: number;
};

export type Version = {
	number: number;
	/** Where its sealed page is served. It changes when the file is saved again. */
	page: string;
	/** When it was saved, in milliseconds. */
	saved: number;
};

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

/** A box or a drawing, in fractions of what the comment is on. */
export type Shape = { box: Rect } | { lines: Point[][] };

export type Comment = {
	id: string;
	words: string;
	/** When it was written and last edited, as ISO dates. */
	made: string;
	edited?: string;
	/** The version it was made on, and the screen that showed it. */
	version: number;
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
	/** The version that came of it. None, when the page didn't change. */
	version?: number;
};

/** A comment as the agent gets it: `was`, its words when it had it before, or the same ones `again`. */
export type SentComment = Comment & { was?: string; again?: true };

/** One the agent has that was deleted since. `undo`: before it had said anything of it. */
export type GoneComment = Pick<Comment, 'id' | 'words' | 'on' | 'version'> & { undo?: true };

/** What's sent to make one. */
export type NewComment = Omit<Comment, 'made' | 'edited' | 'picture' | 'sent' | 'answer'>;

/** What it's on, and where and how that was seen. */
export type About = Omit<NewComment, 'id' | 'words'>;

/**
 * What someone is writing and hasn't sent: a message to the agent, whose id is `chat`; a comment
 * still to be added, with what it's `about`; or a change to one, with the words it had, `was`. With
 * no words it was sent or taken back, which a tab that was closed or out of sight then has to hear:
 * it can still have the words.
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
