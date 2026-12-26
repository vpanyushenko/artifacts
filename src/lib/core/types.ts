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
	/** When its newest page was saved, in milliseconds. */
	changed: number;
	comments: unknown[];
};

export type Version = {
	number: number;
	/** Where its sealed page is served. It changes when the file is saved again. */
	page: string;
	/** When it was saved, in milliseconds. */
	saved: number;
};
