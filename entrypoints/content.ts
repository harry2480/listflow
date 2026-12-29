import { startKeyboardAssist } from '../src/events/keyboard';

export default defineContentScript({
	matches: ['https://github.com/*'],
	// ページ側より先にキー操作を受け取るため、最も早い時点で読み込む
	runAt: 'document_start',
	main(ctx) {
		startKeyboardAssist(window, ctx.signal);
	},
});
