import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { createFilter, defineConfig, type Plugin } from 'vite';
import { openArtifacts } from './server/artifacts.ts';

/**
 * Names what the pages are built from. A page left open in a browser loads again for a newer app,
 * and not for the same one built once more.
 */
function versionOf(folder: string, ...others: string[]) {
	const hash = createHash('sha256');
	const files = readdirSync(folder, { recursive: true, withFileTypes: true })
		.filter((file) => file.isFile())
		.map((file) => join(file.parentPath, file.name));
	for (const file of [...files.sort(), ...others]) hash.update(readFileSync(file));
	return hash.digest('hex').slice(0, 12);
}

const at = (path: string) => resolve(import.meta.dirname, path);

/** Puts in front of `bun run dev` what the app's own server has in front of its pages. */
const artifacts = (): Plugin => ({
	name: 'artifacts',
	apply: 'serve',
	// This Mac alone, `--host` or not: the guard would refuse everyone else anyway.
	config: () => ({ server: { host: '127.0.0.1' } }),
	async configureServer(server) {
		// A folder of this checkout's own, so work on the app leaves the person's prototypes alone.
		const data = process.env.ARTIFACTS_DATA || '.data';
		const { inFront, link, close } = await openArtifacts(data);
		server.middlewares.use(inFront);
		server.httpServer?.once('close', close);
		server.printUrls = () => {
			for (const url of server.resolvedUrls?.local ?? []) {
				server.config.logger.info(`artifacts is running at ${link(new URL(url).origin)}`);
			}
		};
	},
});

/** Stops a build that uses a part of the UI kit whose styles src/kit-unused.css leaves out. */
const kitStyles = (): Plugin => ({
	name: 'kit-styles',
	generateBundle(_, bundle) {
		const unused = readFileSync(at('src/kit-unused.css'), 'utf8')
			.matchAll(/^@source not "(.+)";$/gm)
			.map(([, path = '']) => resolve(at('src'), path));
		const isUnused = createFilter([...unused].flatMap((path) => [path, `${path}/**`]));
		for (const chunk of Object.values(bundle)) {
			if (chunk.type !== 'chunk') continue;
			for (const [id, { renderedLength }] of Object.entries(chunk.modules)) {
				if (!renderedLength || !id.endsWith('.svelte') || !isUnused(id)) continue;
				this.error(`${id} is used, so take it off the list in src/kit-unused.css.`);
			}
		}
	},
});

export default defineConfig({
	// A saved prototype comes through the live feed, so the page isn't to reload for it.
	server: { watch: { ignored: ['**/.data/**'] } },
	plugins: [
		artifacts(),
		// Ahead of SvelteKit's, as the UI kit asks.
		tailwindcss(),
		kitStyles(),
		sveltekit({
			// The app is only ever read over localhost, where compressing it costs more than it saves.
			adapter: adapter({ out: process.env.BUILD_DIR ?? 'build', precompress: false }),
			version: { name: versionOf(at('src'), at('packages/kit/SOURCE')) },
			csp: {
				mode: 'nonce',
				directives: {
					'default-src': ['self'],
					'style-src': ['self', 'unsafe-inline'],
					'img-src': ['self', 'data:'],
					// Where a prototype can send its own frame, too: never outside the app.
					'frame-src': ['self'],
					'frame-ancestors': ['none'],
					'object-src': ['none'],
					'base-uri': ['none'],
				},
			},
		}),
	],
});
