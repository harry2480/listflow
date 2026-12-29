/** IMEの変換中かどうかを追跡する */
export interface CompositionTracker {
	isComposing(event: KeyboardEvent): boolean;
}

/**
 * `isComposing`、`keyCode === 229`、compositionイベントによる状態のどれかが変換中を示せば、変換中とみなす。
 * OSやブラウザによってイベントの順序が違うため、1つの条件だけには頼らない。
 */
export function trackComposition(target: Window, signal: AbortSignal): CompositionTracker {
	// 変換中の入力欄が compositionend なしで取り除かれても、ほかの入力欄に影響しないよう対象を覚える
	let composing: WeakRef<EventTarget> | null = null;
	const options = { capture: true, signal };

	target.addEventListener(
		'compositionstart',
		(event) => {
			composing = event.target && new WeakRef(event.target);
		},
		options,
	);
	target.addEventListener(
		'compositionend',
		() => {
			composing = null;
		},
		options,
	);

	return {
		isComposing: (event) =>
			event.isComposing ||
			event.keyCode === 229 ||
			(composing !== null && composing.deref() === event.target),
	};
}
