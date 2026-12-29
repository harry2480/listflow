import type { CaretItem } from './caret';
import { LineEdit } from './line-edit';
import { type ListItem, type ParsedDocument, parse } from './parse';
import { renumber } from './renumber';
import { type Siblings, selectedItems } from './selection';
import { keepsStructure } from './structure';
import type { EditorState, EditResult } from './types';

/** 階層の変更の内容 */
interface Plan {
	readonly edit: LineEdit;
	/** 親が変わる項目の行番号と、新しい親の行番号（最上位は null） */
	readonly parents: Map<number, number | null>;
	/** 階層を変える項目の行番号。一緒に動く子は含まない */
	readonly moved: Set<number>;
	/** 階層を変えた項目の子になる、最初の兄弟項目の行番号 */
	readonly adopted: Set<number>;
}

/** 選択された項目を、直前の兄弟項目の子にする */
export function indent(state: EditorState): EditResult {
	return move(state, (group, _document, plan) => {
		const [first] = group;
		const parent = first.previous;
		if (!parent || parent.unsupported) return false;
		for (const item of group) {
			plan.edit.shiftItem(item, parent.contentIndent - item.indent);
			plan.parents.set(item.line, parent.line);
			plan.moved.add(item.line);
		}
		startNewList(first, parent.lastChild, plan.edit);
		return true;
	});
}

/**
 * ネストされた空の項目を、親項目の次の項目に変える。
 * 記号とチェックボックスの有無は親項目に合わせ、チェックボックスは未完了にする。
 */
export function outdentEmptyItem(
	state: EditorState,
	{ document, line, item }: CaretItem,
): EditResult {
	const { parent } = item;
	if (!parent) return null;
	const marker = parent.number === null ? parent.marker : `${parent.number + 1}${parent.type}`;
	const head = `${marker} ${parent.task === null ? '' : '[ ] '}`;
	const contentIndent = parent.indent + marker.length + 1;

	const plan = createPlan(document);
	if (!outdentGroup([item], document, plan, contentIndent)) return null;
	// 字下げの変更に加えて記号が変わる分だけ、子要素と継続行を動かす
	const markerShift = contentIndent - parent.indent - (item.contentIndent - item.indent);
	plan.edit.replaceHead(item, line.text.length - item.indent, head, markerShift);

	const end = line.start + line.text.length;
	return finish({ ...state, selectionStart: end, selectionEnd: end }, document, plan);
}

/** 選択された項目を、親項目と同じ階層にする */
export function outdent(state: EditorState): EditResult {
	return move(state, (...args) => outdentGroup(...args));
}

function outdentGroup(
	group: Siblings,
	document: ParsedDocument,
	plan: Plan,
	contentIndent?: number,
): boolean {
	const { parent } = group[0];
	if (!parent || parent.unsupported) return false;
	for (const item of group) {
		plan.edit.shiftItem(item, parent.indent - item.indent);
		plan.parents.set(item.line, parent.parent?.line ?? null);
		plan.moved.add(item.line);
	}
	const last = group.at(-1) as ListItem;
	const newContentIndent = contentIndent ?? last.contentIndent + parent.indent - last.indent;
	adoptFollowers(last, newContentIndent, document, plan);
	return true;
}

/** 浅くした項目の後ろに残る兄弟項目を、その項目の子として正しい位置に揃える */
function adoptFollowers(
	item: ListItem,
	contentIndent: number,
	document: ParsedDocument,
	plan: Plan,
): void {
	const followers = document.items.filter(
		(other) => other.parent === item.parent && other.line > item.line,
	);
	for (const follower of followers) {
		const isChild = follower.indent >= contentIndent && follower.indent < contentIndent + 4;
		if (!isChild) plan.edit.shiftItem(follower, contentIndent - follower.indent);
		plan.parents.set(follower.line, item.line);
	}
	if (followers[0]) {
		startNewList(followers[0], item.lastChild, plan.edit);
		plan.adopted.add(followers[0].line);
	}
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
	moveGroup: (group: Siblings, document: ParsedDocument, plan: Plan) => boolean,
): EditResult {
	const document = parse(state.text);
	const groups = selectedItems(state, document);
	if (!groups) return null;

	const plan = createPlan(document);
	// 一部の項目だけが動ける選択では、何も変更しない
	if (!groups.every((group) => moveGroup(group, document, plan))) return null;

	return finish(state, document, plan);
}

function createPlan(document: ParsedDocument): Plan {
	return {
		edit: new LineEdit(document),
		parents: new Map(),
		moved: new Set(),
		adopted: new Set(),
	};
}

/** 編集を適用して再採番する。想定した以外の構造の変化があれば「変更なし」にする */
function finish(state: EditorState, document: ParsedDocument, plan: Plan): EditResult {
	const result = plan.edit.apply(state);
	if (!result) return null;
	const isSafe = keepsStructure(document, parse(result.text), {
		newOwner: (line) => plan.parents.get(line),
	});
	return isSafe ? renumber(document, result, plan) : null;
}
