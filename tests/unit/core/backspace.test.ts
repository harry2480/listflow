import { describe, expect, it } from 'vitest';
import { apply } from './marked-text';

const backspace = (marked: string) => apply(marked, 'backspace');

describe('空項目の記号の一括削除（UT-13）', () => {
	it.each([
		['- |', '|'],
		['* |', '|'],
		['+ |', '|'],
		['1. |', '|'],
		['- [ ] |', '|'],
		['* [x] |', '|'],
		['10. [X] |', '|'],
		['- a\n- [ ] |\n- b', '- a\n|\n- b'],
		// ネストされた空項目では字下げを残す
		['- a\n  - |', '- a\n  |'],
		['- a\n  - [ ] |\n  - c\n- d', '- a\n  |\n  - c\n- d'],
		['日本語\n\n- 絵文字🎉\n- |', '日本語\n\n- 絵文字🎉\n|'],
	])('%j', (before, after) => {
		expect(backspace(before)).toBe(after);
	});
});

describe('変更なし', () => {
	it.each([
		'- a|',
		'- |a',
		'- [ ] |a',
		'-|',
		'- |[ ] ',
		'-  |',
		'|- ',
		'⟦- ⟧',
		'文章 |',
		'```\n- |\n```',
		'- - |',
		'\t- |',
		// 取り除くと子要素の親が失われる
		'- a\n- |\n  - b',
	])('%j', (marked) => {
		expect(backspace(marked)).toBeNull();
	});
});
