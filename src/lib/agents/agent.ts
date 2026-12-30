// The one interface every agent is used through. Each runs a command line tool that's already on
// this Mac, signed in as the person signed it in: no key passes through here.
import type { AgentId, Doing, Problem } from './types.ts';

export type Setting = {
	/** The folder it works in, and the only one it may write in. */
	folder: string;
	/** What it's told once, ahead of everything it's asked. */
	guide: string;
	/** The conversation it goes on with, from an earlier `session` event. */
	session?: string;
	/** Called with each event, in order. The last is an `end`, once for each `send`. */
	tell: (event: AgentEvent) => void;
};

export type AgentEvent =
	/** The conversation's own id in that tool. */
	| { type: 'session'; id: string }
	/** More of what it says. A new `piece` starts a new paragraph. */
	| { type: 'says'; piece: string; text: string }
	| { type: 'does'; what: Doing }
	/** `lost`: the tool no longer has the conversation it was to go on with, and nothing was asked. */
	| { type: 'end'; how: 'done' | 'stopped' | 'lost' }
	| { type: 'end'; how: 'failed'; problem: Problem };

/** A picture as both tools take it. */
export const inBase64 = (picture: Uint8Array) => Buffer.from(picture).toString('base64');

export type Session = {
	/**
	 * Asks it something, with PNGs to look at. One at a time: the next waits for the `end` of the one
	 * before.
	 */
	send: (text: string, pictures?: Uint8Array[]) => void;
	/** Ends what it's at. */
	stop: () => void;
};

export type Agent = {
	id: AgentId;
	/** Whether its tool runs commands, which can go on after it's done. */
	runsCommands: boolean;
	/** Where its tool goes. A Mac that can't find that has no internet. */
	host: string;
	/** Why it can't be asked now, or nothing when it can. */
	problem: () => Promise<Problem | undefined>;
	start: (setting: Setting) => Session;
};
