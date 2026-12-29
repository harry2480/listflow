/** 編集対象のテキストと選択範囲。位置はすべて UTF-16 コード単位で表す（`<textarea>` と同じ）。 */
export interface EditorState {
	readonly text: string;
	readonly selectionStart: number;
	readonly selectionEnd: number;
}

/** ListFlow が担当しうる操作。 */
export type EditOperation = 'enter' | 'backspace' | 'indent' | 'outdent';

/** 編集後の状態。`null` は「変更なし」を表し、GitHub やブラウザの標準動作に任せる。 */
export type EditResult = EditorState | null;
