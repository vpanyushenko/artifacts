// What the chat says. It crosses HTTP and is kept as JSON, so it holds plain data only.
import type { At, GoneComment, SentComment } from '../core/types.ts';

export type AgentId = 'claude' | 'codex';

/** Why an agent can't be asked, or didn't finish. */
export type Problem = {
	says: string;
	/** What to run in Terminal to put it right. */
	command?: string;
	/** Set when whatever is asked next meets it too: until they sign in, or the limit is over. */
	lasts?: 'signed out' | 'limit';
	/** When a limit is over, in milliseconds, if its tool said so. */
	until?: number;
};

/** An agent as the menu lists it. */
export type AgentNow = { id: AgentId; name: string; problem?: Problem };

export type Doing = 'thinking' | 'reading' | 'writing' | 'working' | 'retrying';

/** A step a turn made: the next one of the version it's on or of another it names, or a new one's first. */
export type Made = At & {
	/** How many pieces were said by then, the last of which tells of it. */
	said: number;
	/** The step it was changed from, when it's another version than the one the turn is on. */
	from?: number;
	/** What cut the check of its page short. It's then the last page its agent finished. */
	unchecked?: Problem;
};

/** A version left as it was, at the step it has. */
export type Same = At & {
	/** How many pieces were said by then. */
	said: number;
	/** The last of them, when it tells why. */
	says?: string;
};

/** The version being made, and which that is of those its agent said it makes. `changes`: it isn't new. */
export type Making = { version: string; at: number; of: number; changes?: boolean };

/** One thing the person asked, and all that came of it. */
export type Turn = {
	id: string;
	/** Empty for a message of comments alone. */
	ask: string;
	/** The comments sent with it, each with the agent's answer once there is one. */
	comments?: SentComment[];
	/** Those the agent had that were deleted since. */
	gone?: GoneComment[];
	/** How many of its comments went with a picture, when one message couldn't take them all. */
	pictured?: number;
	agent: AgentId;
	/**
	 * The step it starts from: the one that was open when it was asked, or nothing before the first.
	 * While it waits, a turn that makes a new step from that same one moves it on to the new.
	 */
	on?: At;
	/**
	 * `waiting` for the turn before it to end; `held` when that one was stopped or failed, or the app
	 * closed, so it waits for the person's word; `stopped` by the person; `failed` with a `problem`.
	 * Those that are held come last.
	 */
	state: 'waiting' | 'working' | 'done' | 'stopped' | 'failed' | 'held';
	/** What the agent said, a piece at a time, oldest first. */
	said: string[];
	/** When the agent began, in milliseconds. */
	began?: number;
	/** What it's at right now. */
	doing?: Doing;
	/** The steps and versions it made, each from the moment it's ready. */
	made?: Made[];
	/** Which one it's making, when they are several. */
	making?: Making;
	/** Versions its agent was to change and left as they were. */
	same?: Same[];
	/** Those it was to change that were removed before their turn. */
	removed?: string[];
	/** Those it's still to change, or when it was cut short, never came to. */
	left?: string[];
	/** What was done with when the same was cut short before, changed or left as it was: not done again. */
	had?: At[];
	/**
	 * The message its comments went in, when that was cut short and this is the rest of it. They stay in
	 * that one on the prototype, with the answers they have.
	 */
	rest?: string;
	problem?: Problem;
};

/** What the chat's feed sends: every turn at first and when their list changes, then one as it goes. */
export type ChatNews = { turns: Turn[] } | { turn: Turn };
