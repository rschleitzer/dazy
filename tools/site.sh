#!/usr/bin/env bash
# tools/site.sh -- the pages on which dazy is tried in a browser with
# nothing installed, as static files: what https://rschleitzer.github.io/dazy/
# hands out (the workflow `pages` builds and deploys them).
#
#   tools/site.sh out-dir [scaly-binary]
#   mkdir -p /tmp/s && ln -s <out-dir> /tmp/s/dazy && python3 -m http.server -d /tmp/s
#       ... and http://localhost:8000/dazy/ is the site as it lies there
#
# Into out-dir go
#   index.html   the start page (site/index.html): what there is to try,
#                what these pages cannot do, how the application is
#                installed, where the books are
#   letter/      the sample page (web/app/build.sh, unchanged): the letter
#                of tests/data with its document type, stylesheet and
#                handles
#   book/        a small book in DocBook (site/book/book.xml) with a copy
#                of the outfit for DocBook beside it (docbook/), set by its
#                stylesheets and edited with the bar out of the document
#                type: the application's page without the program --
#                app/page/index.html with site/book/book.mjs in the place
#                of its module, and of the page's modules those that one
#                imports
#   dazy-install.pdf, dazy-user.pdf, dazy-developer.pdf
#                the three books of The dazy Book, where SITE_BOOKS names
#                the directory they lie in (dazy-book.pdf, where SITE_BOOK
#                names the one file a release before them had)
#   dazy-install.de.pdf, dazy-user.de.pdf, dazy-developer.de.pdf
#                the same books in German, where that directory has them
#                too -- and so for any other language a release has the
#                books in: the start page then says a line for each
#
# Every address in these pages is relative: they are served under a path
# (/dazy/), not at the top of a host. No file is fetched from elsewhere,
# and no server answers anything but files.
#
# The engine is DAZZLE_WEB (a directory with engine.wasm and engine.mjs, as
# dazzle's web/build.sh dazzle writes it), else it is built from the dazzle
# the package opensp under packages/ is linked into. Needs what
# web/build.sh needs (a wasi-sdk) and python3 (the outfit's script).
#
#   SITE_BOOKS    a directory with the three books of The dazy Book as
#                 PDFs, to lay beside the pages: files that end in
#                 -install.pdf, -user.pdf and -developer.pdf, as a release
#                 names them and as book/tools/set.sh pdf writes them; and
#                 beside them, where the release has the books in another
#                 language, files that end in -install.<language>.pdf and
#                 so on (-user.de.pdf), as many as that language has
#   SITE_BOOK     the one PDF of a release from before there were three
#   SITE_RELEASE  the name of the release they are of, for the start page
set -eu
cd "$(dirname "$0")/.."
ROOT="$PWD"
OUT="${1:?usage: tools/site.sh out-dir [scaly-binary]}"
SCALY="${2:-${SCALY:-$(command -v scaly 2>/dev/null || true)}}"
[ -n "$SCALY" ] || { echo "site: no scaly on the PATH: install Scaly (https://scaly.io) or set SCALY" >&2; exit 2; }
fail() { echo "site: FAIL -- $*"; exit 1; }
mkdir -p "$OUT"
OUT="$(cd "$OUT" && pwd)"
[ -z "$(ls -A "$OUT")" ] || fail "$OUT is not empty"
W="$(mktemp -d)"
trap 'rm -rf "$W"' EXIT

# ---- the engine, once for both pages
engine="${DAZZLE_WEB:-}"
if [ -z "$engine" ]; then
  dazzle="$(cd -P packages/opensp 2>/dev/null && cd ../.. && pwd || true)"
  [ -n "$dazzle" ] && [ -x "$dazzle/web/build.sh" ] || fail "no dazzle to build the engine from (packages/opensp is not linked into a dazzle checkout; or set DAZZLE_WEB)"
  engine="$W/engine"
  scalyc="$(dirname "$SCALY")/$(basename "$SCALY" | sed 's/^scaly/scalyc/')"
  ( cd "$dazzle" && web/build.sh dazzle "$engine" "$scalyc" ) > "$W/engine.log" 2>&1 || { tail -12 "$W/engine.log"; fail "the engine"; }
  cp "$dazzle/web/dazzle/pages.mjs" "$engine/pages.mjs"
fi

# ---- letter/: the sample page as its own script builds it
DAZZLE_WEB="$engine" web/app/build.sh "$OUT/letter" "$SCALY" > "$W/letter.log" 2>&1 || { tail -12 "$W/letter.log"; fail "the sample page (web/app/build.sh)"; }
# (the program dazzle.wasm and what runs it are not the page's)
rm -f "$OUT/letter/dazzle.wasm" "$OUT/letter/run.mjs"

# ---- book/: the application's page without the program
DAZZLE_WEB="$engine" app/build.sh --page "$W/app" "$SCALY" > "$W/page.log" 2>&1 || { tail -12 "$W/page.log"; fail "the application's page (app/build.sh --page)"; }
PAGE="$W/app/page"
[ -f "$PAGE/outfit/docbook/dazy.outfit" ] || { grep 'NOT in this build' "$W/page.log" || true; fail "the page has no outfit for DocBook (python3 docbook/outfit.py --check)"; }
BOOK="$OUT/book"
mkdir -p "$BOOK/handles"
cp site/book/book.mjs site/book/book.xml "$BOOK/"
# of the page's modules those book.mjs imports, and those they import
# (`from './x.mjs'`, `import('./x.mjs')`, `new URL('./x.mjs'`)
todo="book.mjs"
while [ -n "$todo" ]; do
  next=""
  for one in $todo; do
    for name in $(grep -o "\(from\|import(\|new URL(\) *'\./[A-Za-z0-9_.-]*\.mjs'" "$BOOK/$one" | sed "s/.*'\.\/\(.*\)'/\1/" | sort -u); do
      [ -f "$BOOK/$name" ] && continue
      [ -f "$PAGE/$name" ] || fail "$one imports $name, which the application's page has not"
      cp "$PAGE/$name" "$BOOK/$name"
      next="$next $name"
    done
  done
  todo="$next"
done
cp "$PAGE/core.wasm" "$PAGE/engine.wasm" "$BOOK/"
cp "$PAGE/handles/docbook.json" "$PAGE/handles/docbook.ed" "$BOOK/handles/"
# (the copy of the outfit, as it lies in a book's directory)
cp -R "$PAGE/outfit/docbook" "$BOOK/docbook"
# the application's page with this module in the place of its own
grep -q '<script type="module" src="local.mjs"></script>' app/page/index.html || fail "app/page/index.html does not name its module as it did"
sed -e 's|<script type="module" src="local.mjs"></script>|<script type="module" src="book.mjs"></script>|' \
    -e 's|<title>dazy</title>|<title>dazy \&ndash; a small book in DocBook</title>|' app/page/index.html > "$BOOK/index.html"
grep -q 'src="book.mjs"' "$BOOK/index.html" || fail "the book's page does not name its module"

# ---- the start page
# what a book is called in a language: the German set's own titles, and
# the English ones for a language this script has no words for
title_in() {
  case "$1-$2" in
    de-install) echo "Installation" ;;
    de-user) echo "Benutzerhandbuch" ;;
    de-developer) echo "Entwicklerhandbuch" ;;
    *-install) echo "Installation" ;;
    *-user) echo "User&rsquo;s Guide" ;;
    *-developer) echo "Developer&rsquo;s Guide" ;;
  esac
}
book_line='  <li><a href="https://github.com/rschleitzer/dazy/releases/latest">The dazy Book</a> (three PDFs, with the newest release): Installation; the User&rsquo;s Guide, for an author, for whoever sets up a document type, for whoever puts the editor into a page of their own, and setting DocBook; and the Developer&rsquo;s Guide, how dazy is made.</li>'
if [ -n "${SITE_BOOKS:-}" ]; then
  [ -d "$SITE_BOOKS" ] || fail "SITE_BOOKS is no directory: $SITE_BOOKS"
  for one in install user developer; do
    file="$(ls "$SITE_BOOKS"/*-"$one".pdf 2> /dev/null | head -1)"
    [ -n "$file" ] && head -c 5 "$file" | grep -q '%PDF-' || fail "SITE_BOOKS has no PDF that ends in -$one.pdf: $SITE_BOOKS"
    cp "$file" "$OUT/dazy-$one.pdf"
  done
  book_line="  <li>The dazy Book (three PDFs${SITE_RELEASE:+, of the release $SITE_RELEASE}), itself written in the editor and set by the outfit it describes: <a href=\"dazy-install.pdf\">Installation</a>, getting dazy onto a machine and keeping it working; the <a href=\"dazy-user.pdf\">User&rsquo;s Guide</a>, for an author, for whoever sets up a document type, for whoever puts the editor into a page of their own, and setting DocBook; the <a href=\"dazy-developer.pdf\">Developer&rsquo;s Guide</a>, how dazy is made, for whoever changes it.</li>"
  # The same books in another language, where the release has them: the
  # languages are found by the names of the files (-user.de.pdf), each
  # file is laid beside the English ones under the name it has without
  # the release's, and the start page says a line for the language behind
  # the English one. A language may have fewer books than three.
  for language in $(ls "$SITE_BOOKS" | sed -E -n 's/^.*-(install|user|developer)\.([a-z]+)\.pdf$/\2/p' | sort -u); do
    links=""
    for one in install user developer; do
      file="$(ls "$SITE_BOOKS"/*-"$one.$language.pdf" 2> /dev/null | head -1)"
      [ -n "$file" ] || continue
      head -c 5 "$file" | grep -q '%PDF-' || fail "SITE_BOOKS has a file that ends in -$one.$language.pdf and is no PDF: $file"
      cp "$file" "$OUT/dazy-$one.$language.pdf"
      links="$links${links:+, }<a href=\"dazy-$one.$language.pdf\" hreflang=\"$language\" lang=\"$language\">$(title_in "$language" "$one")</a>"
    done
    case "$language" in
      de) lead='<span lang="de">Deutsch</span>: the books in German, <span lang="de">Das dazy-Buch</span>' ;;
      *) lead="The books in the language &ldquo;$language&rdquo;" ;;
    esac
    book_line="$book_line
  <li>$lead &ndash; $links.</li>"
  done
elif [ -n "${SITE_BOOK:-}" ]; then
  [ -f "$SITE_BOOK" ] && head -c 5 "$SITE_BOOK" | grep -q '%PDF-' || fail "SITE_BOOK is no PDF: $SITE_BOOK"
  cp "$SITE_BOOK" "$OUT/dazy-book.pdf"
  book_line="  <li><a href=\"dazy-book.pdf\">The dazy Book</a> (a PDF${SITE_RELEASE:+, of the release $SITE_RELEASE}): the editor for an author, for whoever sets up a document type, for whoever puts it into a page of their own, and setting DocBook &ndash; itself written in the editor and set by the outfit it describes.</li>"
fi
built="These pages were built from the commit $(git rev-parse --short=7 HEAD 2> /dev/null || echo unknown) of $(git log -1 --format=%cd --date=format:%Y-%m-%d 2> /dev/null || echo an unknown day)."
BOOK_LINE="$book_line" BUILT="$built" python3 -I - site/index.html "$OUT/index.html" <<'PY'
import os, sys
text = open(sys.argv[1], encoding='utf-8').read()
for mark, value in (('<!--BOOK-->', os.environ['BOOK_LINE']), ('<!--BUILT-->', os.environ['BUILT'])):
    if text.count(mark) != 1:
        sys.exit('site/index.html has not exactly one ' + mark)
    text = text.replace(mark, value)
open(sys.argv[2], 'w', encoding='utf-8').write(text)
PY

# ---- nothing in it names the top of a host, or another one to fetch from
if grep -rn "fetch('/\|fetch(\"/\|src=\"/\|href=\"/\|from '/\|import('/" "$OUT" --include='*.html' --include='*.mjs' > "$W/absolute.log"; then
  head -5 "$W/absolute.log"; fail "an address in the pages begins at the top of the host"
fi
for f in index.html letter/index.html letter/app.mjs letter/core.wasm letter/engine.wasm letter/sample/letter.xml book/index.html book/book.mjs book/core.wasm book/engine.wasm book/engine-worker.mjs book/docbook/dazy.dtd book/docbook/dsssl/dazy.dsl; do
  [ -f "$OUT/$f" ] || fail "no $f"
done
echo "site: ready in $OUT ($(du -sh "$OUT" | cut -f1), $(find "$OUT" -type f | wc -l | tr -d ' ') files) -- served under a path: mkdir -p /tmp/s && ln -s $OUT /tmp/s/dazy && python3 -m http.server -d /tmp/s"
