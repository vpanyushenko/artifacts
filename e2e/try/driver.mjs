// @ts-nocheck
// Temporary: drives a real browser as a person would, over WebDriver, with real tabs.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

export const wait = (ms) => new Promise((done) => setTimeout(done, ms));

const tools = {
	chrome: {
		command: [`${process.env.CHROMEWEBDRIVER ?? '/usr/local/bin'}/chromedriver`, '--port=4445'],
		wants: {
			browserName: 'chrome',
			'goog:chromeOptions': { args: ['--window-size=1280,900', '--no-first-run'] },
		},
	},
	firefox: {
		command: [`${process.env.GECKOWEBDRIVER ?? '/usr/local/bin'}/geckodriver`, '--port=4445'],
		wants: { browserName: 'firefox' },
	},
	safari: { command: ['safaridriver', '--port', '4445'], wants: { browserName: 'safari' } },
};

export async function openBrowser(name) {
	const { command, wants } = tools[name];
	const driver = spawn(command[0], command.slice(1), { stdio: 'ignore' });
	process.on('exit', () => driver.kill());
	const ask = async (method, path, body) => {
		const answer = await fetch(`http://127.0.0.1:4445${path}`, {
			method,
			headers: { 'content-type': 'application/json' },
			...(method === 'POST' && { body: JSON.stringify(body ?? {}) }),
			signal: AbortSignal.timeout(40_000),
		});
		const { value } = await answer.json();
		if (!answer.ok) throw new Error(`${path}: ${value?.message ?? answer.status}`.slice(0, 300));
		return value;
	};
	for (let turn = 0; turn < 50; turn++) {
		if (await ask('GET', '/status').catch(() => false)) break;
		await wait(200);
	}
	const { sessionId, capabilities } = await ask('POST', '/session', {
		capabilities: { alwaysMatch: wants },
	});
	const at = `/session/${sessionId}`;
	const js = (script, ...args) =>
		ask('POST', `${at}/execute/sync`, { script: `return (${script})(...arguments)`, args });
	const find = async (css) =>
		Object.values(await ask('POST', `${at}/element`, { using: 'css selector', value: css }))[0];
	const until = async (label, test, ms = 8000) => {
		const began = Date.now();
		for (;;) {
			const found = await test().catch(() => undefined);
			if (found) return Date.now() - began;
			if (Date.now() - began > ms) throw new Error(`never: ${label}`);
			await wait(25);
		}
	};
	const has = (css, words) =>
		js(
			'(css, words) => [...document.querySelectorAll(css)].some((e) => !words || (e.value ?? e.textContent).includes(words) || (e.getAttribute("aria-label") ?? "").includes(words))',
			css,
			words ?? null,
		);
	return {
		version: `${capabilities.browserName} ${capabilities.browserVersion}`,
		ask: (method, path, body) => ask(method, `${at}${path}`, body),
		js,
		until,
		has,
		see: (css, words, ms) => until(`${css} ${words ?? ''}`, () => has(css, words), ms),
		gone: (css, words, ms) =>
			until(`no ${css} ${words ?? ''}`, async () => !(await has(css, words)), ms),
		go: (url) => ask('POST', `${at}/url`, { url }),
		where: () => ask('GET', `${at}/url`),
		title: () => ask('GET', `${at}/title`),
		reload: () => ask('POST', `${at}/refresh`),
		click: async (css) => ask('POST', `${at}/element/${await find(css)}/click`),
		type: async (css, text) => ask('POST', `${at}/element/${await find(css)}/value`, { text }),
		press: async (x, y) => {
			const pointer = (type, more) => ({ type, ...more });
			await ask('POST', `${at}/actions`, {
				actions: [
					{
						type: 'pointer',
						id: 'mouse',
						parameters: { pointerType: 'mouse' },
						actions: [
							pointer('pointerMove', {
								duration: 0,
								x: Math.round(x),
								y: Math.round(y),
								origin: 'viewport',
							}),
							pointer('pointerDown', { button: 0 }),
							pointer('pause', { duration: 40 }),
							pointer('pointerUp', { button: 0 }),
						],
					},
				],
			});
		},
		tab: async () => {
			const { handle } = await ask('POST', `${at}/window/new`, { type: 'tab' });
			await ask('POST', `${at}/window`, { handle });
			return handle;
		},
		tabs: () => ask('GET', `${at}/window/handles`),
		to: (handle) => ask('POST', `${at}/window`, { handle }),
		shot: async (file) =>
			writeFileSync(file, Buffer.from(await ask('GET', `${at}/screenshot`), 'base64')),
		quit: () => ask('DELETE', at).catch(() => undefined),
	};
}
