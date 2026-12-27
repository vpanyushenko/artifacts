// As many versions and steps as asked, on a page with buttons at its foot, and a server on them.
import { mkdirSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { out } from './app.ts';
import { lookOf, page, serve, type Server } from './steps.ts';
export type Made = { versions: number; steps: number; comments?: number; answered?: boolean; told?: boolean };
const names = ['One list', 'Big tiles', 'Pickup first', 'By category', 'Search first', 'Photos of every drink, as big as the screen', 'Last order first'];
export const letters = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
const hour = 3_600_000;
export const pageOf = (letter: string, step: number) => page({ ...lookOf(Math.min(step, 7), 7).look, title: `Riverside Coffee ${letter}${step}`, pay: letter === 'B' ? '#2f6339' : '#1d4ed8' }, `body{min-height:1400px}${process.env.FLAT ? `html,body{background:hsl(${{ A: 25, C: 215 }[letter] ?? 120 + step * 22} 95% 38%)!important}main{visibility:hidden}` : ''}`);
export function put(data: string, letter: string, step: number, ago = 0) { const file = join(data, 'prototypes/order/versions', letter === 'A' ? '' : letter, `${step}.html`); mkdirSync(join(file, '..'), { recursive: true }); writeFileSync(file, pageOf(letter, step)); const at = (Date.now() - ago * hour) / 1000; utimesSync(file, at, at); }
let port = 0;
export async function make({ versions, steps, comments = 0, answered = false, told = true }: Made, { code = '.', draws = false } = {}): Promise<Server> {
	const data = join(out, `data-${process.pid}-${port++}`); const folder = join(data, 'prototypes/order'); mkdirSync(folder, { recursive: true });
	const own = versions > 1 ? 'B' : 'A'; const turns = [];
	for (const letter of letters.slice(0, versions)) for (let step = 1; step <= (letter === own ? steps : letter === 'C' ? 2 : 1); step++) put(data, letter, step, 0.2 + (steps - step) * 1.7);
	for (let step = 1; step <= steps; step++) { const { asked, did } = lookOf(step, steps); turns.push({ id: `turn-${step}`, claude: 'claude', agent: 'claude', state: 'done', ask: asked, said: [did], ...(step > 1 && { on: { version: own, step: step - 1 } }), made: [{ version: own, step, said: 1 }], began: Date.now() - (0.2 + (steps - step) * 1.7) * hour }); }
	const keep = (name: string, what: unknown) => writeFileSync(join(folder, name), JSON.stringify(what, null, '\t'));
	keep('versions.json', versions > 1 ? Object.fromEntries(letters.slice(0, versions).map((letter, at) => [letter, { is: names[at % names.length] }])) : {});
	keep('comments.json', Array.from({ length: comments }, (_, at) => ({ id: `comment-${at}`, words: ['Show the total on this button', 'Say how long the walk is'][at % 2], made: new Date(Date.now() - hour).toISOString(), version: own, step: steps, size: { name: 'phone', width: 390, height: 844 }, on: [at % 2 ? { name: 'Heading “Riverside Coffee”', selector: 'h1', tag: 'h1', text: 'Riverside Coffee' } : { name: 'Button “Check out”', selector: '#pay', tag: 'button', text: 'Check out' }], place: { x: 24, y: 760, width: 312, height: 50 }, sent: { in: `turn-${steps}`, begun: true }, ...(answered && { answer: { says: 'It says $10.00 now.', done: true, step: steps } }) })));
	keep('chat.json', { sessions: {}, turns });
	writeFileSync(join(data, 'server.json'), JSON.stringify({ told }));
	return serve({ count: 1 }, { data, isFilled: true, code, draws });
}
