import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig, type Plugin } from 'vite';
import { openArtifacts } from './server/artifacts.ts';
import { newKey } from './server/guard.ts';

/** Puts in front of `bun run dev` what the app's own server has in front of its pages. */
const artifacts = (): Plugin => ({
	name: 'artifacts',
	apply: 'serve',
	// This Mac alone, `--host` or not: the guard would refuse everyone else anyway.
	config: () => ({ server: { host: '127.0.0.1' } }),
	async configureServer(server) {
		// A folder of this checkout's own, so work on the app leaves the person's prototypes alone.
		const data = process.env.ARTIFACTS_DATA || '.data';
		// Vite starts over in this same process when the server's code changes, and the page that's
		// open keeps its key.
		process.env.ARTIFACTS_DEV_KEY ??= newKey();
		const { inFront, link, close } = await openArtifacts(data, {
			key: process.env.ARTIFACTS_DEV_KEY,
		});
		server.middlewares.use(inFront);
		server.httpServer?.once('close', close);
		server.printUrls = () => {
			for (const url of server.resolvedUrls?.local ?? []) {
				server.config.logger.info(`artifacts is running at ${link(new URL(url).origin)}`);
			}
		};
	},
});

export default defineConfig({
	// A saved prototype comes through the live feed, so the page isn't to reload for it.
	server: { watch: { ignored: ['**/.data/**'] } },
	plugins: [
		artifacts(),
		sveltekit({
			// The app is only ever read over localhost, where compressing it costs more than it saves.
			adapter: adapter({ out: process.env.BUILD_DIR ?? 'build', precompress: false }),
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
