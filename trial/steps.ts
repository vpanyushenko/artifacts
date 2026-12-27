// Versions with as many steps as asked, and a server on them. A page of Chromium's stands in for the app, to take pictures.
import { type ChildProcess, spawn } from 'node:child_process';
import { mkdirSync, utimesSync, writeFileSync } from 'node:fs';
import { delimiter, join, resolve } from 'node:path';
import { type Browser, chromium } from '@playwright/test';
import { out } from './app.ts';

const goods = [['Flat white', 'Oat milk · $4.80', '#c79c70'], ['Cold brew', 'Large · $5.20', '#5b3a22'], ['Almond croissant', 'Warmed · $4.10', '#e8b873'], ['Banana bread', 'One slice · $3.60', '#d9a441'], ['Cortado', 'Double · $4.20', '#a9764a'], ['Matcha latte', 'Whole milk · $5.60', '#9dbf6b'], ['Lemon tart', 'Small · $4.90', '#f2d25c'], ['Iced tea', 'Peach · $3.90', '#e58f5a']];
const css = '*{box-sizing:border-box;margin:0}body{background:#fff;color:#171717;font:16px/1.45 system-ui,sans-serif;min-height:100dvh}main{display:grid;gap:18px;padding:20px 24px 0}h1{font-size:24px;line-height:1.25}small{display:block;color:#5c5c5c;font-size:14px}.map{display:block;width:100%;border-radius:14px}.goods{display:grid;gap:0 32px}.two{grid-template-columns:1fr 1fr}.row{display:flex;align-items:center;gap:14px;min-height:72px;border-bottom:1px solid #ececec}.row i{width:46px;height:46px;flex:none;border-radius:10px;background:var(--c)}.row b{display:block}button{margin-left:auto;min-height:44px;padding:0 18px;border:0;border-radius:10px;background:#f4f4f3;font:600 15px/1 system-ui,sans-serif;color:inherit}footer{position:sticky;bottom:0;padding:14px 24px 18px;background:#fff;border-top:1px solid #ececec}#pay{width:100%;margin:0;background:var(--pay);color:#fff;min-height:50px}@media(max-width:480px){.two{grid-template-columns:1fr}}';
const map = (height: number) => `<svg class="map" style="height:${height}px" viewBox="0 0 640 150" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Map"><path fill="#edfaf3" d="M0 0h640v150H0z"/><path fill="#fff" d="M0 58h640v14H0zM140 0h14v130h-14zM330 0h14v150h-14zM500 0h14v112h-14z"/><path fill="#c5d9f9" d="M400 150c70-24 130-50 180-44 24 3 44 8 60 14v30z"/><circle cx="337" cy="65" r="10" fill="#2f6339"/><circle cx="337" cy="65" r="4" fill="#fff"/></svg>`;
type Look = { title?: string; when?: string; height?: number; photos?: boolean; two?: boolean; pay?: string };
export const page = ({ title = 'Riverside Coffee', when = '', height = 0, photos = false, two = false, pay = '#2f6339' }: Look, more = '') => `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Riverside Coffee</title><style>${css}${more}</style></head><body style="--pay:${pay}"><main><div><h1>${title}</h1>${when ? `<small>${when}</small>` : ''}</div>${height ? map(height) : ''}<div class="goods ${two ? 'two' : ''}">${goods.map(([name, about, color]) => `<div class="row">${photos ? `<i style="--c:${color}"></i>` : ''}<div><b>${name}</b><small>${about}</small></div><button aria-label="Add ${name}">Add</button></div>`).join('')}</div><label>A note for the shop <input id="note" style="min-height:44px;padding:0 10px;border:1px solid #bbb;border-radius:8px;font:inherit"></label></main><footer><button id="pay">Check out</button></footer></body></html>`;
const soon = 'Pickup in 8 minutes';
const looks: [string, Look, string][] = [
	['A pickup page for a coffee shop', { title: 'Coffee', pay: '#444' }, 'A list of drinks and a button to check out.'],
	['Use the shop’s name and its green', {}, 'The name is at the top, and the button is green.'],
	['Show where to pick it up', { height: 230 }, 'There is a map under the name now.'],
	['Say when it’s ready', { height: 230, when: soon }, 'It says how long until pickup.'],
	['Make the map smaller, it takes half the screen on a phone', { height: 110, when: soon }, 'The map is half as tall.'],
	['Add photos', { height: 110, when: soon, photos: true }, 'Each drink has its photo.'],
	['Two in a row', { height: 110, when: soon, photos: true, two: true }, 'The drinks are in two columns where there is room.'],
];
const hues = ['#2f6339', '#1d4ed8', '#9a3412', '#6d28d9', '#0f766e', '#be123c'];
export const lookOf = (step: number, count: number) => {
	const [asked, look, did] = looks[step - 1] ?? [`Try another color for the button, number ${step}`, { ...looks[6][1], pay: hues[step % hues.length], title: `Riverside Coffee ${step}` }, `The button is ${hues[step % hues.length]}.`];
	return { asked, look: count < 1 ? {} : look, did };
};

type Steps = { count: number; several?: boolean; page?: (step: number, look: Look) => string };
export function fill(data: string, { count, several = false, page: make = (_, look) => page(look) }: Steps) {
	const folder = join(data, 'prototypes/order');
	const letter = several ? 'B' : 'A';
	const hour = 3_600_000;
	const put = (path: string, html: string, ago: number) => { const file = join(folder, 'versions', path); mkdirSync(join(file, '..'), { recursive: true }); writeFileSync(file, html); const at = (Date.now() - ago * hour) / 1000; utimesSync(file, at, at); };
	const ago = (step: number) => 0.2 + (count - step) * 1.7;
	const turns = [];
	if (several) { put('1.html', page({ pay: '#171717' }), 90); put('C/1.html', page({ height: 320, pay: '#1d4ed8' }), 90); }
	for (let step = 1; step <= count; step++) {
		const { asked, look, did } = lookOf(step, count);
		put(`${several ? 'B/' : ''}${step}.html`, make(step, look), ago(step));
		turns.push({ id: `turn-${step}`, claude: 'claude', agent: 'claude', state: 'done', ask: asked, said: [did], ...(step > 1 && { on: { version: letter, step: step - 1 } }), made: [{ version: letter, step, said: 1 }], began: Date.now() - ago(step) * hour });
	}
	const keep = (name: string, what: unknown) => writeFileSync(join(folder, name), JSON.stringify(what, null, '\t'));
	keep('versions.json', several ? { A: { is: 'A plain list' }, B: { is: 'With a map' }, C: { is: 'The map first' } } : {});
	keep('comments.json', []);
	keep('chat.json', { sessions: {}, turns });
	writeFileSync(join(data, 'server.json'), JSON.stringify({ told: true }));
}

let port = 5400;
let drawer: Browser | undefined;
export type Server = { link: string; origin: string; data: string; drawn: { path: string; width: number; height: number; still: { scale: number; dark: boolean }; ms: number }[]; stop: (how?: 'SIGKILL') => Promise<void>; again: () => Promise<Server> };
/** `draws`: whether an app is there to take pictures. */
export async function serve(steps: Steps, { draws = true, code = '.', data = join(out, `data-${port}`), at = port++, isFilled = false } = {}): Promise<Server> {
	mkdirSync(data, { recursive: true });
	if (!isFilled) fill(data, steps);
	const env = { ...process.env, PATH: [resolve('trial/bin'), process.env.PATH].join(delimiter), ARTIFACTS_DATA: data, PORT: String(at), TRIAL_HEARD: `${data}.heard` };
	const child: ChildProcess = spawn('bun', ['server/start.ts'], { cwd: resolve(code), env, stdio: draws ? ['ignore', 'pipe', 'inherit', 'ipc'] : ['ignore', 'pipe', 'inherit'], serialization: 'json' });
	process.on('exit', () => child.kill());
	const link = await new Promise<string>((done, fail) => {
		let text = '';
		child.stdout?.on('data', (more) => { text += more; const found = /running at (\S+)/.exec(text); if (found?.[1]) done(found[1]); });
		child.on('exit', (how) => fail(new Error(`The server ended: ${how}`)));
	});
	const { origin } = new URL(link);
	const drawn: Server['drawn'] = [];
	child.on('message', async (asked: any) => {
		if (!asked.draw) return child.send({ ask: asked.ask, error: 'Only draws' });
		const { path, width, height, area, still } = asked.draw;
		const began = Date.now();
		drawer ??= await chromium.launch();
		const context = await drawer.newContext({ viewport: { width, height }, deviceScaleFactor: still?.scale ?? 2, colorScheme: still?.dark ? 'dark' : 'light', reducedMotion: 'reduce' });
		try {
			const tab = await context.newPage();
			await tab.goto(`${origin}${path}`);
			const isDrawn = await tab.evaluate(() => (window as any).drawn);
			if (still && !isDrawn) throw new Error('not drawn');
			const picture = await tab.screenshot({ clip: area, ...(still ? { type: 'jpeg', quality: 85 } : {}) } as any);
			drawn.push({ path, width, height, still, ms: Date.now() - began });
			if (child.connected) child.send({ ask: asked.ask, done: picture.toString('base64') });
		} catch (error) { console.log(`      not drawn: ${(error as Error).message.split('\n')[0]}`); if (child.connected) child.send({ ask: asked.ask, error: 'no' }); }
		await context.close();
	});
	const stop = (how?: 'SIGKILL') => new Promise<void>((done) => { if (child.exitCode !== null || child.signalCode) return done(); child.on('exit', () => done()); child.kill(how); });
	return { link, origin, data, drawn, stop, again: () => serve(steps, { draws, code, data, at, isFilled: true }) };
}
