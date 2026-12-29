import { LEGACY_EDITOR, OUT_OF_SCOPE, REACT_EDITOR } from './editors';

/**
 * GitHub標準のリスト処理を、調査結果（docs/investigation.md 2章）をもとに独自に再現したスクリプト。
 * GitHubの配信コードは含まない。ページ上で実行するため、文字列として埋め込む。
 */
function standardBehavior() {
	const LIST_ITEM = /^(\s*)([-*]|(\d+)\.)(\s+)(\[[ xX]\]\s)?(.*)$/;

	const w = window as unknown as {
		keys: string[];
		show(html: string): void;
	};
	/** ページ側に届いたキー操作の記録 */
	w.keys = [];
	window.addEventListener('keydown', (event) => w.keys.push(event.key), true);

	const lineStart = (text: string, position: number) => text.lastIndexOf('\n', position - 1) + 1;
	const lineEnd = (text: string, position: number) => {
		const end = text.indexOf('\n', position);
		return end === -1 ? text.length : end;
	};
	const replace = (textarea: HTMLTextAreaElement, start: number, end: number, text: string) => {
		textarea.setSelectionRange(start, end);
		if (text === '') document.execCommand('delete');
		else document.execCommand('insertText', false, text);
	};
	/** 直前の行に続く記号を返す。空の項目では null、項目でなければ undefined */
	const nextPrefix = (line: string) => {
		const match = LIST_ITEM.exec(line);
		if (!match) return undefined;
		const [, space, marker, number, , task, body] = match;
		if (!body?.trim()) return null;
		return `${space}${number ? `${Number(number) + 1}.` : marker} ${task ? '[ ] ' : ''}`;
	};
	/** カーソルの次の行から続く番号を1つずつ増やす */
	const incrementFollowing = (textarea: HTMLTextAreaElement, inserted: string) => {
		let expected = Number.parseInt(inserted.trim(), 10);
		if (Number.isNaN(expected)) return;
		const caret = textarea.selectionStart;
		const start = lineEnd(textarea.value, caret) + 1;
		const lines = textarea.value.slice(start).split('\n');
		let count = 0;
		while (count < lines.length && Number.parseInt(lines[count]?.trim() ?? '', 10) === expected) {
			lines[count] = (lines[count] as string).replace(/\d+/, String(++expected));
			count++;
		}
		if (count === 0) return;
		const text = lines.slice(0, count).join('\n');
		const original = textarea.value.slice(start).split('\n').slice(0, count).join('\n');
		replace(textarea, start, start + original.length, text);
		textarea.setSelectionRange(caret, caret);
	};
	/** 範囲選択中のTabは、選択された行を固定の2スペースで字下げする */
	const indentSelection = (event: KeyboardEvent) => {
		const textarea = event.currentTarget as HTMLTextAreaElement;
		if (event.key !== 'Tab' || event.defaultPrevented) return;
		if (textarea.selectionStart === textarea.selectionEnd) return;
		event.preventDefault();
		const start = lineStart(textarea.value, textarea.selectionStart);
		const end = lineEnd(textarea.value, textarea.selectionEnd);
		const text = textarea.value
			.slice(start, end)
			.split('\n')
			.map((line) => (event.shiftKey ? line.replace(/^ {1,2}/, '') : `  ${line}`))
			.join('\n');
		replace(textarea, start, end, text);
		textarea.setSelectionRange(start, start + text.length);
	};

	/**
	 * 従来型: 改行が入った後の input イベントで記号を補う。
	 * 改行を見分ける条件は調査で確認できていないため、`inputType` で判定すると仮定している。
	 */
	const attachLegacy = (textarea: HTMLTextAreaElement) => {
		let shift = false;
		let composing = false;
		textarea.addEventListener('compositionstart', () => {
			composing = true;
		});
		textarea.addEventListener('compositionend', () => {
			composing = false;
		});
		textarea.addEventListener('keydown', (event) => {
			shift = event.shiftKey;
			indentSelection(event);
		});
		textarea.addEventListener('input', (event) => {
			const { value, selectionStart: caret } = textarea;
			const isNewLine = (event as InputEvent).inputType === 'insertLineBreak';
			if (!isNewLine || shift || composing) return;
			const start = lineStart(value, caret - 1);
			const prefix = nextPrefix(value.slice(start, caret - 1));
			if (prefix === undefined) return;
			if (prefix === null) {
				replace(textarea, start, caret, '');
			} else {
				replace(textarea, caret, caret, prefix);
				incrementFollowing(textarea, prefix);
			}
		});
	};

	/** React版: keydownで処理し、処理済みのイベントは無視する。値は再描画のたびに書き戻される */
	const attachReact = (textarea: HTMLTextAreaElement, submit: HTMLButtonElement) => {
		let state = textarea.value;
		// 送信するのは要素の値ではなく、入力イベントで更新した状態
		submit.addEventListener('click', () => fetch('/save', { method: 'POST', body: state }));
		textarea.addEventListener('input', () => {
			state = textarea.value;
			queueMicrotask(() => {
				if (textarea.value !== state) textarea.value = state;
			});
		});
		textarea.addEventListener('keydown', (event) => {
			if (event.isComposing || event.keyCode === 229 || event.defaultPrevented) return;
			if (event.key === 'Enter' && !event.shiftKey) {
				const { value, selectionStart, selectionEnd } = textarea;
				const start = lineStart(value, selectionStart);
				const end = lineEnd(value, selectionEnd);
				const line = value.slice(start, selectionStart) + value.slice(selectionEnd, end);
				const prefix = nextPrefix(line);
				if (prefix === undefined) return;
				event.preventDefault();
				if (prefix === null) {
					replace(textarea, start, selectionEnd, '');
				} else {
					replace(textarea, selectionStart, selectionEnd, `\n${prefix}`);
					incrementFollowing(textarea, prefix);
				}
			}
			indentSelection(event);
		});
	};

	/** 画面の内容を入れ替える。ページ全体を読み込まない遷移の再現にも使う */
	w.show = (html) => {
		const main = document.querySelector('main') as HTMLElement;
		main.innerHTML = html;
		const legacy = main.querySelector<HTMLTextAreaElement>('#legacy');
		const react = main.querySelector<HTMLTextAreaElement>('#react');
		if (legacy) attachLegacy(legacy);
		const submit = main.querySelector<HTMLButtonElement>('#react-submit');
		if (react && submit) attachReact(react, submit);
	};
}

export const EDITORS_HTML = LEGACY_EDITOR + REACT_EDITOR + OUT_OF_SCOPE;

export const PAGE_HTML = `<!doctype html>
<html lang="ja">
<head><meta charset="utf-8"><title>ListFlow fixture</title></head>
<body>
<main></main>
<script>
(${standardBehavior.toString()})();
window.show(${JSON.stringify(EDITORS_HTML)});
</script>
</body>
</html>`;
