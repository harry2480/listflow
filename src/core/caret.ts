import { type Line, type ListItem, lineAt, type ParsedDocument, parse } from './parse';
import type { EditorState } from './types';

export interface CaretItem {
	readonly document: ParsedDocument;
	readonly line: Line;
	readonly item: ListItem;
	/** 行頭からのカーソル位置 */
	readonly column: number;
}

const MAYBE_ITEM = /^[ ]*(?:[-*+]|\d{1,9}\.)(?: |$)/;

/** 範囲選択がなく、カーソルが編集できるリスト項目の先頭行にある場合だけ、その項目を返す */
export function itemAtCaret(state: EditorState): CaretItem | null {
	const { text, selectionStart, selectionEnd } = state;
	if (selectionStart !== selectionEnd) return null;

	// 全文を解析する前に、現在の行だけで明らかに対象外の入力を除く
	const start = text.lastIndexOf('\n', selectionStart - 1) + 1;
	const end = text.indexOf('\n', selectionStart);
	if (!MAYBE_ITEM.test(text.slice(start, end === -1 ? undefined : end))) return null;

	const document = parse(text);
	const line = document.lines[lineAt(document, selectionStart)] as Line;
	const item = line.owner;
	if (line.kind !== 'item' || line.hasTab || !item || item.unsupported) return null;
	return { document, line, item, column: selectionStart - line.start };
}
