// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyEdit, readState, restoreSelectionAfterUndo } from '../../../src/adapters/textarea';
import { execCommand } from '../../fixtures/exec-command';

let textarea: HTMLTextAreaElement;
const command = vi.fn(execCommand);

beforeEach(() => {
	document.body.innerHTML = '<textarea></textarea>';
	textarea = document.querySelector('textarea') as HTMLTextAreaElement;
	document.execCommand = command;
	command.mockReset().mockImplementation(execCommand);
});

function setup(text: string, start: number, end = start) {
	textarea.value = text;
	textarea.focus();
	textarea.setSelectionRange(start, end, 'backward');
	return readState(textarea);
}

describe('編集結果の反映', () => {
	it('変更箇所だけを1回の入力で置き換え、選択範囲を反映する', () => {
		const onInput = vi.fn();
		textarea.addEventListener('input', onInput);
		const before = setup('- a\n- b\n- c', 7);
		const after = { text: '- a\n  - b\n- c', selectionStart: 9, selectionEnd: 9 };

		expect(applyEdit(textarea, before, after)).toBe(true);
		expect(readState(textarea)).toEqual(after);
		expect(command.mock.calls).toEqual([['insertText', false, '  ']]);
		expect(onInput).toHaveBeenCalledTimes(1);
	});

	it('削除だけの場合は delete を使う', () => {
		const before = setup('- a\n- ', 6);
		const after = { text: '- a\n', selectionStart: 4, selectionEnd: 4 };
		expect(applyEdit(textarea, before, after)).toBe(true);
		expect(readState(textarea)).toEqual(after);
		expect(command.mock.calls).toEqual([['delete']]);
	});

	it('選択の向きを維持する', () => {
		const before = setup('- a\n- b', 4, 7);
		applyEdit(textarea, before, { text: '- a\n  - b', selectionStart: 4, selectionEnd: 9 });
		expect(textarea.selectionDirection).toBe('backward');
	});

	it('サロゲートペアの途中で区切らない', () => {
		// 😀 と 😁 は前半のコード単位が同じ、😀 と 🨀 は後半のコード単位が同じ
		for (const [from, to] of [
			['😀', '😁'],
			['😀', '🨀'],
		] as const) {
			const before = setup(from, 0);
			applyEdit(textarea, before, { text: to, selectionStart: 0, selectionEnd: 0 });
			expect(command).toHaveBeenLastCalledWith('insertText', false, to);
			expect(textarea.value).toBe(to);
		}
	});
});

describe('反映しない場合', () => {
	const after = { text: '+ a\n+ ', selectionStart: 6, selectionEnd: 6 };

	it.each([
		['false を返す', () => false],
		[
			'例外を投げる',
			() => {
				throw new Error('失敗');
			},
		],
	])('execCommand が%sと、内容と選択範囲は元のまま', (_, implementation) => {
		command.mockImplementation(implementation);
		const before = setup('+ a', 1, 3);
		expect(applyEdit(textarea, before, after)).toBe(false);
		expect(readState(textarea)).toEqual(before);
		expect(textarea.selectionDirection).toBe('backward');
	});

	it.each([
		['フォーカスがない', () => textarea.blur()],
		['計算後に内容が変わった', () => setup('+ b', 3)],
		['計算後にカーソルが動いた', () => textarea.setSelectionRange(0, 0)],
		[
			'文字数の上限を超える',
			() => {
				textarea.maxLength = 5;
			},
		],
	])('%s', (_, change) => {
		const before = setup('+ a', 3);
		change();
		const current = readState(textarea);
		expect(applyEdit(textarea, before, after)).toBe(false);
		expect(readState(textarea)).toEqual(current);
		expect(command).not.toHaveBeenCalled();
	});

	it('書き換える行数が多すぎて、画面が固まるおそれがある', () => {
		const before = setup('a', 1);
		const edited = (lines: number) => ({
			text: `a${'\n'.repeat(lines - 1)}`,
			selectionStart: 0,
			selectionEnd: 0,
		});
		expect(applyEdit(textarea, before, edited(1001))).toBe(false);
		expect(command).not.toHaveBeenCalled();
		expect(applyEdit(textarea, before, edited(1000))).toBe(true);
	});

	it.each([
		{ text: '+ a\n+ ', selectionStart: 7, selectionEnd: 7 },
		{ text: '+ a\n+ ', selectionStart: 2, selectionEnd: 1 },
		{ text: '+ a', selectionStart: 0, selectionEnd: 0 },
	])('編集結果が不正、または変更がない %j', (invalid) => {
		const before = setup('+ a', 3);
		expect(applyEdit(textarea, before, invalid)).toBe(false);
		expect(command).not.toHaveBeenCalled();
	});
});

it('ページ側がさらに内容を変えた場合は、選択範囲を上書きしない', () => {
	const before = setup('+ a', 3);
	textarea.addEventListener('input', () => {
		textarea.value = 'page';
	});
	expect(applyEdit(textarea, before, { text: '+ a\n+ ', selectionStart: 6, selectionEnd: 6 })).toBe(
		true,
	);
	expect(textarea.value).toBe('page');
	expect(textarea.selectionStart).toBe(4);
});

describe('Undo後の選択範囲', () => {
	const after = { text: '1. a\n   1. b', selectionStart: 12, selectionEnd: 12 };

	it('編集前の状態に戻ったら、編集前の選択範囲にする', () => {
		const before = setup('1. a\n2. b', 9);
		applyEdit(textarea, before, after);
		textarea.value = before.text;
		textarea.setSelectionRange(5, 6);
		restoreSelectionAfterUndo(textarea);
		expect(readState(textarea)).toEqual(before);
	});

	it.each([
		['選択範囲が違う', '1. a\n2. b', 5, 7],
		['長さが違う', '1. a\n2. bc', 5, 6],
	])('%s場合は何もしない', (_, text, start, end) => {
		applyEdit(textarea, setup('1. a\n2. b', 9), after);
		const state = setup(text, start, end);
		restoreSelectionAfterUndo(textarea);
		expect(readState(textarea)).toEqual(state);
	});

	it('編集していない入力欄では何もしない', () => {
		const state = setup('1. a', 1, 2);
		restoreSelectionAfterUndo(textarea);
		expect(readState(textarea)).toEqual(state);
	});
});
