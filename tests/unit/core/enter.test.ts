import { describe, expect, it } from 'vitest';
import { apply } from './marked-text';

const enter = (marked: string) => apply(marked, 'enter');

describe('+ の継続（UT-01、UT-02）', () => {
	it.each([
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

describe('+ の分割（UT-05、UT-16）', () => {
	it.each([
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

describe('+ の最上位の空項目（UT-03）', () => {
	it.each([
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

describe('変更なし', () => {
	it.each([
		// GitHub標準が担当する項目（UT-02、UT-03）
		'- a|',
		'* a|',
		'1. a|',
		'- [ ] a|',
		'* [x] a|b',
		'1. [ ] a|',
		'- |',
		'* [ ] |',
		'1. |',
		// 記号より前にカーソルがある
		'|+ a',
		'+| a',
		'+ [ ]| a',
		'+|',
		// 範囲選択
		'+ ⟦a⟧',
		// コードブロック（UT-14）
		'```\n+ a|\n```',
		'~~~\n+ a|',
		'a\n\n    + a|',
		// 通常の文章と不明な構文（UT-15）
		'文章|',
		'|',
		'a + b|',
		'> + a|',
		'+ - a|',
		'\t+ a|',
		'+ a\n  続き|',
		'<!--\n+ a|\n-->',
	])('%j', (marked) => {
		expect(enter(marked)).toBeNull();
	});
});
