import type { IncomingMessage, ServerResponse } from 'node:http';

export const answer = (response: ServerResponse, status: number, says: unknown) => {
	response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
	response.end(JSON.stringify(says));
};

/** The fields of a request's JSON. None when it isn't any, or is over `most` bytes. */
export async function readFields(
	request: IncomingMessage,
	most: number,
): Promise<Record<string, unknown>> {
	const parts: Buffer[] = [];
	let size = 0;
	for await (const part of request) {
		size += part.length;
		// Read to its end all the same, or the answer wouldn't get through.
		if (size <= most) parts.push(part);
	}
	if (size > most) return {};
	try {
		return Object(JSON.parse(Buffer.concat(parts).toString('utf8')));
	} catch {
		return {};
	}
}
