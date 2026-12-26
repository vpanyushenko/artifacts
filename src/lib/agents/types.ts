// What the chat says. It crosses HTTP and is kept as JSON, so it holds plain data only.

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

/** One thing the person asked, and all that came of it. */
export type Turn = {
	id: string;
	ask: string;
	agent: AgentId;
	/**
	 * The version it starts from: the one that was open when it was asked, or nothing before the
	 * first. While it waits, a turn that makes a new version from that same one moves it on to the new.
	 */
	from?: number;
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
	/** The version it made. */
	version?: number;
	problem?: Problem;
	/**
	 * What kept its agent from putting its page right, once it was looked over. The turn is done all
	 * the same, and its version is the page as it was before that.
	 */
	mendProblem?: Problem;
};

/** What the chat's feed sends: every turn at first and when their list changes, then one as it goes. */
export type ChatNews = { turns: Turn[] } | { turn: Turn };
