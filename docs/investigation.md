# GitHub入力欄への組み込み方式の調査結果

- 対象Issue: [listflow#8](https://github.com/harry2480/listflow/issues/8)
- 調査日: 2026-12-29（以下のURLの確認日もすべて同日）
- 状態: 承認済み（当初は6章の案Aを採用。2026-12-30に、リストのEnterだけ案Bへ変更）

> **2026-12-30の訂正:** 「Enterの継続は標準で動く」という結論は、ユーザーの実画面では成り立たなかった。拡張機能を無効にした状態で `- [ ] ああ` の末尾でEnterを押しても、次の記号は入らなかった（画面の種類は未確認）。
> 配信コードには継続の処理があり、動かない原因は分かっていない。以下の「標準で動く」「対応」という記述は、コードを読んだ結果であり、実画面での動作を示すものではない。
> このため、リストのEnterは標準の有無によらずListFlowが処理する。GitHubより先にキー操作を受け取り、処理した場合は伝達を止めるので、標準が動く画面でも二重には実行されない設計である。

## 1. 結論

**要件定義の前提を見直す必要がある。** リストの自動継続は2020年12月からGitHubの標準機能であり、要件の一部はすでに満たされている。

| 調査点 | 結論 | 確度 |
|---|---|---|
| 標準のリスト補助 | Enterの継続、最上位での終了、途中分割、番号の再採番は標準のコードにある（実画面で動かない例あり）。カーソルだけの状態でのTab、親に合わせた字下げ幅、階層を1つずつ戻す操作、Backspace解除、`+` は標準にない | コードは高、実画面は低 |
| 入力欄の構造 | 従来型とReact版の2種類があり、どちらも `<textarea>`。ほかにCodeMirror系の新エディタが準備されている | 中 |
| Undoと統合する反映方法 | `document.execCommand('insertText')` を使う。GitHub自身も同じ方法を使っている | 中 |
| IMEの確定Enter | `isComposing`、`keyCode === 229`、compositionイベントの3つで判定する | 中 |

推奨は、**標準機能にない操作だけを補う形にListFlowを絞ること**である（6章の案A）。

### 確度の意味

- 高: 公式発表、または配信中のコードの両方のエディタで確認した
- 中: コードや文書で確認したが、実画面での動作は見ていない
- 低: 二次情報、または推測

### 調査方法と限界

- GitHubの公式発表、公開ソース、ログインせずに開けるページと、そこから配信されるJavaScriptを調べた。
- 配信コードから計算部分だけを取り出し、Node.jsで要件の例を入力して結果を確かめた（以下「コード評価」）。ブラウザでの動作確認ではない。
- 配信コードは圧縮されており、予告なく変わる。以下は調査日時点の内容である。
- ログイン後の画面、実OS、実IMEは確認していない。

## 2. GitHub標準のリスト補助と競合回避

### 確認できた事実

GitHubは2020年12月15日に、Issue、Pull Request、Discussionのコメントで箇条書き・番号・タスクの記号がEnterで自動補完されると発表した（[R1]）。現在の配信コードにも、従来型（[R2]）とReact版（[R3]、[R4]）の両方に処理がある。

コード評価の結果は次のとおり。

| 要件 | 操作 | 従来型 | React版 | ListFlowの必要性 |
|---|---|---|---|---|
| FR-01 | `-`、`*`、`- [ ]`、`- [x]` の継続 | 対応 | 対応 | 不要 |
| FR-01 | `+`、`+ [ ]` の継続 | なし | なし | あり |
| FR-01 | `- [X]`（大文字）の継続 | `- ` になる | 対応 | 従来型のみ |
| FR-02 | 最上位の空項目で終了 | 対応 | 対応 | 不要 |
| FR-02 | ネストした空項目を1階層戻す | なし（最上位まで一度に抜ける） | なし（同左） | あり |
| FR-03 | カーソルだけの状態でTab | なし | なし | あり |
| FR-04 | 範囲選択してTab / Shift + Tab | 固定2スペース | 固定2スペース | 番号付きの親などで必要 |
| FR-05 | 番号の継続と後続の再採番 | 対応 | 対応（下記の問題あり） | 一部あり |
| FR-05 | 桁数変化に伴う子要素の字下げ調整 | なし | なし | あり |
| FR-06 | 文章途中での分割 | 対応 | 対応 | 不要 |
| FR-07 | Shift + Enterで記号を付けない | 対応（行頭の字下げは引き継ぐ） | リスト処理の対象外 | 不要 |
| FR-08 | Backspaceで記号を一括削除 | なし | なし | あり |
| FR-10 | フェンス内で継続しない | なし（継続してしまう） | なし（同左） | あり |

補足:

- 固定2スペースでは、`1. ` の子にするための3文字に足りない。
- 従来型の再採番は階層やリストの境界を見ない。後ろにある別のリストも、番号が続いていれば変わりうる。
- React版の再採番は、子要素などを挟むとそこで止まる。

### React版の再採番に見つかった問題

コード評価では、後続項目の後ろにまだ文章があると、置き換える範囲が1文字以上長くなり、後ろの改行などが消えた。

```text
入力:  1. A|⏎2. B⏎次の行
結果:  1. A⏎2. |⏎3. B次の行
```

従来型では起きない。**実画面で再現するかは未確認**なので、7章の手順で確認するまで、GitHubの不具合とは断定しない。

### 競合回避の方式

| | 方式 | 評価 |
|---|---|---|
| 採用案 | ページより先（captureフェーズ）にkeydownを受け取り、標準にない操作だけ処理する。処理したときだけ標準動作とページへの伝達を止める | 二重実行を防げる。それ以外はGitHubに任せられる |
| 代替案1 | リスト操作をすべてListFlowが処理する | 動作は統一できるが、「GitHub標準機能を優先する」（FR-12）に反する |
| 代替案2 | ページが処理した後の結果を見て補正する | 編集が2回に分かれ、Undoと入力内容の安全性に不利 |

React版のリスト処理はkeydownで動き、処理済みのイベントは無視する。従来型のEnterは、keydownではなく改行後のinputイベントで動く。そのため、keydownの標準動作を止めれば、改行自体が起きず従来型の処理も動かない見込みである。

残存リスク:

- 標準機能の有無は自動では検出できない。GitHubが機能を追加したら、ListFlow側の更新が必要になる。
- ListFlowが挿入した改行に、従来型のinput処理が反応しないかは未確認。
- `@` や `#` の候補表示中は、EnterとTabが候補の決定に使われる。この間は処理しない条件が必要になる。
- Tabをリスト内で使うと、キーボードでのフォーカス移動が変わる。

## 3. 入力欄の構造と検出方法

### 確認できた事実

- 従来型は `<textarea>` で、リスト処理は `.js-task-list-field` に付く（[R2]）。
- React版も `<textarea>` で、条件により `aria-label="Markdown value"` が付く。ツールバーには `aria-label="Formatting tools"` が付く（[R3]）。CSSクラスはビルドごとに変わる形式で、検出には使えない。
- React版の処理は、公開されていたPrimerの `MarkdownEditor` とほぼ同じ構造である。公開版は2024年9月に削除された（[R5]、[R6]）。

### 画面ごとの状況

ログインしないと入力欄が表示されないため、読み込まれるコードからの推定である。

| 画面 | 推定される入力欄 | 根拠 | 未確認の点 |
|---|---|---|---|
| Issueの作成・編集・コメント | React版 | IssueページがReact版のコードを読み込む | 実際のDOM |
| Pull Requestの会話 | React版と従来型が混在 | React版のコードと従来型の要素が両方ある | どの欄がどちらか |
| Pull Requestの新規作成、差分へのコメント | 不明 | 調べたページに含まれない | 種類とDOM |
| Discussions | 従来型 | React版を読み込まず、従来型の要素がある | 実際のDOM |
| Projects内のIssue | 不明（React版の可能性） | 根拠となるページを確認していない | 種類とDOM |

### 新エディタの兆候

React版と同じファイルに、CodeMirror系のエディタ操作と、`markdown_experience_hybrid_editor` という機能フラグの参照がある（[R3]）。含まれる操作は次のとおり。

- Enterで新しい項目を追加する
- 空項目のEnterで階層を1つ戻す
- Tab / Shift + Tabでリスト項目の階層を変える（親の記号に合わせた幅を使う）

これはListFlowが補おうとしている操作とほぼ重なる。公式発表は見つからず、公開時期、対象画面、このフラグで実際に切り替わる範囲は**不明**である。公開されれば、ListFlowの必要性は大きく下がる可能性がある。また、`<textarea>` ではなくなるため、今回の方式は使えない。

### 検出方法

| | 方式 | 評価 |
|---|---|---|
| 採用案 | documentに1つだけリスナーを置き、イベント発生時に対象を判定する。`<textarea>` であることに加え、`.js-task-list-field`、またはReact版のラベルやツールバーとの関係を確認する | DOM監視が不要で、ページ遷移や動的生成にも重複なく対応できる |
| 代替案1 | MutationObserverで入力欄を探し、個別にリスナーを付ける | 監視と解放の処理が増える |
| 代替案2 | すべての `<textarea>` を対象にし、除外リストで外す | 対象外の欄に干渉しやすい |

判定できない入力欄と、`<textarea>` 以外のエディタでは何もしない。

残存リスク: ラベルやクラス名はGitHubの変更で失われる。React版で常に使える目印は、実DOMを見ないと確定できない。

## 4. Undo・Redoと統合する反映方法

### 確認できた事実

- 従来型とReact版は、どちらも範囲を選択してから `execCommand` の `insertText` / `delete` で編集する。失敗したときだけ値を直接書き換える（[R2]、[R3]）。
- Primerの公開ソースには、この方法はUndo履歴を保つが非推奨で、代わりがないという説明がある。直接書き換えると履歴が失われるとも書かれている（[R6]）。
- MDNも、`execCommand` は非推奨だが、直接のDOM変更と違ってUndoの履歴を保つと説明している（[R7]）。
- Chromiumの `insertText` は、通常の文字入力と同じ種類の編集として処理される（[R8]）。
- React版の継続と再採番は別々の編集である。元のソースにも、別々に取り消せるように分けていると書かれている（[R6]）。FR-11の「1回のUndoで戻す」とは異なる。

### 反映方法

| | 方式 | 評価 |
|---|---|---|
| 採用案 | 変更箇所を含む最小の連続範囲を選択し、`execCommand('insertText')` を1回だけ実行する | 再採番を含めて1回の編集にできる。GitHubの実装とも合う |
| 代替案1 | `setRangeText` で書き換え、inputイベントを自分で発生させる | Undo履歴が失われるという報告があり、採用しない |
| 代替案2 | 独自のUndo履歴を持つ | FR-11に反する |

- 実行後に内容が想定どおりか確認し、カーソル位置を復元する。
- 失敗した場合、値の直接書き換えには切り替えず、標準動作に任せる。Undo履歴を守るためである。

残存リスク:

- `execCommand` は非推奨で、将来なくなる可能性がある。
- 直前の文字入力と編集がまとめて1回のUndoになる可能性がある。実ブラウザで未確認。
- Content Scriptから実行した場合の動作は未確認。

## 5. 日本語IMEの確定Enterの判定

### 確認できた事実

- UI Eventsの仕様では、`isComposing` はcompositionstartからcompositionendまでの間のキーイベントでtrueになる（[R9]）。
- Chromeの公式ガイドは、`isComposing` の確認を基本とし、補助として `keyCode === 229` を推奨している。確定Enterのkeydownがcompositionendの後に届く順序の問題は、Safariのものとして説明されている（[R10]）。
- React版は、`isComposing`、compositionイベントによる自前の状態、キー名 `Process`、macOSでの `keyCode === 229` を組み合わせ、変換中のEnterとTabを無視している（[R3]）。
- 従来型は、compositionイベントによる状態を使っている（[R2]）。

### 判定方法

| | 方式 | 評価 |
|---|---|---|
| 採用案 | `isComposing`、`keyCode === 229`、自前のcomposition状態のどれか1つでも該当すれば処理しない | GitHubのReact版に近く、判定漏れに強い |
| 代替案1 | `isComposing` だけで判定する | 簡潔だが、イベント順序の違いに弱い |
| 代替案2 | compositionendから一定時間はEnterを無視する | 確定直後の通常のEnterまで無視するおそれがある |

残存リスク: macOS標準の日本語入力、Google日本語入力、Microsoft IMEでの実際の順序は未確認。合成イベントのテストだけでは対応済みと言えない。

## 6. ユーザーの判断が必要なこと

| 案 | 内容 | 良い点 | 注意点 |
|---|---|---|---|
| **A（推奨）** | 標準にない操作だけを補う拡張に絞る | 基本方針「不足している操作のみ補完する」に合い、作る量も減る | 標準の動作に癖があっても、そのまま残る |
| B | 要件定義どおり全操作をListFlowが処理する | 動作を統一できる | 標準機能と重複し、GitHubの変更に弱い |
| C | 新エディタの公開を待ち、開発を保留する | 不要になるものを作らずに済む | 公開されるかどうかも時期も不明 |

案Aで作るもの:

1. カーソルだけの状態でのTab / Shift + Tabと、親の記号に合わせた字下げ
2. 空項目を1階層ずつ戻すEnter
3. Backspaceによる記号の一括削除
4. `+` の継続
5. コードブロック内での誤継続の防止
6. 桁数変化、子要素、リスト境界を考慮した再採番

5と6は、標準機能が動く場面を上書きすることになる。「不足の補完」に含めるかも、あわせて判断が必要である。

どの案でも、要件定義1.1の背景（記号を繰り返し手入力する必要がある）は現状と合わないため、見直しが必要になる。

## 7. ユーザーが自分で確認する場合の手順

ほかの人に影響しない自分のリポジトリで、送信せずに試せる。他のリスト補助拡張は無効にしておく。

| # | 手順 | 分かること |
|---|---|---|
| 1 | Issueの新規作成欄で `- [ ] A` と入力してEnter | 標準の継続が動くか |
| 2 | 続けて、範囲選択せずにTab | 字下げされるか、フォーカスが移動するか |
| 3 | `1. A`、`2. B`、`次の行` の3行を入力し、Aの後ろでEnter | 2章の再採番の問題が起きるか |
| 4 | 3の直後にCmd + Z（Ctrl + Z）を1回ずつ押す | 何回で元に戻るか |
| 5 | `- ` の後に日本語を入力し、変換確定のEnterだけを押す | 確定だけで項目が増えないか |
| 6 | PRの新規作成、差分へのコメント、Discussions、Projectsでも1と2を試す | 画面ごとの差 |
| 7 | 入力欄を右クリックして「検証」を選び、要素が `textarea` か、class、aria-label、周囲のツールバーを見る | 検出に使える目印 |

最優先は1〜3である。案A〜Cの判断に直接影響する。

## 8. listflow#14・#15などの前提を変える結果

| Issue | 影響 |
|---|---|
| [listflow#12](https://github.com/harry2480/listflow/issues/12) | `-`、`*`、チェックボックスの継続・分割・終了は標準で動く。案Aなら `+` などの不足分に縮小できる |
| [listflow#14](https://github.com/harry2480/listflow/issues/14) | 従来型とReact版の2種類に対応する。`<textarea>` 以外の新エディタは対象外とする。反映は `execCommand` を1回だけ使う |
| [listflow#15](https://github.com/harry2480/listflow/issues/15) | 全Enterを処理する前提から、不足する操作だけを先に受け取る方式へ変える。候補表示中は処理しない条件を追加する |
| [listflow#17](https://github.com/harry2480/listflow/issues/17)・[#19](https://github.com/harry2480/listflow/issues/19) | 範囲選択時は標準のTab処理があるため、それより先に受け取る必要がある |
| [listflow#20](https://github.com/harry2480/listflow/issues/20) | 標準では最上位まで抜けるため、上書きが必要になる |
| [listflow#21](https://github.com/harry2480/listflow/issues/21)・[#22](https://github.com/harry2480/listflow/issues/22) | 標準の再採番と重なる。どこまで上書きするかを決める必要がある |

## 9. 根拠

配信JavaScriptのURLは調査日時点のもので、GitHubの更新後は開けなくなる可能性がある。

- [R1] [Markdown list syntax now autocompleted（GitHub Changelog、2020-12-15）](https://github.blog/changelog/2020-12-15-markdown-list-syntax-now-autocompleted/)
- [R2] [従来型のリスト処理を含む配信コード](https://github.githubassets.com/assets/core-a17bd490b690d8da.js)
- [R3] React版エディタの配信コード: [エディタ本体と新エディタの操作](https://github.githubassets.com/assets/22458-5b4e282fc5624e68.js)、[編集の反映](https://github.githubassets.com/assets/chunk-26020-801ff6197e18d402.js)、[IMEの判定](https://github.githubassets.com/assets/82923-65134704558e63a2.js)
- [R4] [React版のリスト処理の配信コード](https://github.githubassets.com/assets/30830-f9d6c72e4548f793.js)
- [R5] [PrimerからMarkdownEditorを削除したPR（primer/react#4953）](https://github.com/primer/react/pull/4953)
- [R6] 削除直前のPrimerの公開ソース: [リスト処理](https://github.com/primer/react/blob/ff56b0476e59249db0d46a2c163a61ea75d06750/packages/react/src/experimental/MarkdownEditor/_useListEditing.ts)、[編集の反映](https://github.com/primer/react/blob/ff56b0476e59249db0d46a2c163a61ea75d06750/packages/react/src/experimental/hooks/useSyntheticChange.ts)
- [R7] [Document: execCommand()（MDN）](https://developer.mozilla.org/en-US/docs/Web/API/Document/execCommand)
- [R8] [Chromiumのinsert_commands.cc](https://chromium.googlesource.com/chromium/src/+/main/third_party/blink/renderer/core/editing/commands/insert_commands.cc)
- [R9] [UI Events（W3C）](https://w3c.github.io/uievents/)
- [R10] [IME-safe enter-to-submit（Chrome for Developers）](https://developer.chrome.com/docs/modern-web-guidance/guides/forms/ime-safe-enter-submit)

## 10. 最低対応Chromiumバージョンと依存ライブラリ

### 最低対応バージョン: Chromium 120

manifestの `minimum_chrome_version` とビルドの出力対象（`wxt.config.ts`）の両方に設定している。

| 根拠 | 内容 |
|---|---|
| 技術的な下限 | Manifest V3に必要なのはChrome 88以降。ListFlowが使うブラウザAPIは `execCommand`、キーボード・compositionイベント、`<textarea>` の選択範囲だけで、いずれもこれより古くからある |
| 実際に確かめた下限 | Chrome for Testing 120.0.6099.109で、Manifest V3の拡張機能がContent Scriptを `document_start` で実行でき、E2Eテストもすべて成功することを確認した（2026-12-29） |
| 120に決めた理由 | 2023年12月の公開から約3年たっており、これより古い版を使う利用者は少ないと見込まれる。確かめていない版を対応とは書けないため、確認した版を下限とする |

### 依存ライブラリ

- 実行時の依存ライブラリはない。`package.json` には開発用の依存だけを置く。
- バージョンは範囲指定を使わず完全に固定し、`pnpm-lock.yaml` も管理する。更新はDependabotのPRで行う。
- 主なものは、WXT 0.21.5、TypeScript 7.1.2、Vitest 5.1.2、Biome 2.6.12（2026-12-29時点の最新版）。

## 11. 実装時に分かったこと

2026-12-29に、Chromium 159とローカルのfixtureで確認した。

- 改行を含む `execCommand('insertText')` は、行ごとの複数の `input` イベントになる。ただし、どのイベントも編集がすべて終わった後に届くため、ページ側が途中の内容を見ることはない。`inputType` は改行の部分も `insertText` である。
- 改行を含む編集も、1回のUndoで元に戻り、Redoで再適用される。直前に入力した文字とは別に取り消される（4章の残存リスクの1つを解消）。
- Content Scriptから実行しても、同じように動作する（4章の残存リスクの1つを解消）。
- Undoの直後は、置き換えのために選択した範囲が選択されたまま残る。そのまま文字を打つと本文が上書きされるため、ListFlowの編集がUndoされたときは、編集前の選択範囲に戻す。

残存リスク: 従来型の処理が、`input` イベントのうち何を改行とみなすかは確認できていない。fixtureでは `inputType` が `insertLineBreak` のときと仮定した。もし文字数や直前の文字だけで判定している場合は、ListFlowの編集やそのUndoを改行と誤認し、記号を余分に補う可能性がある。実際の画面で、複数行の階層変更とUndoを確かめる必要がある。
