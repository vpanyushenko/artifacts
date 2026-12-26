import type { IncomingMessage, ServerResponse } from 'node:http';
import { addFrameScript } from '../frame/script.ts';
import { beatsEvery } from './beat.ts';
import type { Prototypes } from './prototypes.ts';

/** Answers the request, or hands it on with `next`. */
export type Middleware = (
	request: IncomingMessage,
	response: ServerResponse,
	next: () => void,
) => void;

// What seals a prototype's page, wherever it's opened. `sandbox` gives it an origin of its own, so
// it can't reach the app's page or cookies even in a tab by itself. `default-src 'none'` keeps it
// off the network: what it shows is in its own HTML. A form works for the page's own script, and
// `form-action 'none'` keeps it from sending anything. WebRTC isn't under that policy. Chrome shuts it
// by the header below; for other browsers the script added to the page does (frame/shut.ts); and the
// app's own window lets none out (app/main.ts).
export const seal = (scripts: string, shownBy: string) =>
	[
		'sandbox allow-scripts allow-forms',
		"default-src 'none'",
		`script-src ${scripts}`,
		"style-src 'unsafe-inline'",
		'img-src data: blob:',
		'media-src data: blob:',
		'font-src data:',
		"base-uri 'none'",
		"form-action 'none'",
		`frame-ancestors ${shownBy}`,
	].join('; ');

/** What a prototype's page is sent with. */
export const sealed = (policy: string) => ({
	'content-type': 'text/html; charset=utf-8',
	'content-security-policy': policy,
	// No connection of any kind, WebRTC's too: https://developer.chrome.com/blog/connection-allowlist-announcement
	'connection-allowlist': '()',
	'cache-control': 'no-store',
	'referrer-policy': 'no-referrer',
	'x-content-type-options': 'nosniff',
	'x-dns-prefetch-control': 'off',
});

/** `/page/<key>/B2` is v2 of B, `/page/<key>/draft` what an agent is at, and `/page/<key>/draft-C` a new version. */
const pageAddress = /^\/page\/([\w-]+)\/(?:([A-Z]{1,2})(\d+)|draft(?:-([A-Z]{1,2}))?)(?:\?|$)/;

/** The prototypes' own pages. Each address holds its prototype's key, so these need no other. */
export const servePages =
	(prototypes: Prototypes): Middleware =>
	async (request, response, next) => {
		const [, key, version, step, drafted] = request.url?.match(pageAddress) ?? [];
		if (!key) return next();
		const which = version ? { version, step: Number(step) } : { drafted };
		const html = await prototypes.page(key, which);
		const policy = seal("'unsafe-inline'", "'self'");
		response.writeHead(html === undefined ? 404 : 200, sealed(policy));
		response.end(html === undefined ? 'This page is gone.' : addFrameScript(html));
	};

/** Calls `follower` with how something stands, as JSON, now and after each change, until the function it gives back is called. */
type Follow = (follower: (now: string) => void) => () => void;

/**
 * The live feed: every prototype, now and after each change, as `unsent` what's being written, and as
 * `going` how the comments that aren't sent yet stand. A reader that lost it is up to date once it's
 * back. Without `chat`, what's being written to the agent isn't told.
 */
export const serveFeed =
	(prototypes: Prototypes, going: { follow: Follow }, { chat }: { chat: boolean }): Middleware =>
	(request, response, next) => {
		if (request.url !== '/feed') return next();
		response.writeHead(200, {
			'content-type': 'text/event-stream',
			'cache-control': 'no-store',
		});
		// Only asked whether it would be let in.
		if (request.method === 'HEAD') return response.end();
		// One that was ended here can take a while to close, as to a phone that's asleep.
		const tell = (news: string) => {
			if (!response.writableEnded) response.write(`${news}\n\n`);
		};
		// The first at once, so that whoever reads it knows to listen for more.
		const beat = () => tell('event: beat\ndata: on');
		beat();
		const beating = setInterval(beat, beatsEvery);
		const leaves = [
			prototypes.unsent.follow((now) => tell(`event: unsent\ndata: ${now}`), chat),
			prototypes.follow((now) => tell(`data: ${now}`)),
			going.follow((now) => tell(`event: going\ndata: ${now}`)),
		];
		response.on('close', () => {
			clearInterval(beating);
			for (const leave of leaves) leave();
		});
	};
