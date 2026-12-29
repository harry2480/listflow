/** jsdomにない `execCommand` を、Chromiumと同じく選択範囲を置き換えて `input` を発生させる形で補う */
export function execCommand(command: string, _showUI?: boolean, value = ''): boolean {
	const textarea = document.activeElement as HTMLTextAreaElement;
	const { selectionStart, selectionEnd } = textarea;
	const insert = command === 'delete' ? '' : value;
	textarea.setRangeText(insert, selectionStart, selectionEnd, 'end');
	const inputType = command === 'delete' ? 'deleteContentBackward' : 'insertText';
	textarea.dispatchEvent(new InputEvent('input', { bubbles: true, inputType, data: insert }));
	return true;
}
