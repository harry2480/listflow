import { defineConfig } from 'wxt';

export default defineConfig({
	manifestVersion: 3,
	targetBrowsers: ['chrome'],
	manifest: {
		name: 'ListFlow',
		// 根拠は docs/investigation.md の10章を参照
		minimum_chrome_version: '120',
	},
	vite: () => ({
		build: { target: 'chrome120' },
	}),
});
