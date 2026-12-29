---
allowed-tools: Bash(git:*), Bash(gh:*), Bash(pnpm:*)
argument-hint: [追加の指示]
description: フィーチャーブランチを作成してPRを出す
---

## 現在の状況

- 現在のブランチ: !`git branch --show-current`
- 変更ファイル: !`git status --short`
- 追加の指示: $ARGUMENTS

## タスク

1. `git status` と `git diff` で変更内容を確認する。変更がなければ報告して終了する。
2. PRの目的を「（対象者）が（困っている状態）を解消するため」のように言葉にする。明確でなければユーザーに確認する。
3. `main` にいる場合は、内容に合う名前のブランチを作る（例: `feat/plus-list`、`fix/undo`）。
4. コードや設定を変更した場合は、`pnpm verify`、`pnpm build`、`pnpm knip` を成功させる。
5. 日本語のConventional Commitsでコミットする。
6. `git fetch origin` の後、`main` との競合がないか確認する。競合があればユーザーに報告する。
7. ブランチをpushし、[PULL_REQUEST_TEMPLATE.md](PULL_REQUEST_TEMPLATE.md) の形式でPRを作成して、URLを報告する。

`main` へ直接pushしない。
