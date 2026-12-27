// What people are writing and haven't sent, kept beside each prototype as unsent.json, so neither a
// closed window nor a stopped app loses it. Every window hears of it as it's typed.
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { isId, readAbout, saidOn, saysAny } from './comment.ts';
import { readOwn, writeOwn } from './folder.ts';
import type { Middleware } from './http.ts';
import { answer, readFields } from './json.ts';
import type { Comment, Unsent, UnsentNow } from './types.ts';

export const unsentFile = 'unsent.json';

/** The folder for what's asked of a prototype there's none of yet. Its dot keeps it from being one. */
const fresh = '.new';

const longest = 100_000;

/** How many of those sent or taken back are still told of, for each prototype. */
const goneKept = 100;

export function readUnsent(value: unknown): Unsent | undefined {
	const { id, words, at, was, about, to } = Object(value);
	if (!isId(id) && id !== 'chat') return;
	if (typeof words !== 'string' || typeof at !== 'number') return;
	const read = about === undefined ? undefined : readAbout(about);
	if (about !== undefined && !read) return;
	return {
		id,
		words: words.slice(0, longest),
		at,
		...(typeof was === 'string' && { was: was.slice(0, longest) }),
		...(read && { about: read }),
		...(isId(to) && { to }),
	};
}

export type KeptUnsent = Awaited<ReturnType<typeof keepUnsent>>;

/** Reads what's kept for the prototypes `ids` in `root`. `isThere` says whether there's one of that id now. */
export async function keepUnsent(root: string, ids: string[], isThere: (id: string) => boolean) {
	/** By prototype, '' for one that's still to be asked for. */
	const all = new Map<string, Unsent[]>();
	for (const of of ['', ...ids]) {
		try {
			const kept: unknown = JSON.parse((await readOwn(root, of || fresh, unsentFile)) ?? '[]');
			if (Array.isArray(kept)) {
				all.set(
					of,
					kept.map(readUnsent).filter((one) => one !== undefined),
				);
			}
		} catch (error) {
			console.warn(`What was being written for ${of || 'a new prototype'} can't be read:`, error);
		}
	}

	/** Each with whether it's told what's being written to the agent. */
	const followers = new Map<(unsent: string) => void, boolean>();
	const now = (chat: boolean) => {
		const told: UnsentNow = {};
		for (const [of, some] of all) told[of] = some.filter(({ id }) => chat || id !== 'chat');
		return JSON.stringify(told);
	};

	let saving: Promise<unknown> = Promise.resolve();
	const save = (of: string) => {
		const next = saving.then(async () => {
			if (!of) await mkdir(join(root, fresh)).catch(() => undefined);
			await writeOwn(root, [of || fresh, unsentFile], JSON.stringify(all.get(of) ?? []));
		});
		saving = next.catch((error) => console.error('Could not keep what is being written:', error));
		return next;
	};

	const put = (of: string, one: Unsent) => {
		const others = (all.get(of) ?? []).filter(({ id }) => id !== one.id);
		const next = [...others, saysAny(one) ? one : { id: one.id, words: '', at: one.at }];
		const old = next.filter((each) => !saysAny(each)).slice(0, -goneKept);
		all.set(
			of,
			next.filter((each) => !old.includes(each)),
		);
		for (const [follower, chat] of followers) if (chat || one.id !== 'chat') follower(now(chat));
		return save(of);
	};

	return {
		/** What's being written for a prototype. */
		of: (of: string) => (all.get(of) ?? []).filter(saysAny),
		/**
		 * Keeps it in place of what was there, or with nothing to it takes that out. Not over a newer one,
		 * nor where that very one was sent or taken back since.
		 */
		async set(of: string, one: Unsent) {
			if (of && !isThere(of)) return false;
			const before = all.get(of)?.find(({ id }) => id === one.id);
			if (!before && !saysAny(one)) return false;
			if (before && (saysAny(before) ? before.at > one.at : before.at >= one.at)) return false;
			await put(of, one);
			return true;
		},
		/**
		 * Takes it out, once it's sent, and says so to whoever still has its words. That's even with
		 * none kept here: what was typed last can still be on its way.
		 */
		async drop(of: string, id: string) {
			const { at = 0 } = all.get(of)?.find((one) => one.id === id) ?? {};
			await put(of, { id, words: '', at: Math.max(Date.now(), at) });
		},
		/**
		 * Calls `follower` with all of it, as JSON, now and after each change, until the function it
		 * gives back is called. Without `chat`, what's being written to the agent is left out.
		 */
		follow(follower: (unsent: string) => void, chat: boolean) {
			followers.set(follower, chat);
			follower(now(chat));
			return () => followers.delete(follower);
		},
	};
}

/**
 * PUT /unsent, `{ of, unsent }`: `of` is the prototype's id, or '' for one still to be asked for.
 * Without `chat`, what's being written to the agent isn't taken.
 */
export const serveUnsent =
	(
		{
			unsent,
			commentsOf,
		}: {
			unsent: KeptUnsent;
			commentsOf: (id: string) => Comment[] | undefined;
		},
		{ chat }: { chat: boolean },
	): Middleware =>
	async (request, response, next) => {
		if (request.url !== '/unsent' || request.method !== 'PUT') return next();
		try {
			const body = await readFields(request, 1_000_000);
			const one = readUnsent(body.unsent);
			if (!one || typeof body.of !== 'string' || (one.id === 'chat' && !chat))
				return answer(response, 400, "That isn't a comment.");
			// Sent meanwhile, from here or another window: what's left of it is old.
			const all = one.about || one.to ? (commentsOf(body.of) ?? []) : [];
			const sent = all.flatMap(saidOn).some(({ id }) => id === one.id);
			answer(response, 200, { kept: !sent && (await unsent.set(body.of, one)) });
		} catch (error) {
			console.error('Could not keep what is being written:', error);
			answer(response, 500, "It couldn't be kept.");
		}
	};
