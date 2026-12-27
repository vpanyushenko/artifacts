// Comments go to an agent by themselves. What the server that sends them and the view that shows it
// both have to know.

/** How long after the person last did something on a prototype its comments go, in milliseconds. */
export const goesAfter = 10_000;

/**
 * How long something begun and then left alone, as a half-written box, holds back the others and the
 * page's next step, in milliseconds.
 */
export const leftAfter = 60_000;

/** `goesAfter` in words. */
export const goesIn = `${goesAfter / 1000} seconds`;

/** How a prototype's comments that aren't sent yet stand. There's none without one that's finished. */
export type Going = {
	/** Those it's about, by their ids. */
	ids: string[];
	/** With `soon`, those that don't go with them: a message is being written about their version. */
	held?: string[];
	/**
	 * `soon`: they go `in` so long, as the person has left the prototype alone. `busy`: someone's in the
	 * middle of something there. `working`: an agent is, and they go once it's done. `stuck`: the last
	 * ones didn't go, and `why`. `new`: nobody was told yet that comments go by themselves.
	 */
	is: 'soon' | 'busy' | 'working' | 'stuck' | 'new';
	/** From when it was said, in milliseconds. */
	in?: number;
	why?: NotGone;
	/** The name of the agent they go to, if one was ever asked or picked. */
	to?: string;
};

/** Why the last ones didn't go. */
export type NotGone = {
	says: string;
	/** What to run in Terminal to put it right. */
	command?: string;
	/** They go by themselves once that's over, and when, in milliseconds, if that's known. */
	ends?: true | number;
	/** The person did it: stopped the agent, or took them back. */
	byPerson?: boolean;
	/** The chat says it already. */
	inChat?: true;
};

/** Every prototype's, by its id. */
export type GoingNow = Record<string, Going>;

/**
 * What a window says it's in the middle of: on the `page` that shows, in the `chat`, or with an `undo` it
 * offers in a list or a chat.
 */
export type Doing = {
	window: string;
	what: 'page' | 'chat' | 'undo';
	is: boolean;
	/** The version that words in the chat are about. */
	version?: string;
	/** Its place among what that window said, as two can come the other way around. */
	turn: number;
};
