import { afterEach, expect, test } from 'bun:test';
import { networkInterfaces } from 'node:os';
import { type Running, serve } from './listen.ts';

const running: Running[] = [];
const start = async (says: string, port?: number) => {
	const app = await serve((_, response) => response.end(says), port);
	running.push(app);
	return app;
};
afterEach(async () => {
	for (const app of running.splice(0)) await app.stop();
});

test('two run beside each other, each on a port of its own', async () => {
	const [one, two] = [await start('one'), await start('two')];
	expect(await (await fetch(one.url)).text()).toBe('one');
	expect(await (await fetch(two.url)).text()).toBe('two');
});

test('stopping frees the port, even with a page still open', async () => {
	const app = await start('first');
	await fetch(app.url, { keepalive: true });
	await running.pop()?.stop();
	await expect(fetch(app.url)).rejects.toThrow();
	const again = await start('second', Number(new URL(app.url).port));
	expect(await (await fetch(again.url)).text()).toBe('second');
});

test('a port in use is refused, not shared', async () => {
	const { url } = await start('first');
	await expect(start('second', Number(new URL(url).port))).rejects.toMatchObject({
		code: 'EADDRINUSE',
	});
});

test('other machines on the network are not let in', async () => {
	const { hostname, port } = new URL((await start('mine')).url);
	// The socket's own word, so this holds on a machine with no network too.
	expect(hostname).toBe('127.0.0.1');
	const outside = Object.values(networkInterfaces())
		.flat()
		.filter((address) => address?.family === 'IPv4' && !address.internal);
	for (const address of outside) {
		await expect(fetch(`http://${address?.address}:${port}`)).rejects.toThrow();
	}
});
