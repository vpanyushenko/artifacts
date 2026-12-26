// The app's own folder, with no ARTIFACTS_DATA: written by the app as main has it, read by this one, and by that one again.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { delimiter, join, resolve } from 'node:path';
import { _electron, type Page } from '@playwright/test';
import { button, inside, letter, middle, open, out, type Running, settled } from './app.ts';
let wrong = 0; const say = (is: unknown, what: string) => { if (!is) wrong++; console.log(`${is ? 'ok   ' : 'WRONG'} ${what}`); };
const until = async (is: () => unknown, time = 40_000) => { for (const from = Date.now(); Date.now() - from < time; ) { try { if (await is()) return true; } catch {} await new Promise((done) => setTimeout(done, 100)); } return false; };
const home = join(out, 'data-home'); mkdirSync(home, { recursive: true }); const data = join(home, 'artifacts');
const { ARTIFACTS_DATA: _, ...rest } = process.env; const env = { ...rest, XDG_DATA_HOME: home, ARTIFACTS_HEADLESS: '1', TRIAL_HEARD: join(out, 'data-older.heard'), PATH: [resolve('trial/bin'), process.env.PATH].join(delimiter) } as Record<string, string>;
const start = async (code: string) => { const app = await _electron.launch({ args: ['.'], cwd: resolve(code), executablePath: resolve('node_modules/electron/dist/electron'), env }); const page = await app.firstWindow(); await page.waitForURL(/127/); await settled(page); page.setDefaultTimeout(8000); return { app, page }; };
const all = () => Object.fromEntries(readdirSync(join(data, 'prototypes'), { recursive: true }).map(String).filter((one) => /versions\/.*\.html$/.test(one)).sort().map((one) => [one, readFileSync(join(data, 'prototypes', one), 'utf8')]));
const ask = async (page: Page, words: string) => { await page.getByRole('textbox', { name: /^Message to/ }).fill(words); await page.keyboard.press('Enter'); await button(page, 'Stop').waitFor(); await until(async () => (await button(page, 'Stop').count()) === 0); };
const chat = async (page: Page) => (await page.getByRole('region', { name: 'Chat with your agent' }).innerText()).replace(/\s+/g, ' ');
const names = async (page: Page) => (await page.locator('fieldset[aria-label="Version"]').getByRole('tab').allInnerTexts()).join('');
const isKept = (before: Record<string, string>) => Object.entries(before).every(([name, text]) => all()[name] === text);

// Made in a browser on main's app, as a hidden window takes no click on a prototype.
const old = spawn('bun', ['server/start.ts'], { cwd: resolve('../before'), env: { ...env, PORT: '5390' }, stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => old.kill());
const link = await new Promise<string>((done) => { let text = ''; old.stdout.on('data', (more) => { text += more; const found = /running at (\S+)/.exec(text); if (found?.[1]) done(found[1]); }); });
let page = await open({ link, origin: new URL(link).origin } as Running, '/', { viewport: { width: 1400, height: 900 } }); await ask(page, 'Another version with a map'); await ask(page, 'Make the prices bigger'); await letter(page, 'B').click();
await page.waitForTimeout(1200); const spot = await middle(page, '#pay'); await page.mouse.click(spot.x, spot.y); await page.getByRole('textbox', { name: 'Your comment' }).fill('Show the total on this button'); await page.keyboard.press('Enter'); await page.waitForTimeout(700);
const made = all(); const said = await chat(page); await page.context().close(); await new Promise<void>((done) => { old.on('exit', () => done()); old.kill(); }); let app: Awaited<ReturnType<typeof start>>['app'];
say(existsSync(join(data, 'prototypes')), `main's app wrote in its own folder, ${data.replace(home, '…')}: ${Object.keys(made).join(', ')}`);
({ app, page } = await start('.')); say((await names(page)) === 'AB', `another copy opens on the same: ${await names(page)}`); say(isKept(made), 'every page is as it was'); say((await chat(page)) === said, 'and so is the chat, word for word');
await letter(page, 'B').click(); await button(page, /^All comments/).click(); say((await page.locator('body').innerText()).includes('Show the total on this button'), 'its comment is there'); await page.keyboard.press('Escape');
await page.getByRole('textbox', { name: /^Message to/ }).waitFor(); await ask(page, 'Make the prices bigger everywhere'); const more = all(); say(isKept(made) && Object.keys(more).length === Object.keys(made).length + 2, `it changes both there: ${Object.keys(more).filter((one) => !(one in made)).join(', ')}`); await app.close();
({ app, page } = await start('../before')); say((await names(page)) === 'AB' && isKept(more), 'and the older copy opens what this one wrote'); const again = await chat(page); say(['B is now', 'A is now', 'Make the prices bigger everywhere'].every((one) => again.includes(one)), `its chat too: ${again.slice(-260)}`); void inside; await app.close();
console.log(wrong ? `\n${wrong} went wrong` : '\nAll as it should be'); process.exit(wrong ? 1 : 0);
