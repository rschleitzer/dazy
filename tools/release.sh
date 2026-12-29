#!/usr/bin/env bash
# tools/release.sh -- dazy as the archives of a release, built on the
# system this runs on.
#
#   tools/release.sh [outdir]           # default dist/
#   tools/release.sh --page [outdir]    # the page and the web archive alone
#   tools/release.sh --page-from <application> [outdir]
#                                       # the page OUT OF an application of
#                                       # this commit: its archive, or the
#                                       # directory it unpacks to
#
# What it makes, each with its checksum beside it (<name>.sha256):
#
#   dazy-<day>-<commit>-<system>.tar.gz (.zip on Windows)
#       THE APPLICATION for one system -- darwin-arm64, darwin-x86_64,
#       linux-x86_64, linux-aarch64, windows-x86_64, windows-arm64 --:
#       the program dazy-serve, its starter `dazy` (dazy.cmd), the page
#       (page/: the core, the engine, the language server for DSSSL, the
#       editor's modules, the handles, the outfit for DocBook, and under
#       page/help/ the handbooks -- The dazy Book as pages of HTML, which
#       the page's entry "help" opens), the licences, and a file VERSION
#       that says what it was built from.
#       The handbooks of a release lead to the PDFs of THAT release, by
#       the address the three files have once they hang on it; those of a
#       trial (a tree with changes, other commits than the pinned ones)
#       name no PDF. No PDF is in an archive. Where the tree has the books
#       in another language (book/dazy-book.<language>.xml), their pages
#       lie under page/help/<language>/ and lead to that language's PDFs.
#   dazy-<day>-<commit>-web.zip
#       THE EDITOR FOR A WEB PAGE, as the releases before had it: the core
#       (core.wasm, core.mjs), the modules, and beside them the engine they
#       were built against (engine.wasm, engine.mjs, pages.mjs, wasi.mjs,
#       library.mjs, dazzle.wasm with run.mjs), the licences -- every name
#       where it was, nothing in a directory; and, new beside them, the
#       modules that came since and the language server for DSSSL
#       (dssslls.wasm, dssslls.mjs) with VERSION.
#   dazy-<day>-<commit>-page.tar.gz     (with --page; no part of a release)
#       the page as the application has it: the same for every system, so
#       a release builds it once and each system's archive takes it
#       (RELEASE_PAGE). --page-from writes the same file out of an
#       application that was built before: a system handed in to a release
#       later gets the page the others have, to the byte, and nothing is
#       built for WebAssembly again.
#   dazy-<day>-<commit>-install.pdf     (where DAZZLE names the program)
#   dazy-<day>-<commit>-user.pdf
#   dazy-<day>-<commit>-developer.pdf
#       The dazy Book, its three books -- Installation, the User's Guide,
#       the Developer's Guide --, each a file, set with the outfit for
#       DocBook of this tree by book/tools/set.sh. The program is to be
#       the pinned dazzle's (the workflow builds it from the checkout);
#       an error the engine says of a book stops the script, and what it
#       says otherwise is shown.
#       A PDF holds the fonts of the machine it is set on, and the script
#       says which: the stylesheets ask for Times New Roman, Arial and
#       Courier New, and where those are not the engine takes the
#       Liberation fonts, which have their widths (RELEASE_BOOK_FONTS).
#   dazy-<day>-<commit>-install.<language>.pdf, -user.<language>.pdf,
#   dazy-<day>-<commit>-developer.<language>.pdf
#       the same books in another language, for every set the tree has
#       beside the English one: book/dazy-book.de.xml gives
#       dazy-<day>-<commit>-install.de.pdf and its two fellows. Set and
#       checked as the English ones are. A tree without such a set makes
#       none, and its release is the three English files.
#       Their words are parted at the ends of lines only where
#       RELEASE_BOOK_PATTERNS names patterns of the language; a line says
#       it where they are set without. The English books are never parted.
#
# The web archive is the same file wherever it is built from the same
# files: its entries in the order of their names, each with the time of the
# commit and the same rights, nothing of the machine in it. The script says
# the checksum of every file in it -- what two machines built differently
# is then seen by name.
#
# The engine, the parser and the language server are dazzle's, and the
# engine writes its PDF with the package pdf: the two commits tools/pins
# names -- dazzle in the checkout the package opensp under packages/ is
# linked into, pdf in the checkout linked into THAT one as packages/pdf,
# or as the tool fetched it. A release is built from those commits and from
# nothing else -- another one, or files not committed there, stop this
# script (RELEASE_UNPINNED=1 builds all the same, and the archives say so).
#
# What it needs:
#   scaly           the tool, on the PATH or named by $SCALY (https://scaly.io),
#                   and a C compiler for the few lines of C the program has
#   for the page:   a wasi-sdk ($WASI_SDK, else ~/opt/wasi-sdk-*), python3
#                   (the outfit's script), git, and the dazzle checkout;
#                   and for its handbooks node, which runs the engine
#                   just built, or the program dazzle named in DAZZLE
#   for the checks: node
#
# What a build machine may say:
#   RELEASE_PAGE      a page already built: the archive `--page` wrote, or
#                     a directory that is one. Then nothing is built for
#                     WebAssembly here, and no dazzle is needed.
#   RELEASE_SYSTEM    the system's name in the archive, for a machine this
#                     script takes for another (it asks uname, and on
#                     Windows the registry)
#   RELEASE_SKIP      checks this machine cannot run, by name ("web app")
#                     -- said in the output, never silently
#   RELEASE_UNPINNED  1: build with the dazzle and the pdf that are there,
#                     whatever their commits (VERSION says "NOT the pinned")
#   DAZZLE            the program dazzle, for the PDFs of the books; it
#                     sets the handbooks of the page too where it is named
#   RELEASE_BOOK_FONTS  a pattern (grep -E) one of the fonts each book is
#                     set in must match, e.g. "Liberation|Times": a machine
#                     without the fonts asked for stops here instead of
#                     handing out books in the fourteen standard ones
#   RELEASE_BOOK_PATTERNS  a directory with patterns the engine parts words
#                     by, for the books of a language other than English:
#                     hyph-<language>.pat.txt (hyph-de.pat.txt), the text
#                     files of TeX's hyph-utf8 by the names the engine
#                     looks for. No such file is in this repository, and
#                     none gets into a PDF: a book holds where its lines
#                     end, not the patterns
#
# What it does:
#   1. the page (unless RELEASE_PAGE): the engine and the language server
#      from the pinned dazzle (its web/build.sh), then app/build.sh --page.
#      Checked: the outfit and the handbooks are in it, the first page of
#      the handbooks leads to the PDF of every book of this release, in
#      every language the tree has the books in;
#      tests/run.sh, and tests/web.sh with that engine.
#   2. the web archive, from the same files.
#   3. the program for this system (app/build.sh --program) beside the
#      page, the licences, VERSION: the application's archive.
#      Checked: the archive UNPACKED, and tests/app.sh against what was
#      unpacked (DAZY_APP) -- the program started at directories of the
#      test, a document read, set, typed into and saved through it,
#      directories opened, the outfit laid into one and a book begun.
#   4. the three books, where DAZZLE is named: a PDF each, and one more
#      each for every other language the tree has them in.
#
# The archives are named by the day and the commit of the tree, as the
# releases before: a tree with changes that are not committed is refused
# (RELEASE_DIRTY=1 builds it, for a trial -- the name then ends in "x").
set -eu
cd "$(dirname "$0")/.."
ROOT="$PWD"
say() { echo "release: $*"; }
fail() { echo "release: FAIL -- $*"; exit 1; }
skipped() { case " ${RELEASE_SKIP:-} " in *" $1 "*) echo "  dazy-$1: SKIPPED (RELEASE_SKIP)"; return 0 ;; esac; return 1; }

PAGE_ONLY=""
PAGE_FROM=""
if [ "${1:-}" = "--page" ]; then PAGE_ONLY=1; shift
elif [ "${1:-}" = "--page-from" ]; then
  PAGE_FROM="${2:-}"
  [ -n "$PAGE_FROM" ] || fail "usage: tools/release.sh --page-from <application archive or directory> [outdir]"
  case "$PAGE_FROM" in /*|[A-Za-z]:*) ;; *) PAGE_FROM="$ROOT/$PAGE_FROM" ;; esac
  shift 2
fi
OUT="${1:-dist}"
case "$OUT" in /*|[A-Za-z]:*) ;; *) OUT="$ROOT/$OUT" ;; esac

SCALY="${SCALY:-$(command -v scaly || true)}"
if [ -z "$PAGE_FROM" ]; then
  [ -n "$SCALY" ] && [ -x "$SCALY" ] || fail "no scaly on the PATH (or \$SCALY): https://scaly.io"
  case "$SCALY" in /*|[A-Za-z]:*) ;; *) SCALY="$ROOT/$SCALY" ;; esac
fi

EXE=""
case "$(uname -s)" in
  Darwin) os=darwin ;;
  Linux)  os=linux ;;
  MINGW*|MSYS*|CYGWIN*) os=windows; EXE=.exe ;;
  *) fail "unknown system $(uname -s)" ;;
esac
case "$(uname -m)" in
  arm64|aarch64) arch=arm64 ;;
  x86_64|amd64)  arch=x86_64 ;;
  *) fail "unknown machine $(uname -m)" ;;
esac
# an x64 shell on an arm64 Windows reports the shell's machine: the
# system's own environment in the registry names the machine
if [ "$os" = windows ]; then
  native="$(MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*' reg.exe query \
      'HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Environment' /v PROCESSOR_ARCHITECTURE 2> /dev/null \
    | tr -d '\r' | awk '$1 == "PROCESSOR_ARCHITECTURE" { print $NF }')"
  if [ "${native:-${PROCESSOR_ARCHITECTURE:-}}" = ARM64 ]; then arch=arm64; fi
fi
[ "$os" = linux ] && [ "$arch" = arm64 ] && arch=aarch64
SYSTEM="${RELEASE_SYSTEM:-$os-$arch}"

# ---- the name: the day and the commit of this tree
dirty=""
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  [ "${RELEASE_DIRTY:-}" = 1 ] || { git status --short --untracked-files=no | head -8; fail "the tree has changes that are not committed (RELEASE_DIRTY=1 for a trial)"; }
  dirty=x
fi
DAY="$(git log -1 --format=%cd --date=format:%Y-%m-%d)"
COMMIT="$(git rev-parse --short=7 HEAD)"
STAMP="$DAY-$COMMIT$dirty"

W="$(mktemp -d)"
# (a path with a drive, which the programs of Windows and its shell both read)
[ "$os" != windows ] || W="$(cygpath -m -l "$W")"
trap 'rm -rf "$W"' EXIT
mkdir -p "$OUT"
export SCALY_CACHE="${SCALY_CACHE:-$W/cache}"

sum() { # the checksum of $1 beside it: two spaces before the name on every system
  ( cd "$(dirname "$1")" && { command -v sha256sum > /dev/null 2>&1 && sha256sum "$(basename "$1")" || shasum -a 256 "$(basename "$1")"; } \
      | sed 's/^\([0-9a-f]*\) \*/\1  /' > "$(basename "$1").sha256" )
}
packed() { # the directory $2 under $1 as the archive $3 (a .zip, or a .tar.gz)
  rm -f "$3"
  case "$3" in
    *.zip)
      if [ "$os" = windows ]; then ( cd "$1" && "$(cygpath -u "${SYSTEMROOT:-C:\\Windows}")/System32/tar.exe" -a -c -f "$(cygpath -w "$3")" "$2" )
      else ( cd "$1" && zip -q -r -X "$3" "$2" ); fi ;;
    *) tar -czf "$3" -C "$1" "$2" ;;
  esac
}

# ============================== the page out of an application (--page-from)
if [ -n "$PAGE_FROM" ]; then
  if [ -d "$PAGE_FROM" ]; then HAD="$PAGE_FROM"
  else
    [ -f "$PAGE_FROM" ] || fail "--page-from names no file and no directory: $PAGE_FROM"
    mkdir -p "$W/had"
    case "$PAGE_FROM" in
      *.zip) ( cd "$W/had" && unzip -q "$PAGE_FROM" ) || fail "$PAGE_FROM did not unpack" ;;
      *) tar -xzf "$PAGE_FROM" -C "$W/had" || fail "$PAGE_FROM did not unpack" ;;
    esac
    HAD="$(ls -d "$W/had"/*/ | head -1)"
  fi
  HAD="${HAD%/}"
  [ -f "$HAD/VERSION" ] && [ -f "$HAD/page/core.wasm" ] && [ -f "$HAD/page/engine.wasm" ] && [ -f "$HAD/LICENSE-dazy.txt" ] || fail "$PAGE_FROM is no application of a release (VERSION, page/, the licences)"
  # of THIS commit: an application of another one has another page
  first="$(sed -n 1p "$HAD/VERSION" | tr -d '\r')"
  case "$first" in
    "dazy $DAY $COMMIT$dirty for "*) ;;
    *) fail "$PAGE_FROM is \"$first\", and this tree is dazy $DAY $COMMIT$dirty" ;;
  esac
  mkdir -p "$W/dazy-$STAMP-page/licences"
  cp -R "$HAD/page" "$W/dazy-$STAMP-page/page"
  cp "$HAD"/LICENSE-*.txt "$W/dazy-$STAMP-page/licences/"
  # (VERSION says the system and the Scaly of the program too: BUILT is what the page was built from)
  tr -d '\r' < "$HAD/VERSION" | sed -e '1s/ for [^ ]*$//' -e 's/^\(scaly [^ ]*\) (the page), .*$/\1/' > "$W/dazy-$STAMP-page/BUILT"
  packed "$W" "dazy-$STAMP-page" "$OUT/dazy-$STAMP-page.tar.gz"
  say "OK -> $OUT/dazy-$STAMP-page.tar.gz ($(du -h "$OUT/dazy-$STAMP-page.tar.gz" | cut -f1)), the page of \"$first\""
  exit 0
fi

# ---- what it is built with
scaly_home=""
for home in "${SCALY_HOME:-}" "$(cd "$(dirname "$SCALY")/.." 2>/dev/null && pwd)" "$(cd "$(dirname "$SCALY")/../.." 2>/dev/null && pwd)" "$(cd "$(dirname "$SCALY")/../toolchain" 2>/dev/null && pwd)"; do
  [ -n "$home" ] && [ -d "$home/packages/scaly" ] && { scaly_home="$home"; break; }
done
[ -n "$scaly_home" ] || fail "the Scaly installation of $SCALY is not found (set SCALY_HOME)"
SCALY_VERSION="$(cat "$scaly_home/VERSION" 2>/dev/null | head -1 | tr -d '[:space:]')"
# (an installation without that file: the version of its standard library's host says little -- "unknown" then)
[ -n "$SCALY_VERSION" ] || SCALY_VERSION=unknown
PIN="$(sed -n 's/^dazzle  *//p' tools/pins | tr -d '[:space:]')"
PDF_PIN="$(sed -n 's/^pdf  *//p' tools/pins | tr -d '[:space:]')"
[ -n "$PIN" ] && [ -n "$PDF_PIN" ] || fail "tools/pins does not name the commits of dazzle and pdf"

# ============================================================ 4. the books
# The three books of the set, a PDF each: book/tools/set.sh sets them at a
# copy of the book with the outfit laid beside it, stops at an error of
# the engine and at a font that is none of those asked for, and says what
# the engine said otherwise, the pages and the fonts of each.
#
# The BOOKS are named one by one, here and in the workflow, and a book the
# set has and this list has not stops the script. The LANGUAGES are found:
# English, and one for every book/dazy-book.<language>.xml the tree has --
# a language of small letters, as app/build.sh and book/tools/languages.py
# read them. A set in a language is a document of the tree or it is not
# there, so nothing is named twice, and a tree without one gives the
# release it gave before. The file of a book in another language says the
# language before its ending: dazy-<day>-<commit>-user.de.pdf.
BOOKS="install user developer"
LANGUAGES="en"
for one in book/dazy-book.*.xml; do
  [ -f "$one" ] || continue
  language="$(basename "$one" .xml | sed 's/^dazy-book\.//')"
  case "$language" in ''|en|*[!a-z]*) continue ;; esac
  LANGUAGES="$LANGUAGES $language"
done
# the books a language has: of English the list, of another the books its
# set holds, by their IDs as book/tools/set.sh reads them (book/tools/
# languages.py says whether a set may hold fewer than the English one)
books_in() {
  if [ "$1" = en ]; then echo "$BOOKS"
  else sed -n 's/^ *<book [^>]*xml:id="book-\([a-z0-9-]*\)".*/\1/p' "book/dazy-book.$1.xml" | tr '\n' ' '; fi
}
# what the name of a book's file has before its ending, in a language
between() { [ "$1" = en ] || echo ".$1"; }
book() {
  [ -n "${DAZZLE:-}" ] || return 0
  [ -x "$DAZZLE" ] || fail "no program at $DAZZLE"
  case "$DAZZLE" in /*|[A-Za-z]:*) ;; *) DAZZLE="$ROOT/$DAZZLE" ;; esac
  say "The dazy Book: Installation, the User's Guide, the Developer's Guide$([ "$LANGUAGES" = en ] || echo " ($LANGUAGES)")"
  python3 -I book/tools/build.py --check > "$W/books-check.log" 2>&1 || { grep -v 'as its template gives it' "$W/books-check.log" | head -12; fail "the books are not what their templates and their checks say (python3 book/tools/build.py --check)"; }
  mkdir -p "$W/books"
  patterns="${RELEASE_BOOK_PATTERNS:-}"
  case "$patterns" in ''|/*|[A-Za-z]:*) ;; *) patterns="$ROOT/$patterns" ;; esac
  for language in $LANGUAGES; do
    # (book/tools/set.sh writes the books of another language into a
    # directory of its name, under the names the English files have)
    from="$W/books"
    [ "$language" = en ] || from="$W/books/$language"
    mid="$(between "$language")"
    # Words are parted in the books of another language where this machine
    # has patterns for it: the stylesheets' parameter is defined for the
    # run, and the engine is told the directory. The English books are set
    # as they always were.
    parted=""
    if [ "$language" != en ]; then
      if [ -n "$patterns" ] && [ -f "$patterns/hyph-$language.pat.txt" ]; then parted=1
      else say "the books in \"$language\" are set WITHOUT parted words: no patterns of the language (RELEASE_BOOK_PATTERNS names a directory with hyph-$language.pat.txt)"; fi
    fi
    if [ -n "$parted" ]; then
      DAZZLE="$DAZZLE" DAZZLE_HYPHENATION="$patterns" SET_FONTS="${RELEASE_BOOK_FONTS:-}" sh book/tools/set.sh pdf "$W/books" "$language" -V '(define %hyphenation% #t)' > "$W/books.log" 2>&1 \
        || { tail -14 "$W/books.log"; fail "the books are not set ($language)"; }
      say "the books in \"$language\" are set with words parted by $patterns/hyph-$language.pat.txt"
    else
      DAZZLE="$DAZZLE" SET_FONTS="${RELEASE_BOOK_FONTS:-}" sh book/tools/set.sh pdf "$W/books" "$language" > "$W/books.log" 2>&1 \
        || { tail -14 "$W/books.log"; fail "the books are not set ($language)"; }
    fi
    sed 's/^/  /' "$W/books.log"
    has="$(books_in "$language")"
    [ -n "$has" ] || fail "book/dazy-book.$language.xml has no book"
    for one in $has; do
      [ -f "$from/dazy-$one.pdf" ] || fail "the set ($language) has no book \"$one\": book/tools/set.sh wrote no dazy-$one.pdf"
      cp "$from/dazy-$one.pdf" "$OUT/dazy-$STAMP-$one$mid.pdf"
      sum "$OUT/dazy-$STAMP-$one$mid.pdf"
      say "OK -> $OUT/dazy-$STAMP-$one$mid.pdf ($(du -h "$OUT/dazy-$STAMP-$one$mid.pdf" | cut -f1))"
    done
    # (a book the set has and this list has not would hang on no release)
    for one in "$from"/dazy-*.pdf; do
      case " $BOOKS " in *" $(basename "$one" .pdf | sed 's/^dazy-//') "*) ;; *) fail "the set ($language) has a book this script does not lay out: $(basename "$one") (BOOKS, and the workflow's list)" ;; esac
    done
  done
}

# ============================================================== 1. the page
PAGE="$W/page"
if [ -n "${RELEASE_PAGE:-}" ]; then
  # (what `--page` wrote, packed or unpacked: page/, BUILT, licences/)
  if [ -d "$RELEASE_PAGE" ]; then TAKEN="$RELEASE_PAGE"
  else
    [ -f "$RELEASE_PAGE" ] || fail "RELEASE_PAGE names no file and no directory: $RELEASE_PAGE"
    mkdir -p "$W/taken"
    tar -xzf "$RELEASE_PAGE" -C "$W/taken" || fail "$RELEASE_PAGE did not unpack"
    TAKEN="$(ls -d "$W/taken"/*/ | head -1)"
  fi
  [ -f "$TAKEN/page/core.wasm" ] && [ -f "$TAKEN/page/engine.wasm" ] && [ -f "$TAKEN/BUILT" ] && [ -d "$TAKEN/licences" ] || fail "$RELEASE_PAGE is no page this script built"
  cp -R "$TAKEN/page" "$PAGE"
  cp "$TAKEN/BUILT" "$W/BUILT"
  cp -R "$TAKEN/licences" "$W/licences"
  # (of THIS commit: the archive is named by it, and VERSION says the page's)
  [ "$(sed -n 1p "$W/BUILT")" = "dazy $DAY $COMMIT$dirty" ] || fail "$RELEASE_PAGE is the page of \"$(sed -n 1p "$W/BUILT")\", and this tree is dazy $DAY $COMMIT$dirty"
  say "the page of $RELEASE_PAGE: $(sed -n 1p "$W/BUILT")"
else
  DAZZLE_REPO="$(cd -P packages/opensp 2> /dev/null && cd ../.. && pwd || true)"
  [ -n "$DAZZLE_REPO" ] && [ -x "$DAZZLE_REPO/web/build.sh" ] || fail "packages/opensp is not linked into a dazzle checkout (the README says how)"
  have="$(git -C "$DAZZLE_REPO" rev-parse HEAD)"
  pinned=""
  case "$have" in "$PIN"*) [ -z "$(git -C "$DAZZLE_REPO" status --porcelain --untracked-files=no)" ] && pinned=1 ;; esac
  if [ -z "$pinned" ]; then
    [ "${RELEASE_UNPINNED:-}" = 1 ] || fail "the dazzle in $DAZZLE_REPO is not the commit tools/pins names ($PIN), clean: it is ${have:0:7}$([ -z "$(git -C "$DAZZLE_REPO" status --porcelain --untracked-files=no)" ] || echo ' with changes not committed')"
    say "NOT the pinned dazzle: ${have:0:7} (RELEASE_UNPINNED)"
  fi
  # the package pdf the engine is built with: a checkout linked in as
  # dazzle's packages/pdf, or what the tool fetched (it fetches the head of
  # the package's repository once and keeps it)
  PDFV="$(sed -n 's/^package pdf \([0-9.]*\) .*/\1/p' "$DAZZLE_REPO"/packages/dazzle/*/dazzle.scaly | tail -1)"
  [ -n "$PDFV" ] || fail "the dazzle package does not declare the package pdf"
  fetched="${SCALY_PACKAGES:-${HOME:-$USERPROFILE}/.scaly/packages}/github.com/rschleitzer/pdf"
  pdf_pinned=""
  if [ -d "$DAZZLE_REPO/packages/pdf/$PDFV" ]; then
    PDF_HOME="$(cd -P "$DAZZLE_REPO/packages/pdf" && cd ../.. && pwd)"
    pdf_have="$(git -C "$PDF_HOME" rev-parse HEAD)"
    PDF="$(git -C "$PDF_HOME" rev-parse "HEAD:packages/pdf/$PDFV")"
    [ "$pdf_have" = "$PDF_PIN" ] && [ -z "$(git -C "$PDF_HOME" status --porcelain --untracked-files=no)" ] && pdf_pinned=1
  else
    PDF_HOME="$fetched"
    pdf_have="$(sed -n 's/^commit //p' "$fetched/packages/pdf/$PDFV.fetched" 2> /dev/null || true)"
    PDF="$(sed -n 's/^tree //p' "$fetched/packages/pdf/$PDFV.fetched" 2> /dev/null || true)"
    # (not fetched yet: the build below fetches the head, and is held against the pin after it)
    [ -z "$pdf_have" ] || [ "$pdf_have" != "$PDF_PIN" ] || pdf_pinned=1
    [ -n "$pdf_have" ] || pdf_pinned=later
  fi
  if [ -z "$pdf_pinned" ]; then
    [ "${RELEASE_UNPINNED:-}" = 1 ] || fail "the package pdf in $PDF_HOME is not the commit tools/pins names ($PDF_PIN), clean: it is ${pdf_have:0:7} (a checkout linked in as packages/pdf of the dazzle checkout is taken before what the tool fetched)"
    say "NOT the pinned pdf: ${pdf_have:0:7} (RELEASE_UNPINNED)"
  fi
  wasi="${WASI_SDK:-}"
  if [ -z "$wasi" ]; then for cand in "$HOME"/opt/wasi-sdk-*; do [ -d "$cand" ] && wasi="$cand"; done; fi
  [ -n "$wasi" ] && [ -d "$wasi" ] || fail "no wasi-sdk (set WASI_SDK)"
  WASI_VERSION="$(cat "$wasi/VERSION" 2> /dev/null | head -1 | tr -d '[:space:]')"
  [ -n "$WASI_VERSION" ] || WASI_VERSION="$(basename "$wasi" | sed 's/^wasi-sdk-//')"
  scalyc="$(dirname "$SCALY")/$(basename "$SCALY" | sed 's/^scaly/scalyc/')"

  say "the engine and the language server, from dazzle ${have:0:7}"
  ENGINE="$W/engine"
  ( cd "$DAZZLE_REPO" && WASI_SDK="$wasi" web/build.sh dazzle "$ENGINE" "$scalyc" ) > "$W/engine.log" 2>&1 || { tail -12 "$W/engine.log"; fail "the engine"; }
  ( cd "$DAZZLE_REPO" && WASI_SDK="$wasi" web/build.sh dssslls "$ENGINE" "$scalyc" ) > "$W/server.log" 2>&1 || { tail -12 "$W/server.log"; fail "the language server"; }
  cp "$DAZZLE_REPO/web/dazzle/pages.mjs" "$ENGINE/pages.mjs"
  for f in dazzle.wasm engine.wasm wasi.mjs library.mjs engine.mjs run.mjs pages.mjs dssslls.wasm dssslls.mjs; do
    [ -f "$ENGINE/$f" ] || fail "dazzle's build made no $f"
  done

  say "the page"
  # THE HANDBOOKS OF THE PAGE lead to the PDFs of this release: the
  # files `book` lays out, by the address they have once they hang on the
  # release named as these archives are -- the pages of each language to
  # the files of that language. A trial -- a tree with changes,
  # other commits than the pinned ones: what VERSION will say "NOT the
  # pinned" of -- is no release, and its handbooks name no PDF.
  # (the package pdf the tool fetched for the engine just built is held
  # against its pin further down; here it is only looked at)
  HELP_PDFS=""
  if [ -z "$dirty" ] && [ -n "$pinned" ]; then
    case "$pdf_pinned" in
      1) HELP_PDFS=1 ;;
      later) [ "$(sed -n 's/^commit //p' "$fetched/packages/pdf/$PDFV.fetched" 2> /dev/null || true)" != "$PDF_PIN" ] || HELP_PDFS=1 ;;
    esac
  fi
  [ -z "$HELP_PDFS" ] || HELP_PDFS="https://github.com/rschleitzer/dazy/releases/download/$STAMP/dazy-$STAMP"
  WASI_SDK="$wasi" DAZZLE_WEB="$ENGINE" DAZY_HELP="" DAZY_HELP_PDFS="$HELP_PDFS" app/build.sh --page "$W" "$SCALY" > "$W/page.log" 2>&1 || { tail -12 "$W/page.log"; fail "the page"; }
  grep 'the outfit for DocBook is NOT in this build' "$W/page.log" && fail "the page has no outfit for DocBook (python3 docbook/outfit.py --check)"
  [ -f "$PAGE/outfit/docbook/dazy.outfit" ] || fail "the page has no outfit for DocBook"
  grep 'the handbooks are NOT in this build' "$W/page.log" && fail "the page has no handbooks (app/build.sh sets them with node and the engine it built, or with the program DAZZLE names)"
  [ -f "$PAGE/help/index.html" ] && [ -f "$PAGE/help/help.json" ] || fail "the page has no handbooks"
  for language in $LANGUAGES; do
    # (the pages of another language lie in a directory of its name)
    first="help/index.html"
    [ "$language" = en ] || first="help/$language/index.html"
    [ -f "$PAGE/$first" ] && grep -q "\"$language\"" "$PAGE/help/help.json" || fail "the page has no handbooks in \"$language\", and the tree has the books in it (page/$first, page/help/help.json)"
    if [ -n "$HELP_PDFS" ]; then
      for one in $(books_in "$language"); do
        grep -q "href=\"$HELP_PDFS-$one$(between "$language").pdf\"" "$PAGE/$first" || fail "the first page of the handbooks ($language) does not lead to dazy-$STAMP-$one$(between "$language").pdf of this release"
      done
    else
      ! grep -q '\.pdf"' "$PAGE/$first" || fail "the first page of the handbooks ($language) of a trial names a PDF"
    fi
  done
  [ -n "$HELP_PDFS" ] || say "the handbooks name no PDF: this is no release (a tree with changes, or not the pinned commits)"
  [ -z "$(find "$PAGE/help" -name '*.pdf')" ] || fail "a PDF lies among the handbooks of the page"

  # what it was built from, said in every archive
  if [ "$pdf_pinned" = later ]; then
    pdf_have="$(sed -n 's/^commit //p' "$fetched/packages/pdf/$PDFV.fetched" 2> /dev/null || true)"
    PDF="$(sed -n 's/^tree //p' "$fetched/packages/pdf/$PDFV.fetched" 2> /dev/null || true)"
    pdf_pinned=""
    [ "$pdf_have" != "$PDF_PIN" ] || pdf_pinned=1
    [ -n "$pdf_pinned" ] || [ "${RELEASE_UNPINNED:-}" = 1 ] || fail "the tool fetched the package pdf at ${pdf_have:0:7}, and tools/pins names $PDF_PIN"
  fi
  OUTFIT_VERSION="$(sed -n 's/^version: //p' "$PAGE/outfit/docbook/dazy.outfit")"
  {
    echo "dazy $DAY $COMMIT$dirty"
    echo "dazzle $have$([ -n "$pinned" ] || echo ' (NOT the pinned commit, or with changes not committed)')"
    echo "pdf $PDFV $pdf_have${PDF:+ tree $PDF}$([ -n "$pdf_pinned" ] || echo ' (NOT the pinned commit, or with changes not committed)')"
    echo "scaly $SCALY_VERSION"
    echo "wasi-sdk $WASI_VERSION"
    echo "the outfit for DocBook, version $OUTFIT_VERSION"
    echo "https://github.com/rschleitzer/dazy"
  } > "$W/BUILT"
  # the licences of the four, by the names the web archive has had
  mkdir -p "$W/licences"
  cp LICENSE "$W/licences/LICENSE-dazy.txt"
  cp "$DAZZLE_REPO/LICENSE" "$W/licences/LICENSE-dazzle.txt"
  [ -f "$scaly_home/LICENSE" ] || fail "the Scaly installation in $scaly_home has no LICENSE to lay beside the others"
  cp "$scaly_home/LICENSE" "$W/licences/LICENSE-scaly.txt"
  if [ -f "$PDF_HOME/LICENSE" ]; then cp "$PDF_HOME/LICENSE" "$W/licences/LICENSE-pdf.txt"
  else
    # (the tool fetched the package's directory alone: its licence from its repository, at the commit fetched)
    [ -n "$pdf_have" ] && curl -fsSL --retry 3 -o "$W/licences/LICENSE-pdf.txt" "https://raw.githubusercontent.com/rschleitzer/pdf/$pdf_have/LICENSE" \
      || fail "no licence of the pdf package ($PDF_HOME)"
  fi

  say "checking -- the package, and the editor under node"
  if ! skipped run; then
    tests/run.sh "$SCALY" > "$W/suite-run.log" 2>&1 && echo "  $(tail -1 "$W/suite-run.log" | cut -c1-100)" || { tail -12 "$W/suite-run.log"; fail "tests/run.sh"; }
  fi
  if ! skipped web; then
    WASI_SDK="$wasi" DAZZLE_WEB="$ENGINE" tests/web.sh "$SCALY" > "$W/suite-web.log" 2>&1 \
      && echo "  $(grep -c 'PASS\|: ok' "$W/suite-web.log") lines of tests/web.sh, none failed" \
      || { grep -v 'PASS\|: ok' "$W/suite-web.log" | tail -12; fail "tests/web.sh"; }
  fi

  # ======================================================= 2. the web archive
  WEB="dazy-$STAMP-web"
  mkdir -p "$W/$WEB"
  for f in dazzle.wasm engine.wasm wasi.mjs library.mjs engine.mjs run.mjs pages.mjs dssslls.wasm dssslls.mjs; do cp "$ENGINE/$f" "$W/$WEB/"; done
  cp "$PAGE/core.wasm" web/*.mjs "$W/licences"/LICENSE-*.txt "$W/$WEB/"
  cp "$W/BUILT" "$W/$WEB/VERSION"
  # (flat, as it always was: the files, and no directory around them.
  # Written entry by entry -- in the order of the names, each with the time
  # of the commit, the same rights and nothing else of this machine --, so
  # that the same files are the same archive wherever it is built)
  rm -f "$OUT/$WEB.zip"
  python3 -I - "$W/$WEB" "$OUT/$WEB.zip" "$(git log -1 --format=%ct)" <<'PY' || fail "the web archive is not written"
import os, sys, time, zipfile
source, target, moment = sys.argv[1], sys.argv[2], int(sys.argv[3])
when = time.gmtime(moment)[:6]
with zipfile.ZipFile(target, 'w') as archive:
    for name in sorted(os.listdir(source)):
        entry = zipfile.ZipInfo(name, date_time=when)
        entry.compress_type = zipfile.ZIP_DEFLATED
        entry.create_system = 3
        entry.external_attr = 0o100644 << 16
        with open(os.path.join(source, name), 'rb') as file:
            archive.writestr(entry, file.read(), compresslevel=9)
PY
  sum "$OUT/$WEB.zip"
  say "OK -> $OUT/$WEB.zip ($(du -h "$OUT/$WEB.zip" | cut -f1))"
  # what is in it, file by file: two machines that built another archive see here which file is another
  ( cd "$W/$WEB" && for f in *; do { command -v sha256sum > /dev/null 2>&1 && sha256sum "$f" || shasum -a 256 "$f"; } | sed 's/^\([0-9a-f]*\) [ *]/    \1  /'; done )

  # the page for the other systems' archives, with what it was built from
  mkdir -p "$W/dazy-$STAMP-page"
  cp -R "$PAGE" "$W/dazy-$STAMP-page/page"
  cp "$W/BUILT" "$W/dazy-$STAMP-page/BUILT"
  cp -R "$W/licences" "$W/dazy-$STAMP-page/licences"
  if [ -n "$PAGE_ONLY" ]; then
    packed "$W" "dazy-$STAMP-page" "$OUT/dazy-$STAMP-page.tar.gz"
    say "OK -> $OUT/dazy-$STAMP-page.tar.gz ($(du -h "$OUT/dazy-$STAMP-page.tar.gz" | cut -f1))"
    book
    exit 0
  fi
fi
[ -z "$PAGE_ONLY" ] || fail "--page builds the page: RELEASE_PAGE names one that is built"

# ======================================================= 3. the application
NAME="dazy-$STAMP-$SYSTEM"
say "$NAME"
APP="$W/$NAME"
mkdir -p "$APP"
cp -R "$PAGE" "$APP/page"
# (macOS: the program is linked for the system named here, not for the
# one it happens to be built on; it asks nothing of a newer one)
[ "$os" != darwin ] || export MACOSX_DEPLOYMENT_TARGET="${MACOSX_DEPLOYMENT_TARGET:-13.0}"
app/build.sh --program "$APP" "$SCALY" > "$W/program.log" 2>&1 || { tail -12 "$W/program.log"; fail "the program"; }
[ -f "$APP/dazy-serve$EXE" ] || fail "no program was built"
cp "$W/licences"/LICENSE-*.txt "$APP/"
{
  sed -n 1p "$W/BUILT" | sed "s/\$/ for $SYSTEM/"
  sed 1d "$W/BUILT" | sed "s/^scaly .*/& (the page), $SCALY_VERSION (the program)/"
} > "$APP/VERSION"
if [ "$os" = windows ]; then ARCHIVE="$NAME.zip"; else ARCHIVE="$NAME.tar.gz"; fi
packed "$W" "$NAME" "$OUT/$ARCHIVE"
sum "$OUT/$ARCHIVE"

say "checking -- the archive unpacked, and the program started from it"
mkdir -p "$W/unpacked"
if [ "$os" = windows ]; then "$(cygpath -u "${SYSTEMROOT:-C:\\Windows}")/System32/tar.exe" -x -f "$(cygpath -w "$OUT/$ARCHIVE")" -C "$(cygpath -w "$W/unpacked")"
else tar -xzf "$OUT/$ARCHIVE" -C "$W/unpacked"; fi
for f in "dazy-serve$EXE" VERSION LICENSE-dazy.txt LICENSE-dazzle.txt LICENSE-pdf.txt LICENSE-scaly.txt page/index.html page/core.wasm page/engine.wasm page/dssslls.wasm page/handles/docbook.json page/outfit/docbook/dazy.outfit page/help.mjs page/help/help.json page/help/index.html page/help/dazy-index.js; do
  [ -f "$W/unpacked/$NAME/$f" ] || fail "the archive has no $f"
done
# (and the handbooks in every other language the tree has the books in)
for language in $LANGUAGES; do
  [ "$language" = en ] || [ -f "$W/unpacked/$NAME/page/help/$language/index.html" ] || fail "the archive has no page/help/$language/index.html"
done
if [ "$os" = windows ]; then [ -f "$W/unpacked/$NAME/dazy.cmd" ] || fail "the archive has no dazy.cmd"
else [ -x "$W/unpacked/$NAME/dazy" ] || fail "the archive has no dazy that starts"; fi
if ! skipped app; then
  DAZY_APP="$W/unpacked/$NAME" tests/app.sh > "$W/suite-app.log" 2>&1 \
    && sed 's/^\(.\{118\}\).*/\1 .../; s/^/  /' "$W/suite-app.log" \
    || { cut -c1-400 "$W/suite-app.log" | tail -20; fail "tests/app.sh against the unpacked archive"; }
fi
say "OK -> $OUT/$ARCHIVE ($(du -h "$OUT/$ARCHIVE" | cut -f1))"

book
