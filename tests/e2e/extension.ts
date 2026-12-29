import { resolve } from 'node:path';
import { type BrowserContext, test as base, chromium, type Page } from '@playwright/test';
import { PAGE_HTML } from '../fixtures/page';

/** 検証する拡張機能。配布用ZIPを展開したものなど、別の場所は LISTFLOW_EXTENSION で指定する */
export const EXTENSION = resolve(process.env.LISTFLOW_EXTENSION ?? '.output/chrome-mv3');
export const URL = 'https://github.com/owner/repo/issues/new';

export class Editor {
	constructor(
		readonly page: Page,
		readonly selector: string,
	) {}

	/** `|` をカーソル、`⟦` と `⟧` を選択範囲として、内容と選択範囲を用意する */
	async set(marked: string): Promise<void> {
		const text = marked.replace(/[|⟦⟧]/g, '');
		const start = marked.search(/[|⟦]/);
		const end = marked.includes('⟧') ? marked.indexOf('⟧') - 1 : start;
		const editor = this.page.locator(this.selector);
		await editor.fill(text);
		await editor.evaluate(
			(element: HTMLTextAreaElement, [from, to]) => element.setSelectionRange(from, to),
			[start, end] as const,
		);
	}

	async read(): Promise<string> {
		return this.page
			.locator(this.selector)
			.evaluate(({ value, selectionStart, selectionEnd }: HTMLTextAreaElement) =>
				selectionStart === selectionEnd
					? `${value.slice(0, selectionStart)}|${value.slice(selectionStart)}`
					: `${value.slice(0, selectionStart)}⟦${value.slice(selectionStart, selectionEnd)}⟧${value.slice(selectionEnd)}`,
			);
	}

	async press(...keys: string[]): Promise<string> {
		for (const key of keys) await this.page.keyboard.press(key);
		return this.read();
	}
}

/** ページ側に届いたキー操作を取り出し、記録を空にする */
export function takeKeys(page: Page): Promise<string[]> {
	return page.evaluate(() => {
		const w = window as unknown as { keys: string[] };
		return w.keys.splice(0);
	});
}

interface Fixtures {
	context: BrowserContext;
	legacy: Editor;
	react: Editor;
}

/** `https://github.com/` への通信をローカルのfixtureに置き換え、それ以外の通信を止める */
export async function serveFixture(context: BrowserContext): Promise<void> {
	await context.route('**/*', (route) =>
		route.request().url().startsWith('https://github.com/')
			? route.fulfill({ contentType: 'text/html', body: PAGE_HTML })
			: route.abort(),
	);
}

/**
 * 配布用と同じビルドを読み込み、ローカルのfixtureを開く。
 * 対象ドメインや権限をテストのために広げず、実際のGitHubにも接続しない。
 */
export const test = base.extend<Fixtures>({
	// biome-ignore lint/correctness/noEmptyPattern: Playwrightは第1引数に分割代入を求める
	context: async ({}, use) => {
		const context = await chromium.launchPersistentContext('', {
			...(process.env.CHROMIUM_PATH
				? { executablePath: process.env.CHROMIUM_PATH }
				: { channel: 'chromium' }),
			// 拡張機能は新しいheadlessモードでだけ動く。古いChromiumでも使えるよう、引数で指定する
			headless: false,
			args: [
				'--headless=new',
				`--disable-extensions-except=${EXTENSION}`,
				`--load-extension=${EXTENSION}`,
			],
		});
		await serveFixture(context);
		await use(context);
		await context.close();
	},
	page: async ({ context }, use) => {
		const page = await context.newPage();
		await page.goto(URL);
		await use(page);
	},
	legacy: async ({ page }, use) => use(new Editor(page, '#legacy')),
	react: async ({ page }, use) => use(new Editor(page, '#react')),
});

export { expect } from '@playwright/test';
