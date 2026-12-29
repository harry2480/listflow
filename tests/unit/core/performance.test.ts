import { expect, it } from 'vitest';
import { edit } from '../../../src/core/engine';
import type { EditOperation, EditorState } from '../../../src/core/types';

/**
 * 測定の条件と結果は docs/性能.md を参照。
 * 上限は測定値の10倍以上にし、複数回のうち最も速い結果で比べるため、環境の差や一時的な負荷では失敗しない。
 */
const MAX_MILLISECONDS = 500;
/** 項目数を4倍にしたときの時間の比。比例なら約4倍、2乗なら約16倍になる */
const MAX_GROWTH = 10;
const RUNS = 9;

const lines = (count: number, line: (index: number) => string) =>
	Array.from({ length: count }, (_, index) => line(index)).join('\n');

const caretAfter = (text: string, marker: string): EditorState => {
	const position = text.indexOf(marker) + marker.length;
	return { text, selectionStart: position, selectionEnd: position };
};

const CASES: [name: string, EditOperation, (count: number) => EditorState][] = [
	[
		'1項目のTabと、後続すべての再採番',
		'indent',
		(count) =>
			caretAfter(
				lines(count, (i) => `${i + 1}. 項目${i + 1}の本文`),
				'項目2の',
			),
	],
	[
		'全項目を選択したTab',
		'indent',
		(count) => {
			const text = lines(count, (i) => `${i + 1}. 項目${i + 1}の本文`);
			return { text, selectionStart: text.indexOf('\n') + 1, selectionEnd: text.length };
		},
	],
	[
		'後ろに多数の兄弟項目がある項目のShift + Tab',
		'outdent',
		(count) => caretAfter(`- 親\n${lines(count, (i) => `  ${i + 1}. 子${i + 1}の本文`)}`, '子1の'),
	],
	[
		'空の子項目のEnter',
		'enter',
		(count) => caretAfter(`1. 親\n   - \n${lines(count, (i) => `${i + 2}. 項目${i}`)}`, '   - '),
	],
	[
		'空の項目のBackspace',
		'backspace',
		(count) => caretAfter(`1. \n${lines(count, (i) => `${i + 2}. 項目${i}`)}`, '1. '),
	],
	[
		'深いネストの後の + の継続',
		'enter',
		(count) =>
			caretAfter(`${lines(count, (i) => `${'  '.repeat(i % 8)}- 項目${i}`)}\n+ 末尾`, '末尾'),
	],
];

function fastest(state: EditorState, operation: EditOperation): number {
	const times = Array.from({ length: RUNS }, () => {
		const start = performance.now();
		expect(edit(state, operation)).not.toBeNull();
		return performance.now() - start;
	});
	return Math.min(...times);
}

it.each(CASES)('%s', (_, operation, create) => {
	const small = fastest(create(1000), operation);
	const large = fastest(create(4000), operation);
	expect(large).toBeLessThan(MAX_MILLISECONDS);
	expect(large / small).toBeLessThan(MAX_GROWTH);
});
