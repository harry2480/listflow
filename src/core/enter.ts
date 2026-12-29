import { type CaretItem, itemAtCaret } from './caret';
import { clearMarker } from './clear-marker';
import { outdentEmptyItem } from './move';
import { parse } from './parse';
import { renumberInserted } from './renumber';
import { keepsStructure } from './structure';
import type { EditorState, EditResult } from './types';

/**
 * リスト項目のEnterによる継続・分割・終了と、階層の解除を計算する。
 * GitHub標準にも継続の機能があるが、動かない画面があるため、記号の種類によらずListFlowが処理する。
 */
export function enter(state: EditorState): EditResult {
	const target = itemAtCaret(state);
	if (!target) return null;
	const { item, column } = target;
	if (column < item.bodyStart || item.padding === '') return null;

	if (item.isEmpty) {
		return item.parent ? outdentEmptyItem(state, target) : clearMarker(state, target);
	}
	return splitItem(state, target);
}

/** カーソル位置で項目を分け、後半を同じ階層の新しい項目にする。番号付きリストは続きを振り直す */
function splitItem(state: EditorState, { document, line, item }: CaretItem): EditResult {
	const caret = state.selectionStart;
	const prefix =
		line.text.slice(0, item.indent) + item.marker + item.padding + (item.task ? '[ ] ' : '');
	const text = `${state.text.slice(0, caret)}\n${prefix}${state.text.slice(caret)}`;

	const isSafe = keepsStructure(document, parse(text), {
		mapLine: (index) => (index > item.line ? index + 1 : index),
		// 元の項目の子要素と継続行は、GitHub標準の分割と同じく、後半の項目に続く
		newOwner: (index, owner) =>
			index > item.line && owner === item.line ? item.line + 1 : undefined,
	});
	if (!isSafe) return null;
	const position = caret + 1 + prefix.length;
	return renumberInserted(item, { text, selectionStart: position, selectionEnd: position });
}
