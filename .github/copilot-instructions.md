# ListFlow 開発の指針

GitHubのMarkdown入力欄に、標準にないリスト編集操作だけを補うChromium向け拡張機能（Manifest V3、WXT + TypeScript）。詳細は [AGENTS.md](../AGENTS.md) を参照。

- 応答、コメント、コミット、PRは日本語で書く
- 3層構成を守る
  - `src/core/`: DOMに依存しない純粋関数のMarkdown処理エンジン
  - `src/adapters/`: 対象エディタの判定、内容の取得と反映。GitHub固有の処理はここだけに置く
  - `src/events/` と `entrypoints/`: キー入力とIMEの処理
- 安全に解釈できない入力では「変更なし」を返し、GitHubやブラウザの標準動作に任せる
- 実行時の依存、ブラウザ権限、対象ドメインを増やさない。入力内容を保存、送信、ログ出力しない
- 変更後は `pnpm verify` と `pnpm build` を成功させる。ユニットテストは `tests/unit/` に置く
