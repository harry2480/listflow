---
description: エラーを修正する。エラーメッセージから原因を特定し、ListFlowの構成に従って修正する
---

# エラー修正スキル

ユーザーがエラーメッセージを貼り付けて「直して」と指示したときに適用する。

1. エラーの種類と発生箇所を特定する
2. コードを読んで根本原因を調べる。場当たり的な回避はしない
3. 不具合を再現するテストを `tests/unit/` に追加してから修正する
4. `pnpm verify` と `pnpm build` がすべて成功することを確認する

## よくあるエラー

- `src/core/` で `document` などが見つからない型エラー: エンジンはDOMに依存できない。DOMの処理は `src/adapters/` か `src/events/` に移す
- `defineContentScript` などが見つからない型エラー: `.wxt/` の型が未生成。`pnpm typecheck` で生成される
- Lintエラー: `pnpm lint:fix` で自動修正する
