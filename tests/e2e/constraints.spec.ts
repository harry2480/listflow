import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Editor, EXTENSION, expect, test } from './extension';

const files = readdirSync(EXTENSION, { recursive: true, withFileTypes: true })
	.filter((entry) => entry.isFile())
	.map((entry) => join(entry.parentPath, entry.name));

test('manifestの権限と対象ドメインが、許可した内容から増えていない', () => {
	const manifest = JSON.parse(readFileSync(join(EXTENSION, 'manifest.json'), 'utf8'));
	// 権限に関わらない項目以外は、すべて完全に一致することを確かめる
	const { name, description, version, icons, ...rest } = manifest;
	expect(rest).toEqual({
		manifest_version: 3,
		minimum_chrome_version: '120',
		content_scripts: [
			{
				matches: ['https://github.com/*'],
				run_at: 'document_start',
				js: ['content-scripts/content.js'],
			},
		],
	});
});

test('manifestが参照するアイコンが、すべてのサイズで含まれている', () => {
	const { icons } = JSON.parse(readFileSync(join(EXTENSION, 'manifest.json'), 'utf8'));
	expect(Object.keys(icons)).toEqual(['16', '32', '48', '128']);
	for (const path of Object.values<string>(icons)) expect(files).toContain(join(EXTENSION, path));
});

test('動的なコード実行、リモートコード、通信、永続化のAPIを含まない', () => {
	const scripts = files.filter((file) => /\.(?:m?js|html)$/.test(file));
	expect(scripts).toEqual([join(EXTENSION, 'content-scripts/content.js')]);
	const code = scripts.map((file) => readFileSync(file, 'utf8')).join('\n');
	for (const pattern of [
		/\beval\s*\(/,
		/\bFunction\s*\(/,
		/\bimport\s*\(/,
		/\bimportScripts\b/,
		/createElement\(\s*[`'"]script/,
		/\bset(?:Timeout|Interval)\(\s*[`'"]/,
		/\bfetch\s*\(/,
		/\b(?:XMLHttpRequest|WebSocket|EventSource|sendBeacon|RTCPeerConnection)\b/,
		/\b(?:localStorage|sessionStorage|indexedDB|caches)\b/,
		/\bdocument\.cookie\b/,
		/\bstorage\.(?:local|sync|session|managed)\b/,
	]) {
		expect(code).not.toMatch(pattern);
	}
});

test('編集操作の間に、通信と入力内容の永続化が発生しない', async ({ page, context }) => {
	const requests: string[] = [];
	context.on('request', (request) => requests.push(request.url()));
	const logs: string[] = [];
	page.on('console', (message) => logs.push(message.text()));

	for (const selector of ['#legacy', '#react']) {
		const editor = new Editor(page, selector);
		for (const [text, key] of [
			['+ 秘密の文章|', 'Enter'],
			['1. a\n2. 秘密の文章|\n3. c', 'Tab'],
			['1. a\n   1. 秘密の文章|', 'Shift+Tab'],
			['- a\n  - |', 'Enter'],
			['- |', 'Backspace'],
		] as const) {
			await editor.set(text);
			expect(await editor.press(key)).not.toBe(text);
		}
	}

	expect(requests).toEqual([]);
	expect(logs).toEqual([]);
	expect(await context.cookies()).toEqual([]);
	expect(
		await page.evaluate(async () => ({
			local: localStorage.length,
			session: sessionStorage.length,
			databases: (await indexedDB.databases()).length,
			caches: (await caches.keys()).length,
		})),
	).toEqual({ local: 0, session: 0, databases: 0, caches: 0 });
});

// 測定の条件と結果は docs/性能.md を参照
for (const [name, marker, count] of [
	['300項目の番号付きリストで、後続をすべて再採番する', '1.', 300],
	['3000項目の長文で、1項目だけを変える', '-', 3000],
] as const) {
	test(`キー操作から反映までの時間: ${name}`, async ({ page }) => {
		const text = Array.from(
			{ length: count },
			(_, i) => `${marker === '-' ? '-' : `${i + 1}.`} 項目${i + 1}の本文です`,
		).join('\n');
		const times = await page.evaluate((value) => {
			const textarea = document.querySelector('#react') as HTMLTextAreaElement;
			return Array.from({ length: 5 }, () => {
				textarea.value = value;
				textarea.focus();
				const caret = value.indexOf('項目2の');
				textarea.setSelectionRange(caret, caret);
				const init = { key: 'Tab', bubbles: true, cancelable: true };
				const start = performance.now();
				if (textarea.dispatchEvent(new KeyboardEvent('keydown', init))) {
					throw new Error('ListFlowが動作していない');
				}
				return performance.now() - start;
			});
		}, text);
		const fastest = Math.min(...times);
		console.log(`${name}: ${text.length}文字、最速 ${fastest.toFixed(0)} ms`);
		expect(fastest).toBeLessThan(2000);
	});
}
