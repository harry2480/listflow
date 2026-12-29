import { backspace } from './backspace';
import { enter } from './enter';
import { indent, outdent } from './move';
import type { EditOperation, EditorState, EditResult } from './types';

/** 操作に対する編集結果を計算する。担当外の操作や安全に解釈できない入力では null を返す */
export function edit(state: EditorState, operation: EditOperation): EditResult {
	// `<textarea>` の値の改行は必ず LF になる。それ以外は想定外の入力として扱う
	if (state.text.includes('\r')) return null;
	switch (operation) {
		case 'enter':
			return enter(state);
		case 'backspace':
			return backspace(state);
		case 'indent':
			return indent(state);
		case 'outdent':
			return outdent(state);
	}
}
