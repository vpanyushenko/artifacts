// @ts-nocheck
// Temporary: what the first review round found, beside the real app.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { folderOf, openApp } from './app.mjs';
import { openBrowser, wait } from './driver.mjs';

const name = process.argv[2];
const enter = '\uE007';
mkdirSync('try-shots', { recursive: true });
const data = mkdtempSync(join(tmpdir(), 'round-'));
const folder = folderOf(data);
const read = (file) =>
	existsSync(join(folder, file)) ? readFileSync(join(folder, file), 'utf8') : '';
let app = await openApp(data);
const b = await openBrowser(name);
console.log(`In ${b.version}`);

const page = readFileSync(join(folder, 'versions/1.html'), 'utf8');
writeFileSync(join(folder, 'versions/2.html'), page);
cpSync(folder, folderOf(data, 'shop'), { recursive: true });
for (const one of [1, 2]) {
	writeFileSync(
		join(folderOf(data, 'shop'), `versions/${one}.html`),
		page.replace(/<title>.*?<\/title>/, '<title>Shop</title>'),
	);
}

let failed = 0;
async function step(label, run) {
	const began = Date.now();
	try {
		console.log(`ok  ${label}: ${(await run()) ?? ''} (${Date.now() - began} ms in all)`);
	} catch (error) {
		failed += 1;
		console.log(`NO  ${label}: ${String(error.message).slice(0, 400)}`);
		console.log(
			`    ${await state().catch((e) => e.message)} ${read('unsent.json').slice(0, 300)}`,
		);
		await b.shot(`try-shots/${name}-round-NO-${failed}.png`).catch(() => {});
		await app.page
			.screenshot({ path: `try-shots/${name}-round-app-NO-${failed}.png` })
			.catch(() => {});
	}
}
const field = 'textarea[aria-label="Your comment"]';
const pin = (words) => `button[aria-label$=": ${words}"]`;
/** What shows: the address, the title, and the frame that isn't waiting. */
const state = () =>
	b.js(
		'() => [location.pathname + location.search, document.title, [...document.querySelectorAll("iframe")].map((f) => f.title.replace(/^.*, /, "") + (f.classList.contains("waiting") ? " waiting" : "")).join(), document.querySelector("p.live,p.closed,p.refused")?.className.split(" ")[0], document.querySelector(".none")?.innerText ?? "", document.querySelector("textarea")?.value ?? ""].join(" | ")',
	);
let move = 0;
const shows = (path, title, more = '') =>
	b.until(`(wait ${++move}) ${path} ${title} ${more}`, async () => {
		const [at, called, frames, , none] = (await state()).split(' | ');
		return at === path && called === title && !frames.includes('waiting') && none.includes(more);
	});
/** Picks as a person does, by clicks: Back can pass over what a page opened with nobody's click. */
const pick = async (menu, words) => {
	await b.js(
		`(menu, words) => {
			const list = document.querySelector('[role=menu][aria-label="' + menu + '"]');
			for (const old of document.querySelectorAll('[data-try]')) delete old.dataset.try;
			document.querySelector('[popovertarget="' + list.id + '"]').dataset.try = 'menu';
			[...list.querySelectorAll('[role=menuitemradio]')].find((e) => e.textContent.includes(words)).dataset.try = 'item';
		}`,
		menu,
		words,
	);
	await b.click('[data-try=menu]');
	await wait(150);
	await b.click('[data-try=item]');
};
/** Picks with no click, as nobody can while the menus are off. */
const pickAnyway = (menu, words) =>
	b.js(
		'(menu, words) => [...document.querySelectorAll(`[role=menu][aria-label="${menu}"] [role=menuitemradio]`)].find((e) => e.textContent.includes(words)).click()',
		menu,
		words,
	);
const glass = async () => {
	await b.see('.glass');
	return b.js(
		'() => { const r = document.querySelector(".glass").getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }',
	);
};
const pressAt = async (x, y) => {
	const [left, top, width, height] = await glass();
	await b.press(left + width * x, top + height * y);
	await b.see(field);
};
const back = () => b.ask('POST', '/back');
const forward = () => b.ask('POST', '/forward');
const order = 'Riverside Coffee';

let origin = '';
await step('1.3 Back and Forward keep each address’s version', async () => {
	const link = await app.link();
	origin = new URL(link).origin;
	await b.go(link);
	await b.go(`${origin}/open/order`);
	await b.see('p.live');
	const title = (await b.title()).split(' · ')[0];
	await shows('/open/order', `${title} · version 2`);
	await pick('Version', 'Version 1');
	await shows('/open/order?version=1', `${title} · version 1`);
	await pick('Prototype', 'Shop');
	await shows('/open/shop', 'Shop · version 2');
	await back();
	await shows('/open/order?version=1', `${title} · version 1`);
	await forward();
	await shows('/open/shop', 'Shop · version 2');
	await pick('Version', 'Version 1');
	await shows('/open/shop?version=1', 'Shop · version 1');
	await back();
	await shows('/open/order?version=1', `${title} · version 1`);
	await pick('Version', 'Version 2');
	await shows('/open/order', `${title} · version 2`);
	await forward();
	await shows('/open/shop?version=1', 'Shop · version 1');
	return state();
});
const title = (await app.page.title()).split(' · ')[0] || order;
await step('1.1 closed: the menus are off and say why', async () => {
	await b.go(`${origin}/open/order`);
	await b.see('p.live');
	await shows('/open/order', `${title} · version 2`);
	await pick('Prototype', 'Shop');
	await shows('/open/shop', 'Shop · version 2');
	await pick('Version', 'Version 1');
	await shows('/open/shop?version=1', 'Shop · version 1');
	await back();
	await shows('/open/order', `${title} · version 2`);
	await app.quit();
	await b.see('p.closed');
	const off = await b.js(
		'() => [...document.querySelectorAll("header button.opens")].map((e) => `${e.disabled}: ${e.title}`).join(" | ")',
	);
	if (!/^true: \S.* \| true: \S/.test(off)) throw new Error(off);
	await b.shot(`try-shots/${name}-round-closed.png`);
	return off;
});
await step('1.1 a version picked anyway while it’s closed: the one that showed stays', async () => {
	await pickAnyway('Version', 'Version 1');
	await wait(1500);
	const now = await state();
	if (!now.startsWith('/open/order?version=1 |') || !now.includes('version 2,version 1 waiting'))
		throw new Error(now);
	return now;
});
await step('1.1 it’s back: that version comes by itself, and takes a comment', async () => {
	app = await openApp(data);
	await b.see('p.live', 'Live', 15_000);
	const took = await shows('/open/order?version=1', `${title} · version 1`);
	await pressAt(0.2, 0.55);
	await b.type(field, 'After it was back');
	await b.type(field, enter);
	await app.page.waitForSelector(pin('After it was back'), { timeout: 8000 });
	return `after ${took} ms`;
});
await step('1.1 Forward while it’s closed says so, and goes on once it’s back', async () => {
	await app.quit();
	await b.see('p.closed');
	await forward();
	await b.see('.none', 'The app is closed');
	await wait(1000);
	const closed = await state();
	if (!closed.startsWith('/open/shop?version=1 |')) throw new Error(closed);
	app = await openApp(data);
	await b.see('p.live', 'Live', 15_000);
	await shows('/open/shop?version=1', 'Shop · version 1');
	await glass();
	if (await b.has('.none')) throw new Error('It still says closed.');
	return closed;
});

const kept = () =>
	b.js(
		'() => Object.entries(localStorage).filter(([k]) => k.startsWith("artifacts-unsent:")).map(([, v]) => JSON.parse(v).one.words)',
	);
const [first] = await b.tabs();
/** Does it in a tab of its own that's closed at once, and says what the browser still keeps. */
const inClosedTab = async (does) => {
	await b.tab();
	await b.go(`${origin}/open/order`);
	await b.see('p.live');
	try {
		await does();
	} finally {
		await b.ask('DELETE', '/window');
		await b.to(first);
	}
	const left = await kept();
	await wait(700);
	return left;
};
const freshTab = async () => {
	await b.tab();
	await b.go(`${origin}/open/order`);
	await b.see('p.live');
	await glass();
	await wait(1200);
	return { left: await kept(), pencils: await b.has('button[title="Go on writing"]') };
};
const leaveTab = async () => {
	await b.ask('DELETE', '/window');
	await b.to(first);
};
await step(
	'1.2 half a new comment in a closed tab, taken back in the app, stays gone',
	async () => {
		const left = await inClosedTab(async () => {
			await pressAt(0.2, 0.3);
			await b.type(field, 'Never mind');
		});
		await app.page.click('button[aria-label="Go on writing: Never mind"]');
		await app.page.waitForSelector(field);
		await app.page.press(field, 'Escape');
		await app.page.waitForSelector('button[aria-label="Go on writing: Never mind"]', {
			state: 'detached',
		});
		await wait(700);
		const now = await freshTab();
		const file = read('unsent.json');
		await leaveTab();
		if (now.pencils || now.left.length || file.includes('Never mind'))
			throw new Error(JSON.stringify({ now, file }));
		return `the closed tab had left ${JSON.stringify(left)}`;
	},
);
await step('1.2 half a change in a closed tab, saved in the app, stays saved', async () => {
	const left = await inClosedTab(async () => {
		await b.see(pin('After it was back'));
		await b.click(pin('After it was back'));
		await b.click('.words[title="Edit"]');
		await b.see(field);
		await b.type(field, ' again');
	});
	await app.page.click(pin('After it was back'));
	await app.page.click('text=Go on with your unsent change');
	await app.page.fill(field, 'After it was back twice');
	await app.page.press(field, 'Enter');
	await app.page.waitForSelector(pin('After it was back twice'));
	await wait(700);
	const now = await freshTab();
	await b.see(pin('After it was back twice'));
	await b.click(pin('After it was back twice'));
	await b.see('.words[title="Edit"]');
	const says = await b.js('() => document.querySelector(".words").innerText');
	const begun = await b.has('button.begun');
	const file = read('unsent.json');
	await leaveTab();
	if (says !== 'After it was back twice' || begun || now.left.length || file.includes('again"'))
		throw new Error(JSON.stringify({ says, begun, now, file }));
	return `the closed tab had left ${JSON.stringify(left)}`;
});
await step('half a comment in a closed tab is still there when nobody took it back', async () => {
	await inClosedTab(async () => {
		await pressAt(0.2, 0.3);
		await b.type(field, 'Keep me');
	});
	await b.tab();
	await b.go(`${origin}/open/order`);
	await b.see('button[title="Go on writing"]');
	await b.click('button[title="Go on writing"]');
	await b.see(field, 'Keep me');
	await b.js(`() => document.querySelector('${field}').focus()`);
	await b.type(field, '\uE00C');
	await b.gone('button[title="Go on writing"]');
	await leaveTab();
});
await step(
	'1.4 and 1.5 a cut in one window and more in the other, with its part gone',
	async () => {
		await b.go(`${origin}/open/order`);
		await pressAt(0.2, 0.3);
		await b.type(field, 'Make it green and larger');
		await b.type(field, enter);
		const about = pin('Make it green and larger');
		await app.page.click(about);
		await app.page.click('.words[title="Edit"]');
		await app.page.fill(field, 'Make it green');
		await b.see(about);
		await b.click(about);
		await b.click('.words[title="Edit"]');
		await b.see(field);
		await b.type(field, ', and round');
		await app.page.press(field, 'Enter');
		await b.until('the app’s', async () => read('comments.json').includes('"Make it green"'));
		const frame = await b.ask('POST', '/element', { using: 'css selector', value: 'iframe' });
		await b.ask('POST', '/frame', { id: frame });
		await b.js('() => { for (const one of document.body.children) one.style.display = "none"; }');
		await b.ask('POST', '/frame', { id: null });
		await b.gone('button[aria-label^="Comment "]');
		await b.js(
			'() => { window.keys = []; addEventListener("keydown", (e) => window.keys.push(e.key + " " + e.keyCode + (e.isComposing ? " composing" : "") + " on " + e.target.localName), true); }',
		);
		const had = await b.js('() => document.activeElement.localName + " " + document.hasFocus()');
		await b.type(field, enter);
		const byKey = await b
			.see('p.note', 'Both are here', 1500)
			.then(() => true)
			.catch(() => false);
		if (!byKey) {
			console.log(
				`    Enter didn’t save. Before it, the focus was on ${had}. Keys the page got: ${await b.js('() => JSON.stringify(window.keys)')}`,
			);
			await b.click('button[aria-label^="Save"]');
		}
		await b.see('p.note', 'Both are here');
		const words = await b.js(`() => document.querySelector('${field}').value`);
		const box = await b.js(
			`() => { const r = document.querySelector('${field}').getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); }`,
		);
		await b.shot(`try-shots/${name}-round-both.png`);
		if (words !== 'Make it green\nMake it green and larger, and round')
			throw new Error(JSON.stringify(words));
		return `${JSON.stringify(words)} at ${box}`;
	},
);
await b.quit();
await app.quit();
console.log(failed ? `${failed} failed` : 'All went well');
process.exit(failed ? 1 : 0);
