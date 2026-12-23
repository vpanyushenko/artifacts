import { resolve } from 'node:path';
import { serveBuild } from './serve.ts';

const port = Number(process.env.PORT ?? 3000);

try {
	const { url } = await serveBuild(resolve(import.meta.dir, '../build'), port);
	console.log(`artifacts is running at ${url}`);
} catch (error) {
	if ((error as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw error;
	console.error(`Port ${port} is in use. Pick another: PORT=${port + 1} bun run start`);
	process.exit(1);
}
