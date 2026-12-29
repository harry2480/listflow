import { findEditor, isShowingSuggestions } from '../adapters/github-editor';
import { applyEdit, readState, restoreSelectionAfterUndo } from '../adapters/textarea';
import { edit } from '../core/engine';
import type { EditOperation } from '../core/types';
import { trackComposition } from './composition';

/**
 * キー入力の補助を始める。リスナーは window に1組だけ置き、イベントが起きたときに対象を判定するので、
 * 入力欄の追加やページ遷移を監視する必要がない。`signal` を中止するとすべて解放される。
 */
export function startKeyboardAssist(target: Window, signal: AbortSignal): void {
	const composition = trackComposition(target, signal);

	target.addEventListener(
		'keydown',
		(event) => {
			const operation = operationFor(event);
			if (!operation || event.defaultPrevented || composition.isComposing(event)) return;
			const editor = findEditor(event.target);
			if (!editor || isShowingSuggestions(editor)) return;
			if (!run(editor, operation)) return;
			// 編集できたときだけ、標準動作とページ側の処理を止める
			event.preventDefault();
			event.stopImmediatePropagation();
		},
		{ capture: true, signal },
	);

	target.addEventListener(
		'input',
		(event) => {
			if ((event as InputEvent).inputType !== 'historyUndo') return;
			const editor = findEditor(event.target);
			if (editor) restoreSelectionAfterUndo(editor);
		},
		{ capture: true, signal },
	);
}

function operationFor(event: KeyboardEvent): EditOperation | null {
	if (event.ctrlKey || event.metaKey || event.altKey) return null;
	if (event.key === 'Tab') return event.shiftKey ? 'outdent' : 'indent';
	if (event.shiftKey) return null;
	if (event.key === 'Enter') return 'enter';
	if (event.key === 'Backspace') return 'backspace';
	return null;
}

function run(editor: HTMLTextAreaElement, operation: EditOperation): boolean {
	try {
		const before = readState(editor);
		const after = edit(before, operation);
		return after !== null && applyEdit(editor, before, after);
	} catch {
		// 計算に失敗した場合は何も変更せず、標準動作に任せる。入力内容を含みうるためログにも残さない
		return false;
	}
}
