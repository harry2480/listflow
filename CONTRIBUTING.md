# コントリビューションガイド

## スコープの方針

ListFlowは、GitHubのMarkdown入力欄に**標準にないリスト操作だけ**を補います。次の提案は、原則として受け付けません。

- GitHub標準で動く操作の置き換えや、その不具合の修正
- 見出し、装飾、引用、表など、リスト以外の入力補助
- 設定画面、ポップアップ、外観の変更
- 外部との通信、データの保存、アクセス解析
- 対応ドメインやブラウザ権限の追加

全体は[要件定義](docs/要件定義.md)の2.4にあります。新しい操作を足したい場合は、実装の前にIssueで相談してください。

## 不具合の報告

次の情報があると調べやすくなります。

- ブラウザとOSのバージョン、使っている日本語入力
- 画面の種類（Issueのコメント、Pull Requestの説明など）
- 操作前の文章、押したキー、期待した結果、実際の結果

文章は、個人情報や非公開の内容を含まない短い例に置き換えてください。

## 開発環境の構築

Node.js 22以降とpnpmが必要です。pnpmのバージョンは `package.json` の `packageManager` で固定しています。

```sh
git clone https://github.com/harry2480/listflow.git
cd listflow
pnpm install
```

| コマンド | 内容 |
|---|---|
| `pnpm dev` | 開発用ブラウザで起動 |
| `pnpm build` | `.output/chrome-mv3` にビルド |
| `pnpm zip` | 配布用ZIPを生成 |
| `pnpm verify` | Lint・Formatチェック、型チェック、ユニットテスト |
| `pnpm lint:fix` | 自動フォーマット |
| `pnpm test:e2e` | E2Eテスト（先に `pnpm build` が必要） |
| `pnpm knip` | 未使用コードの検出 |

構成と設計上の判断は[アーキテクチャ](docs/アーキテクチャ.md)、コーディング上の決まりは[AGENTS.md](AGENTS.md)を参照してください。

## テスト

- 編集の計算を変えたら `tests/unit/` に、キー操作や反映を変えたら `tests/e2e/` にもテストを足します。
- 不具合を直すときは、先に再現するテストを書きます。
- E2Eテストを初めて動かすときは、テスト用のブラウザを入れます。

```sh
pnpm exec playwright install --no-shell chromium
pnpm build
pnpm test:e2e
```

E2Eテストはローカルのテスト用ページで動き、GitHubには接続しません。書き方は[品質チェック・テスト規約](docs/品質チェック・テスト規約.md)にあります。

## Pull Requestの出し方

1. `main` からブランチを作ります（例: `fix/undo-selection`）。
2. 変更して、`pnpm verify` とE2Eテストが成功することを確かめます。
3. 日本語の[Conventional Commits](https://www.conventionalcommits.org/ja/)でコミットします（例: `fix: 空の項目でBackspaceが効かない問題を直す`）。
4. 利用者に影響する変更は、[CHANGELOG.md](CHANGELOG.md)の「未リリース」に追記します。
5. テンプレートに沿ってPull Requestを作ります。1つのPull Requestには1つの目的だけを含めます。

確かめていない環境は「未検証」と書いてください。CIの成功がマージの条件です。

## ライセンス

提供されたコードは、このリポジトリの[MIT License](LICENSE)で公開されます。
