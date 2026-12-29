import type { CDPSession, Page } from '@playwright/test';
import { Editor, expect, serveFixture, takeKeys, test, URL } from './extension';

const KINDS = ['legacy', 'react'] as const;

// 合成イベントでの確認であり、実際のIMEでの動作を保証するものではない
for (const kind of KINDS) {
	test.describe(`E2E-04 IMEの変換（合成イベント、${kind}）`, () => {
		const compose = (session: CDPSession, text: string) =>
			session.send('Input.imeSetComposition', {
				text,
				selectionStart: text.length,
				selectionEnd: text.length,
			});
		/** IMEが処理中のキー。Chromiumでは keyCode が229になる */
		const pressInIme = (session: CDPSession, key: string) =>
			session.send('Input.dispatchKeyEvent', {
				type: 'rawKeyDown',
				key,
				windowsVirtualKeyCode: 229,
			});

		test('変換中と変換確定時のキー操作で動作せず、確定後のEnterで動作する', async ({ page }) => {
			const editor = new Editor(page, `#${kind}`);
			await editor.set('- a\n- [ ] |');
			const session = await page.context().newCDPSession(page);

			await compose(session, 'にほんご');
			for (const key of ['Enter', 'Tab', 'Backspace']) await pressInIme(session, key);
			expect(await editor.read()).toBe('- a\n- [ ] にほんご|');
			expect(await takeKeys(page)).toEqual(['Enter', 'Tab', 'Backspace']);

			await compose(session, '日本語');
			await pressInIme(session, 'Enter');
			await session.send('Input.insertText', { text: '日本語' });
			expect(await editor.read()).toBe('- a\n- [ ] 日本語|');

			expect(await editor.press('Enter')).toBe('- a\n- [ ] 日本語\n- [ ] |');
		});
	});
}

for (const kind of KINDS) {
	test.describe(`E2E-05 UndoとRedo（${kind}）`, () => {
		const cases: [name: string, before: string, key: string, after: string][] = [
			['チェックボックスの継続', '- [ ] a|', 'Enter', '- [ ] a\n- [ ] |'],
			['番号の継続と再採番', '9. a|\n10. b', 'Enter', '9. a\n10. |\n11. b'],
			['空項目の階層解除と再採番', '1. a\n   - |\n2. b', 'Enter', '1. a\n2. |\n3. b'],
			[
				'複数行の階層変更と再採番',
				'1. a\n⟦2. b\n3. c⟧\n4. d',
				'Tab',
				'1. a\n⟦   1. b\n   2. c⟧\n2. d',
			],
			['桁数の変化', '8. a\n   1. b|\n9. c\n   - x', 'Shift+Tab', '8. a\n9. b|\n10. c\n    - x'],
			['記号の削除', '1. a\n2. |\n3. b', 'Backspace', '1. a\n|\n2. b'],
		];
		for (const [name, before, key, after] of cases) {
			test(`${name}は1回のUndoで戻り、Redoで再適用される`, async ({ page }) => {
				const text = (marked: string) => marked.replace(/[|⟦⟧]/g, '');
				const field = page.locator(`#${kind}`);
				const editor = new Editor(page, `#${kind}`);
				await editor.set(before);
				expect(await editor.press(key)).toBe(after);
				await page.keyboard.press('ControlOrMeta+z');
				await expect(field).toHaveValue(text(before));
				// 置き換えた範囲が選択されたまま残ると、次の入力で本文が消える
				expect(await editor.read()).toBe(before);
				await page.keyboard.press('ControlOrMeta+Shift+z');
				await expect(field).toHaveValue(text(after));
			});
		}

		test('続けてUndoしても、選択範囲を戻して入力を続けられる', async ({ page }) => {
			const editor = new Editor(page, `#${kind}`);
			await editor.set('1. a\n2. b\n3. c|\n4. d');
			await editor.press('Tab', 'Shift+Tab', 'Tab');
			expect(await editor.press('ControlOrMeta+z')).toBe('1. a\n2. b\n3. c|\n4. d');
			expect(await editor.press('ControlOrMeta+z')).toBe('1. a\n2. b\n   1. c|\n3. d');
			expect(await editor.press('ControlOrMeta+z', 'x')).toBe('1. a\n2. b\n3. cx|\n4. d');
		});

		test('利用者が選んで置き換えた文字のUndoは、標準のまま選択に戻る', async ({ page }) => {
			const editor = new Editor(page, `#${kind}`);
			await editor.set('1. a\n2. ⟦bc⟧');
			await editor.press('x');
			expect(await editor.press('ControlOrMeta+z')).toBe('1. a\n2. ⟦bc⟧');
		});

		test('直前に入力した文字は、編集とは別に取り消される', async ({ page }) => {
			const field = page.locator(`#${kind}`);
			await field.click();
			await page.keyboard.type('+ abc');
			await page.keyboard.press('Enter');
			await page.keyboard.type('def');
			await expect(field).toHaveValue('+ abc\n+ def');
			await page.keyboard.press('ControlOrMeta+z');
			await expect(field).toHaveValue('+ abc\n+ ');
			await page.keyboard.press('ControlOrMeta+z');
			await expect(field).toHaveValue('+ abc');
		});
	});
}

for (const kind of KINDS) {
	test.describe(`E2E-06 標準機能との共存（${kind}）`, () => {
		/** 標準が担当する操作。拡張機能がないときと同じ結果になる */
		const standard: [name: string, before: string, key: string, after: string][] = [
			['文章のEnter', '文章|', 'Enter', '文章\n|'],
			['コードブロック内のEnter', '```\n+ a|\n```', 'Enter', '```\n+ a\n|\n```'],
			['リスト以外を選択したTab', '⟦文章\n文章⟧', 'Tab', '⟦  文章\n  文章⟧'],
			['文章のBackspace', '- ab|', 'Backspace', '- a|'],
		];
		for (const [name, before, key, after] of standard) {
			test(`標準の${name}を妨げない`, async ({ page, browser }) => {
				const run = async (target: Page) => {
					const editor = new Editor(target, `#${kind}`);
					await editor.set(before);
					return { text: await editor.press(key), keys: await takeKeys(target) };
				};
				const plain = await browser.newContext();
				await serveFixture(plain);
				const plainPage = await plain.newPage();
				await plainPage.goto(URL);

				const result = await run(page);
				expect(result).toEqual({ text: after, keys: [key] });
				expect(result).toEqual(await run(plainPage));
				await plain.close();
			});
		}

		/** ListFlowが担当する操作。キー操作はページ側に届かず、標準の処理は動かない */
		const assisted: [name: string, before: string, key: string, after: string][] = [
			['- の継続', '- a|', 'Enter', '- a\n- |'],
			['* の分割', '* [x] a|b', 'Enter', '* [x] a\n* [ ] |b'],
			['+ の継続', '+ a|', 'Enter', '+ a\n+ |'],
			['番号の継続と再採番', '1. a|\n2. b', 'Enter', '1. a\n2. |\n3. b'],
			['最上位の空項目の終了', '- a\n- |', 'Enter', '- a\n|'],
			['空の子項目の階層解除', '- a\n  - b\n    - |', 'Enter', '- a\n  - b\n  - |'],
			['範囲選択中のTab', '1. a\n- b⟦c⟧', 'Tab', '1. a\n   - b⟦c⟧'],
			['空項目のBackspace', '- [ ] |', 'Backspace', '|'],
		];
		for (const [name, before, key, after] of assisted) {
			test(`${name}を二重に実行しない`, async ({ page }) => {
				const editor = new Editor(page, `#${kind}`);
				await editor.set(before);
				expect(await editor.press(key)).toBe(after);
				expect(await takeKeys(page)).toEqual([]);
			});
		}
	});
}

test.describe('E2E-08 入力イベントと保存', () => {
	for (const kind of KINDS) {
		test(`編集結果が送信内容に反映される（${kind}）`, async ({ page }) => {
			const editor = new Editor(page, `#${kind}`);
			await editor.set('1. a\n2. b|\n3. 日本語🎉');
			expect(await editor.press('Tab')).toBe('1. a\n   1. b|\n2. 日本語🎉');

			const request = page.waitForRequest('https://github.com/save');
			await page.locator(`#${kind}-submit`).click();
			const body = (await request).postData() ?? '';
			const saved = kind === 'legacy' ? new URLSearchParams(body).get('body') : body;
			// フォームの送信では、改行がCRLFになる
			expect(saved?.replaceAll('\r\n', '\n')).toBe('1. a\n   1. b\n2. 日本語🎉');
		});
	}
});
