import { describe, expect, it } from 'vitest';
import { type ListItem, lineAt, parse } from '../../../src/core/parse';

/** 行ごとの種類と、その行を含む項目の行番号を `種類:行番号` で表す */
const outline = (text: string) =>
	parse(text).lines.map((line) => `${line.kind}:${line.owner?.line ?? '-'}`);

const item = (text: string, index = 0) => parse(text).items[index] as ListItem;

describe('記号の判別', () => {
	it.each([
		['- a', '-', null, null, 2],
		['* a', '*', null, null, 2],
		['+ a', '+', null, null, 2],
		['1. a', '1.', 1, null, 3],
		['10. a', '10.', 10, null, 4],
		['- [ ] a', '-', null, ' ', 2],
		['* [x] a', '*', null, 'x', 2],
		['+ [X] a', '+', null, 'X', 2],
		['3. [ ] a', '3.', 3, ' ', 3],
		['-   a', '-', null, null, 4],
	])('%s', (text, marker, number, task, contentIndent) => {
		expect(item(text)).toMatchObject({ marker, number, task, contentIndent, unsupported: false });
		expect(text.slice(item(text).bodyStart)).toBe('a');
	});

	it.each(['- ', '- [ ] ', '1. ', '+ [x]   ', '- [ ]', '-'])('空の項目 %j', (text) => {
		expect(item(text).isEmpty).toBe(true);
	});

	it.each(['-a', '1.a', '1234567890. a', '---', '* * *', '# a', '> - a', '| - | a |', 'a - b'])(
		'項目ではない %j',
		(text) => {
			expect(parse(text).items).toEqual([]);
		},
	);

	it.each(['1) a', '- - a', '1. - a'])('編集の起点にしない %j', (text) => {
		expect(parse(text).items.every((i) => i.unsupported)).toBe(true);
	});
});

describe('階層と親子関係', () => {
	it('親の記号の幅に合わせて子を判定する', () => {
		const { items } = parse('- a\n  - b\n    - c\n- d\n10. e\n    - f\n   - g');
		expect(items.map((i) => i.parent?.line ?? null)).toEqual([null, 0, 1, null, null, 4, null]);
	});

	it('直前の兄弟と、同じリストの項目を取得できる', () => {
		const { items } = parse('1. a\n   - x\n2. b\n\n3. c\n- d');
		const [a, , b, c, d] = items;
		expect(b?.previous).toBe(a);
		expect(c?.list).toEqual([a, b, c]);
		expect(d?.previous).toBe(c);
		expect(d?.list).toEqual([d]);
	});

	it('間に段落があると別のリストになる', () => {
		const { items } = parse('1. a\n\n段落\n\n2. b');
		expect(items[1]?.previous).toBeNull();
		expect(items[1]?.list).toHaveLength(1);
	});

	it('継続行と、字下げのない継続行を項目に含める', () => {
		const document = parse('- a\n  続き\n続き\n\n  段落\n\n外');
		expect(document.items[0]?.endLine).toBe(4);
		expect(document.lines.map((l) => l.lazy)).toEqual([
			false,
			false,
			true,
			false,
			false,
			false,
			false,
		]);
		expect(document.lines[6]?.owner).toBeNull();
	});

	it('空の項目の直後に空行があると、以降の行を含めない', () => {
		expect(outline('- \n\n  a')).toEqual(['item:0', 'blank:-', 'text:-']);
	});

	it('入力途中の空の項目は、段落の直後でも項目として扱う', () => {
		expect(outline('- a\n  - ')).toEqual(['item:0', 'item:1']);
		expect(outline('a\n-')).toEqual(['text:-', 'other:-']);
		expect(outline('a\n2. ')).toEqual(['text:-', 'text:-']);
	});
});

describe('コードブロック（UT-14）', () => {
	it.each(['```', '~~~', '````'])('%s のフェンス', (fence) => {
		expect(outline(`${fence}js\n- a\n\n${fence}\n- b`)).toEqual([
			'code:-',
			'code:-',
			'code:-',
			'code:-',
			'item:4',
		]);
	});

	it('種類や長さが違うフェンスでは閉じない', () => {
		expect(outline('````\n```\n~~~~\n- a')).toEqual(['code:-', 'code:-', 'code:-', 'code:-']);
	});

	it('項目の中のフェンスは、項目が終わると閉じる', () => {
		expect(outline('- a\n  ```\n  - x\n- b')).toEqual(['item:0', 'code:0', 'code:0', 'item:3']);
		expect(outline('- ```\n  - x\n  ```\n  y')).toEqual(['code:0', 'code:0', 'code:0', 'text:0']);
	});

	it('インデントコードブロック', () => {
		expect(outline('a\n\n    - x')).toEqual(['text:-', 'blank:-', 'code:-']);
		expect(outline('- a\n\n      - x')).toEqual(['item:0', 'blank:0', 'code:0']);
		expect(outline('\t- x')).toEqual(['code:-']);
		expect(outline('-     x')).toEqual(['code:0']);
	});

	it('深いネストをコードブロックと誤判定しない', () => {
		const text = Array.from({ length: 8 }, (_, i) => `${'  '.repeat(i)}- ${i}`).join('\n');
		expect(parse(text).lines.every((l) => l.kind === 'item')).toBe(true);
		expect(parse(text).items[7]?.parent?.line).toBe(6);
	});
});

describe('安全に解釈できない入力（UT-15）', () => {
	it('段落の続きとして扱われる記号は項目にしない', () => {
		expect(outline('- a\n      - b')).toEqual(['item:0', 'text:0']);
		expect(outline('a\n2. b')).toEqual(['text:-', 'text:-']);
	});

	it('HTMLコメントとHTMLブロックの中は項目にしない', () => {
		expect(outline('<!--\n- a\n\n- b\n-->\n- c')).toEqual([
			'other:-',
			'other:-',
			'blank:-',
			'other:-',
			'other:-',
			'item:5',
		]);
		expect(outline('<details>\n- a\n\n- b')).toEqual(['other:-', 'other:-', 'blank:-', 'item:3']);
	});

	it('引用の中は項目にしない', () => {
		expect(outline('> - a\n続き\n- b')).toEqual(['other:-', 'text:-', 'item:2']);
	});

	it('見出しや水平線の後は段落が続かない', () => {
		expect(outline('- # a\n\n      x')).toEqual(['item:0', 'blank:0', 'code:0']);
		expect(outline('- a\n  ---\n  b')).toEqual(['item:0', 'other:0', 'text:0']);
	});

	it('タブを含む字下げを記録する', () => {
		expect(parse('- a\n\t- b').lines[1]).toMatchObject({ kind: 'item', hasTab: true, indent: 4 });
		expect(parse('-\ta').lines[0]?.hasTab).toBe(true);
	});
});

it('日本語と絵文字を含んでも位置がずれない（UT-16）', () => {
	const text = '- 👨‍👩‍👧 家族\n  - [ ] 𠮷野家\n- 次';
	const document = parse(text);
	for (const line of document.lines) {
		expect(text.slice(line.start, line.start + line.text.length)).toBe(line.text);
	}
	const child = document.items[1] as ListItem;
	expect(document.lines[1]?.text.slice(child.bodyStart)).toBe('𠮷野家');
	expect(lineAt(document, 0)).toBe(0);
	expect(lineAt(document, text.indexOf('𠮷'))).toBe(1);
	expect(lineAt(document, text.length)).toBe(2);
});
