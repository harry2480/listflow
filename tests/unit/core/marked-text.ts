import { edit } from '../../../src/core/engine';
import type { EditOperation, EditorState } from '../../../src/core/types';

/** `|` をカーソル、`⟦` と `⟧` を選択範囲の両端として読む */
export function read(marked: string): EditorState {
	const caret = marked.indexOf('|');
	if (caret !== -1) {
		return { text: marked.replace('|', ''), selectionStart: caret, selectionEnd: caret };
	}
	const start = marked.indexOf('⟦');
	const end = marked.indexOf('⟧') - 1;
	return { text: marked.replace(/[⟦⟧]/g, ''), selectionStart: start, selectionEnd: end };
}

function write({ text, selectionStart, selectionEnd }: EditorState): string {
	if (selectionStart === selectionEnd) {
		return `${text.slice(0, selectionStart)}|${text.slice(selectionStart)}`;
	}
	const selected = text.slice(selectionStart, selectionEnd);
	return `${text.slice(0, selectionStart)}⟦${selected}⟧${text.slice(selectionEnd)}`;
}

/** 印を付けたテキストに操作を適用する。「変更なし」は null */
export function apply(marked: string, operation: EditOperation): string | null {
	const result = edit(read(marked), operation);
	return result && write(result);
}
