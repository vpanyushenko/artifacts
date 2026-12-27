// Pictures of the steps, which History has standing behind the one in front. Each is taken as its step is
// kept, at the size the prototype was last seen at, or else once it's asked for. They're in a folder of
// their own, a prototype's in one there, and go with what they're of. With that folder gone, they're
// taken again.
import { randomBytes } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Scrolls } from '../frame/messages.ts';
import { stillPage } from '../frame/script.ts';
import type { Draw } from './drawing.ts';
import { type Middleware, seal, sealed } from './http.ts';
import type { Prototypes } from './prototypes.ts';
import { readPictureAddress, type Shot } from './step-picture.ts';
import type { At, Prototype } from './types.ts';

/** How many sizes a step has a picture of, the last ones it was taken at: the app, a browser and a phone each have their own. */
const mostSizes = 3;

/** How long one that couldn't be drawn is left be, in milliseconds. It can hold up the others for a while. */
const triesAgain = 60_000;

type Kept = At & { id: string; key: string; saved: number };
type Job = { picture: Promise<Uint8Array | undefined>; asks: number };

/** Every step, by where its page is. */
const stepsOf = (list: Prototype[]) =>
	new Map(
		list.flatMap(({ id, versions }) =>
			versions.flatMap(({ letter, steps }) =>
				steps.map(({ number, saved, page }): [string, Kept] => [
					page,
					{ id, version: letter, step: number, saved, key: page.split('/')[2] ?? '' },
				]),
			),
		),
	);

/** What the names of the pictures of a step's page begin with, and of any page it had. */
const pageOf = ({ version, step, saved }: Kept) => `${version}${step}-${saved}-`;
const stepOf = ({ version, step }: Kept) => `${version}${step}-`;
const nameOf = (one: Kept, { width, height, scale, dark }: Shot) =>
	`${pageOf(one)}${width}x${height}x${scale}${dark ? '-dark' : ''}.jpg`;

export async function openStepPictures(root: string, prototypes: Prototypes, draw?: Draw) {
	let steps = new Map<string, Kept>();
	/** How each prototype was last seen, by its id, and any of them. */
	const seenAt = new Map<string, Shot>();
	let lastSeen: Shot | undefined;

	/** The pages to draw, each while its picture is taken, at an address of its own. */
	const drawing = new Map<string, Kept & { scrolls: Scrolls }>();
	/** When each that couldn't be drawn was last tried, by where its page is. */
	const failed = new Map<string, number>();
	const jobs = new Map<string, Job>();
	/** One at a time: a picture opens a window, and what's deleted isn't being written. */
	let last: Promise<unknown> = Promise.resolve();
	const inTurn = <T>(does: () => Promise<T>): Promise<T> => {
		const next = last.then(does);
		last = next.catch(() => undefined);
		return next;
	};
	const filesOf = (id: string) => readdir(join(root, id)).catch(() => []);

	/** Deletes the pictures of what's gone, and what a picture cut short left. */
	async function tidy() {
		const pages = new Map<string, string[]>();
		for (const one of steps.values())
			pages.set(one.id, [...(pages.get(one.id) ?? []), pageOf(one)]);
		for (const id of await readdir(root).catch(() => [])) {
			const its = pages.get(id);
			if (!its) await rm(join(root, id), { recursive: true, force: true });
			for (const file of its ? await filesOf(id) : []) {
				const isKept = file.endsWith('.jpg') && its?.some((page) => file.startsWith(page));
				if (!isKept) await rm(join(root, id, file), { force: true });
			}
		}
	}

	/** Keeps a picture, in place of those of the page that step had before, and of the oldest size. */
	async function keep(one: Kept, name: string, picture: Uint8Array) {
		const folder = join(root, one.id);
		await mkdir(folder, { recursive: true });
		const part = join(folder, `${name}.part`);
		await writeFile(part, picture);
		await rename(part, join(folder, name));
		const its = (await filesOf(one.id)).filter((file) => file.startsWith(stepOf(one)));
		const ages = await Promise.all(
			its.map(async (file) => ({
				file,
				at: file.startsWith(pageOf(one)) ? (await stat(join(folder, file))).mtimeMs : 0,
			})),
		);
		ages.sort((a, b) => b.at - a.at);
		for (const [place, { file, at }] of ages.entries()) {
			if (!at || place >= mostSizes) await rm(join(folder, file), { force: true });
		}
	}

	/** Nothing, where nobody waits for it by its turn, and with no app to take it. */
	async function take(page: string, one: Kept, shot: Shot, scrolls: Scrolls, job: Job) {
		const name = nameOf(one, shot);
		const isTop = !scrolls.length;
		const kept = isTop && (await readFile(join(root, one.id, name)).catch(() => undefined));
		if (kept || !draw) return kept || undefined;
		return inTurn(async () => {
			const isAgain = Date.now() - (failed.get(page) ?? 0) < triesAgain;
			if (!job.asks || !steps.has(page) || isAgain) return;
			const once = randomBytes(24).toString('base64url');
			drawing.set(once, { ...one, scrolls });
			const { width, height, scale, dark } = shot;
			try {
				const picture = await draw({
					path: `/drawing/step/${once}`,
					width,
					height,
					area: { x: 0, y: 0, width, height },
					still: { scale, dark },
				});
				if (isTop && steps.has(page)) await keep(one, name, picture);
				return picture;
			} catch (error) {
				failed.set(page, Date.now());
				console.warn(`${one.id} has no picture of ${one.version}${one.step}:`, error);
			} finally {
				drawing.delete(once);
			}
		});
	}

	/** Has it taken, or waits with whoever asked before. `leave` says it's no longer waited for. */
	function ask(page: string, one: Kept, shot: Shot, scrolls: Scrolls = []) {
		const name = `${one.id}/${nameOf(one, shot)} ${JSON.stringify(scrolls)}`;
		let job = jobs.get(name);
		if (job) job.asks += 1;
		else {
			const next: Job = { asks: 1, picture: Promise.resolve(undefined) };
			next.picture = take(page, one, shot, scrolls, next).finally(() => jobs.delete(name));
			jobs.set(name, next);
			job = next;
		}
		const { picture } = job;
		const leave = () => {
			job.asks -= 1;
		};
		return { picture, leave };
	}

	let isFirst = true;
	const close = prototypes.follow((now) => {
		const was = steps;
		steps = stepsOf(JSON.parse(now));
		const isLess = [...was.keys()].some((page) => !steps.has(page));
		if (isFirst || isLess) {
			inTurn(tidy).catch((error) => console.error('Could not tidy the pictures:', error));
		}
		for (const [page, one] of steps) {
			const shot = seenAt.get(one.id) ?? lastSeen;
			if (isFirst || was.has(page) || !shot || !draw) continue;
			ask(page, one, shot).picture.catch((error) => console.warn('No picture was kept:', error));
		}
		isFirst = false;
	});

	/** `/page/<key>/B2/picture`: how that step looks. 204 where there's no picture, nor an app to take it. */
	const servePictures: Middleware = async (request, response, next) => {
		const asked = readPictureAddress(request.url);
		if (!asked) return next();
		const { page, shot, scrolls } = asked;
		const one = steps.get(page);
		const none = () => {
			response.writeHead(204, { 'cache-control': 'no-store' });
			response.end();
		};
		if (!one || !shot) return none();
		seenAt.set(one.id, shot);
		lastSeen = shot;
		const { picture, leave } = ask(page, one, shot, scrolls);
		response.on('close', leave);
		const jpeg = await picture.catch(() => undefined);
		if (!jpeg) return none();
		response.writeHead(200, {
			'content-type': 'image/jpeg',
			// Its address has when the step was saved.
			'cache-control': 'private, max-age=31536000, immutable',
			'x-content-type-options': 'nosniff',
		});
		response.end(jpeg);
	};

	/** The page a picture is taken of, sealed as it is everywhere. */
	const serveDrawing: Middleware = async (request, response, next) => {
		const [, once] = request.url?.match(/^\/drawing\/step\/([\w-]+)$/) ?? [];
		if (!once) return next();
		const one = drawing.get(once);
		const html = one && (await prototypes.page(one.key, one));
		response.writeHead(html ? 200 : 404, sealed(seal("'unsafe-inline'", "'none'")));
		response.end(html ? stillPage(html, one.scrolls) : 'This picture is taken.');
	};

	return { servePictures, serveDrawing, close };
}
