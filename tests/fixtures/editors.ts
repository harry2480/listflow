/**
 * GitHubの入力欄の構造を、調査結果（docs/investigation.md）をもとに独自に再現したHTML。
 * GitHubの配信コードは含まない。
 */
export const LEGACY_EDITOR = `
<form action="/save" method="post">
	<input id="title" type="text" aria-label="Title">
	<div class="tabs">
		<markdown-toolbar for="legacy"></markdown-toolbar>
		<textarea id="legacy" name="body" class="js-task-list-field"></textarea>
	</div>
	<button id="legacy-submit">Comment</button>
</form>`;

export const REACT_EDITOR = `
<fieldset>
	<header><div role="toolbar" aria-label="Formatting tools"><button type="button">Bold</button></div></header>
	<span><textarea id="react" aria-label="Markdown value"></textarea></span>
	<button id="react-submit" type="button">Create</button>
</fieldset>`;

export const OUT_OF_SCOPE = `
<input id="search" type="search">
<input id="text" type="text">
<textarea id="plain"></textarea>
<div class="code-editor"><div id="code" contenteditable="true" role="textbox"></div></div>
<div class="code-editor"><textarea id="code-textarea" aria-label="Code"></textarea></div>
<div id="preview" class="markdown-body" tabindex="-1"><ul><li>a</li></ul></div>`;
