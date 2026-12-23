import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [
		sveltekit({
			// The app is only ever read over localhost, where compressing it costs more than it saves.
			adapter: adapter({ out: process.env.BUILD_DIR ?? 'build', precompress: false }),
		}),
	],
});
