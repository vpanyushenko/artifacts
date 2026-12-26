// What the chat says. It crosses HTTP and is kept as JSON, so it holds plain data only.

export type AgentId = 'claude' | 'codex';

/** Why an agent can't be asked, or didn't finish. */
export type Problem = {
	says: string;
	/** What to run in Terminal to put it right. */
	command?: string;
};

/** An agent as the menu lists it. */
export type AgentNow = { id: AgentId; name: string; problem?: Problem };

export type Doing = 'thinking' | 'reading' | 'writing' | 'working' | 'retrying';

/** One thing the person asked, and all that came of it. */
export type Turn = {
	id: string;
	ask: string;
	agent: AgentId;
	/** The older version it was asked on. Without one, it goes on from the newest there is by then. */
	from?: number;
	/**
	 * `waiting` for the turn before it to end; `held` when that one was stopped, or the app closed, so
	 * it waits for the person's word; `stopped` by the person; `failed` with a `problem`.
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
};

/** What the chat's feed sends: every turn at first and when their list changes, then one as it goes. */
export type ChatNews = { turns: Turn[] } | { turn: Turn };
