import type { CaretItem } from './caret';
import { parse } from './parse';
import { renumber } from './renumber';
import { keepsStructure } from './structure';
import type { EditorState, EditResult } from './types';

/**
 * 空の項目の記号（チェックボックスを含む）を取り除く。字下げは残し、カーソルをその直後に置く。番号付きリストは続きを振り直す。
 * 子要素や継続行を持つ項目では、親を失わせないため変更しない。
 */
export function clearMarker(state: EditorState, { document, line, item }: CaretItem): EditResult {
	if (item.endLine !== item.line) return null;
	const caret = line.start + item.indent;
	const text = state.text.slice(0, caret) + state.text.slice(line.start + line.text.length);
	if (!keepsStructure(document, parse(text), { changedLine: item.line })) return null;
	return renumber(
		document,
		{ text, selectionStart: caret, selectionEnd: caret },
		{ moved: new Set([item.line]), adopted: new Set() },
	);
}
