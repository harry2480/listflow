import { LineEdit } from './line-edit';
import { type ListItem, type ParsedDocument, parse } from './parse';
import { type Siblings, selectedItems } from './selection';
import { keepsStructure } from './structure';
import type { EditorState, EditResult } from './types';

/** 階層の変更によって親が変わる項目の行番号と、新しい親の行番号（最上位は null） */
type NewParents = Map<number, number | null>;

/** 選択された項目を、直前の兄弟項目の子にする */
export function indent(state: EditorState): EditResult {
	return move(state, (group, _document, edit, parents) => {
		const [first] = group;
		const parent = first.previous;
		if (!parent || parent.unsupported) return false;
		for (const item of group) {
			edit.shiftItem(item, parent.contentIndent - item.indent);
			parents.set(item.line, parent.line);
		}
		startNewList(first, parent.lastChild, edit);
		return true;
	});
}

/** 選択された項目を、親項目と同じ階層にする */
export function outdent(state: EditorState): EditResult {
	return move(state, outdentGroup);
}

function outdentGroup(
	group: Siblings,
	document: ParsedDocument,
	edit: LineEdit,
	parents: NewParents,
): boolean {
	const { parent } = group[0];
	if (!parent || parent.unsupported) return false;
	for (const item of group) {
		edit.shiftItem(item, parent.indent - item.indent);
		parents.set(item.line, parent.parent?.line ?? null);
	}
	const last = group.at(-1) as ListItem;
	adoptFollowers(last, last.contentIndent + parent.indent - last.indent, document, edit, parents);
	return true;
}

/** 浅くした項目の後ろに残る兄弟項目を、その項目の子として正しい位置に揃える */
function adoptFollowers(
	item: ListItem,
	contentIndent: number,
	document: ParsedDocument,
	edit: LineEdit,
	parents: NewParents,
): void {
	const followers = document.items.filter(
		(other) => other.parent === item.parent && other.line > item.line,
	);
	for (const follower of followers) {
		const isChild = follower.indent >= contentIndent && follower.indent < contentIndent + 4;
		if (!isChild) edit.shiftItem(follower, contentIndent - follower.indent);
		parents.set(follower.line, item.line);
	}
	if (followers[0]) startNewList(followers[0], item.lastChild, edit);
}

/**
 * 移動先で新しい番号付きリストが始まる場合、番号を1にする。
 * 1以外の番号は段落に割り込めず、項目として認識されないため、移動と同時に変える必要がある。
 */
function startNewList(first: ListItem, previous: ListItem | null, edit: LineEdit): void {
	if (first.number === null || first.number === 1 || previous?.type === first.type) return;
	edit.replaceMarker(first, `1${first.type}`);
}

function move(
	state: EditorState,
	moveGroup: (
		group: Siblings,
		document: ParsedDocument,
		edit: LineEdit,
		parents: NewParents,
	) => boolean,
): EditResult {
	const document = parse(state.text);
	const groups = selectedItems(state, document);
	if (!groups) return null;

	const edit = new LineEdit(document);
	const parents: NewParents = new Map();
	// 一部の項目だけが動ける選択では、何も変更しない
	if (!groups.every((group) => moveGroup(group, document, edit, parents))) return null;

	const result = edit.apply(state);
	if (!result) return null;
	const isSafe = keepsStructure(document, parse(result.text), {
		newOwner: (line) => parents.get(line),
	});
	return isSafe ? result : null;
}
