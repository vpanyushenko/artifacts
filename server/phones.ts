// Lets phones on the same Wi-Fi in, from when that's asked for in the app until it's turned off or
// the app quits. They have a server of their own, at this Mac's address there, with two keys of its own.
// All of it goes over the Wi-Fi as it is, for others there to read. One key is sent with each request,
// and only shows things. The other never is: what changes something is signed with it (signed.ts). The
// app's own server stays on 127.0.0.1.
import { randomBytes } from 'node:crypto';
import type { RequestListener, ServerResponse } from 'node:http';
import type { Middleware } from '../src/lib/core/http.ts';
import { answer, readFields } from '../src/lib/core/json.ts';
import { checkHost, checkOrigin, inTurn, makeKeys } from './guard.ts';
import { hashOf } from './kept.ts';
import { type Running, serve } from './listen.ts';
import { addresses, addressNow } from './network.ts';
import { checkSigned, type Signs } from './signed.ts';

/** What the app's page is told of it. */
export type PhonesNow =
	/** There's no letting them in, as with `bun run dev`. */
	| { is: 'none' }
	/** `why` it isn't on: there's no Wi-Fi, or this Mac went to another one since. */
	| { is: 'off'; why?: 'no network' | 'moved' }
	/**
	 * `key` shows things, and what changes them is signed with `signing`. `away`: the Wi-Fi is gone for
	 * now. It goes on by itself once that's back.
	 */
	| { is: 'on'; origin: string; key: string; signing: string; count: number; away?: true };

type On = {
	address: string;
	key: string;
	hash: string;
	signs: Signs;
	server?: Running;
	gone: number;
};

/**
 * How often this Mac's address is looked at, and how many looks in a row it can be gone before another
 * one counts. A Mac that slept takes a moment to have it back, however long that was.
 */
const looksEvery = 2000;
const goneFor = 5;
/** A page that's loaded again is gone for less than this. */
const linger = 3000;

/** All a phone's page asks for. The app's own page and its chat aren't there, nor is this switch. */
const forPhones = /^\/(open|_app|page|prototypes|going)\/|^\/(feed|unsent|going)$/;
const within: Middleware = ({ url = '' }, response, next) => {
	const path = url.replace(/\?.*$/s, '');
	// One with `..` in it leads elsewhere, and no browser asks for it so.
	if (forPhones.test(path) && new URL(path, 'http://phone').pathname === path) return next();
	response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
	response.end('There is nothing here.');
};

const old = `<!doctype html>
<html lang="en">
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<meta name="color-scheme" content="light dark">
	<title>artifacts</title>
	<style>
		body { display: grid; min-height: 100dvh; margin: 0; padding: 1.5rem; box-sizing: border-box; place-content: center; font: 1rem/1.5 system-ui, sans-serif; text-align: center; text-wrap: balance; }
		h1 { margin: 0 0 0.25rem; font-size: 1.25rem; }
		p { margin: 0; }
	</style>
	<h1>Scan the code again</h1>
	<p>This one has stopped working. On the Mac, press “Open on a phone” in artifacts, and scan the one that shows.</p>
</html>
`;
const refuse = (response: ServerResponse) => {
	response.writeHead(403, {
		'content-type': 'text/html; charset=utf-8',
		'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'",
		'cache-control': 'no-store',
	});
	response.end(old);
};

export type Phones = ReturnType<typeof openPhones>;

/**
 * `pages` serves the app's pages, and `steps` what's in front of them for whoever has the key.
 * Without `pages` there's no letting phones in.
 */
export function openPhones(steps: Middleware[], pages?: RequestListener) {
	let on: On | undefined;
	let now: PhonesNow = { is: pages ? 'off' : 'none' };
	const followers = new Set<(now: string) => void>();
	const say = (next: PhonesNow) => {
		if (JSON.stringify(next) === JSON.stringify(now)) return;
		now = next;
		for (const follower of followers) follower(JSON.stringify(now));
	};

	/** The feeds phones have open, each with where it's from. */
	const feeds = new Map<ServerResponse, string>();
	const tell = () => {
		if (!on) return;
		const { address, key, signs, server } = on;
		say({
			is: 'on',
			origin: server?.url ?? (now.is === 'on' ? now.origin : `http://${address}`),
			key,
			signing: signs.key,
			count: new Set(feeds.values()).size,
			...(!server && { away: true }),
		});
	};
	const count: Middleware = (request, response, next) => {
		if (request.url === '/feed' && request.method === 'GET') {
			feeds.set(response, request.socket.remoteAddress ?? '');
			tell();
			response.on('close', () => {
				feeds.delete(response);
				setTimeout(tell, linger).unref();
			});
		}
		next();
	};

	const keys = makeKeys({ hasKey: (key) => hashOf(key) === on?.hash }, refuse);
	const inFront = inTurn([checkHost, within, keys.check, checkOrigin, count]);
	const behind = inTurn(steps);
	const open = (address: string, port: number) =>
		serve(
			(request, response) =>
				inFront(request, response, () =>
					checkSigned(request, response, on?.signs, (read) =>
						behind(read, response, () => pages?.(read, response)),
					),
				),
			port,
			address,
		);

	let looking: ReturnType<typeof setInterval> | undefined;

	async function turnOn(port: number) {
		if (on || !pages) return;
		const address = await addressNow();
		if (!address) return say({ is: 'off', why: 'no network' });
		// The same port as the app's own has there, when it's free, or any.
		const server = await open(address, port).catch((error: NodeJS.ErrnoException) => {
			if (error.code !== 'EADDRINUSE') throw error;
			return open(address, 0);
		});
		const key = randomBytes(24).toString('base64url');
		// As short as is safe, so the code stays easy to scan.
		const signs = { key: randomBytes(16).toString('base64url'), came: new Set<string>() };
		on = { address, key, hash: hashOf(key), signs, server, gone: 0 };
		looking = setInterval(() => turn(look), looksEvery);
		looking.unref();
		tell();
	}

	async function turnOff(why?: 'moved') {
		const was = on;
		if (!was) return;
		// Its keys open and sign nothing from here on.
		on = undefined;
		clearInterval(looking);
		// Each phone is told, so it doesn't take the app for closed.
		const told = [...feeds.keys()].map(
			(feed) => new Promise<void>((done) => feed.end('event: over\ndata: over\n\n', done)),
		);
		await Promise.race([Promise.all(told), new Promise((done) => setTimeout(done, 300))]);
		await was.server?.stop();
		feeds.clear();
		say({ is: 'off', ...(why && { why }) });
	}

	/** The Mac sleeps, loses its Wi-Fi, or is taken to another one. */
	async function look() {
		if (!on) return;
		const all = addresses();
		if (all.some(({ address }) => address === on?.address)) {
			on.gone = 0;
			if (on.server || now.is !== 'on') return;
			// Its link has the port, so on another one it would be of no use.
			on.server = await open(on.address, Number(new URL(now.origin).port)).catch(() => undefined);
			return on.server ? tell() : turnOff('moved');
		}
		on.gone += 1;
		if (on.server) {
			const { server } = on;
			on.server = undefined;
			await server.stop();
			tell();
		}
		// On another Wi-Fi it's to be asked for again: that can be a café's.
		if (all.length && on.gone > goneFor) await turnOff('moved');
	}

	/** One thing at a time, whoever asks. */
	let last: Promise<unknown> = Promise.resolve();
	const turn = <T>(what: () => Promise<T>): Promise<T> => {
		const next = last.then(what);
		last = next.catch((error) => console.error('Letting phones in went wrong:', error));
		return next;
	};

	return {
		/** Lets them in, at `port` when that's free, with a new key. */
		on: (port: number) => turn(() => turnOn(port)),
		/** Cuts off every phone. */
		off: () => turn(() => turnOff()),
		/** Calls `follower` with how it stands, as JSON, now and after each change, until the function it gives back is called. */
		follow(follower: (now: string) => void) {
			followers.add(follower);
			follower(JSON.stringify(now));
			return () => followers.delete(follower);
		},
	};
}

/** For this Mac alone: `GET /phones` follows how it stands, and `POST /phones`, `{ on }`, turns it on or off. */
export const servePhones =
	(phones: Phones): Middleware =>
	async (request, response, next) => {
		if (request.url !== '/phones') return next();
		if (request.method === 'POST') {
			try {
				const { on } = await readFields(request, 1000);
				await (on === true ? phones.on(request.socket.localPort ?? 0) : phones.off());
				return answer(response, 200, {});
			} catch (error) {
				console.error('Could not let phones in, or cut them off:', error);
				return answer(response, 500, {});
			}
		}
		response.writeHead(200, {
			'content-type': 'text/event-stream',
			'cache-control': 'no-store',
		});
		if (request.method === 'HEAD') return response.end();
		response.on(
			'close',
			phones.follow((now) => response.write(`data: ${now}\n\n`)),
		);
	};
