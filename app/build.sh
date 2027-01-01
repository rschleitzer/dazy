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
# And under page/help/ the handbooks, The dazy Book as pages of HTML
# (book/tools/set.sh html), which the page's entry "help" opens -- and
# under page/help/<language>/ those of every set in another language that
# lies beside the English one (book/dazy-book.<language>.xml), which the
# page opens in a browser that asks for that language: set by
# the program DAZZLE where one is named, else by the engine this build has
# anyway, run under node (NODE, else the `node` on the PATH; dazzle.wasm
# and run.mjs of the engine's directory) -- the same pages, byte for byte.
# Without either the build has no handbooks and the page no entry for
# them, and one line says so (page/help/help.json then says no language).
# The handbooks are there in every language the tree has a set in, or not
# at all: where one set is not set, the build has none.
#   DAZY_HELP=no         leaves them out: a build that is a few seconds
#                        shorter, for work that does not look at them
#   DAZY_HELP_PDFS=<address>
#                        where the PDFs of the books are to be had, up to
#                        the name of a book: <address>-install.pdf,
#                        <address>-user.pdf and <address>-developer.pdf
#                        are the files. The first page of the handbooks
#                        and the first page of each book then lead to
#                        them (a release names its own); without it no
#                        page names a PDF, and none is ever in the build.
#                        The pages of another language lead to the files
#                        of that language, which say it before their
#                        ending: <address>-user.de.pdf.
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
cp web/geometry.mjs web/blocks.mjs web/clipboard.mjs web/editor.mjs web/view.mjs web/bar.mjs web/elements.mjs web/path.mjs web/tree.mjs web/words.mjs web/find.mjs web/hints.mjs web/icons.mjs web/targets.mjs web/plain.mjs web/code.mjs web/sheets.mjs web/sheet.mjs web/sheet-server.mjs web/sheet-worker.mjs web/filing.mjs web/terms.mjs web/index.mjs app/page/index.html app/page/local.mjs app/page/desk.mjs app/page/merge.mjs app/page/beside.mjs app/page/outfit.mjs app/page/help.mjs app/page/engine-worker.mjs "$OUT/page/" || exit 1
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
# THE HANDBOOKS (book/tools/set.sh html): the three books of The dazy Book
# as pages under page/help/ -- the first one index.html, a page for each
# chapter named after its ID --, the pages of a set in another language
# (book/dazy-book.<language>.xml) under page/help/<language>/, and
# page/help/help.json, which says the languages: what the page reads to
# know that it has handbooks, and in which (app/page/help.mjs). Where
# they are not set -- no engine to set them with, no python3, an error the
# engine says of the books -- the build has none: help.json says no
# language, and the page shows no entry. That holds for the set of EVERY
# language: the pages of one lead to those of the other (the script that
# sets them writes that link wherever two sets lie in book/), so a build
# with the pages of one and without those of the other would have a dead
# link at the head of every page. One set that is not set leaves the
# build without handbooks, and the line says which.
rm -rf "$OUT/page/help"
if [ "${DAZY_HELP:-}" = no ]; then
  echo "app: the handbooks are NOT in this build -- DAZY_HELP=no"
  mkdir -p "$OUT/page/help" && printf '{"languages": []}\n' > "$OUT/page/help/help.json" || exit 1
else
  scratch="$(mktemp -d)"
  setter="${DAZZLE:-}"
  why=""
  if [ -z "$setter" ]; then
    # (the engine of the page as a program: dazzle's run.mjs runs the
    # module under node, with the files of this machine)
    node="${NODE:-$(command -v node 2>/dev/null)}"
    with="$(cd "$engine" 2>/dev/null && pwd)"
    if [ -n "$node" ] && "$node" -e 0 2>/dev/null && [ -f "$with/dazzle.wasm" ] && [ -f "$with/run.mjs" ]; then
      printf '#!/bin/sh\nexec "%s" "%s/run.mjs" "%s/dazzle.wasm" "$@"\n' "$node" "$with" "$with" > "$scratch/dazzle"
      chmod +x "$scratch/dazzle"
      setter="$scratch/dazzle"
    else
      why="no engine to set them with: DAZZLE names the program dazzle, or a node that starts runs dazzle.wasm with run.mjs of $engine"
    fi
  fi
  # (where the PDFs are to be had: the directory, and what their names begin with)
  pdfs="${DAZY_HELP_PDFS:-}"
  case "$pdfs" in
    '') ;;
    *[!A-Za-z0-9._~:/@%+-]*|*/) pdfs=/ ;;
    */*) ;;
    *) pdfs=/ ;;
  esac
  if [ "$pdfs" = / ]; then
    echo "app: FAIL -- DAZY_HELP_PDFS is no address up to the name of a book (https://.../dazy): $DAZY_HELP_PDFS" >&2
    rm -rf "$scratch"
    exit 1
  fi
  # (the address is taken apart as book/tools/set.sh wants it: the
  # directory, and what the name of each file begins with --
  # dazy-<book>.pdf as it comes, a release's begin with the release's name)
  at=""
  begins=""
  if [ -n "$pdfs" ]; then
    at="${pdfs%/*}"
    begins="${pdfs##*/}-"
  fi
  languages=""
  laid=""
  if [ -z "$why" ]; then
    # (the sets: the English one first, then book/dazy-book.<language>.xml
    # for a language of small letters, as book/tools/languages.py reads
    # them -- a file named otherwise beside them is no set)
    for one in book/dazy-book.xml book/dazy-book.*.xml; do
      [ -f "$one" ] || continue
      language=en
      if [ "$one" != book/dazy-book.xml ]; then
        language="$(basename "$one" .xml | sed 's/^dazy-book\.//')"
        case "$language" in ''|en|*[!a-z]*) continue ;; esac
      fi
      # (the PDFs of a set in another language say the language before
      # their ending: dazy-user.de.pdf, and so the files of a release)
      between=""
      under="page/help"
      if [ "$language" != en ]; then between=".$language"; under="page/help/$language"; fi
      if ! DAZZLE="$setter" SET_PDFS="$at" SET_PDF_PREFIX="$begins" SET_PDF_SUFFIX="$between" sh book/tools/set.sh html "$OUT/page/help" "$language" > "$scratch/set.log" 2>&1; then
        why="$(grep 'FAIL' "$scratch/set.log" | head -1 | sed 's/^set: FAIL -- //')"
        # (and the first error the engine said, from the name of the file
        # on: the script that sets one language reads the set of the
        # other for the pages it has, so what stops the English books may
        # be a German chapter, and only this says which)
        said="$(grep ':[EX]: ' "$scratch/set.log" | head -1 | sed 's/^.*:\([^:]*:[0-9]*:[0-9]*:[EX]: \)/\1/' | cut -c1-200)"
        why="the books are not set ($language): ${why:-$(tail -1 "$scratch/set.log")}${said:+ -- $said}"
        break
      fi
      if [ ! -f "$OUT/$under/index.html" ]; then
        why="book/tools/set.sh wrote no first page ($language)"
        break
      fi
      languages="$languages${languages:+ }$language"
      laid="$laid${laid:+, }$(ls "$OUT/$under" | grep -c '\.html$') pages under $under ($language)"
    done
  fi
  if [ -z "$why" ] && [ -f "$OUT/page/help/index.html" ]; then
    printf '{"languages": [%s]}\n' "$(printf '"%s", ' $languages | sed 's/, $//')" > "$OUT/page/help/help.json"
    echo "app: the handbooks -- $laid"
  else
    rm -rf "$OUT/page/help"
    echo "app: the handbooks are NOT in this build -- ${why:-book/tools/set.sh wrote no first page}"
    mkdir -p "$OUT/page/help" && printf '{"languages": []}\n' > "$OUT/page/help/help.json" || exit 1
  fi
  rm -rf "$scratch"
fi
[ "$PARTS" != page ] || { echo "app: the page -- $OUT/page"; exit 0; }
echo "app: ready -- $OUT/dazy [<directory> [document [stylesheet]]]"
