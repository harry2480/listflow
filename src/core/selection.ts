import { type Line, type ListItem, lineAt, type ParsedDocument } from './parse';
import type { EditorState } from './types';

/** 同じ親を持つ、隣り合った項目のまとまり */
export type Siblings = readonly [ListItem, ...ListItem[]];

/**
 * カーソルまたは選択範囲が指す項目を、一緒に動かす単位にまとめて返す。
 * 親も選ばれている項目は親と一緒に動くため含めない。安全に解釈できない選択では null を返す。
 */
export function selectedItems(state: EditorState, document: ParsedDocument): Siblings[] | null {
	const first = lineAt(document, state.selectionStart);
	let last = lineAt(document, state.selectionEnd);
	// 次の行の行頭で終わる選択は、その行を含まない
	if (last > first && document.lines[last]?.start === state.selectionEnd) last--;

	const selected = new Set<ListItem>();
	for (let index = first; index <= last; index++) {
		const line = document.lines[index] as Line;
		if (line.kind === 'blank') continue;
		if ((line.kind !== 'item' && line.kind !== 'text') || line.lazy || !line.owner) return null;
		// 選択範囲より前にある項目の継続行は、選択がその継続行から始まる場合だけ認める
		if (line.kind === 'text' && line.owner.line < first && selected.size > 0) {
			if (!selected.has(line.owner)) return null;
		}
		if (line.owner.unsupported) return null;
		selected.add(line.owner);
	}

	const groups: [ListItem, ...ListItem[]][] = [];
	for (const item of selected) {
		if (hasSelectedAncestor(item, selected)) continue;
		const group = groups.at(-1);
		if (group && item.previous === group.at(-1)) group.push(item);
		else groups.push([item]);
	}
	return groups.length > 0 ? groups : null;
}

function hasSelectedAncestor(item: ListItem, selected: ReadonlySet<ListItem>): boolean {
	for (let parent = item.parent; parent; parent = parent.parent) {
		if (selected.has(parent)) return true;
	}
	return false;
}
