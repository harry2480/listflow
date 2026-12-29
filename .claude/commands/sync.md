---
allowed-tools: Bash(git:*)
description: mainブランチに戻ってリモートと同期する
---

## 現在の状況

- 現在のブランチ: !`git branch --show-current`
- 変更状態: !`git status --short`

## タスク

1. 未コミットの変更があれば、ユーザーに報告して終了する。
2. `git fetch origin` を実行し、`git checkout main` で切り替える。
3. `git pull --ff-only origin main` で最新化し、結果を報告する。
