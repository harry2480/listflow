import { describe, expect, it } from 'vitest';
import { apply } from './marked-text';

const tab = (marked: string) => apply(marked, 'indent');
const shiftTab = (marked: string) => apply(marked, 'outdent');

describe('1項目のインデント（UT-06、UT-16）', () => {
	it.each([
		['- 親項目\n- 子項目|', '- 親項目\n  - 子項目|'],
		['1. a\n- b|', '1. a\n   - b|'],
		['10. a\n- b|', '10. a\n    - b|'],
		['-   a\n- b|', '-   a\n    - b|'],
		['- [ ] a\n- [x] b|', '- [ ] a\n  - [x] b|'],
		['- a\n  - b\n- |c', '- a\n  - b\n  - |c'],
		['- a\n  - b\n  - c|', '- a\n  - b\n    - c|'],
		['- a\n- |', '- a\n  - |'],
		['- a\n\n- b|', '- a\n\n  - b|'],
		['- a\n|- b', '- a\n  |- b'],
		['* a\n- 絵文字🎉|です', '* a\n  - 絵文字🎉|です'],
		// 番号は、新しいリストとして認識される1から始める
		['1. 項目A\n2. 項目B|', '1. 項目A\n   1. 項目B|'],
	])('%j', (before, after) => {
		expect(tab(before)).toBe(after);
	});

	it('子リスト、継続行、コードブロックを一緒に動かす', () => {
		expect(tab('1. a\n- b|\n  続き\n  - c\n\n    ```\n    x\n\n      y\n    ```\n- d')).toBe(
			'1. a\n   - b|\n     続き\n     - c\n\n       ```\n       x\n\n         y\n       ```\n- d',
		);
	});

	it('継続行にカーソルがある場合も、項目全体を動かす', () => {
		expect(tab('- a\n- b\n  続|き')).toBe('- a\n  - b\n    続|き');
	});

	it('項目内の文字列を選択している場合は、選択を維持して動かす', () => {
		expect(tab('- a\n- b⟦cd⟧e')).toBe('- a\n  - b⟦cd⟧e');
	});
});

describe('1項目のアウトデント（UT-06）', () => {
	it.each([
		['- a\n  - b|', '- a\n- b|'],
		['1. a\n   - b|', '1. a\n- b|'],
		['- a\n  - b\n    - |c\n', '- a\n  - b\n  - |c\n'],
		['- a\n  - |', '- a\n- |'],
		['- a\n    - b|\n      - c', '- a\n- b|\n  - c'],
		['- a\n |  - b', '- a\n|- b'],
	])('%j', (before, after) => {
		expect(shiftTab(before)).toBe(after);
	});

	it('後ろに残る兄弟項目は、動かした項目の子にする', () => {
		expect(shiftTab('- a\n  - b|\n  - c\n- d')).toBe('- a\n- b|\n  - c\n- d');
		expect(shiftTab('- a\n  1. b|\n  2. c')).toBe('- a\n1. b|\n   1. c');
		expect(shiftTab('1. a\n   - b|\n     - x\n   - c')).toBe('1. a\n- b|\n  - x\n   - c');
	});

	it('インデントすると元に戻る', () => {
		const text = '1. a\n   - b|\n     - c\n     続き';
		expect(tab(shiftTab(text) as string)).toBe(text);
	});
});

describe('複数項目の階層変更（UT-07）', () => {
	it.each([
		['- a\n⟦- b\n- c⟧\n- d', '- a\n⟦  - b\n  - c⟧\n- d'],
		['- a\n- ⟦b\n- c⟧', '- a\n  - ⟦b\n  - c⟧'],
		// 親と子を選んでも、子は二重に動かない
		['1. a\n⟦- b\n  - c\n    - d⟧', '1. a\n⟦   - b\n     - c\n       - d⟧'],
		// 選択されていない子も、親と一緒に動く
		['- a\n- ⟦b\n- c⟧\n  - d', '- a\n  - ⟦b\n  - c⟧\n    - d'],
		// 階層の違う項目から始まる選択
		['- a\n  - b\n  - ⟦c\n- d⟧', '- a\n  - b\n    - ⟦c\n  - d⟧'],
		// 次の行の行頭で終わる選択
		['- a\n⟦- b\n⟧- c', '- a\n⟦  - b\n⟧- c'],
		['- a\n⟦- b\n\n- c⟧', '- a\n⟦  - b\n\n  - c⟧'],
	])('Tab %j', (before, after) => {
		expect(tab(before)).toBe(after);
	});

	it.each([
		['- a\n⟦  - b\n  - c⟧\n  - d', '- a\n⟦- b\n- c⟧\n  - d'],
		['- a\n  - b\n    - ⟦c\n  - d⟧\n- e', '- a\n  - b\n  - ⟦c\n- d⟧\n- e'],
		['- a\n⟦  - b\n    - c⟧', '- a\n⟦- b\n  - c⟧'],
	])('Shift + Tab %j', (before, after) => {
		expect(shiftTab(before)).toBe(after);
	});
});

describe('変更なし', () => {
	it.each([
		// 有効な親がない（UT-08）
		'- a|',
		'- a\n  - b|',
		'段落\n\n- a|',
		'- a\n\n段落\n\n- b|',
		// 一部の項目だけ動ける選択
		'⟦- a\n- b⟧',
		// リスト以外（UT-14、UT-15）
		'文章|',
		'- a\n\n|',
		'- a\n続き|',
		'```\n- a\n- b|\n```',
		'- a\n- b\n\n      code|',
		'- a\n1) b|',
		'- a\n- - b|',
		// 混在した選択（UT-17）
		'- a\n⟦- b\n\n文章⟧',
		'- a\n⟦- b\n  ```\n  x\n  ```⟧',
		'- a\n  - ⟦b\n\n  aの段落\n\n  - c⟧',
		// タブによる字下げ
		'- a\n- b|\n\t- c',
	])('Tab %j', (marked) => {
		expect(tab(marked)).toBeNull();
	});

	it.each([
		'- a|',
		'- a\n- b|',
		'⟦- a\n  - b⟧',
		'⟦- a\n  - b⟧\n文章',
		'文章|',
		'- a\n\t- b|',
		// 親の段落を奪ってしまう
		'- a\n  - b|\n\n  aの段落',
	])('Shift + Tab %j', (marked) => {
		expect(shiftTab(marked)).toBeNull();
	});
});
