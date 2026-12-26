// No internet: run in a network of its own, with nothing in it but this machine, as root.
import { execSync } from 'node:child_process';
import { appendFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { middle, open, out, quit, run, widths } from './app.ts';

mkdirSync(join(out, 'failed'), { recursive: true });
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
let wrong = 0; const say = (is: unknown, what: string) => { if (!is) wrong += 1; console.log(`${is ? 'ok   ' : 'WRONG'} ${what}`); };
const until = async (is: () => unknown, most: number) => { const from = Date.now(); while (Date.now() - from < most) { if (await Promise.resolve(is()).catch(() => false)) return true; await sleep(80); } return false; };
const field = (page: Page) => page.getByRole('textbox', { name: 'Your comment' });
const comment = async (page: Page, words: string, selector: string) => { const { x, y } = await middle(page, selector); await page.mouse.click(x, y); await field(page).fill(words); await page.keyboard.press('Enter'); await field(page).waitFor({ state: 'detached' }); };
const heard = () => app.heard().length;
const app = await run('one', { bare: true }); const page = await open(app, '/open/order', widths.desktop ?? {}); const notice = page.getByRole('status').filter({ hasText: 'This Mac has no internet.' });

await comment(page, 'Show the total here', '#pay'); say(await until(async () => (await notice.count()) > 0, 16_000), 'on no network it says this Mac has no internet'); say(heard() === 0, `and the agent wasn’t asked: ${heard()}`); await page.screenshot({ path: join(out, 'failed', 'offline.png') });
console.log(`      ${(await notice.first().innerText()).replace(/\s+/g, ' ')}`); await sleep(12_000); say(heard() === 0, 'nor later');
execSync('ip link add dummy0 type dummy && ip addr add 10.9.9.9/24 dev dummy0 && ip link set dummy0 up'); await sleep(12_000); say(heard() === 0, 'on a network that leads nowhere it isn’t asked either');
appendFileSync('/etc/hosts', '\n10.9.9.9 api.anthropic.com\n'); const back = Date.now(); say(await until(() => heard() === 1, 26_000), `once it’s back it goes by itself, after ${Date.now() - back} ms`);
say(await until(async () => (await notice.count()) === 0, 4000), 'and the notice is gone');
// Lost as the agent was at it: it fails, for a reason of its own.
await sleep(4000); await page.keyboard.press('Escape'); execSync("sed -i '/api.anthropic.com/d' /etc/hosts 2>/dev/null || (grep -v api.anthropic.com /etc/hosts > /tmp/hosts; cat /tmp/hosts > /etc/hosts)"); writeFileSync(`${app.log}.fails`, '');
await comment(page, 'Make this wider', '#change'); say(await until(() => heard() === 2, 14_000), 'the next one is tried'); say(await until(async () => (await page.locator('.markup').getByRole('button', { name: /^Comment \d, not sent/ }).count()) === 1, 9000), 'and comes back'); await sleep(6000);
await page.locator('.markup').getByRole('button', { name: /^Comment \d, not sent/ }).click(); const note = (await page.locator('.markup').innerText()).replace(/\s+/g, ' '); say(note.includes('This Mac has no internet. It will be sent once that’s fixed.'), note); await page.keyboard.press('Escape'); await sleep(12_000); say(heard() === 2, 'it isn’t tried meanwhile');
rmSync(`${app.log}.fails`); appendFileSync('/etc/hosts', '\n10.9.9.9 api.anthropic.com\n'); say(await until(() => heard() === 3, 26_000), 'and goes by itself once that’s back');
await app.stop(); console.log(wrong ? `\n${wrong} went wrong` : '\nAll as it should be'); process.exitCode = wrong ? 1 : 0; await quit();
