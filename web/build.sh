#!/usr/bin/env bash
# web/build.sh -- the document of an editor for a web page.
#
#   web/build.sh out-dir [scaly-binary]
#     out-dir        where the files go
#     scaly-binary   the tool to build with (default: SCALY, else the `scaly`
#                    on the PATH)
#
# Builds web/core.scaly as a library for wasm32-wasip1 (`scaly build
# --target wasm32-wasip1 --library --release`, the wasi-sdk's clang as the
# C compiler) into <out-dir>/core.wasm and puts beside it what a page holds
# it with: web/core.mjs of this repository, and library.mjs and wasi.mjs of
# the Scaly installation's standard library; and the editor without a screen
# (geometry.mjs, editor.mjs), which the tests drive under node, with what
# the pages say block by block (blocks.mjs), which needs no editor.
#
# Needs a wasi-sdk ($WASI_SDK, else ~/opt/wasi-sdk-*); exit 3 without one.
# Needs the package opensp of dazzle under packages/ (see the README).

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"
OUT="${1:?usage: web/build.sh out-dir [scaly-binary]}"
SCALY="${2:-${SCALY:-$(command -v scaly 2>/dev/null)}}"
if [ -z "$SCALY" ]; then
  echo "core (wasm): no scaly on the PATH: install Scaly (https://scaly.io) or set SCALY" >&2
  exit 2
fi
cd "$ROOT" || exit 2

wasi="${WASI_SDK:-}"
if [ -z "$wasi" ]; then
  for cand in "$HOME"/opt/wasi-sdk-*; do [ -d "$cand" ] && wasi="$cand"; done
fi
if [ -z "$wasi" ] || [ ! -x "$wasi/bin/clang" ]; then
  echo "core (wasm): no wasi-sdk (set WASI_SDK)"; exit 3
fi

# the Scaly installation: SCALY_HOME, else the one the tool is in -- an
# installed tool is a link in bin/ beside the toolchain it is in
web=
for home in "${SCALY_HOME:-}" "$(cd "$(dirname "$SCALY")/.." 2>/dev/null && pwd)" "$(cd "$(dirname "$SCALY")/../.." 2>/dev/null && pwd)" "$(cd "$(dirname "$SCALY")/../toolchain" 2>/dev/null && pwd)"; do
  [ -n "$home" ] || continue
  cand=$(ls -d "$home"/packages/scaly/*/web 2>/dev/null | sort -V | tail -1)
  if [ -n "$cand" ] && [ -f "$cand/library.mjs" ]; then web="$cand"; break; fi
done
if [ -z "$web" ]; then
  echo "core (wasm): FAIL -- no web/library.mjs in the standard library (set SCALY_HOME; a Scaly that builds libraries: scaly build --library)"; exit 1
fi

mkdir -p "$OUT" || exit 1
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
# the tool's C compiler: the wasi-sdk's clang over its sysroot. On Windows
# the clang itself: the tool starts the C compiler through cmd.exe, which
# runs no shell script, and the clang.cfg beside it names the same sysroot
case "$(uname -s)" in
  MINGW*|MSYS*|CYGWIN*) WASI_CC=$(cygpath -ms "$wasi/bin/clang.exe") ;;
  *) printf '#!/bin/sh\nexec "%s/bin/clang" --sysroot="%s/share/wasi-sysroot" "$@"\n' "$wasi" "$wasi" > "$TMP/cc"
     chmod 755 "$TMP/cc"; WASI_CC="$TMP/cc" ;;
esac

if ! SCALY_CC="$WASI_CC" "$SCALY" build --target wasm32-wasip1 --library --release web/core.scaly -o "$OUT/core.wasm" > "$TMP/build.log" 2>&1; then
  echo "core (wasm): FAIL (build)"; tail -8 "$TMP/build.log"; exit 1
fi
cp "$web/library.mjs" "$web/wasi.mjs" "$HERE/core.mjs" "$HERE/geometry.mjs" "$HERE/blocks.mjs" "$HERE/clipboard.mjs" "$HERE/editor.mjs" "$HERE/hints.mjs" "$HERE/icons.mjs" "$HERE/plain.mjs" "$HERE/code.mjs" "$HERE/sheets.mjs" "$HERE/sheet.mjs" "$HERE/sheet-server.mjs" "$HERE/sheet-worker.mjs" "$HERE/filing.mjs" "$HERE/terms.mjs" "$HERE/index.mjs" "$OUT/" || exit 1
echo "core (wasm): built $OUT/core.wasm ($(wc -c < "$OUT/core.wasm" | tr -d ' ') bytes), host from $web"
