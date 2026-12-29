// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { findEditor, isShowingSuggestions } from '../../../src/adapters/github-editor';
import { LEGACY_EDITOR, OUT_OF_SCOPE, REACT_EDITOR } from '../../fixtures/editors';

const $ = (selector: string) => document.querySelector(selector) as HTMLElement;

beforeEach(() => {
	window.history.replaceState(null, '', '/owner/repo/issues/new');
	document.body.innerHTML = LEGACY_EDITOR + REACT_EDITOR + OUT_OF_SCOPE;
});

describe('対象エディタの判定', () => {
	it.each(['#legacy', '#react'])('%s を対象とする', (selector) => {
		expect(findEditor($(selector))).toBe($(selector));
	});

	it('ラベルがなくても、専用のツールバーを持つ入力欄を対象とする', () => {
		$('#react').removeAttribute('aria-label');
		expect(findEditor($('#react'))).toBe($('#react'));
	});

	it.each(['#title', '#search', '#text', '#plain', '#code', '#code-textarea', '#preview'])(
		'%s を対象外とする',
		(selector) => {
			expect(findEditor($(selector))).toBeNull();
		},
	);

	it('ツールバーと同じ範囲に複数の入力欄がある場合は対象外とする', () => {
		$('#react').removeAttribute('aria-label');
		$('fieldset').insertAdjacentHTML('beforeend', '<textarea></textarea>');
		expect(findEditor($('#react'))).toBeNull();
	});

	it('編集できない入力欄を対象外とする', () => {
		($('#legacy') as HTMLTextAreaElement).readOnly = true;
		($('#react') as HTMLTextAreaElement).disabled = true;
		expect(findEditor($('#legacy'))).toBeNull();
		expect(findEditor($('#react'))).toBeNull();
	});

	it.each([
		'/owner/repo/edit/main/README.md',
		'/owner/repo/new/main',
		'/owner/repo/wiki/Home/_edit',
		'/owner/repo/releases/new',
	])('%s では対象外とする', (path) => {
		window.history.replaceState(null, '', path);
		expect(findEditor($('#legacy'))).toBeNull();
	});

	it.each([
		'/owner/repo/issues/1',
		'/owner/repo/pull/1/files',
		'/owner/repo/compare/a...b',
		'/owner/repo/discussions/new',
		'/orgs/owner/projects/1',
		'/owner/wiki/issues/new',
	])('%s では対象とする', (path) => {
		window.history.replaceState(null, '', path);
		expect(findEditor($('#legacy'))).toBe($('#legacy'));
	});

	it('要素以外を対象外とする', () => {
		expect(findEditor(null)).toBeNull();
		expect(findEditor(window)).toBeNull();
	});
});

it('入力候補の表示中かを判定する', () => {
	const editor = $('#legacy') as HTMLTextAreaElement;
	expect(isShowingSuggestions(editor)).toBe(false);
	editor.setAttribute('aria-expanded', 'false');
	expect(isShowingSuggestions(editor)).toBe(false);
	editor.setAttribute('aria-expanded', 'true');
	expect(isShowingSuggestions(editor)).toBe(true);
	editor.removeAttribute('aria-expanded');
	editor.setAttribute('aria-activedescendant', 'option-1');
	expect(isShowingSuggestions(editor)).toBe(true);
});
