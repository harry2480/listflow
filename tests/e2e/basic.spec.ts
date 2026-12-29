import { EDITORS_HTML } from '../fixtures/page';
import { Editor, expect, takeKeys, test } from './extension';

for (const kind of ['legacy', 'react'] as const) {
	test.describe(`E2E-01 対象欄での基本動作（${kind}）`, () => {
		const cases: [name: string, before: string, keys: string[], after: string][] = [
			['Enterで継続する', '- [ ] ああ|', ['Enter'], '- [ ] ああ\n- [ ] |'],
			['+ をEnterで継続する', '+ [x] a|', ['Enter'], '+ [x] a\n+ [ ] |'],
			['番号をEnterで継続する', '1. a|\n2. b\n文章', ['Enter'], '1. a\n2. |\n3. b\n文章'],
			['Enterで分割する', '- タスクA|タスクB', ['Enter'], '- タスクA\n- |タスクB'],
			['空の項目のEnterで終了する', '- a\n- |', ['Enter'], '- a\n|'],
			['空の子項目のEnterで1階層戻る', '- a\n  - b\n  - |', ['Enter'], '- a\n  - b\n- |'],
			['Backspaceで記号を消す', '- a\n- [ ] |', ['Backspace'], '- a\n|'],
			['Tabで深くする', '1. a\n2. b|\n3. c', ['Tab'], '1. a\n   1. b|\n2. c'],
			['Shift + Tabで浅くする', '1. a\n   1. b|\n2. c', ['Shift+Tab'], '1. a\n2. b|\n3. c'],
			['複数行をTabで深くする', '1. a\n⟦- b\n- c⟧', ['Tab'], '1. a\n⟦   - b\n   - c⟧'],
		];
		for (const [name, before, keys, after] of cases) {
			test(name, async ({ page }) => {
				const editor = new Editor(page, `#${kind}`);
				await editor.set(before);
				expect(await editor.press(...keys)).toBe(after);
				expect(await takeKeys(page)).toEqual(keys.includes('Shift+Tab') ? ['Shift'] : []);
			});
		}
	});
}

test.describe('E2E-02 対象外の入力欄', () => {
	for (const selector of ['#title', '#search', '#text', '#plain', '#code-textarea']) {
		test(`${selector} に干渉しない`, async ({ page }) => {
			const field = page.locator(selector);
			await field.fill('+ a');
			// Enterで送信されるとページが変わるため、送信だけを止める
			await page.evaluate(() => addEventListener('submit', (event) => event.preventDefault()));
			await page.keyboard.press('Enter');
			await expect(field).toHaveValue(/^\+ a\n?$/);
			await field.fill('- ');
			await page.keyboard.press('Backspace');
			await expect(field).toHaveValue('-');
			await field.fill('- a');
			await page.keyboard.press('Tab');
			await expect(field).toHaveValue('- a');
			await expect(field).not.toBeFocused();
			expect(await takeKeys(page)).toEqual(['Enter', 'Backspace', 'Tab']);
		});
	}

	test('contenteditableのコード入力に干渉しない', async ({ page }) => {
		const code = page.locator('#code');
		await code.click();
		await page.keyboard.type('+ a');
		await page.keyboard.press('Enter');
		expect((await code.innerText()).trim()).toBe('+ a');
		expect(await takeKeys(page)).toContain('Enter');
	});

	test('ファイル編集画面では動作しない', async ({ page, legacy }) => {
		await page.goto('https://github.com/owner/repo/edit/main/README.md');
		await legacy.set('+ a|');
		expect(await legacy.press('Enter')).toBe('+ a\n|');
	});
});

test.describe('E2E-03 動的な変化', () => {
	const show = (page: import('@playwright/test').Page, html: string) =>
		page.evaluate(
			(content) => (window as unknown as { show(html: string): void }).show(content),
			html,
		);

	test('後から生成された入力欄で、1回だけ動作する', async ({ page, legacy, react }) => {
		await show(page, '');
		for (let i = 0; i < 3; i++) await show(page, EDITORS_HTML);
		for (const editor of [legacy, react]) {
			await editor.set('+ a|');
			expect(await editor.press('Enter')).toBe('+ a\n+ |');
		}
	});

	test('再読み込みのない遷移の後も動作する', async ({ page, react }) => {
		await page.evaluate(() => history.pushState(null, '', '/owner/repo/pull/1'));
		await show(page, EDITORS_HTML);
		await react.set('1. a\n- b|');
		expect(await react.press('Tab')).toBe('1. a\n   - b|');
	});

	test('ページの移動、戻る、進むの後も、1回だけ動作する', async ({ page }) => {
		const legacy = new Editor(page, '#legacy');
		await page.goto('https://github.com/owner/repo/discussions/1');
		await page.goBack();
		await page.goForward();
		await legacy.set('+ a|');
		expect(await legacy.press('Enter')).toBe('+ a\n+ |');
	});
});

for (const kind of ['legacy', 'react'] as const) {
	test.describe(`E2E-07 標準のまま残す操作（${kind}）`, () => {
		test('Shift + Enterは通常の改行になる', async ({ page }) => {
			const editor = new Editor(page, `#${kind}`);
			await editor.set('+ a|');
			expect(await editor.press('Shift+Enter')).toBe('+ a\n|');
			await editor.set('- a\n  - |');
			expect(await editor.press('Shift+Enter')).toBe('- a\n  - \n|');
		});

		test('階層を変えられないTabはフォーカスを移す', async ({ page }) => {
			const editor = new Editor(page, `#${kind}`);
			for (const [text, key] of [
				['- a|', 'Tab'],
				['文章|', 'Tab'],
				['- a|', 'Shift+Tab'],
			] as const) {
				await editor.set(text);
				expect(await editor.press(key)).toBe(text);
				await expect(page.locator(editor.selector)).not.toBeFocused();
			}
		});
	});
}
