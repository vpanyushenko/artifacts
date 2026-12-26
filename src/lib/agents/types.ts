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
};

/** An agent as the menu lists it. */
export type AgentNow = { id: AgentId; name: string; problem?: Problem };

export type Doing = 'thinking' | 'reading' | 'writing' | 'working' | 'retrying';

/** A step a turn made: the next one of the version it's on, or a new version's first. */
export type Made = At & {
	/** How many pieces were said by then, the last of which tells of it. */
	said: number;
	/** What cut the check of its page short. It's then the last page its agent finished. */
	unchecked?: Problem;
};

/** The new version being made, and which that is of those its agent said it makes. */
export type Making = { version: string; at: number; of: number };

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
	problem?: Problem;
};

/** What the chat's feed sends: every turn at first and when their list changes, then one as it goes. */
export type ChatNews = { turns: Turn[] } | { turn: Turn };
