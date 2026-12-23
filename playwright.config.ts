import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
	testDir: 'e2e',
	fullyParallel: true,
	forbidOnly: true,
	reporter: 'list',
	webServer: {
		command: 'bun server/own.ts',
		wait: { stdout: /running at (?<app_url>\S+)/ },
		gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
		timeout: 180_000,
	},
	use: { baseURL: process.env.APP_URL },
	// Neither is named *.test.ts, which `bun test` takes for its own.
	projects: [
		{ name: 'browser', testMatch: '**/*.e2e.ts', use: devices['Desktop Chrome'] },
		{ name: 'shots', testMatch: '**/*.shots.ts' },
	],
});
