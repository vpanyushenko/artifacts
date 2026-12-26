/** What the feed says of a prototype. It crosses HTTP, so it holds plain data only. */
export type Prototype = {
	/** Its folder's name. */
	id: string;
	/** Its newest version's `<title>`, or its folder's name. */
	title: string;
	/** Oldest first, and never empty. */
	versions: Version[];
	comments: unknown[];
};

export type Version = {
	number: number;
	/** Where its sealed page is served. It changes when the file is saved again. */
	page: string;
	/** When it was saved, in milliseconds. */
	saved: number;
};
