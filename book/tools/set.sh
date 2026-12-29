#!/bin/sh
# book/tools/set.sh -- The dazy Book set by the engine: its three books as
# pages of HTML, or as a PDF each.
#
#   book/tools/set.sh html <out-dir> [language] [-V <definition>]...
#   book/tools/set.sh pdf  <out-dir> [language] [-V <definition>]...
#
#   html   the pages of the set, all in <out-dir>: index.html (the set,
#          with its three books and their contents), a page for each
#          book, part, chapter, appendix and index, each named after the
#          xml:id of its element (start.html, book-user.html), and beside
#          them dazy.css, dazy-search.js and dazy-index.js -- the search
#          of every page is over all three books. The directory is made;
#          what lies in it is written over, and nothing is taken away.
#   pdf    <out-dir>/dazy-install.pdf, dazy-user.pdf, dazy-developer.pdf:
#          a file for each book of the set, named after the book's xml:id
#          without its "book-" (what stands before that is SET_PDF_PREFIX).
#          A reference into another book says the book and is no link
#          there.
#
#   language   en, or nothing: book/dazy-book.xml, into <out-dir>.
#              Another (de): book/dazy-book.<language>.xml, into
#              <out-dir>/<language>/, under the same names. There is no
#              such set yet; asked for one, the script says so and fails.
#   -V <definition>
#              handed to the engine as it is, before the stylesheet: a
#              parameter of the stylesheets defined for this run --
#              -V '(define %html-css-more% (list "../look.css"))'.
#
#   DAZZLE     the engine, a program (default: `dazzle` on the PATH). For
#              html one with the output option -t sgml-html.
#   SET_PDFS   for html: where the PDFs lie, as a page says it -- `.`
#              beside the pages, `..`, or an address: a DIRECTORY, never a
#              file. Then the first page and the page of each book lead
#              to them. Without it no page names a PDF. The names of the
#              files are not said here: a page leads to
#              <SET_PDFS>/<SET_PDF_PREFIX><book>.pdf.
#   SET_PDF_PREFIX
#              what the name of each PDF begins with, before the name of
#              its book (default: `dazy-`, so dazy-user.pdf) -- for pdf
#              the files written, for html the files the pages lead to.
#              Whoever hands the books out under other names says it
#              here: the files of a release are named after the release,
#                SET_PDFS=https://example.org/releases/2027-01-01-abc1234 \
#                SET_PDF_PREFIX=dazy-2027-01-01-abc1234- \
#                book/tools/set.sh html site
#              leads to .../2027-01-01-abc1234/dazy-2027-01-01-abc1234-user.pdf.
#              Letters, digits and . _ ~ @ % + - alone. (In the stylesheet
#              of the pages the two are %book-pdfs% and %book-pdf-prefix%,
#              book/style/dazy-book-html.dsl.)
#   SET_FONTS  for pdf: a pattern (grep -E) one of the fonts each PDF is
#              set in must match, "Liberation|Times": a machine without
#              the fonts the stylesheets ask for fails here instead of
#              handing out books in the standard fonts.
#   OUTFIT     the script that lays the outfit for DocBook (default:
#              docbook/outfit.py of this tree), with the outfit beside it.
#
# Nothing is written into the tree: the document, the chapters and the
# stylesheets (book/style) are copied to a scratch directory, the outfit
# is laid beside them there as a book's copy of it lies (docbook/), and
# the engine is started there -- so this works in an export of a commit,
# where book/docbook is not. Where the outfit's stamp does not hold (its
# files are being worked on) they are laid as they are, and a line says
# so.
#
# An error of the engine fails the script (status 1), and so does a page
# or a file that is not there afterwards; what the engine says otherwise
# -- of a font taken in the place of another -- is shown and fails
# nothing. Status 2: asked wrongly.
#
# Needs a shell, python3 (the outfit's script) and the engine.
set -eu
say() { echo "set: $*"; }
fail() { echo "set: FAIL -- $*" >&2; exit 1; }
usage() { sed -n '5,6p' "$0" | sed 's/^# *//' >&2; exit 2; }

what="${1:-}"
out="${2:-}"
[ -n "$what" ] && [ -n "$out" ] || usage
case "$what" in html|pdf) ;; *) usage ;; esac
shift 2
language=en
if [ $# -gt 0 ] && [ "$1" != -V ]; then language="$1"; shift; fi
n=0
for a in "$@"; do
  n=$((n + 1))
  # (what follows is pairs: -V and a definition)
  if [ $((n % 2)) = 1 ] && [ "$a" != -V ]; then usage; fi
done
[ $(($# % 2)) = 0 ] || usage
case "$language" in *[!a-z]*|'') usage ;; esac

HERE="$(cd "$(dirname "$0")" && pwd)"
BOOK="$(cd "$HERE/.." && pwd)"
ROOT="$(cd "$BOOK/.." && pwd)"

if [ "$language" = en ]; then document=dazy-book.xml; else document="dazy-book.$language.xml"; fi
[ -f "$BOOK/$document" ] || fail "there is no set in \"$language\": book/$document is not there"

DAZZLE="${DAZZLE:-$(command -v dazzle 2> /dev/null || true)}"
[ -n "$DAZZLE" ] || fail "no engine: set DAZZLE to the program dazzle, or put it on the PATH"
case "$DAZZLE" in /*) ;; *) DAZZLE="$PWD/$DAZZLE" ;; esac
[ -x "$DAZZLE" ] || fail "no program at $DAZZLE"
command -v python3 > /dev/null 2>&1 || fail "no python3, which lays the outfit for DocBook"

mkdir -p "$out" || fail "$out cannot be made"
out="$(cd "$out" && pwd)"
if [ "$language" != en ]; then out="$out/$language"; mkdir -p "$out"; fi

W="$(mktemp -d)"
trap 'rm -rf "$W"' EXIT
export SP_ENCODING=utf-8

# ---- the book, beside a copy of the outfit
mkdir "$W/book"
cp "$BOOK"/dazy-book*.xml "$W/book/"
cp -R "$BOOK/chapters" "$BOOK/style" "$W/book/"
OUTFIT="${OUTFIT:-$ROOT/docbook/outfit.py}"
from="$(dirname "$OUTFIT")"
[ -f "$OUTFIT" ] && [ -f "$from/dsssl/dazy.dsl" ] || fail "no outfit for DocBook at $OUTFIT"
if ! python3 -I "$OUTFIT" "$W/book/docbook" > "$W/outfit.log" 2>&1; then
  say "the outfit's stamp does not hold ($(head -1 "$W/outfit.log" | cut -c1-120)): its files are laid as they are"
  rm -rf "$W/book/docbook"
  mkdir -p "$W/book/docbook/dsssl"
  cp "$from/dazy.dtd" "$from/xml.dcl" "$from/catalog" "$W/book/docbook/"
  for f in "$from"/dsssl/*; do [ ! -f "$f" ] || cp "$f" "$W/book/docbook/dsssl/"; done
fi

# what the engine said of a run: an error fails, the rest is shown
heard() {
  if grep -q ':E: ' "$W/said"; then grep ':E: ' "$W/said" | head -12 >&2; fail "the engine says errors of $1"; fi
  if [ -s "$W/said" ]; then say "the engine said of $1 ($(wc -l < "$W/said" | tr -d ' ') lines):"; head -5 "$W/said" | sed 's/^/  /'; fi
}

# ---- the books of the set, by their IDs: book-install is "install"
books="$(sed -n 's/^ *<book [^>]*xml:id="book-\([a-z0-9-]*\)".*/\1/p' "$W/book/$document" | tr '\n' ' ')"
[ -n "$books" ] || fail "book/$document has no book with an ID that begins with book-"
# (what the name of a book's PDF begins with)
prefix="${SET_PDF_PREFIX:-dazy-}"
case "$prefix" in *[!A-Za-z0-9._~@%+-]*) fail "SET_PDF_PREFIX is what the NAME of a PDF begins with (letters, digits, . _ ~ @ % + -), no path: $prefix" ;; esac

if [ "$what" = pdf ]; then
  for book in $books; do
    name="$prefix$book.pdf"
    file="$out/$name"
    rm -f "$file"
    ( cd "$W/book" && "$DAZZLE" -t pdf -o "$file" -V "(define %set-book% \"book-$book\")" "$@" -d style/dazy-book.dsl docbook/xml.dcl "$document" ) > "$W/said" 2>&1 \
      || { head -12 "$W/said" >&2; fail "$name is not set"; }
    heard "$name"
    [ "$(head -c 5 "$file" 2> /dev/null)" = "%PDF-" ] || fail "$name is no PDF"
    # the fonts it is set in: those of this machine, embedded (the name of
    # each as the file says it, without the six letters of a subset)
    fonts="$(LC_ALL=C grep -a -o '/BaseFont */[A-Za-z0-9+_-]*' "$file" | sed 's|^/BaseFont */||; s|^[A-Z]\{6\}+||' | sort -u | tr '\n' ' ')"
    # (its pages: the objects of that type -- the page tree's own is /Pages)
    pages="$(LC_ALL=C grep -a -o '/Type */Page[^s]' "$file" | wc -l | tr -d ' ')"
    [ "$pages" -gt 2 ] || fail "$name has $pages pages: a title page and nothing behind it"
    if [ -n "${SET_FONTS:-}" ]; then
      echo "$fonts" | tr ' ' '\n' | grep -E -q "$SET_FONTS" || fail "none of the fonts of $name is one of \"$SET_FONTS\" (it is set in ${fonts:-fonts the file does not name}): this machine has not the fonts the stylesheets ask for"
    fi
    say "$name: $pages pages, set in ${fonts:-fonts the file does not name in the clear}"
  done
  say "OK -> $out ($(for book in $books; do printf '%s%s.pdf ' "$prefix" "$book"; done | sed 's/ $//'))"
  exit 0
fi

# ---- html
# (the output option the stylesheets are written for: an engine without
# it takes the option for another and writes other pages without a word,
# so it is asked first)
printf '(declare-flow-object-class element "UNREGISTERED::James Clark//Flow Object Class::element")\n(root (make element gi: "p" (literal "\n" "x")))\n' > "$W/option.dsl"
printf '<!DOCTYPE d [<!ELEMENT d (#PCDATA)>]><d>x</d>\n' > "$W/option.sgml"
[ "$("$DAZZLE" -t sgml-html -d "$W/option.dsl" "$W/option.sgml" 2> /dev/null | tr -d '\r\n')" = "<p>x</p>" ] \
  || fail "the engine at $DAZZLE has no output option -t sgml-html: the pages are made by a dazzle of 2026-12-25 or newer"
pdfs=""
if [ -n "${SET_PDFS:-}" ]; then
  case "$SET_PDFS" in .) at="" ;; */) at="$SET_PDFS" ;; *) at="$SET_PDFS/" ;; esac
  pdfs="(define %book-pdfs% \"$at\") (define %book-pdf-prefix% \"$prefix\")"
fi
( cd "$W/book" && "$DAZZLE" -t sgml-html -V "(define %html-dir% \"$out\")" ${pdfs:+-V "$pdfs"} "$@" -d style/dazy-book-html.dsl docbook/xml.dcl "$document" ) > "$W/said" 2>&1 \
  || { head -12 "$W/said" >&2; fail "the pages are not written"; }
heard "the pages"
for f in index.html dazy.css dazy-search.js dazy-index.js; do
  [ -s "$out/$f" ] || fail "no $f among the pages"
done
for book in $books; do
  [ -s "$out/book-$book.html" ] || fail "no book-$book.html among the pages"
  grep -q "href=\"book-$book.html\"" "$out/index.html" || fail "the first page does not lead to book-$book.html"
done
say "OK -> $out ($(ls "$out" | grep -c '\.html$') pages of $(echo "$books" | wc -w | tr -d ' ') books)"
