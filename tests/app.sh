#!/usr/bin/env bash
# tests/app.sh -- the editor at a directory of this machine: the program
# that serves it (app/serve.scaly) started at a copy of tests/data, and
# tests/app.mjs under node as the page behind it; and tests/open.mjs, which
# starts it itself -- without a directory, with a second one, from a
# "terminal" -- to open directories as an editor of code does; and
# tests/outfit.mjs, which starts it at directories without anything -- the
# outfit for DocBook laid there, held against a newer one, an empty book
# begun (SKIPPED by name where the build has no outfit: a file of it
# changed and its stamp did not); and tests/help.mjs, which holds the
# handbooks the build laid beside the page -- the table of "where one is ->
# which page" against the books of this tree and against those pages, the
# program handing them out, a page without them, a second language (what
# needs the handbooks SKIPPED by name where the build has none:
# DAZY_HELP=no builds without them, a few seconds sooner). The build is
# told an address for the PDFs of the books (DAZY_HELP_PDFS, one that
# leads nowhere unless another is given), so that what the pages of each
# language lead to is held too.
# What the program keeps for the user it keeps in a directory of the test
# (XDG_CONFIG_HOME), never in the user's own.
#
#   tests/app.sh [scaly-binary]   (default: SCALY, else the `scaly` on the PATH)
#   DAZY_APP=<directory> tests/app.sh
#
# With DAZY_APP nothing is built: the directory is the application as an
# archive of a release unpacks to, or as app/build.sh wrote it -- the
# program, its starter, page/ --, and the tests run against THAT. So a
# machine with nothing but node holds what was handed out (tools/release.sh,
# and the release workflow on every system; on Windows under the bash that
# Git brings).
#
# The engine: DAZZLE_WEB, as tests/web.sh. Needs node and a wasi-sdk;
# SKIPPED by name without one of them.
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE/.." || exit 2
SCALY="${1:-${SCALY:-$(command -v scaly 2>/dev/null)}}"
if [ -z "$SCALY" ] && [ -z "${DAZY_APP:-}" ]; then
  echo "no scaly on the PATH: install Scaly (https://scaly.io) or set SCALY" >&2
  exit 2
fi
NODE="${NODE:-$(command -v node 2>/dev/null)}"
if [ -z "$NODE" ] || ! "$NODE" -e 0 2>/dev/null; then
  echo "dazy-app: SKIP (no node that starts)"; exit 0
fi
WORK="$(mktemp -d)"
# (Windows: a path with its drive, which the program, node and this shell all read)
windows=""
case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) windows=1; WORK="$(cygpath -m -l "$WORK")" ;; esac
server=""
trap '[ -n "$server" ] && kill "$server" 2>/dev/null && wait "$server" 2>/dev/null; rm -rf "$WORK"' EXIT

if [ -n "${DAZY_APP:-}" ]; then
  APP="$(cd "$DAZY_APP" 2>/dev/null && pwd)"
  [ -n "$windows" ] && APP="$(cygpath -m "$APP")"
  if [ -z "$APP" ] || [ ! -f "$APP/page/index.html" ]; then echo "dazy-app: FAIL ($DAZY_APP is no application: no page/index.html)"; exit 1; fi
else
  APP="$WORK/app"
  # (the handbooks are set by the node the tests run under, where no DAZZLE
  # names a program; and they are told where their PDFs are, so that the
  # addresses their pages lead to are held -- no file is asked for there)
  NODE="$NODE" DAZY_HELP_PDFS="${DAZY_HELP_PDFS:-https://example.org/books/dazy}" app/build.sh "$APP" "$SCALY" > "$WORK/build.log" 2>&1
  rc=$?
  if [ "$rc" -eq 3 ]; then echo "dazy-app: SKIP (no wasi-sdk: set WASI_SDK)"; exit 0; fi
  if [ "$rc" -ne 0 ]; then echo "dazy-app: FAIL (build)"; tail -8 "$WORK/build.log"; exit 1; fi
fi
# the starter; on Windows the program itself, which finds its page beside it
# (its starter is for cmd.exe)
START="$APP/dazy"
[ -n "$windows" ] && START="$APP/dazy-serve.exe"

mkdir -p "$WORK/texts" && cp tests/data/* "$WORK/texts/" || exit 1
mkdir -p "$WORK/elsewhere" && cp tests/data/letter.aff tests/data/letter.dic "$WORK/elsewhere/" || exit 1
# (the fonts the program is started with, in place of the machine's: two
# files with the ending of a font, one a directory below, and one that is
# none. The two are tests/fonts: two synthetic fonts of a few letters, the
# ones dazzle's tests set with, so that a page is set with a font file and
# its PDF embeds it wherever this runs -- also against an unpacked archive
# on a machine that has no dazzle. Without them that part is SKIPPED by
# name.)
mkdir -p "$WORK/fonts/more" || exit 1
real=""
for FONTS in tests/fonts "$(cd -P packages/opensp 2>/dev/null && cd ../.. && pwd)/tests/dazzle/pdf/fonts"; do
  if [ -z "$real" ] && [ -f "$FONTS/tiny.ttf" ] && [ -f "$FONTS/tiny-bold.ttf" ]; then
    cp "$FONTS/tiny.ttf" "$WORK/fonts/Tiny.ttf" && cp "$FONTS/tiny-bold.ttf" "$WORK/fonts/more/Tiny Bold.ttf" || exit 1
    real="real"
  fi
done
if [ -z "$real" ]; then
  echo "dazy-app: SKIPPED -- a page set with a font file, and its PDF with the font in it (2 checks): tests/fonts has no tiny.ttf and tiny-bold.ttf"
  printf 'a font' > "$WORK/fonts/Tiny.ttf"; printf 'a bold font' > "$WORK/fonts/more/Tiny Bold.ttf"
fi
printf 'another' > "$WORK/fonts/Other.otf"; printf 'no font' > "$WORK/fonts/notes.txt"
# (the patterns words are parted by: a handful written here for a language
# that is none -- a break before every vowel --, one directory named when
# the program is started and one in the settings of the user, which has a
# file of the same name that is NOT taken, the patterns of a country and
# a file that is none)
mkdir -p "$WORK/patterns" "$WORK/patterns2" "$WORK/config/dazy" || exit 1
printf '%% patterns of no language\n1a\n1e\n1i\n1o\n1u\n' > "$WORK/patterns/hyph-zz.pat.txt"
printf '%% parted otherwise\nlet-ter\n' > "$WORK/patterns/hyph-zz.hyp.txt"
printf '%% not taken: the directory named first has one of this name\n1x\n' > "$WORK/patterns2/hyph-zz.pat.txt"
printf '1y\n' > "$WORK/patterns2/hyph-yy-aa.pat.txt"
printf 'no patterns' > "$WORK/patterns2/notes.txt"; printf 'none either' > "$WORK/patterns2/zz.pat.txt"
printf '{"hyphenation": ["%s"]}\n' "$WORK/patterns2" > "$WORK/config/dazy/settings.json"
XDG_CONFIG_HOME="$WORK/config" "$START" --port 0 --fonts "$WORK/fonts" --hyphenation "$WORK/patterns" --dictionary "en=$WORK/elsewhere/letter" "$WORK/texts" letter.xml letter.dsl xml.dcl > "$WORK/serve.log" 2>&1 &
server=$!
address=""
for _ in $(seq 1 50); do
  address="$(tr -d '\r' < "$WORK/serve.log" | sed -n 's/^dazy: \(http:[^ ]*\)$/\1/p')"
  [ -n "$address" ] && break
  sleep 0.1
done
if [ -z "$address" ]; then echo "dazy-app: FAIL (the program did not say its address)"; cat "$WORK/serve.log"; exit 1; fi
"$NODE" --no-warnings tests/app.mjs "$APP/page" "$address" "$WORK/texts" "$WORK/fonts" "$real" "$WORK/patterns" "$WORK/patterns2" "$WORK/elsewhere/letter"
app=$?
"$NODE" --no-warnings tests/open.mjs "$APP" tests/data "$WORK/open"
open=$?
"$NODE" --no-warnings tests/outfit.mjs "$APP" "$WORK/outfit"
outfit=$?
"$NODE" --no-warnings tests/help.mjs "$APP" "$WORK/help"
help=$?
[ "$app" -eq 0 ] && [ "$open" -eq 0 ] && [ "$outfit" -eq 0 ] && [ "$help" -eq 0 ]
