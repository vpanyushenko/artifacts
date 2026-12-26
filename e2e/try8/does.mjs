// @ts-nocheck
// biome-ignore-all lint: temporary, and gone before this merges
// What both stand-ins do with a message: keep it for the try to read, change the page, answer.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const home = process.env.TRY_HOME;
export const mode = () => {
	const file = join(home, 'mode.json');
	return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
};

export function keep(agent, text, pictures) {
	const folder = join(home, 'asks');
	mkdirSync(folder, { recursive: true });
	const number = readdirSync(folder).filter((name) => name.endsWith('.json')).length + 1;
	writeFileSync(
		join(folder, `${number}.json`),
		JSON.stringify({ agent, text, cwd: readdirSync('.') }),
	);
	pictures.forEach((one, at) =>
		writeFileSync(join(folder, `${number}-${at + 1}.png`), Buffer.from(one, 'base64')),
	);
}

export async function work(text) {
	const { how = 'answers', ms = 1500 } = mode();
	await wait(ms);
	const now = text.split('Now:').at(-1);
	const sent = now.match(/They sent[^\n]+\n\n```json\n([\s\S]*?)\n```/)?.[1];
	const comments = sent ? JSON.parse(sent) : [];
	if (how !== 'only') {
		const page = readFileSync('index.html', 'utf8')
			.replace('height: 8rem', 'height: 4rem')
			.replace(
				"at('pay').textContent = 'Check out';",
				"at('pay').textContent = `Check out · ${at('total').textContent}`;",
			);
		writeFileSync('index.html', `${page}<!-- ${Date.now()} -->`);
	}
	const answers = comments.map(({ comment, says }) =>
		/logo/i.test(says)
			? {
					comment,
					done: false,
					says: 'I don’t have your logo, so the name stays. Tell me what it looks like.',
				}
			: {
					comment,
					done: true,
					says: /map/i.test(says)
						? 'The map is half as tall, so the menu starts higher.'
						: 'The button says the total now, and keeps up as items are added.',
				},
	);
	if (how === 'none') return;
	if (how === 'bad') return writeFileSync('answers.json', '[{ "comment": ');
	if (how === 'stray')
		answers.splice(
			0,
			9,
			{ comment: 'nobody-knows-this', done: true, says: 'Hm.' },
			{ comment: comments[0]?.comment, done: 'yes', says: 'x' },
			7,
			null,
		);
	writeFileSync('answers.json', JSON.stringify(answers));
}
export const last =
	'The map is shorter and the button says the total. I need your logo for the third.';
