/**
 * Markdownのリスト構造を行単位で解析する。
 *
 * CommonMark / GFM のブロック構造のうち、リスト項目の階層とコードブロックの判定に必要な部分だけを扱う。
 * 方式と標準との差は docs/アーキテクチャ.md を参照。
 */

export interface ListItem {
	/** 項目の記号がある行番号 */
	readonly line: number;
	/** 記号の左端の桁 */
	readonly indent: number;
	/** `-` や `10.` などの記号。チェックボックスは含まない */
	readonly marker: string;
	/** 番号付きリストの番号。箇条書きでは null */
	readonly number: number | null;
	/** 同じリストかを決める文字（`-` `*` `+` `.` `)`） */
	readonly type: string;
	/** 子要素に必要な桁。記号と後続空白の幅で決まり、チェックボックスは含まない */
	readonly contentIndent: number;
	/** 行内で本文が始まる位置（記号・空白・チェックボックスの直後） */
	readonly bodyStart: number;
	/** 記号と本文の間の空白 */
	readonly padding: string;
	readonly task: ' ' | 'x' | 'X' | null;
	/** 本文がないか、空白だけの項目 */
	readonly isEmpty: boolean;
	/** `- - a` のように1行に複数の記号がある、または未対応の記号の項目。編集の起点にしない */
	readonly unsupported: boolean;
	readonly parent: ListItem | null;
	/** 直前の兄弟項目。間に段落などがある場合は null */
	readonly previous: ListItem | null;
	readonly list: ListItem[];
	/** 子要素と継続行を含む最後の行（末尾の空行は含まない） */
	endLine: number;
	/** 最後の子ブロックがリストの場合、その最後の項目 */
	lastChild: ListItem | null;
}

/**
 * - `item`: リスト項目の先頭行
 * - `text`: 段落の行（`owner` があれば、その項目の継続行）
 * - `code`: コードブロック（フェンスの行を含む）
 * - `other`: 見出し、引用、HTML、水平線など
 */
export type LineKind = 'item' | 'text' | 'blank' | 'code' | 'other';

export interface Line {
	readonly text: string;
	/** 全文での開始位置 */
	readonly start: number;
	readonly kind: LineKind;
	/** 先頭の空白の桁数 */
	readonly indent: number;
	/** 先頭の空白、または記号の後ろにタブがある */
	readonly hasTab: boolean;
	/** この行を含む最も内側の項目。項目の先頭行では、その項目自身 */
	readonly owner: ListItem | null;
	/** 字下げが足りないまま前の段落を続けている行 */
	readonly lazy: boolean;
}

export interface ParsedDocument {
	readonly lines: readonly Line[];
	/** 出現順のすべての項目 */
	readonly items: readonly ListItem[];
}

const THEMATIC_BREAK = /^(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/;
const SETEXT_UNDERLINE = /^(?:=+|-+)[ \t]*$/;
const ATX_HEADING = /^#{1,6}(?:[ \t]|$)/;
const FENCE_OPEN = /^(`{3,})[^`]*$|^(~{3,})/;
const LIST_MARKER = /^([-*+]|(\d{1,9})([.)]))(?=[ \t]|$)/;
const TASK_MARKER = /^\[([ xX])\](?=[ \t]|$)/;

/** CommonMarkのHTMLブロック。終了条件が null のものは空行で終わる */
const HTML_BLOCKS: ReadonlyArray<readonly [open: RegExp, close: RegExp | null]> = [
	[/^<(?:script|pre|style|textarea)(?:\s|>|$)/i, /<\/(?:script|pre|style|textarea)>/i],
	[/^<!--/, /-->/],
	[/^<\?/, /\?>/],
	[/^<![a-z]/i, />/],
	[/^<!\[CDATA\[/, /\]\]>/],
	[
		/^<\/?(?:address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe|legend|li|link|main|menu|menuitem|nav|noframes|ol|optgroup|option|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title|tr|track|ul)(?:\s|\/?>|$)/i,
		null,
	],
];
/** 段落に割り込めない種類のHTMLブロック（1行が1つのタグだけでできている） */
const HTML_SINGLE_TAG = /^<\/?[a-z][a-z0-9-]*(?:\s[^<>]*)?\/?>[ \t]*$/i;

/** コンテナ（文書全体またはリスト項目）の直下にある、最後のブロックの状態 */
interface Container {
	readonly item: ListItem | null;
	readonly contentIndent: number;
	/** 最後のブロックがリストなら、その最後の項目 */
	lastItem: ListItem | null;
	/** 項目の先頭行に本文がなく、まだ中身が現れていない */
	pendingEmpty: boolean;
}

type OpenLeaf =
	| { readonly type: 'none' }
	/** depth は段落を直接含むコンテナの深さ。引用の中の段落は -1 */
	| { readonly type: 'paragraph'; readonly depth: number }
	| {
			readonly type: 'fence';
			readonly depth: number;
			readonly char: string;
			readonly length: number;
	  }
	| { readonly type: 'html'; readonly depth: number; readonly close: RegExp | null };

const NONE: OpenLeaf = { type: 'none' };

/** `from` から続く空白を読み、終わりの位置と桁を返す。タブは4桁ごとに揃える */
function skipSpaces(text: string, from: number, fromColumn: number) {
	let index = from;
	let column = fromColumn;
	let hasTab = false;
	for (; index < text.length; index++) {
		if (text[index] === ' ') {
			column++;
		} else if (text[index] === '\t') {
			column += 4 - (column % 4);
			hasTab = true;
		} else {
			break;
		}
	}
	return { index, column, hasTab };
}

export function parse(text: string): ParsedDocument {
	const lines: Line[] = [];
	const items: ListItem[] = [];
	const stack: Container[] = [
		{ item: null, contentIndent: 0, lastItem: null, pendingEmpty: false },
	];
	let leaf: OpenLeaf = NONE;
	let start = 0;

	const top = () => stack[stack.length - 1] as Container;
	/** 最も内側のコンテナに、リスト以外のブロックを追加する */
	const addBlock = () => {
		const container = top();
		container.lastItem = null;
		container.pendingEmpty = false;
		if (container.item) container.item.lastChild = null;
	};

	const source = text.split('\n');
	for (let lineNumber = 0; lineNumber < source.length; lineNumber++) {
		const raw = source[lineNumber] as string;
		const leading = skipSpaces(raw, 0, 0);
		let { index, column, hasTab } = leading;

		const push = (kind: LineKind, lazy = false) => {
			const owner = top().item;
			lines.push({ text: raw, start, kind, indent: leading.column, hasTab, owner, lazy });
			start += raw.length + 1;
			if (kind !== 'blank') {
				for (let item = owner; item; item = item.parent) item.endLine = lineNumber;
			}
		};

		if (index === raw.length) {
			if (leaf.type === 'fence') {
				push('code');
				continue;
			}
			if (leaf.type === 'paragraph' || (leaf.type === 'html' && leaf.close === null)) leaf = NONE;
			// 空の項目の直後に空行があると、それ以降の行は項目の中身にならない
			if (top().pendingEmpty) stack.pop();
			push('blank');
			continue;
		}

		// 字下げが足りている項目だけを、開いたままのコンテナとみなす
		let depth = 1;
		while (depth < stack.length && column >= (stack[depth] as Container).contentIndent) depth++;
		const closeUnmatched = () => {
			stack.length = depth;
		};

		if ((leaf.type === 'fence' || leaf.type === 'html') && depth < leaf.depth) leaf = NONE;
		if (leaf.type === 'fence') {
			const rest = raw.slice(index).trimEnd();
			const relative = column - top().contentIndent;
			const closes =
				relative < 4 && rest.length >= leaf.length && rest === leaf.char.repeat(rest.length);
			push('code');
			if (closes) leaf = NONE;
			continue;
		}
		if (leaf.type === 'html') {
			push('other');
			if (leaf.close?.test(raw)) leaf = NONE;
			continue;
		}

		let kind: LineKind | null = null;
		let blockStarted = false;
		let markerCount = 0;
		let base = (stack[depth - 1] as Container).contentIndent;

		// 1行に `- - a` のように複数の記号がある場合があるため、ブロックの開始を繰り返し読む
		while (true) {
			const rest = raw.slice(index);
			const inParagraph: boolean =
				markerCount === 0 && leaf.type === 'paragraph' && leaf.depth === depth;

			if (column - base >= 4) {
				if (leaf.type === 'paragraph') break;
				closeUnmatched();
				addBlock();
				kind = 'code';
				blockStarted = true;
				break;
			}

			const marker = LIST_MARKER.exec(rest);
			// 入力途中の空の項目（`- ` など）は、段落の直後でも項目として扱う。標準では見出しの下線や段落になる
			const isTypingEmptyItem = marker !== null && /^\S+[ \t]+$/.test(rest);

			if (inParagraph && SETEXT_UNDERLINE.test(rest) && !isTypingEmptyItem) {
				kind = 'other';
				blockStarted = true;
				addBlock();
				leaf = NONE;
				break;
			}
			if (THEMATIC_BREAK.test(rest) || ATX_HEADING.test(rest)) {
				closeUnmatched();
				addBlock();
				leaf = NONE;
				kind ??= 'other';
				blockStarted = true;
				break;
			}
			const fence = FENCE_OPEN.exec(rest);
			if (fence) {
				closeUnmatched();
				addBlock();
				const run = (fence[1] ?? fence[2]) as string;
				leaf = { type: 'fence', depth, char: run[0] as string, length: run.length };
				kind = 'code';
				blockStarted = true;
				break;
			}
			if (rest.startsWith('>')) {
				closeUnmatched();
				addBlock();
				leaf = /^[> \t]*$/.test(rest) ? NONE : { type: 'paragraph', depth: -1 };
				kind ??= 'other';
				blockStarted = true;
				break;
			}
			const html =
				HTML_BLOCKS.find(([open]) => open.test(rest)) ??
				(leaf.type !== 'paragraph' && HTML_SINGLE_TAG.test(rest)
					? ([HTML_SINGLE_TAG, null] as const)
					: null);
			if (html) {
				closeUnmatched();
				addBlock();
				leaf = html[1]?.test(rest) ? NONE : { type: 'html', depth, close: html[1] };
				kind ??= 'other';
				blockStarted = true;
				break;
			}

			if (!marker) break;
			const [, markerText, digits, delimiter] = marker as unknown as [
				string,
				string,
				string | undefined,
				string | undefined,
			];
			const afterMarker = index + markerText.length;
			const spaces = skipSpaces(raw, afterMarker, column + markerText.length);
			const isBlankItem = spaces.index === raw.length;
			if (inParagraph) {
				// 段落に割り込めるのは、箇条書きと1から始まる番号だけ
				if (digits !== undefined && Number(digits) !== 1) break;
				if (isBlankItem && !isTypingEmptyItem) break;
			}

			closeUnmatched();
			const container = top();
			container.pendingEmpty = false;
			hasTab ||= spaces.hasTab;
			const spaceWidth = spaces.column - column - markerText.length;
			const startsWithCode = !isBlankItem && spaceWidth > 4;
			const paddingEnd = isBlankItem || startsWithCode ? afterMarker + 1 : spaces.index;
			const contentIndent =
				isBlankItem || startsWithCode ? column + markerText.length + 1 : spaces.column;
			const content = raw.slice(paddingEnd);
			const task = TASK_MARKER.exec(content);
			let bodyStart = Math.min(paddingEnd, raw.length);
			if (task) bodyStart = Math.min(bodyStart + 4, raw.length);
			const type = delimiter ?? markerText;
			const previous = container.lastItem;

			const item: ListItem = {
				line: lineNumber,
				indent: column,
				marker: markerText,
				number: digits === undefined ? null : Number(digits),
				type,
				contentIndent,
				bodyStart,
				padding: raw.slice(afterMarker, paddingEnd),
				task: task ? (task[1] as ListItem['task']) : null,
				isEmpty: raw.slice(bodyStart).trim() === '',
				unsupported:
					markerCount > 0 || type === ')' || (!task && LIST_MARKER.test(content.trimStart())),
				parent: container.item,
				previous,
				list: previous?.type === type ? previous.list : [],
				endLine: lineNumber,
				lastChild: null,
			};
			item.list.push(item);
			items.push(item);
			container.lastItem = item;
			if (container.item) container.item.lastChild = item;
			stack.push({ item, contentIndent, lastItem: null, pendingEmpty: isBlankItem });
			depth = stack.length;
			leaf = NONE;
			kind = 'item';
			markerCount++;

			blockStarted = isBlankItem || startsWithCode;
			if (blockStarted) {
				if (startsWithCode) kind = 'code';
				break;
			}
			index = spaces.index;
			column = spaces.column;
			base = contentIndent;
		}

		if (kind !== null && blockStarted) {
			push(kind);
			continue;
		}
		// 他のブロックが始まっていなければ、段落の行である
		const lazy = leaf.type === 'paragraph' && (depth < stack.length || leaf.depth === -1);
		if (leaf.type !== 'paragraph') {
			closeUnmatched();
			addBlock();
			leaf = { type: 'paragraph', depth };
		}
		push(kind ?? 'text', lazy);
	}
	return { lines, items };
}

/** 位置を含む行の番号を返す */
export function lineAt(document: ParsedDocument, position: number): number {
	let low = 0;
	let high = document.lines.length - 1;
	while (low < high) {
		const middle = Math.ceil((low + high) / 2);
		if ((document.lines[middle] as Line).start <= position) low = middle;
		else high = middle - 1;
	}
	return low;
}
