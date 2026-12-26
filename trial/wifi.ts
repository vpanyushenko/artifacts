// The app itself, with phones let in, and a phone's browser at this machine's address on the network.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { delimiter, join, resolve } from 'node:path';
import { _electron, type Page } from '@playwright/test';
import { button, fill, frame, inside, kept, letter, middle, open, out, quit, type Running, row, settled, widths } from './app.ts';

let wrong = 0; const say = (is: unknown, what: string) => { if (!is) wrong += 1; console.log(`${is ? 'ok   ' : 'WRONG'} ${what}`); };
const until = async (is: () => unknown, time = 8000) => { for (const from = Date.now(); Date.now() - from < time; ) { try { if (await is()) return true; } catch {} await new Promise((done) => setTimeout(done, 80)); } return false; };
const data = join(out, 'data-wifi'); mkdirSync(data, { recursive: true }); fill(data, 'three');
const env = { ...process.env, ARTIFACTS_DATA: data, ARTIFACTS_HEADLESS: '1', TRIAL_HEARD: `${data}.heard`, PATH: [resolve('trial/bin'), process.env.PATH].join(delimiter) } as Record<string, string>;
const app = await _electron.launch({ args: ['.'], env }); const mac = await app.firstWindow(); await mac.waitForURL(/127/); await settled(mac); mac.setDefaultTimeout(8000);
const problems: string[] = []; mac.on('pageerror', (error) => problems.push(`mac: ${error.message}`));
const past = (page: Page) => button(page, /^History/); const field = (page: Page) => page.getByRole('textbox', { name: 'Your comment' });
const title = async (page: Page) => (await frame(page).getAttribute('title'))?.replace(/^.*version /, ''); const shows = (page: Page, what: string, time?: number) => until(async () => (await title(page)) === what, time);
const tabs = async (page: Page) => (await page.locator('fieldset[aria-label="Version"]').getByRole('tab').evaluateAll((ones) => ones.map((one) => one.textContent?.trim()))).join('');
const shot = (page: Page, name: string) => page.screenshot({ path: join(out, `${name}.png`) });

await letter(mac, 'B').click(); await shows(mac, 'B, v3'); await button(mac, /^Open on a phone/).click(); const code = mac.locator('svg[role="img"]').first(); await code.waitFor(); await mac.waitForTimeout(600);
await mac.locator('div:has(> svg[role="img"])').last().screenshot({ path: join(out, 'code.png') });
const link = execFileSync('zbarimg', ['-q', '--raw', join(out, 'code.png')], { encoding: 'utf8' }).trim(); const { origin, hostname } = new URL(link);
say(hostname !== '127.0.0.1' && /version=B/.test(link), `the code leads to ${link.replace(/key=.*/, 'key=…').replace(hostname, 'this machine’s address')}`); await mac.keyboard.press('Escape');
const phone = await open({ link, origin } as Running, '/', { ...widths.phone, deviceScaleFactor: 2 }); phone.on('pageerror', (error) => problems.push(`phone: ${error.message}`));

say(await shows(phone, 'B, v3'), `the phone opens on ${await title(phone)}, as the app has it, and its key is out of the address: ${!phone.url().includes('key')}`);
const box = async (one: ReturnType<typeof past>) => (await one.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
say((await box(letter(phone, 'A'))).y > 844 - 70 && (await box(past(phone))).y < 60, 'its switch is at the foot, and its history above'); await shot(phone, 'phone');
for (const [one, step] of [['A', 1], ['C', 1], ['B', 3]] as const) { await letter(phone, one).tap(); say(await shows(phone, `${one}, v${step}`), `a tap on ${one} shows ${await title(phone)}`); }
await past(phone).tap(); await row(phone, /^v2/).waitFor(); await phone.waitForTimeout(400); await shot(phone, 'phone-history'); await row(phone, /^v2/).tap(); say(await shows(phone, 'B, v2'), 'its history opens v2'); await button(phone, 'Back to B v3').tap(); say(await shows(phone, 'B, v3'), 'and one tap goes back to B v3');
say(await shows(mac, 'B, v3'), 'the app stays where it was');

// Removed in the app, with a comment half written on it on the phone.
const spot = await middle(phone, '#pay'); await phone.touchscreen.tap(spot.x, spot.y); await field(phone).fill('Half of a thought'); await phone.waitForTimeout(500); await shot(phone, 'phone-writing');
await past(mac).click(); await mac.getByRole('menuitem', { name: 'Remove B' }).click(); await mac.getByText('B is removed').waitFor();
say((await shows(phone, 'A, v1')) && (await tabs(phone)) === 'AC', `B is removed in the app: the phone has ${await tabs(phone)}, and shows ${await title(phone)}`); await phone.waitForTimeout(600); await shot(phone, 'phone-removed');
say((await field(phone).count()) === 0 && (await inside(phone).locator('body').getAttribute('data-version')) === 'A', 'what was half written on B isn’t on A');
const where = await box(frame(phone)); say(Math.abs(where.y - (await box(phone.locator('.screen'))).y) < 1 && where.y < 60, `and A is in its place, not moved up: ${Math.round(where.y)} px down`);
await button(mac, 'Undo').click(); await shows(mac, 'B, v3'); say(await until(async () => (await tabs(phone)) === 'ABC'), 'Undo in the app brings it back to the phone');
if ((await title(phone)) !== 'B, v3') await letter(phone, 'B').tap(); say(await shows(phone, 'B, v3'), 'which shows it'); await phone.waitForTimeout(600);
say((await button(phone, /^Send 3/).count()) === 1 && kept({ data } as Running, 'comments.json').some((one: { words: string; version: string }) => one.words === 'Half of a thought' && one.version === 'B'), 'with what was half written there, kept as a comment on B'); await shot(phone, 'phone-back');
// Removed as its history is open on the phone, and as an older step of it shows.
await past(phone).tap(); await row(phone, /^v2/).waitFor(); await past(mac).click(); await mac.getByRole('menuitem', { name: 'Remove B' }).click(); say(await shows(phone, 'A, v1'), `removed as its history is open there: it shows ${await title(phone)}`); await phone.waitForTimeout(500); await shot(phone, 'phone-removed-menu');
const items = await phone.getByRole('menuitem').allInnerTexts(); say(!items.length, `and that menu has ${items.length ? items.join(', ') : 'closed'}`); await button(mac, 'Undo').click(); await shows(mac, 'B, v3'); await phone.keyboard.press('Escape'); await phone.waitForTimeout(400);
// Removed on the phone itself, through what a phone may reach.
await letter(phone, 'C').tap(); await shows(phone, 'C, v1'); await past(phone).tap(); await phone.getByRole('menuitem', { name: 'Remove C' }).tap(); await phone.getByText('C is removed').waitFor(); say(await until(async () => (await tabs(mac)) === 'AB'), 'one removed on the phone goes from the app'); await button(phone, 'Undo').tap(); say(await until(async () => (await tabs(mac)) === 'ABC'), 'and its Undo there brings it back');

// A check that's cut short: said on the phone, of the right version and step.
const ask = async (words: string) => { await mac.getByRole('textbox', { name: /^Message to/ }).fill(words); await mac.keyboard.press('Enter'); }; const notice = phone.getByRole('status').filter({ hasText: 'was cut short' });
await letter(phone, 'A').tap(); await shows(phone, 'A, v1'); await letter(mac, 'B').click(); await shows(mac, 'B, v3');
await ask('Make the prices bigger, limit in its check'); await notice.waitFor({ timeout: 25_000 }); let said = (await notice.innerText()).replace(/\s+/g, ' ').trim(); say(/^B is now v4\. Its check at every size was cut short\./.test(said), `with A open, the phone says: ${said}`); await phone.waitForTimeout(400); await shot(phone, 'phone-cut-short');
const inChat = async () => (await mac.getByRole('region', { name: 'Chat with your agent' }).innerText()).replace(/\s+/g, ' '); say((await inChat()).includes('B is now v4') && (await inChat()).includes('Its check at every size was cut short.'), 'as the chat does'); await notice.getByRole('button', { name: 'Close' }).tap();
await until(async () => (await button(mac, 'Stop').count()) === 0); await ask('Another version, limit in its check'); await notice.waitFor({ timeout: 25_000 }); said = (await notice.innerText()).replace(/\s+/g, ' ').trim(); say(/^D is ready\. Its check at every size was cut short\./.test(said), `and of a new one: ${said}`); await notice.getByRole('button', { name: 'Close' }).tap();
const chat = kept({ data } as Running, 'chat.json').turns.slice(-2).map(({ made }: { made: { version: string; step: number; unchecked?: object }[] }) => made.map(({ version, step, unchecked }) => `${version} v${step}${unchecked ? ' cut short' : ''}`).join()); say(chat.join('; ') === 'B v4 cut short; D v1 cut short', `kept as ${chat.join('; ')}`);

// Sent from the phone, and then cut off.
await letter(phone, 'B').tap(); await shows(phone, 'B, v4'); await button(phone, /^Send 3/).tap(); say(await until(async () => (await inChat()).includes('3 comments on B v4'), 6000), 'what the phone sends is of B'); await until(async () => (await inChat()).includes('B is now v5'), 25_000); say(await shows(phone, 'B, v5', 15_000), `and it goes on to ${await title(phone)}`);
await phone.waitForTimeout(1500); await button(mac, /^Open on a phone|^Phones|phone/).click(); await button(mac, 'Turn off').click(); await until(async () => (await past(phone).getAttribute('aria-disabled')) === 'true'); await letter(phone, 'A').tap(); say(await shows(phone, 'A, v1'), 'with phones turned off, it still switches between what it has'); await phone.waitForTimeout(400); await shot(phone, 'phone-off');
say(!problems.length, `no errors on either page${problems.length ? `: ${problems.join('; ')}` : ''}`);
await app.close(); console.log(wrong ? `\n${wrong} went wrong` : '\nAll as it should be'); process.exitCode = wrong ? 1 : 0; await quit();
