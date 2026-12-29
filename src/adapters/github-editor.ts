/** 従来型の入力欄。GitHub自身のリスト処理もこのクラスを目印にしている */
const LEGACY_EDITOR = '.js-task-list-field';
/** React版の入力欄。CSSクラスはビルドごとに変わるため、アクセシビリティ用の名前で判定する */
const REACT_EDITOR = '[aria-label="Markdown value"]';
const REACT_TOOLBAR = '[aria-label="Formatting tools"]';
/** ツールバーとの関係を調べる範囲の外側。これより外にあるツールバーは別の入力欄のものとみなす */
const EDITOR_BOUNDARY = 'form, main, body, dialog, [role="dialog"]';

/** Markdown入力欄があっても対応画面に含めないページ（ファイルの作成・編集、Wiki、リリース） */
const EXCLUDED_PATH = /^\/[^/]+\/[^/]+\/(?:edit|new|wiki|releases)(?:\/|$)/;

/** イベントの発生元が、編集できる対象エディタならその `<textarea>` を返す */
export function findEditor(target: EventTarget | null): HTMLTextAreaElement | null {
	if (!(target instanceof HTMLTextAreaElement)) return null;
	if (target.disabled || target.readOnly) return null;
	if (EXCLUDED_PATH.test(target.ownerDocument.location.pathname)) return null;
	if (target.matches(`${LEGACY_EDITOR}, ${REACT_EDITOR}`) || hasOwnToolbar(target)) return target;
	return null;
}

/** 入力欄を囲む範囲に、書式ツールバーがあり、ほかの `<textarea>` がないかを調べる */
function hasOwnToolbar(textarea: HTMLTextAreaElement): boolean {
	let container = textarea.parentElement;
	while (container && !container.matches(EDITOR_BOUNDARY)) {
		if (container.querySelector(REACT_TOOLBAR)) {
			return container.querySelectorAll('textarea').length === 1;
		}
		container = container.parentElement;
	}
	return false;
}

/**
 * メンションやIssue番号などの入力候補が表示されているか。
 * 従来型もReact版も、候補の表示中は入力欄自体に `aria-expanded="true"` を付ける。
 */
export function isShowingSuggestions(editor: HTMLTextAreaElement): boolean {
	return (
		editor.getAttribute('aria-expanded') === 'true' || editor.hasAttribute('aria-activedescendant')
	);
}
