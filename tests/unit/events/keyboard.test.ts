// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as engine from '../../../src/core/engine';
import { startKeyboardAssist } from '../../../src/events/keyboard';
import { LEGACY_EDITOR, OUT_OF_SCOPE, REACT_EDITOR } from '../../fixtures/editors';
import { execCommand } from '../../fixtures/exec-command';

let controller: AbortController;
/** ページ側のキー処理。ListFlowが処理した操作は届かない */
const onPageKeydown = vi.fn();

const $ = (selector: string) => document.querySelector(selector) as HTMLTextAreaElement;

function focus(selector: string, text: string, caret = text.length) {
	const editor = $(selector);
	editor.value = text;
	editor.focus();
	editor.setSelectionRange(caret, caret);
	return editor;
}

/** キーを押し、標準動作が行われるか（抑制されていないか）を返す */
function press(target: Element, key: string, init: KeyboardEventInit = {}): boolean {
	return target.dispatchEvent(
		new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }),
	);
}

beforeEach(() => {
	window.history.replaceState(null, '', '/owner/repo/issues/new');
	document.body.innerHTML = LEGACY_EDITOR + REACT_EDITOR + OUT_OF_SCOPE;
	document.execCommand = execCommand;
	controller = new AbortController();
	startKeyboardAssist(window, controller.signal);
	onPageKeydown.mockClear();
	window.addEventListener('keydown', onPageKeydown, { capture: true, signal: controller.signal });
});

afterEach(() => {
	controller.abort();
	vi.restoreAllMocks();
});

describe.each(['#legacy', '#react'])('%s での操作', (selector) => {
	it.each([
		['Enter', '- [ ] ああ', '- [ ] ああ\n- [ ] '],
		['Enter', '* a', '* a\n* '],
		['Enter', '1. a', '1. a\n2. '],
		['Enter', '- ', ''],
		['Enter', '+ [x] a', '+ [x] a\n+ [ ] '],
		['Enter', '+ a\n+ ', '+ a\n'],
		['Enter', '- a\n  - ', '- a\n- '],
		['Backspace', '- a\n- [ ] ', '- a\n'],
	])('%s を処理し、ページ側に届けない: %j', (key, before, after) => {
		const editor = focus(selector, before);
		expect(press(editor, key)).toBe(false);
		expect(editor.value).toBe(after);
		expect(onPageKeydown).not.toHaveBeenCalled();
	});

	it('TabとShift + Tabで階層を変え、ページ側に届けない', () => {
		const editor = focus(selector, '1. a\n- b\n- c');
		editor.setSelectionRange(5, 12);
		expect(press(editor, 'Tab')).toBe(false);
		expect(editor.value).toBe('1. a\n   - b\n   - c');
		expect(press(editor, 'Tab', { shiftKey: true })).toBe(false);
		expect(editor.value).toBe('1. a\n- b\n- c');
		expect([editor.selectionStart, editor.selectionEnd]).toEqual([5, 12]);
		expect(onPageKeydown).not.toHaveBeenCalled();
	});

	it('Enterで文章の途中を分割する', () => {
		const editor = focus(selector, '+ ab', 3);
		press(editor, 'Enter');
		expect(editor.value).toBe('+ a\n+ b');
		expect(editor.selectionStart).toBe(6);
	});

	it.each([
		['Enter', '1) a'],
		['Enter', '```\n- a'],
		['Enter', '文章'],
		['Backspace', '- a'],
		['a', '+ a'],
	])('%s を標準に任せ、ページ側に届ける: %j', (key, text) => {
		const editor = focus(selector, text);
		expect(press(editor, key)).toBe(true);
		expect(editor.value).toBe(text);
		expect(onPageKeydown).toHaveBeenCalledTimes(1);
	});
});

/** 何も変更せず、標準動作とページ側の処理を妨げないことを確かめる */
function expectUntouched(editor: HTMLTextAreaElement, key: string, init?: KeyboardEventInit) {
	const { value } = editor;
	onPageKeydown.mockClear();
	expect(press(editor, key, init)).toBe(true);
	expect(editor.value).toBe(value);
	expect(onPageKeydown).toHaveBeenCalledTimes(1);
}

describe('上書きしない操作', () => {
	it.each([{ shiftKey: true }, { ctrlKey: true }, { metaKey: true }, { altKey: true }])(
		'修飾キー %j',
		(init) => {
			expectUntouched(focus('#legacy', '+ a'), 'Enter', init);
			expectUntouched(focus('#legacy', '+ '), 'Backspace', init);
			if (!init.shiftKey) expectUntouched(focus('#legacy', '- a\n- b'), 'Tab', init);
		},
	);

	it('階層を変えられない場合のTabは、フォーカス移動に任せる', () => {
		expectUntouched(focus('#legacy', '- a'), 'Tab');
		expectUntouched(focus('#legacy', '- a'), 'Tab', { shiftKey: true });
		expectUntouched(focus('#legacy', '文章'), 'Tab');
		expectUntouched(focus('#plain', '- a\n- b'), 'Tab');
	});

	it('入力候補の表示中', () => {
		const editor = focus('#legacy', '+ @a');
		editor.setAttribute('aria-expanded', 'true');
		expectUntouched(editor, 'Enter');
		editor.setAttribute('aria-expanded', 'false');
		expect(press(editor, 'Enter')).toBe(false);
	});

	it('対象外の入力欄', () => {
		expectUntouched(focus('#plain', '+ a'), 'Enter');
		expectUntouched(focus('#code-textarea', '+ a'), 'Enter');
	});

	it('編集結果を反映できない場合', () => {
		document.execCommand = () => false;
		expectUntouched(focus('#legacy', '+ a'), 'Enter');
	});

	it('計算中に例外が起きた場合', () => {
		vi.spyOn(engine, 'edit').mockImplementation(() => {
			throw new Error('失敗');
		});
		expectUntouched(focus('#legacy', '+ a'), 'Enter');
	});
});

// 合成イベントでの確認であり、実際のIMEでの動作を保証するものではない
describe('IMEの変換中（合成イベント）', () => {
	const compose = (editor: Element, type: string) =>
		editor.dispatchEvent(new CompositionEvent(type, { bubbles: true }));

	it('isComposing または keyCode 229 のキー操作を上書きしない', () => {
		const editor = focus('#legacy', '+ あ');
		expectUntouched(editor, 'Enter', { isComposing: true });
		expectUntouched(editor, 'Enter', { keyCode: 229 });
	});

	it('compositionイベントの間は上書きせず、終了後のEnterは動作する', () => {
		const editor = focus('#legacy', '+ あ');
		compose(editor, 'compositionstart');
		expectUntouched(editor, 'Enter');
		compose(editor, 'compositionend');
		expect(press(editor, 'Enter')).toBe(false);
		expect(editor.value).toBe('+ あ\n+ ');
	});

	it('変換中の入力欄が取り除かれても、ほかの入力欄は動作する', () => {
		const editor = focus('#legacy', '+ あ');
		compose(editor, 'compositionstart');
		editor.remove();
		const other = focus('#react', '+ a');
		expect(press(other, 'Enter')).toBe(false);
	});
});

describe('リスナーの管理', () => {
	it('後から追加された入力欄でも、1回だけ動作する', () => {
		document.body.innerHTML = '';
		document.body.innerHTML = LEGACY_EDITOR;
		const editor = focus('#legacy', '+ a');
		press(editor, 'Enter');
		expect(editor.value).toBe('+ a\n+ ');
	});

	it('中止するとすべて解放される', () => {
		controller.abort();
		const editor = focus('#legacy', '+ a');
		expect(press(editor, 'Enter')).toBe(true);
		expect(editor.value).toBe('+ a');
	});
});
