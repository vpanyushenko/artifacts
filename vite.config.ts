		const data = process.env.ARTIFACTS_DATA || '.data';
		// Vite starts over in this same process when the server's code changes. The open page's key still holds.
		process.env.ARTIFACTS_DEV_KEY ??= newKey();
		const { inFront, link, close } = await openArtifacts(data, process.env.ARTIFACTS_DEV_KEY);import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig, type Plugin } from 'vite';
import { openArtifacts } from './server/artifacts.ts';
import { newKey } from './server/guard.ts';

/** Puts in front of `bun run dev` what the app's own server has in front of its pages. */
const artifacts = (): Plugin => ({
	name: 'artifacts',
	apply: 'serve',
	async configureServer(server) {
		// A folder of this checkout's own, so work on the app leaves the person's prototypes alone.
		const { inFront, link, close } = await openArtifacts(process.env.ARTIFACTS_DATA || '.data');
		server.middlewares.use(inFront);
		server.httpServer?.once('close', close);
		server.printUrls = () => {
			const { local = [], network = [] } = server.resolvedUrls ?? {};
			for (const url of [...local, ...network]) {
				server.config.logger.info(`artifacts is running at ${link(new URL(url).origin)}`);
			}
		};
	},
});

export default defineConfig({
	// A saved prototype comes through the live feed, so the page isn't to reload for it.
	server: { host: '127.0.0.1', watch: { ignored: ['**/.data/**'] } },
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
