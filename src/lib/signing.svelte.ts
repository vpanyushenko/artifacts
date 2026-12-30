import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import { signedIn, toSign } from './core/signed.ts';

const inBrowser = 'artifacts-signing';

/** So much is hashed in one go, in bytes. A finger on the screen doesn't wait for the rest. */
const atOnce = 512 * 1024;

/** The SHA-256 of `bytes`, in hex. What fits in one go is done before a page that's closing is gone. */
async function hashOf(bytes: Uint8Array) {
	const hash = sha256.create();
	for (let from = 0; from < bytes.length; from += atOnce) {
		if (from) await new Promise((done) => setTimeout(done));
		hash.update(bytes.subarray(from, from + atOnce));
	}
	return bytesToHex(hash.digest());
}

type Change = {
	method: string;
	headers: Record<string, string>;
	body: string;
	keepalive?: boolean;
	signal?: AbortSignal;
};

/**
 * Signs what this window changes. Over the Wi-Fi others can read all that's sent, so the key is never
 * sent itself: a phone has it from the end of the code it scanned, and keeps it in its browser until
 * phones are turned off. On the Mac nobody can read along, and nothing is signed.
 */
class Signing {
	readonly #isNeeded = typeof location !== 'undefined' && location.hostname !== '127.0.0.1';
	#key = $state.raw<string>();
	/** Whether the browser had no room to keep it. What's kept there isn't this one then. */
	#isOnlyHere = false;

	constructor() {
		if (!this.#isNeeded) return;
		this.#look();
		// Scanned again in another tab.
		addEventListener('storage', this.#look);
		document.addEventListener('visibilitychange', this.#look);
	}

	/** Whether this window can change anything. One that can't still shows it all. */
	get can() {
		return !this.#isNeeded || this.#key !== undefined;
	}

	#look = () => {
		if (this.#isOnlyHere) return;
		try {
			this.#key = localStorage.getItem(inBrowser) ?? undefined;
		} catch {
			// With storage shut off it holds until the page is loaded again.
		}
	};

	/** Takes the key out of the address, where it's after the `#`. */
	take() {
		const [, key] = this.#isNeeded ? (location.hash.match(/^#([\w-]{22})$/) ?? []) : [];
		if (!key) return;
		history.replaceState(history.state, '', location.pathname + location.search);
		this.#key = key;
		try {
			localStorage.setItem(inBrowser, key);
		} catch {
			this.#isOnlyHere = true;
		}
	}

	/** Phones were turned off, or `key` is from before they were. */
	forget(key = this.#key) {
		if (!key) return;
		if (this.#key === key) {
			this.#key = undefined;
			this.#isOnlyHere = false;
		}
		try {
			// Another tab can have a newer one there by now.
			if (localStorage.getItem(inBrowser) === key) localStorage.removeItem(inBrowser);
		} catch {}
	}

	/** `fetch`, for what changes something. Rejected when this window can't. */
	fetch = async (address: string, change: Change): Promise<Response> => {
		if (!this.#isNeeded) return fetch(address, change);
		const key = this.#key;
		if (!key) throw new Error('There is no key here to sign this with.');
		const { pathname, search } = new URL(address, location.href);
		const path = pathname + search;
		const bytes = new TextEncoder().encode(change.body);
		const body = await hashOf(bytes);
		// `randomUUID` and the browser's own signing aren't there without https.
		const once = bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
		const text = toSign({ method: change.method, path, once, body });
		const signature = bytesToHex(hmac(sha256, utf8ToBytes(key), utf8ToBytes(text)));
		const headers = { ...change.headers, [signedIn]: `${once}.${body}.${signature}` };
		const answer = await fetch(path, { ...change, headers, body: bytes });
		if (answer.status === 401) this.forget(key);
		return answer;
	};
}

export const signing = new Signing();
