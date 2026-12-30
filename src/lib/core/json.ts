import type { IncomingMessage, ServerResponse } from 'node:http';

export const answer = (response: ServerResponse, status: number, says: unknown) => {
	response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
	response.end(JSON.stringify(says));
};

/** All that a request holds. Nothing when that's over `most` bytes. */
export async function readBody(
	request: IncomingMessage,
	most: number,
): Promise<Buffer | undefined> {
	const parts: Buffer[] = [];
	let size = 0;
	for await (const part of request) {
		size += part.length;
		// Read to its end all the same, or the answer wouldn't get through.
		if (size <= most) parts.push(part);
	}
	return size > most ? undefined : Buffer.concat(parts);
}

/** The fields of a request's JSON. None when it isn't any, or is over `most` bytes. */
export async function readFields(
	request: IncomingMessage,
	most: number,
): Promise<Record<string, unknown>> {
	const body = await readBody(request, most);
	if (!body) return {};
	try {
		return Object(JSON.parse(body.toString('utf8')));
	} catch {
		return {};
	}
}
