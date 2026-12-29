import type { ListItem, ParsedDocument } from './parse';

interface StructureChange {
	/** 編集前の行番号に対応する、編集後の行番号。省略時は同じ */
	mapLine?: (line: number) => number;
	/** 種類が変わってよい、編集前の行番号 */
	changedLine?: number;
	/** 属する項目が変わる行について、編集後の項目の行番号（最上位は null）。変わらない行は undefined */
	newOwner?: (line: number, owner: number | null) => number | null | undefined;
}

/** 行が属する項目。項目の先頭行では、その親 */
function containerOf(document: ParsedDocument, line: number): number | null {
	let item: ListItem | null = document.lines[line]?.owner ?? null;
	while (item?.line === line) item = item.parent;
	return item?.line ?? null;
}

/**
 * 編集の前後で、想定した変更以外に行の種類と親子関係が変わっていないかを確かめる。
 * 編集結果をエディタへ渡す前の安全確認に使う。
 */
export function keepsStructure(
	before: ParsedDocument,
	after: ParsedDocument,
	{ mapLine = (line) => line, changedLine, newOwner = () => undefined }: StructureChange = {},
): boolean {
	return before.lines.every((line, index) => {
		if (index === changedLine) return true;
		const mapped = mapLine(index);
		if (after.lines[mapped]?.kind !== line.kind) return false;
		if (line.kind === 'blank') return true;
		const owner = containerOf(before, index);
		const override = newOwner(index, owner);
		const expected = override !== undefined ? override : owner === null ? null : mapLine(owner);
		return containerOf(after, mapped) === expected;
	});
}
