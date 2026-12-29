import { describe, expect, it } from 'vitest';
import type { EditOperation } from '../../../src/core/types';
import { apply } from './marked-text';

type Case = [operation: EditOperation, before: string, after: string | null];

const check = (cases: Case[]) =>
	it.each(cases)('%s %j', (operation, before, after) => {
		expect(apply(before, operation)).toBe(after);
	});

describe('影響するリストだけを振り直す（UT-10）', () => {
	check([
		['indent', '1. 項目A\n2. 項目B|\n3. 項目C', '1. 項目A\n   1. 項目B|\n2. 項目C'],
		['indent', '1. a\n   1. b\n2. c|\n3. d', '1. a\n   1. b\n   2. c|\n2. d'],
		['indent', '1. a\n⟦2. b\n3. c⟧\n4. d', '1. a\n⟦   1. b\n   2. c⟧\n2. d'],
		['outdent', '1. a\n   1. b|\n2. c', '1. a\n2. b|\n3. c'],
		['outdent', '1. a\n   1. b|\n   2. c\n   3. d\n2. e', '1. a\n2. b|\n   1. c\n   2. d\n3. e'],
		['outdent', '1. a\n⟦   1. b\n   2. c⟧\n2. d', '1. a\n⟦2. b\n3. c⟧\n4. d'],
		['outdent', '- a\n  1. b\n  2. c|\n  3. d', '- a\n  1. b\n1. c|\n   1. d'],
		['outdent', '1. a\n   1. b|\n      1. x\n   2. c', '1. a\n2. b|\n   1. x\n   2. c'],
		['enter', '1. a\n   1. b\n   2. |\n2. c', '1. a\n   1. b\n2. |\n3. c'],
		['enter', '1. a\n   - |\n2. b', '1. a\n2. |\n3. b'],
		['backspace', '1. a\n2. |\n3. b\n4. c', '1. a\n|\n2. b\n3. c'],
		['backspace', '1. |\n2. a', '|\n1. a'],
		['backspace', '- a\n  1. b\n  2. |\n  3. c', '- a\n  1. b\n  |\n  2. c'],
	]);
});

describe('1以外から始まるリスト（UT-09）', () => {
	check([
		['indent', '5. a\n6. b|\n7. c', '5. a\n   1. b|\n6. c'],
		['outdent', '3. a\n   1. b|\n4. c', '3. a\n4. b|\n5. c'],
		['backspace', '3. |\n4. a', '|\n3. a'],
		['indent', '0. a\n1. b|\n2. c', '0. a\n   1. b|\n1. c'],
	]);
});

describe('桁数の変化（UT-11）', () => {
	check([
		[
			'outdent',
			'8. a\n   - b|\n9. c\n   - x\n     - y\n\n   段落\n10. d\n    続き',
			// 箇条書きは番号のリストを分けるため、番号は変わらない
			'8. a\n- b|\n9. c\n   - x\n     - y\n\n   段落\n10. d\n    続き',
		],
		[
			'outdent',
			'8. a\n   1. b|\n9. c\n   - x\n     - y\n\n   段落\n10. d\n    続き',
			'8. a\n9. b|\n10. c\n    - x\n      - y\n\n    段落\n11. d\n    続き',
		],
		[
			'indent',
			'8. a\n9. b|\n10. c\n    - x\n\n    ```\n      y\n    ```\n11. d',
			'8. a\n   1. b|\n9. c\n   - x\n\n   ```\n     y\n   ```\n10. d',
		],
		['enter', '9. a\n   - |\n   - b\n10. c', '9. a\n10. |\n    - b\n11. c'],
		// 字下げのない継続行はそのまま残す
		['outdent', '8. a\n   1. b|\n9. c\n続き', '8. a\n9. b|\n10. c\n続き'],
	]);

	it('選択範囲が指す内容を維持する', () => {
		expect(apply('8. a\n⟦   1. b\n   2. c⟧\n9. d', 'outdent')).toBe('8. a\n⟦9. b\n10. c⟧\n11. d');
		expect(apply('8. a\n   1. x⟦b\n      続⟧き\n9. d', 'outdent')).toBe(
			'8. a\n9. x⟦b\n   続⟧き\n10. d',
		);
	});
});

describe('別のリストと子リストを変えない（UT-12）', () => {
	check([
		[
			'indent',
			'1. a\n2. b|\n3. c\n   1. x\n   3. y\n\n段落\n\n5. z\n7. w',
			'1. a\n   1. b|\n2. c\n   1. x\n   3. y\n\n段落\n\n5. z\n7. w',
		],
		['indent', '1. a\n2. b|\n- x\n3. c', '1. a\n   1. b|\n- x\n3. c'],
		['indent', '- a\n- b|\n\n1. x\n1. y', '- a\n  - b|\n\n1. x\n1. y'],
	]);
});

describe('連番でないリスト', () => {
	check([
		// すべて同じ番号で書かれたリストは、その書き方を維持する
		['indent', '1. a\n1. b|\n1. c', '1. a\n   1. b|\n1. c'],
		['outdent', '1. a\n   1. b|\n1. c\n1. d', '1. a\n1. b|\n1. c\n1. d'],
		// それ以外は、意図が分からないため振り直さない
		['indent', '1. a\n2. b|\n5. c\n9. d', '1. a\n   1. b|\n5. c\n9. d'],
		['backspace', '1. a\n3. |\n7. b', '1. a\n|\n7. b'],
		['indent', '01. a\n02. b|\n03. c', '01. a\n    1. b|\n03. c'],
	]);
});

describe('安全に振り直せない場合', () => {
	check([
		// 桁数が変わる項目の子がタブで字下げされている
		['outdent', '8. a\n   1. b|\n9. c\n\t- x', '8. a\n1. b|\n9. c\n\t- x'],
		['outdent', '999999998. a\n            1. b|', '999999998. a\n1. b|'],
	]);
});
