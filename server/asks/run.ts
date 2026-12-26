// Has an agent make the sample asks, through the same chat as the app's, and lays out what came of
// them. Run by app/asks.ts, which has the browser the check takes.
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { openChats } from '../../src/lib/agents/chats.ts';
import { agents } from '../../src/lib/agents/index.ts';
import { isAgent, names } from '../../src/lib/agents/names.ts';
import type { AgentId, ChatNews, Problem, Turn } from '../../src/lib/agents/types.ts';
import { servePages } from '../../src/lib/core/http.ts';
import { openPrototypes } from '../../src/lib/core/prototypes.ts';
import type { Prototype } from '../../src/lib/core/types.ts';
import { check, type Look } from '../../src/lib/guide/check.ts';
import { browser } from '../browser.ts';
import { checkHost } from '../guard.ts';
import { serve } from '../listen.ts';
import { type Result, writePage } from './page.ts';
import { isSample, type Sample, samples } from './samples.ts';

/** How many are made at once. */
const lanes = 3;

// Ended by a signal alone, it would leave the agents it runs behind. And it ends with its browser.
for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP'] as const) {
	process.on(signal, () => process.exit(1));
}
process.stdin.on('end', () => process.exit(1)).resume();

function leave(says: string): never {
	console.error(says);
	process.exit(1);
}

const says = ({ says, command }: Problem) =>
	command ? `${says} Run "${command}", then this again.` : says;

function clock(milliseconds: number) {
	const seconds = Math.round(milliseconds / 1000);
	return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** What's asked for: the agent, and which of the samples when it isn't all of them. */
function read([agent, ...picked]: string[]): { agent: AgentId; picked: Sample[] } {
	const wrong = picked.find((name) => !isSample(name));
	if (!isAgent(agent) || wrong) {
		leave(
			`${wrong ? `There's no "${wrong}".` : 'Say which agent.'}
  bun run asks ${Object.keys(names).join('|')}          makes all of them
  bun run asks claude form sketch   makes those two
They are: ${Object.keys(samples).join(', ')}`,
		);
	}
	const all = Object.keys(samples).filter(isSample);
	return { agent, picked: picked.length ? all.filter((name) => picked.includes(name)) : all };
}

async function makeAll(agent: AgentId, picked: Sample[], look: Look) {
	const stamp = new Date().toLocaleString('sv').replace(/\D+/g, '-');
	const folder = resolve('.data/asks', `${agent}-${stamp}`);
	await mkdir(join(folder, 'prototypes'), { recursive: true });
	const prototypes = await openPrototypes(join(folder, 'prototypes'), '');
	const chats = openChats(prototypes, look);
	const pages = servePages(prototypes);
	const { url } = await serve((request, response) =>
		checkHost(request, response, () =>
			pages(request, response, () => response.writeHead(404).end()),
		),
	);
	// Its browser opens the pages there.
	console.log(`running at ${url}`);
	let list: Prototype[] = [];
	prototypes.follow((now) => {
		list = JSON.parse(now);
	});

	const results: Result[] = picked.map((name) => ({ ...samples[name], id: name }));
	let saving: Promise<unknown> = Promise.resolve();
	/** Writes the page of them all. One at a time, as each lane does it when one is made. */
	const save = () => {
		const saved = saving.then(() => writePage(folder, names[agent], results));
		saving = saved.catch(() => {});
		return saved;
	};
	const tell = ({ name }: Result, what: string) => console.log(`${name.padEnd(14)}${what}`);
	let lasting: Problem | undefined;

	const turnOf = (id: string) =>
		new Promise<Turn>((done) => {
			chats.follow(id, (news) => {
				const { turns = [] } = JSON.parse(news) as Extract<ChatNews, { turns: Turn[] }>;
				const turn = turns.at(-1);
				if (turn && turn.state !== 'waiting' && turn.state !== 'working') done(turn);
			});
		});

	async function make(result: Result) {
		tell(result, 'started');
		const began = Date.now();
		const id = await chats.create(result.ask, agent);
		const turn = await turnOf(id);
		result.took = clock(Date.now() - began);
		result.said = turn.said.at(-1);
		const page = list.find((one) => one.id === id)?.versions[0]?.steps.at(-1)?.page;
		const unchecked = turn.made?.at(-1)?.unchecked;
		const { problem = unchecked } = turn;
		if (problem?.lasts) lasting ??= problem;
		if (!page) {
			result.problem = problem ? says(problem) : 'It made no page.';
			return tell(result, `not made. ${result.problem}`);
		}
		if (unchecked) result.problem = `Its check was cut short. ${says(unchecked)}`;
		result.checked = await check(look, page);
		const { length } = result.checked.findings;
		const left = length === 1 ? '1 thing is still broken' : `${length} things are still broken`;
		const how = [length ? `${left}.` : 'Nothing found broken.', result.problem];
		tell(result, `ready in ${result.took}. ${how.filter(Boolean).join(' ')}`);
	}

	const line = [...results];
	const work = async () => {
		// What stopped one for good would stop the next.
		for (let next = line.shift(); next; next = lasting ? undefined : line.shift()) {
			try {
				await make(next);
				await save();
			} catch (error) {
				next.problem = `This went wrong: ${(error as Error).message}`;
				tell(next, next.problem);
			}
		}
	};
	await Promise.all(Array.from({ length: lanes }, work));
	const isLimit = lasting?.lasts === 'limit';
	const why = `${names[agent]} ${isLimit ? 'has reached its usage limit' : "isn't signed in"}.`;
	for (const result of line) result.problem = `Not asked: ${why}`;
	const left = results.filter(({ problem }) => problem).map(({ id }) => id);
	if (lasting) {
		console.log(`\n${isLimit ? `${why} ` : ''}${says(lasting)}`);
		console.log(`Then, for the rest: bun run asks ${agent} ${left.join(' ')}`);
	}
	return { page: await save(), made: !left.length, folder };
}

const { agent, picked } = read(process.argv.slice(2));
const { look } = browser() ?? {};
if (!look) leave(`Start it with "bun run asks ${agent}".`);
const problem = await agents[agent].problem();
if (problem) leave(says(problem));

const many = picked.length === 1 ? 'one prototype' : `${picked.length} prototypes`;
console.log(`${names[agent]} makes ${many}, on your own plan. Ctrl-C stops it.\n`);
const { page, made, folder } = await makeAll(agent, picked, look);
console.log(`\nSide by side: ${page}`);
console.log(`To try them in the app: ARTIFACTS_DATA="${folder}" bun run app`);
if (process.platform === 'darwin' && !process.env.ARTIFACTS_HEADLESS) {
	await new Promise((done) => spawn('open', [page], { stdio: 'ignore' }).once('close', done));
}
process.exit(made ? 0 : 1);
