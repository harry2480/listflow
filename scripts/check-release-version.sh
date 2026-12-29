#!/usr/bin/env bash
# タグと、配布用ZIPに入っているmanifestのバージョンが一致することを確かめる。
# 使い方: scripts/check-release-version.sh v1.0.0 listflow-1.0.0-chrome.zip
set -euo pipefail

tag="${1:?タグを指定してください}"
zip="${2:?ZIPファイルを指定してください}"

# 展開したフォルダをそのまま読み込めるよう、manifestはZIPの直下に必要
version="$(unzip -p "$zip" manifest.json | node -p 'JSON.parse(require("node:fs").readFileSync(0, "utf8")).version')"

if [[ "$tag" != "v$version" ]]; then
  echo "タグ（$tag）とmanifestのバージョン（$version）が一致しません。" >&2
  exit 1
fi
echo "バージョンを確認しました: $version"
