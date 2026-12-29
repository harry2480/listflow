import { LineEdit } from './line-edit';
import { type ListItem, type ParsedDocument, parse } from './parse';
import { keepsStructure } from './structure';
import type { EditorState, EditResult } from './types';

/** CommonMarkで認識される番号の上限（9桁） */
const MAX_NUMBER = 999_999_999;

/** 番号の付け方。`repeated` はすべて `1.` のように同じ番号を並べる書き方 */
type Style = 'sequential' | 'repeated' | 'irregular';

export interface MovedItems {
	/** 階層の変更や記号の削除の対象になった項目の行番号 */
	readonly moved: ReadonlySet<number>;
	/** 移動した項目の子になり、新しいリストの先頭になりうる項目の行番号 */
	readonly adopted: ReadonlySet<number>;
}

/**
 * 移動や解除の影響を受けた番号付きリストだけを振り直す。
 * 桁数が変わった項目では、子要素と継続行の字下げも合わせる。安全に振り直せない場合は state をそのまま返す。
 *
 * @param before 移動や解除をする前の文書。state とは行番号が対応していること
 */
export function renumber(
	before: ParsedDocument,
	state: EditorState,
	{ moved, adopted }: MovedItems,
): EditorState {
	const document = parse(state.text);
	const originals = new Map(before.items.map((item) => [item.line, item]));
	const edit = new LineEdit(document);
	let changed = false;

	for (const list of affectedLists(before, document, { moved, adopted })) {
		const first = list[0] as ListItem;
		const style = styleOf(list, moved, originals);
		if (style === 'irregular' || list.some(hasLeadingZero)) continue;

		const isNew = moved.has(first.line) || adopted.has(first.line);
		const start = isNew ? 1 : (originals.get(first.line)?.list[0]?.number ?? 1);
		if (start + list.length > MAX_NUMBER) continue;
		for (const [index, item] of list.entries()) {
			const number = style === 'repeated' ? start : start + index;
			if (item.number === number) continue;
			edit.replaceMarker(item, `${number}${item.type}`);
			changed = true;
		}
	}
	if (!changed) return state;

	const result = edit.apply(state);
	return result && keepsStructure(document, parse(result.text)) ? result : state;
}

/**
 * 項目の直後に挿入した同じ記号の項目に、続きの番号を付ける。
 * 連番のリストは後ろの項目も振り直し、同じ番号を並べるリストはそのままにする。それ以外では、挿入した項目だけに番号を付ける。
 *
 * @param source 挿入する前の文書での、直前の項目
 */
export function renumberInserted(source: ListItem, state: EditorState): EditResult {
	const style = styleOfList(source.list);
	if (source.number === null || style === 'repeated') return state;

	const document = parse(state.text);
	const inserted = document.items.find(({ line }) => line === source.line + 1);
	if (!inserted) return null;
	const isSequential = style === 'sequential' && !source.list.some(hasLeadingZero);
	const targets = isSequential ? inserted.list.slice(inserted.list.indexOf(inserted)) : [inserted];
	if (source.number + targets.length > MAX_NUMBER) return null;

	const edit = new LineEdit(document);
	for (const [index, item] of targets.entries()) {
		edit.replaceMarker(item, `${source.number + 1 + index}${item.type}`);
	}
	const result = edit.apply(state);
	return result && keepsStructure(document, parse(result.text)) ? result : null;
}

/** 動いた項目が入ったリストと、動いた項目が抜けたリストを返す */
function affectedLists(
	before: ParsedDocument,
	after: ParsedDocument,
	{ moved, adopted }: MovedItems,
): Set<ListItem[]> {
	const lines = new Set([...moved, ...adopted]);
	const sources = new Set(
		before.items.filter((item) => moved.has(item.line)).map((item) => item.list),
	);
	for (const list of sources) for (const item of list) lines.add(item.line);
	const lists = new Set<ListItem[]>();
	for (const item of after.items) {
		if (lines.has(item.line) && item.type === '.') lists.add(item.list);
	}
	return lists;
}

function styleOfList(list: readonly ListItem[]): Style {
	const start = list[0]?.number ?? 0;
	if (list.every(({ number }, index) => number === start + index)) return 'sequential';
	if (list.every(({ number }) => number === start)) return 'repeated';
	return 'irregular';
}

/** `01.` のように、0で始まる2桁以上の番号か */
function hasLeadingZero(item: ListItem): boolean {
	return /^0\d/.test(item.marker);
}

/** 動いていない項目の、編集前の番号の付け方を調べる */
function styleOf(
	list: readonly ListItem[],
	moved: ReadonlySet<number>,
	originals: ReadonlyMap<number, ListItem>,
): Style {
	const sources = new Set<ListItem[]>();
	for (const item of list) {
		const original = originals.get(item.line);
		if (original && !moved.has(item.line) && original.list.length > 1) sources.add(original.list);
	}
	const styles = new Set<Style>();
	for (const source of sources) styles.add(styleOfList(source));
	// 書き方の違うリストが合わさった場合は、どちらに合わせるか決められない
	if (styles.size > 1) return 'irregular';
	return [...styles][0] ?? 'sequential';
}
