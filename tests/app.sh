#!/usr/bin/env bash
# tests/app.sh -- the editor at a directory of this machine: the program
# that serves it (app/serve.scaly) started at a copy of tests/data, and
# tests/app.mjs under node as the page behind it; and tests/open.mjs, which
# starts it itself -- without a directory, with a second one, from a
# "terminal" -- to open directories as an editor of code does; and
# tests/outfit.mjs, which starts it at directories without anything -- the
# outfit for DocBook laid there, held against a newer one, an empty book
# begun (SKIPPED by name where the build has no outfit: a file of it
# changed and its stamp did not).
# What the program keeps for the user it keeps in a directory of the test
# (XDG_CONFIG_HOME), never in the user's own.
#
#   tests/app.sh [scaly-binary]   (default: SCALY, else the `scaly` on the PATH)
#
# The engine: DAZZLE_WEB, as tests/web.sh. Needs node and a wasi-sdk;
# SKIPPED by name without one of them.
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE/.." || exit 2
SCALY="${1:-${SCALY:-$(command -v scaly 2>/dev/null)}}"
if [ -z "$SCALY" ]; then
  echo "no scaly on the PATH: install Scaly (https://scaly.io) or set SCALY" >&2
  exit 2
fi
NODE="${NODE:-$(command -v node 2>/dev/null)}"
if [ -z "$NODE" ] || ! "$NODE" -e 0 2>/dev/null; then
  echo "dazy-app: SKIP (no node that starts)"; exit 0
fi
WORK="$(mktemp -d)"
server=""
trap '[ -n "$server" ] && kill "$server" 2>/dev/null && wait "$server" 2>/dev/null; rm -rf "$WORK"' EXIT

app/build.sh "$WORK/app" "$SCALY" > "$WORK/build.log" 2>&1
rc=$?
if [ "$rc" -eq 3 ]; then echo "dazy-app: SKIP (no wasi-sdk: set WASI_SDK)"; exit 0; fi
if [ "$rc" -ne 0 ]; then echo "dazy-app: FAIL (build)"; tail -8 "$WORK/build.log"; exit 1; fi

mkdir -p "$WORK/texts" && cp tests/data/* "$WORK/texts/" || exit 1
mkdir -p "$WORK/elsewhere" && cp tests/data/letter.aff tests/data/letter.dic "$WORK/elsewhere/" || exit 1
# (the fonts the program is started with, in place of the machine's: two
# files with the ending of a font, one a directory below, and one that is
# none; the two synthetic fonts of dazzle's tests where that checkout has
# them -- then a page is set with a font file, too)
mkdir -p "$WORK/fonts/more" || exit 1
FONTS="$(cd -P packages/opensp 2>/dev/null && cd ../.. && pwd)/tests/dazzle/pdf/fonts"
real=""
if [ -f "$FONTS/tiny.ttf" ] && [ -f "$FONTS/tiny-bold.ttf" ]; then
  cp "$FONTS/tiny.ttf" "$WORK/fonts/Tiny.ttf" && cp "$FONTS/tiny-bold.ttf" "$WORK/fonts/more/Tiny Bold.ttf" || exit 1
  real="real"
else
  printf 'a font' > "$WORK/fonts/Tiny.ttf"; printf 'a bold font' > "$WORK/fonts/more/Tiny Bold.ttf"
fi
printf 'another' > "$WORK/fonts/Other.otf"; printf 'no font' > "$WORK/fonts/notes.txt"
XDG_CONFIG_HOME="$WORK/config" "$WORK/app/dazy" --port 0 --fonts "$WORK/fonts" --dictionary "en=$WORK/elsewhere/letter" "$WORK/texts" letter.xml letter.dsl xml.dcl > "$WORK/serve.log" 2>&1 &
server=$!
address=""
for _ in $(seq 1 50); do
  address="$(sed -n 's/^dazy: \(http:[^ ]*\)$/\1/p' "$WORK/serve.log")"
  [ -n "$address" ] && break
  sleep 0.1
done
if [ -z "$address" ]; then echo "dazy-app: FAIL (the program did not say its address)"; cat "$WORK/serve.log"; exit 1; fi
"$NODE" --no-warnings tests/app.mjs "$WORK/app/page" "$address" "$WORK/texts" "$WORK/fonts" "$real"
app=$?
"$NODE" --no-warnings tests/open.mjs "$WORK/app" tests/data "$WORK/open"
open=$?
"$NODE" --no-warnings tests/outfit.mjs "$WORK/app" "$WORK/outfit"
outfit=$?
[ "$app" -eq 0 ] && [ "$open" -eq 0 ] && [ "$outfit" -eq 0 ]
