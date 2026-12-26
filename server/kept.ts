// What the server remembers from one start to the next, so a page left open in a browser goes on by
// itself once the app is back: its port, the keys it gave out, what its prototypes' addresses
// are made from, and whether it told that comments go by themselves.
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** A key as the file has it: reading the file opens nothing. */
type KeptKey = { hash: string; made: number };

const days = 24 * 60 * 60 * 1000;
/** How long a link's key works, in seconds, as its cookie has it. */
export const keyLasts = (30 * days) / 1000;
const most = 200;

export const hashOf = (key: string) => createHash('sha256').update(key).digest('base64url');

export type Kept = ReturnType<typeof openKept>;

export function openKept(data: string) {
	const file = join(data, 'server.json');
	let port: number | undefined;
	let secret = randomBytes(24).toString('base64url');
	let keys: KeptKey[] = [];
	let told = false;
	try {
		const kept = JSON.parse(readFileSync(file, 'utf8'));
		if (Number.isInteger(kept.port) && kept.port > 0 && kept.port < 65_536) port = kept.port;
		if (typeof kept.secret === 'string' && kept.secret.length >= 32) secret = kept.secret;
		told = kept.told === true;
		if (Array.isArray(kept.keys)) {
			keys = kept.keys.filter(
				(one: KeptKey) => typeof one?.hash === 'string' && typeof one.made === 'number',
			);
		}
	} catch {
		// None yet, or one that can't be read: every link starts anew.
	}
	const works = ({ made }: KeptKey) => Date.now() - made < 30 * days;

	const save = () => {
		mkdirSync(data, { recursive: true });
		const part = `${file}.${process.pid}.part`;
		writeFileSync(part, JSON.stringify({ port, secret, keys, told }), { mode: 0o600 });
		renameSync(part, file);
	};

	return {
		/** The port it had the last time, for the pages still open there. */
		get port() {
			return port;
		},
		set port(now) {
			if (now === port) return;
			port = now;
			save();
		},
		/** Whether the person was ever told that comments go by themselves. */
		get told() {
			return told;
		},
		set told(now) {
			if (now === told) return;
			told = now;
			save();
		},
		secret,
		newKey() {
			const key = randomBytes(24).toString('base64url');
			keys = [...keys.filter(works), { hash: hashOf(key), made: Date.now() }].slice(-most);
			save();
			return key;
		},
		hasKey(key: string) {
			const hash = hashOf(key);
			return keys.some((one) => one.hash === hash && works(one));
		},
	};
}
