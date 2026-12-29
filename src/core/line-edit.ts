import { type Line, type ListItem, lineAt, type ParsedDocument } from './parse';
import type { EditorState } from './types';

/**
 * 字下げと記号だけを変える編集を、行単位で組み立てる。
 * 本文には触れないため、文字が失われない。
 */
export class LineEdit {
	private readonly shifts = new Map<number, number>();
	private readonly heads = new Map<number, { length: number; text: string }>();

	constructor(private readonly document: ParsedDocument) {}

	/** 項目を、子要素と継続行ごと左右に動かす */
	shiftItem(item: ListItem, amount: number): void {
		for (let line = item.line; line <= item.endLine; line++) this.shift(line, amount);
	}

	/** 記号を置き換え、幅が変わった分だけ子要素と継続行を動かす */
	replaceMarker(item: ListItem, marker: string): void {
		this.replaceHead(item, item.marker.length, marker, marker.length - item.marker.length);
	}

	/** 字下げの直後から length 文字を置き換え、子要素と継続行を contentShift だけ動かす */
	replaceHead(item: ListItem, length: number, text: string, contentShift: number): void {
		this.heads.set(item.line, { length, text });
		for (let line = item.line + 1; line <= item.endLine; line++) this.shift(line, contentShift);
	}

	/** 編集を適用する。字下げにタブを含む行を動かす必要がある場合は null */
	apply(state: EditorState): EditorState | null {
		const texts: string[] = [];
		/** 行ごとの、置き換える先頭部分の長さと、置き換え後の長さ */
		const lengths = new Map<number, { from: number; to: number }>();

		for (const [index, line] of this.document.lines.entries()) {
			const shift = this.shifts.get(index) ?? 0;
			const head = this.heads.get(index);
			// 字下げのない継続行は、動かさなくても項目に属し続ける
			const isFixed = line.text === '' || line.kind === 'blank' || (line.lazy && line.indent === 0);
			if ((shift === 0 && !head) || isFixed) {
				texts.push(line.text);
				continue;
			}
			if (line.hasTab) return null;
			const prefix = ' '.repeat(Math.max(0, line.indent + shift)) + (head?.text ?? '');
			const from = line.indent + (head?.length ?? 0);
			lengths.set(index, { from, to: prefix.length });
			texts.push(prefix + line.text.slice(from));
		}

		const starts: number[] = [];
		let start = 0;
		for (const text of texts) {
			starts.push(start);
			start += text.length + 1;
		}

		const isRange = state.selectionStart !== state.selectionEnd;
		const move = (position: number) => {
			const index = lineAt(this.document, position);
			const column = position - (this.document.lines[index] as Line).start;
			const length = lengths.get(index);
			let moved = column;
			// 行頭から始まる選択範囲は、行頭のままにして行全体を指し続ける
			if (length && !(isRange && column === 0)) {
				moved = column + length.to - length.from;
				if (column < length.from) moved = Math.min(Math.max(0, moved), length.to);
			}
			return (starts[index] as number) + moved;
		};
		return {
			text: texts.join('\n'),
			selectionStart: move(state.selectionStart),
			selectionEnd: move(state.selectionEnd),
		};
	}

	private shift(line: number, amount: number): void {
		this.shifts.set(line, (this.shifts.get(line) ?? 0) + amount);
	}
}
