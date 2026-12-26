// The app itself, with no window on the screen: three versions changed at once, each looked over, then killed as C is.
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { delimiter, join, resolve } from 'node:path';
import { _electron } from '@playwright/test';
import { button, files, fill, kept, letter, out, type Running, settled } from './app.ts';
let wrong = 0; const say = (is: unknown, what: string) => { if (!is) wrong++; console.log(`${is ? 'ok   ' : 'WRONG'} ${what}`); };
const wait = (time: number) => new Promise((done) => setTimeout(done, time));
const until = async (is: () => unknown, time = 40_000) => { for (const from = Date.now(); Date.now() - from < time; ) { try { if (await is()) return true; } catch {} await wait(100); } return false; };
const start = async (data: string) => { const env = { ...process.env, ARTIFACTS_DATA: data, ARTIFACTS_HEADLESS: '1', TRIAL_HEARD: `${data}.heard`, PATH: [resolve('trial/bin'), process.env.PATH].join(delimiter) } as Record<string, string>; const app = await _electron.launch({ args: ['.'], env }); const page = await app.firstWindow(); await page.waitForURL(/127/); await settled(page); return { app, page }; };
const chat = async (page: Awaited<ReturnType<typeof start>>['page']) => (await page.getByRole('region', { name: 'Chat with your agent' }).innerText()).replace(/\s+/g, ' ');
async function whole() {
	const data = join(out, 'data-changing'); mkdirSync(data, { recursive: true }); fill(data, 'three'); const at = { data } as Running; const before = files(at); const { app, page } = await start(data);
	await letter(page, 'B').click(); await page.getByRole('textbox', { name: /^Message to/ }).fill('Please mend it: make the prices bigger in all three'); await page.keyboard.press('Enter');
	say(await until(async () => (await button(page, 'C is now v2').count()) === 1), 'all three changed'); await until(async () => (await button(page, 'Stop').count()) === 0);
	const heard = readFileSync(`${data}.heard`, 'utf8').trim().split('\n').map((line) => JSON.parse(line) as { asked: string; pictures: number }); const looks = heard.filter(({ asked }) => asked.includes('It opened your page'));
	say(['index.html', 'A.html', 'C.html'].every((file) => looks.some(({ asked, pictures }) => asked.includes(`page, ${file},`) && pictures > 0)), `looked over: ${looks.map(({ asked, pictures }) => `${/page, (\S+),/.exec(asked)?.[1]} with ${pictures}`).join(', ')}`);
	const after = files(at); say(Object.entries(before).every(([name, text]) => after[name] === text) && ['A/2', 'B/4', 'C/2'].every((one) => after[one]?.includes('mended') && after[one].includes(`data-version="${one[0]}"`)), `made: ${Object.keys(after).filter((one) => !(one in before)).join()}, each mended in its own page`); await app.close();
}
async function killed() {
	const data = join(out, 'data-killed'); mkdirSync(data, { recursive: true }); fill(data, 'three'); const at = { data } as Running; const before = files(at); let { app, page } = await start(data);
	await letter(page, 'B').click(); await page.getByRole('textbox', { name: /^Message to/ }).fill('Please slowly make the prices bigger in all three'); await page.keyboard.press('Enter');
	say(await until(() => existsSync(`${data}.heard`) && readFileSync(`${data}.heard`, 'utf8').includes('page, A.html,')), 'A is being looked over'); say(!('A/2' in files(at)), 'and isn’t saved yet'); app.process().kill('SIGKILL'); await wait(1500); ({ app, page } = await start(data));
	await until(async () => (await chat(page)).includes('wasn’t changed'), 8000); const after = files(at); say(Object.keys(after).filter((one) => !(one in before)).sort().join() === 'A/2,B/4', `killed then, it's there as it opens again: ${Object.keys(after).filter((one) => !(one in before)).join()}`);
	const said = await chat(page); say(['B is now v4', 'A is now v2', 'Its check at every size was cut short.', 'C wasn’t changed.'].every((one) => said.includes(one)), `the chat: ${said.slice(-420)}`); say(kept(at, 'chat.json')?.finished === undefined, 'nothing is left over');
	await button(page, 'Ask again').click(); say(await until(() => 'C/2' in files(at)), 'Ask again does C'); await until(async () => (await button(page, 'Stop').count()) === 0); say(!('A/3' in files(at)) && !('B/5' in files(at)), `and C alone: ${Object.keys(files(at)).join()}`); await app.close();
}
/** Cut as B is looked over: nothing after it is begun. */
async function checked(name: string, words: string, says: string[], cuts?: (page: Awaited<ReturnType<typeof start>>['page']) => Promise<unknown>) {
	const data = join(out, `data-${name}`); mkdirSync(data, { recursive: true }); fill(data, 'three'); const at = { data } as Running; const before = files(at); const { app, page } = await start(data);
	await letter(page, 'B').click(); await page.getByRole('textbox', { name: /^Message to/ }).fill(words); await page.keyboard.press('Enter');
	const heard = () => (existsSync(`${data}.heard`) ? readFileSync(`${data}.heard`, 'utf8') : ''); say(await until(() => heard().includes('page, index.html,')), `${name}: B is being looked over`); await cuts?.(page);
	say(await until(async () => (await chat(page)).includes('weren’t changed'), 20_000), `${name}: it’s over`); await until(async () => (await button(page, 'Stop').count()) === 0); const said = await chat(page); say(says.every((one) => said.includes(one)), `${name}, the chat: ${said.slice(-330)}`);
	say(!heard().includes('Now change version'), `${name}: A was never begun`); say(Object.keys(files(at)).filter((one) => !(one in before)).join() === 'B/4', `${name}: made ${Object.keys(files(at)).filter((one) => !(one in before)).join()}`); await app.close();
}
await Promise.all([whole(), killed(), checked("stopped", "Make the prices bigger in all three, slow check", ["B is now v4", "You stopped this. B stays. A and C weren’t changed."], async (page) => { await wait(900); await button(page, "Stop").click(); }), checked("limit", "Make the prices bigger in all three, limit in its check", ["B is now v4", "B stays. A and C weren’t changed."])]);
console.log(wrong ? `\n${wrong} went wrong` : '\nAll as it should be'); process.exit(wrong ? 1 : 0);
