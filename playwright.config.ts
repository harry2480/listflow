import { defineConfig } from '@playwright/test';

export default defineConfig({
	testDir: 'tests/e2e',
	forbidOnly: Boolean(process.env.CI),
	fullyParallel: true,
	reporter: process.env.CI ? [['list'], ['github']] : 'list',
	use: {
		// 拡張機能を読み込まない比較用のブラウザも、同じ完全版のChromiumにそろえる
		channel: 'chromium',
		trace: 'retain-on-failure',
	},
});
