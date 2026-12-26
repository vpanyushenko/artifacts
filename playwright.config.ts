import { defineConfig, devices } from '@playwright/test';

// Set once the app runs: the link it prints, whose key a check's browser then holds as its cookie.
const link = process.env.APP_URL ? new URL(process.env.APP_URL) : undefined;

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
	use: {
		baseURL: link?.origin,
		storageState: link && {
			cookies: [
				{
					name: `artifacts-key-${link.port}`,
					value: link.searchParams.get('key') ?? '',
					domain: link.hostname,
					path: '/',
					expires: -1,
					httpOnly: true,
					secure: false,
					sameSite: 'Strict',
				},
			],
			origins: [],
		},
	},
	// Neither is named *.test.ts, which `bun test` takes for its own.
	projects: [
		{ name: 'browser', testMatch: '**/*.e2e.ts', use: devices['Desktop Chrome'] },
		{ name: 'shots', testMatch: '**/*.shots.ts' },
	],
});
