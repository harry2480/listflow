import { itemAtCaret } from './caret';
import { clearMarker } from './clear-marker';
import type { EditorState, EditResult } from './types';

/** 空の項目で記号の直後にカーソルがある場合、記号全体を一度に取り除く */
export function backspace(state: EditorState): EditResult {
	const target = itemAtCaret(state);
	if (!target) return null;
	const { item, column } = target;
	if (!item.isEmpty || item.padding === '' || column !== item.bodyStart) return null;
	return clearMarker(state, target);
}
