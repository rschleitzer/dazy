#!/usr/bin/env bash
# app/build.sh -- the editor for the texts of this machine, ready to start.
#
#   app/build.sh [--page|--program] out-dir [scaly-binary]
#   out-dir/dazy [<directory> [document [stylesheet [declaration]]]]
#
# --page builds the page alone (it is the same for every system: what a
# release builds once), --program the program and its starter alone (beside
# a page that is laid there otherwise); without either, both. On Windows
# the program is dazy-serve.exe and the starter dazy.cmd.
#
# Into out-dir go the program that serves the page and reads and writes the
# files of a directory (app/serve.scaly, as dazy-serve), a script `dazy`
# that starts it with its page, and under page/ the page: the core
# (web/build.sh), the engine (DAZZLE_WEB: a directory with engine.wasm and
# engine.mjs, as dazzle's web/build.sh dazzle writes it; without it the
# engine is built from the dazzle the package opensp under packages/ belongs
# to), dazzle's pages.mjs, the editor's modules and the page's own -- and,
# where DAZZLE_WEB has it or the dazzle beside builds it, the language
# server for DSSSL (dssslls.wasm, dssslls.mjs: dazzle's web/build.sh
# dssslls), with which the page shows the stylesheet beside the pages;
# without it the page has no such panel.
# And under page/outfit/docbook the outfit for DocBook as docbook/outfit.py
# writes it (needs python3; without it the page knows of no outfit).
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"
PARTS=both
case "${1:-}" in --page) PARTS=page; shift ;; --program) PARTS=program; shift ;; esac
OUT="${1:?usage: app/build.sh [--page|--program] out-dir [scaly-binary]}"
EXE=""
case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) EXE=.exe ;; esac
SCALY="${2:-${SCALY:-$(command -v scaly 2>/dev/null)}}"
if [ -z "$SCALY" ]; then
  echo "app: no scaly on the PATH: install Scaly (https://scaly.io) or set SCALY" >&2
  exit 2
fi
cd "$ROOT" || exit 2
mkdir -p "$OUT/page" || exit 1
OUT="$(cd "$OUT" && pwd)"
if [ "$PARTS" != page ]; then
  "$SCALY" build app/serve.scaly -o "$OUT/dazy-serve$EXE" --release || { echo "app: FAIL (the program)"; exit 1; }
  # THE STARTER: the program finds the page beside itself, so the starter
  # is its name -- `dazy <directory>` -- and nothing else
  if [ -n "$EXE" ]; then
    printf '@echo off\r\nrem dazy [directory [document [stylesheet [declaration]]]] -- the editor at a\r\nrem directory of this machine; it says the address to open in a browser.\r\n"%%~dp0dazy-serve.exe" %%*\r\n' > "$OUT/dazy.cmd"
  else
    cat > "$OUT/dazy" <<'SH'
#!/bin/sh
# dazy [<directory> [document [stylesheet [declaration]]]] -- the editor at a
# directory of this machine; it says the address to open in a browser.
here="$(cd "$(dirname "$0")" && pwd)"
exec "$here/dazy-serve" --page "$here/page" "$@"
SH
    chmod +x "$OUT/dazy"
  fi
fi
if [ "$PARTS" = program ]; then
  echo "app: the program -- $OUT/dazy-serve$EXE"
  exit 0
fi
web/build.sh "$OUT/page" "$SCALY" || exit $?
dazzle="$(cd -P packages/opensp 2>/dev/null && cd ../.. && pwd)"
engine="${DAZZLE_WEB:-}"
if [ -z "$engine" ]; then
  if [ -z "$dazzle" ] || [ ! -x "$dazzle/web/build.sh" ]; then
    echo "app: FAIL -- no dazzle to build the engine from (set DAZZLE_WEB)"; exit 1
  fi
  engine="$OUT/page"
  scalyc="$(dirname "$SCALY")/$(basename "$SCALY" | sed 's/^scaly/scalyc/')"
  (cd "$dazzle" && web/build.sh dazzle "$OUT/page" "$scalyc") || exit 1
  # the language server for DSSSL, for the stylesheet edited beside the
  # pages: a dazzle that has none yet leaves the page without that panel
  if grep -q dssslls "$dazzle/web/build.sh" 2>/dev/null; then
    (cd "$dazzle" && web/build.sh dssslls "$OUT/page" "$scalyc") || exit 1
  fi
else
  cp "$engine/engine.wasm" "$engine/engine.mjs" "$OUT/page/" || exit 1
  # (and the language server, where that directory has it: dazzle's
  # web/build.sh dssslls writes it there)
  if [ -f "$engine/dssslls.wasm" ] && [ -f "$engine/dssslls.mjs" ]; then
    cp "$engine/dssslls.wasm" "$engine/dssslls.mjs" "$OUT/page/" || exit 1
  fi
fi
pages="$engine/pages.mjs"
[ -f "$pages" ] || pages="$dazzle/web/dazzle/pages.mjs"
cp "$pages" "$OUT/page/pages.mjs" || { echo "app: FAIL -- no pages.mjs (dazzle's web/dazzle/pages.mjs)"; exit 1; }
cp web/geometry.mjs web/blocks.mjs web/clipboard.mjs web/editor.mjs web/view.mjs web/bar.mjs web/elements.mjs web/path.mjs web/tree.mjs web/words.mjs web/find.mjs web/hints.mjs web/icons.mjs web/plain.mjs web/code.mjs web/sheets.mjs web/sheet.mjs web/sheet-server.mjs web/sheet-worker.mjs web/filing.mjs web/terms.mjs web/index.mjs app/page/index.html app/page/local.mjs app/page/desk.mjs app/page/merge.mjs app/page/beside.mjs app/page/outfit.mjs app/page/engine-worker.mjs "$OUT/page/" || exit 1
mkdir -p "$OUT/page/handles" && cp app/handles/*.json app/handles/*.ed "$OUT/page/handles/" || exit 1
# the SGML declaration for XML: what the page reads an XML document with
# where its directory names none
cp docbook/xml.dcl "$OUT/page/xml.dcl" || exit 1
# THE OUTFIT FOR DOCBOOK (docbook/outfit.py writes it, with its stamp): what
# the page holds the copy in a book's directory against, and lays into a
# directory when it is asked to (app/page/outfit.mjs). Without python3, or
# where a file of the outfit changed and its stamp did not, the build has
# none, and the page says nothing of an outfit.
rm -rf "$OUT/page/outfit"
if ! outfit="$(python3 -I docbook/outfit.py "$OUT/page/outfit/docbook" 2>&1)"; then
  rm -rf "$OUT/page/outfit"
  echo "app: the outfit for DocBook is NOT in this build -- $(echo "$outfit" | head -1)"
fi
[ "$PARTS" != page ] || { echo "app: the page -- $OUT/page"; exit 0; }
echo "app: ready -- $OUT/dazy [<directory> [document [stylesheet]]]"
