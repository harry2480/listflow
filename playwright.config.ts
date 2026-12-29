import { defineConfig } from '@playwright/test';

export default defineConfig({
	testDir: 'tests/e2e',
	forbidOnly: Boolean(process.env.CI),
	fullyParallel: true,
	reporter: process.env.CI ? [['list'], ['github']] : 'list',
	use: { trace: 'retain-on-failure' },
});
