import { type CaretItem, itemAtCaret } from './caret';
import { clearMarker } from './clear-marker';
import { outdentEmptyItem } from './move';
import { parse } from './parse';
import { keepsStructure } from './structure';
import type { EditorState, EditResult } from './types';

/** Enterのうち、GitHub標準にない操作だけを処理する。`-`、`*`、番号の継続・分割・終了は標準に任せる */
export function enter(state: EditorState): EditResult {
	const target = itemAtCaret(state);
	if (!target) return null;
	const { item, column } = target;
	if (column < item.bodyStart || item.padding === '') return null;

	// 標準では最上位まで一度に解除されるため、ネストされた空の項目は記号の種類によらず処理する
	if (item.isEmpty && item.parent) return outdentEmptyItem(state, target);
	if (item.type !== '+') return null;
	if (item.isEmpty) return clearMarker(state, target);
	return splitItem(state, target);
}

/** カーソル位置で項目を分け、後半を同じ階層の新しい項目にする */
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
	return { text, selectionStart: position, selectionEnd: position };
}
