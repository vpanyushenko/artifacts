// How a request that changes something says who it's from, where others on the network can read along:
// it's signed with a key that never goes over it. The page signs it (../signing.svelte.ts), and the
// server checks that (server/signed.ts).

/** The header that has it, as `once.body.signature`. */
export const signedIn = 'x-artifacts-signed';

type Signed = {
	method: string;
	/** Its path, with what's after a `?`, as it's sent. */
	path: string;
	/** What no other request has, so that this one sent again is known for it. */
	once: string;
	/** The SHA-256 of what's in it, in hex. */
	body: string;
};

/** What the signature is of. None of these can hold the end of a line, so each has one reading. */
export const toSign = ({ method, path, once, body }: Signed) =>
	['artifacts', method, path, once, body].join('\n');
