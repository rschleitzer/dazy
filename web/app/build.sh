#!/usr/bin/env bash
# web/app/build.sh -- the editor's page, ready to be served.
#
#   web/app/build.sh out-dir [scaly-binary]
#   python3 -m http.server -d out-dir
#
# Into out-dir go the core (web/build.sh), the engine (DAZZLE_WEB: a
# directory with engine.wasm and engine.mjs, as dazzle's web/build.sh dazzle
# writes it; without it the engine is built from the dazzle the package
# opensp under packages/ belongs to), dazzle's pages.mjs, which draws a
# page, the editor's own modules, and a sample document (tests/data).
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
OUT="${1:?usage: web/app/build.sh out-dir [scaly-binary]}"
SCALY="${2:-${SCALY:-$(command -v scaly 2>/dev/null)}}"
cd "$ROOT" || exit 2
mkdir -p "$OUT/sample" || exit 1
web/build.sh "$OUT" "$SCALY" || exit $?
dazzle="$(cd -P packages/opensp 2>/dev/null && cd ../.. && pwd)"
engine="${DAZZLE_WEB:-}"
if [ -z "$engine" ]; then
  if [ -z "$dazzle" ] || [ ! -x "$dazzle/web/build.sh" ]; then
    echo "app: FAIL -- no dazzle to build the engine from (set DAZZLE_WEB)"; exit 1
  fi
  engine="$OUT"
  scalyc="$(dirname "$SCALY")/$(basename "$SCALY" | sed 's/^scaly/scalyc/')"
  (cd "$dazzle" && web/build.sh dazzle "$OUT" "$scalyc") || exit 1
else
  cp "$engine/engine.wasm" "$engine/engine.mjs" "$OUT/" || exit 1
fi
pages="$engine/pages.mjs"
[ -f "$pages" ] || pages="$dazzle/web/dazzle/pages.mjs"
cp "$pages" "$OUT/pages.mjs" || { echo "app: FAIL -- no pages.mjs (dazzle's web/dazzle/pages.mjs)"; exit 1; }
cp web/geometry.mjs web/blocks.mjs web/clipboard.mjs web/editor.mjs web/view.mjs web/bar.mjs web/path.mjs web/tree.mjs web/words.mjs web/find.mjs web/app/index.html web/app/app.mjs "$OUT/" || exit 1
cp tests/data/xml.dcl tests/data/letter.dtd tests/data/letter.xml tests/data/letter.dsl tests/data/letter.json "$OUT/sample/" || exit 1
# the dictionary the sample is spelled by: the small one of the tests, or
# with DAZY_DICTIONARY=<path without .aff/.dic> one of yours
dictionary="${DAZY_DICTIONARY:-tests/data/letter}"
cp "$dictionary.aff" "$OUT/sample/dictionary.aff" && cp "$dictionary.dic" "$OUT/sample/dictionary.dic" || { echo "app: FAIL -- no $dictionary.aff and .dic"; exit 1; }
echo "app: ready in $OUT (python3 -m http.server -d $OUT)"
