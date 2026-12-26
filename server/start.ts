import { resolve } from 'node:path';
import { browser } from './browser.ts';
import { dataFolder } from './data.ts';
import { serveBuild } from './serve.ts';

// The desktop app holds this process's input open. However the app ends, killed outright too, the
// input ends with it, and so does this.
if (process.argv.includes('--until-input-ends')) {
	process.stdin.on('end', () => process.exit()).resume();
}

// Ended by a signal alone, it would leave the agents it runs behind.
for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP'] as const) {
	process.on(signal, () => process.exit());
}

const port = Number(process.env.PORT ?? 3000);

try {
	const build = resolve(import.meta.dir, '../build');
	const { url } = await serveBuild(build, dataFolder(), port, browser());
	console.log(`artifacts is running at ${url}`);
} catch (error) {
	if ((error as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw error;
	console.error(`Port ${port} is in use. Pick another: PORT=${port + 1} bun run start`);
	process.exit(1);
}
