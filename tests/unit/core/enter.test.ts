import { describe, expect, it } from 'vitest';
import { apply } from './marked-text';

const enter = (marked: string) => apply(marked, 'enter');

describe('継続（UT-01、UT-02）', () => {
	it.each([
		['- [ ] ああ|', '- [ ] ああ\n- [ ] |'],
		['- [ ] ああ　|', '- [ ] ああ　\n- [ ] |'],
		['- [x] a|', '- [x] a\n- [ ] |'],
		['- a|', '- a\n- |'],
		['* a|', '* a\n* |'],
		['- a\n  - [ ] b|\n- c', '- a\n  - [ ] b\n  - [ ] |\n- c'],
		['+ a|', '+ a\n+ |'],
		['+ [ ] a|', '+ [ ] a\n+ [ ] |'],
		['+ [x] a|', '+ [x] a\n+ [ ] |'],
		['+ [X] a|', '+ [X] a\n+ [ ] |'],
		['+   a|', '+   a\n+   |'],
		['- p\n  + a|\n- q', '- p\n  + a\n  + |\n- q'],
		['+ a|\n+ b', '+ a\n+ |\n+ b'],
	])('%j', (before, after) => {
		expect(enter(before)).toBe(after);
	});
});

describe('分割（UT-05、UT-16）', () => {
	it.each([
		['- [x] タスクA|タスクB', '- [x] タスクA\n- [ ] |タスクB'],
		['* a|b', '* a\n* |b'],
		['+ [ ] タスクA|タスクB', '+ [ ] タスクA\n+ [ ] |タスクB'],
		['+ |a', '+ \n+ |a'],
		['+ 👨‍👩‍👧|𠮷野家', '+ 👨‍👩‍👧\n+ |𠮷野家'],
		['+ a|b\n  + c\n  続き', '+ a\n+ |b\n  + c\n  続き'],
	])('%j', (before, after) => {
		expect(enter(before)).toBe(after);
	});

	it('分割で後続の構造が変わる場合は変更しない', () => {
		expect(enter('+ a|```\n  - b')).toBeNull();
	});
});

describe('番号付きリストの継続（UT-09〜UT-12）', () => {
	it.each([
		['1. a|', '1. a\n2. |'],
		['1. [x] a|', '1. [x] a\n2. [ ] |'],
		['1. a|\n2. b\n3. c', '1. a\n2. |\n3. b\n4. c'],
		['5. a|b\n6. c', '5. a\n6. |b\n7. c'],
		// 桁数が変わると、子要素と継続行の字下げも合わせる
		['9. a|\n   - x', '9. a\n10. |\n    - x'],
		['8. a|\n9. b\n   続き\n   - x', '8. a\n9. |\n10. b\n    続き\n    - x'],
		// 同じ階層の続きだけを振り直し、後ろの文章や別のリストは変えない
		['1. a|\n2. b\n次の行', '1. a\n2. |\n3. b\n次の行'],
		['1. a|\n2. b\n\n段落\n\n1. x\n2. y', '1. a\n2. |\n3. b\n\n段落\n\n1. x\n2. y'],
		['1. a\n   1. b|\n   2. c\n2. d', '1. a\n   1. b\n   2. |\n   3. c\n2. d'],
		// 同じ番号を並べる書き方は維持し、それ以外の連番でないリストは新しい項目だけに番号を付ける
		['1. a|\n1. b', '1. a\n1. |\n1. b'],
		['1. a|\n5. b', '1. a\n2. |\n5. b'],
		['01. a|\n02. b', '01. a\n2. |\n02. b'],
	])('%j', (before, after) => {
		expect(enter(before)).toBe(after);
	});

	it('番号が上限を超える場合は変更しない', () => {
		expect(enter('999999999. a|')).toBeNull();
	});
});

describe('最上位の空項目（UT-03）', () => {
	it.each([
		['- |', '|'],
		['* [ ] |', '|'],
		['- a\n- [ ] |', '- a\n|'],
		['1. a\n2. |\n3. b', '1. a\n|\n2. b'],
		['+ |', '|'],
		['+ [ ] |', '|'],
		['+ [x]   |', '|'],
		['+ a\n+ |\n+ b', '+ a\n|\n+ b'],
	])('%j', (before, after) => {
		expect(enter(before)).toBe(after);
	});

	it('子要素を持つ場合は変更しない', () => {
		expect(enter('+ |\n  - a')).toBeNull();
	});
});

describe('ネストされた空項目（UT-04）', () => {
	it.each([
		['- [ ] 親タスク\n  - [ ] 子タスク\n  - [ ] |', '- [ ] 親タスク\n  - [ ] 子タスク\n- [ ] |'],
		['- a\n  - b\n    - |', '- a\n  - b\n  - |'],
		['- a\n  - |', '- a\n- |'],
		['- a\n  - b\n  - |\n- c', '- a\n  - b\n- |\n- c'],
		// 記号とチェックボックスの有無は、移動先のリストに合わせる
		['* a\n  - |', '* a\n* |'],
		['+ a\n  1. b\n  2. |', '+ a\n  1. b\n+ |'],
		['3. a\n   - |', '3. a\n4. |'],
		['- [x] a\n  - |', '- [x] a\n- [ ] |'],
		['- a\n  - [x] |', '- a\n- |'],
		// 後ろの兄弟項目と子要素の構造を保つ
		['- a\n  - |\n  - c', '- a\n- |\n  - c'],
		['1. a\n   - |\n   - c\n     - d', '1. a\n2. |\n   - c\n     - d'],
		['- a\n  1. |\n     - b', '- a\n- |\n  - b'],
		['9. a\n   - |\n   - c', '9. a\n10. |\n    - c'],
	])('%j', (before, after) => {
		expect(enter(before)).toBe(after);
	});

	it('解除を繰り返すと最上位に戻り、最後にリストが終わる', () => {
		const once = enter('- a\n  - b\n    - |') as string;
		const twice = enter(once) as string;
		expect(twice).toBe('- a\n  - b\n- |');
		expect(enter(twice)).toBe('- a\n  - b\n|');
	});
});

describe('変更なし', () => {
	it.each([
		// 記号より前にカーソルがある
		'|+ a',
		'+| a',
		'+ [ ]| a',
		'+|',
		// 範囲選択
		'+ ⟦a⟧',
		// コードブロック（UT-14）
		'```\n+ a|\n```',
		'```\n- [ ] a|\n```',
		'```\n1. a|\n```',
		'~~~\n+ a|',
		'a\n\n    + a|',
		// 通常の文章と不明な構文（UT-15）
		'文章|',
		'|',
		'a + b|',
		'> + a|',
		'+ - a|',
		'1) a|',
		'\t+ a|',
		'+ a\n  続き|',
		'<!--\n+ a|\n-->',
	])('%j', (marked) => {
		expect(enter(marked)).toBeNull();
	});
});
