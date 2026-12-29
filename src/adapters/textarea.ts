import type { EditorState } from '../core/types';

/**
 * 1回の編集で書き換える行数の上限。Chromiumの `insertText` は行数に応じて遅くなり、
 * 数千行では画面が長時間固まるため、超える場合は編集しない（測定結果は docs/性能.md）
 */
const MAX_CHANGED_LINES = 1000;

/** Undo後の選択範囲を直すために覚えておく編集の数（入力欄ごと） */
const MAX_REMEMBERED_EDITS = 100;

/** 編集前の状態を見分けて戻すための位置。本文は持たない */
interface EditTrace {
	length: number;
	changed: readonly [start: number, end: number];
	selection: Parameters<HTMLTextAreaElement['setSelectionRange']>;
}

const traces = new WeakMap<HTMLTextAreaElement, EditTrace[]>();

export function readState(textarea: HTMLTextAreaElement): EditorState {
	return {
		text: textarea.value,
		selectionStart: textarea.selectionStart,
		selectionEnd: textarea.selectionEnd,
	};
}

/**
 * 編集結果を、変更箇所だけの1回の入力として反映する。
 *
 * ブラウザのUndo履歴に載せるため `execCommand` を使う。値を直接書き換えると履歴が失われるので、
 * 失敗しても直接の書き換えには切り替えない。
 *
 * @returns 入力内容が変わったか。false なら内容は元のままなので、標準動作に任せられる
 */
export function applyEdit(
	textarea: HTMLTextAreaElement,
	before: EditorState,
	after: EditorState,
): boolean {
	const document = textarea.ownerDocument;
	const { selectionDirection } = textarea;
	if (
		document.activeElement !== textarea ||
		!isSameState(readState(textarea), before) ||
		!isValid(after) ||
		after.text === before.text ||
		// 上限を超える入力はブラウザが途中で切り捨てる
		(textarea.maxLength >= 0 && after.text.length > textarea.maxLength)
	) {
		return false;
	}

	const { start, end, insert } = changedRange(before.text, after.text);
	if (insert.split('\n').length > MAX_CHANGED_LINES) return false;
	try {
		textarea.setSelectionRange(start, end);
		if (insert === '') document.execCommand('delete');
		else document.execCommand('insertText', false, insert);
	} catch {
		// 下で内容を確かめ、変わっていなければ標準動作に任せる
	}

	if (textarea.value === before.text) {
		textarea.setSelectionRange(before.selectionStart, before.selectionEnd, selectionDirection);
		return false;
	}
	// ページ側の処理で内容がさらに変わった場合、計算した選択範囲は使えない
	if (textarea.value === after.text) {
		textarea.setSelectionRange(after.selectionStart, after.selectionEnd, selectionDirection);
		const edits = traces.get(textarea) ?? [];
		edits.push({
			length: before.text.length,
			changed: [start, end],
			selection: [before.selectionStart, before.selectionEnd, selectionDirection],
		});
		traces.set(textarea, edits.slice(-MAX_REMEMBERED_EDITS));
	}
	return true;
}

/**
 * ListFlowの編集がUndoされた直後に、選択範囲を編集前の位置へ戻す。
 *
 * ブラウザは、置き換えのために選択した範囲をUndo後も選択したままにする。
 * そのまま文字を打つと本文が上書きされるため、利用者が編集前に置いていた位置に直す。
 */
export function restoreSelectionAfterUndo(textarea: HTMLTextAreaElement): void {
	const { selectionStart, selectionEnd, textLength } = textarea;
	const edit = traces
		.get(textarea)
		?.findLast(
			({ length, changed: [start, end] }) =>
				length === textLength && start === selectionStart && end === selectionEnd,
		);
	if (edit) textarea.setSelectionRange(...edit.selection);
}

function isSameState(a: EditorState, b: EditorState): boolean {
	return (
		a.text === b.text && a.selectionStart === b.selectionStart && a.selectionEnd === b.selectionEnd
	);
}

function isValid({ text, selectionStart, selectionEnd }: EditorState): boolean {
	return 0 <= selectionStart && selectionStart <= selectionEnd && selectionEnd <= text.length;
}

/** 前後で共通する部分を除いた、最小の連続した変更範囲を求める */
function changedRange(before: string, after: string) {
	const shorter = Math.min(before.length, after.length);
	let start = 0;
	while (start < shorter && before[start] === after[start]) start++;
	// 絵文字などのサロゲートペアの途中で区切らない
	if (isHighSurrogate(before, start - 1)) start--;

	let suffix = 0;
	while (
		suffix < shorter - start &&
		before[before.length - 1 - suffix] === after[after.length - 1 - suffix]
	) {
		suffix++;
	}
	if (suffix > 0 && isHighSurrogate(before, before.length - suffix - 1)) suffix--;

	return {
		start,
		end: before.length - suffix,
		insert: after.slice(start, after.length - suffix),
	};
}

function isHighSurrogate(text: string, index: number): boolean {
	const code = text.charCodeAt(index);
	return code >= 0xd800 && code <= 0xdbff;
}
