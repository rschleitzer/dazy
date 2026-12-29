#!/usr/bin/env bash
# book/examples/run.sh -- run every example of The dazy Book again and hold
# what the editor gives against what the book shows. (The book is a set of
# three -- Installation, the User's Guide, the Developer's Guide --, and
# the examples of all three lie here, a directory for a chapter.)
#
#   book/examples/run.sh [--record] [directory ...]
#
#   SCALY        the tool the core is built with (default: the `scaly` on
#                the PATH), as tests/web.sh takes it
#   DAZZLE_WEB   a directory with engine.wasm and engine.mjs (what dazzle's
#                web/build.sh dazzle <dir> writes), and for the stylesheet
#                edited beside its pages dssslls.wasm and dssslls.mjs (its
#                web/build.sh dssslls <dir>); without it the engine and
#                the language server are built from the dazzle the package
#                opensp under packages/ belongs to
#   DAZY_PIECES  a directory with the pieces already built, as
#                web/app/build.sh writes it: then nothing is built
#   OUTFIT       the script that writes the outfit for DocBook (default:
#                docbook/outfit.py of this tree), with the outfit beside it
#   NODE         the node to run with (default: the one on the PATH)
#   CHROME       the browser the pages are opened in (default: a Chrome
#                or Chromium where one usually is)
#   INSTALL_SH   the installation script (default: install.sh of this
#                tree); a command that needs it finds it in DAZY_INSTALL
#   DAZY_APP     a directory with the application already built, as
#                app/build.sh writes it (out-dir/dazy); without it the
#                application is built here when the first command needs
#                it, with the engine of the pieces
#
# A directory holds the examples of one chapter. The number before its name
# puts the directories in the order of the chapters; it was the chapter's
# number when the directory was made, and the names stay as they are where
# chapters come in before (the editor's tests find two of the directories
# by what their names end in, -setup and -hints):
#
#   <file>           a file the chapter shows, or a check of what it says
#   <dir>/<file>     a file of one of the examples' documents: memo/ (the
#                    memo of the part about document types), notice/,
#                    note/, db/ -- the directories of ALL chapters are laid
#                    together, so a later chapter has the memo of an
#                    earlier one
#   name.cmd         one command line; it is run by the shell in a scratch
#                    directory that holds the built pieces (core.mjs,
#                    engine.mjs, editor.mjs, view.mjs ...), lib/*.mjs, the
#                    documents' directories each with xml.dcl (and
#                    hinted/, the memo with the document type that takes
#                    its hints in), tests/data as data/, DocBook's handles
#                    as docbook.json, docbook/ (a copy of the outfit for
#                    DocBook, written by docbook/outfit.py: dazy.dtd,
#                    xml.dcl, the dazy stylesheets in dsssl/, the hints,
#                    its stamp), and the files of the chapter -- with
#                    node on the PATH, the script in DAZY_OUTFIT, the
#                    directory tools/ of this tree in DAZY_TOOLS and the
#                    directory of the books (book/, with their document
#                    and the scripts in tools/) in DAZY_BOOK.
#                    A line `# needs: docbook`, `# needs: outfit`,
#                    `# needs: server`, `# needs: chrome`, `# needs:
#                    application`, `# needs: install`, `# needs: curl`,
#                    `# needs: python` or `# needs: copies`
#                    in it (several in one line): the
#                    command is SKIPPED by name where that is not there --
#                    the document type of DocBook 5.0 and the DocBook
#                    DSSSL Stylesheets 1.79 beside the book
#                    (book/docbook.dtd, book/dsssl-stylesheets: they are
#                    not in the repository), an outfit whose stamp holds
#                    (while its files are worked on the copy is laid by
#                    hand, without a stamp) and python3, the language
#                    server for DSSSL beside the engine, a browser, or
#                    the application itself (the program and its page,
#                    in DAZY_APP for the command), or the installation
#                    script with a shell and tar to try it with, or
#                    curl (which fetches from an address that is a file),
#                    or python3 (for a script of tools/), or an engine
#                    that can lay a file beside the pages of HTML it
#                    writes (the flow object file-copy of dazzle)
#   expected/        what the commands of the directory gave:
#     name.out       what name.cmd wrote to the standard output
#     name.err       what it wrote to the standard error (no file: nothing)
#
# A PDF a command writes is not compared -- it must be there and begin as a
# PDF does. The commands that need a browser are run last, as a part of
# their own.
#
# --record writes expected/ anew from what the editor gives now: for looking
# at with a diff after the editor changed, not for making a failure go away.
#
# Needs node and, to build, a wasi-sdk; SKIPPED by name without one of them.

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
BOOK="$(cd "$HERE/.." && pwd)"
RECORD=
if [ "${1:-}" = "--record" ]; then RECORD=1; shift; fi

NODE="${NODE:-$(command -v node 2>/dev/null)}"
if [ -z "$NODE" ] || ! "$NODE" -e 0 2>/dev/null; then
  echo "examples: SKIP (no node that starts)"; exit 0
fi

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

# ---- the pieces ----
pieces="${DAZY_PIECES:-}"
if [ -z "$pieces" ]; then
  SCALY="${SCALY:-$(command -v scaly 2>/dev/null)}"
  if [ -z "$SCALY" ]; then
    echo "examples: no scaly on the PATH: install Scaly (https://scaly.io), or set SCALY or DAZY_PIECES" >&2; exit 2
  fi
  pieces="$WORK/pieces"
  ( cd "$ROOT" && web/app/build.sh "$pieces" "$SCALY" ) > "$WORK/build.log" 2>&1
  rc=$?
  if [ "$rc" -eq 3 ]; then echo "examples: SKIP (no wasi-sdk: set WASI_SDK)"; exit 0; fi
  if [ "$rc" -ne 0 ]; then echo "examples: FAIL (build of the pieces)"; tail -8 "$WORK/build.log"; exit 1; fi
  # (with the engine built here, the language server is built beside it, as
  # tests/web.sh does, where that dazzle builds one)
  if [ -z "${DAZZLE_WEB:-}" ]; then
    dazzle="$(cd -P "$ROOT/packages/opensp" 2>/dev/null && cd ../.. && pwd)"
    if [ -n "$dazzle" ] && grep -q dssslls "$dazzle/web/build.sh" 2>/dev/null; then
      scalyc="$(dirname "$SCALY")/$(basename "$SCALY" | sed 's/^scaly/scalyc/')"
      ( cd "$dazzle" && web/build.sh dssslls "$pieces" "$scalyc" ) >> "$WORK/build.log" 2>&1
    fi
  fi
fi
for f in core.wasm core.mjs wasi.mjs library.mjs editor.mjs geometry.mjs hints.mjs engine.wasm engine.mjs pages.mjs view.mjs bar.mjs path.mjs; do
  if [ ! -f "$pieces/$f" ]; then echo "examples: FAIL -- no $f in $pieces"; exit 1; fi
done

# ---- what every command finds: the pieces, the helpers, the documents ----
BASE="$WORK/base"
mkdir "$BASE" "$WORK/bin"
for f in "$pieces"/*.mjs "$pieces"/*.wasm; do cp "$f" "$BASE/"; done
rm -f "$BASE/app.mjs"
cp "$HERE"/lib/*.mjs "$BASE/"
cp -R "$ROOT/tests/data" "$BASE/data"
cp "$ROOT/app/handles/docbook.json" "$BASE/docbook.json"
for d in "$HERE"/[0-9][0-9]-*/*/; do
  sub="$(basename "$d")"
  [ "$sub" = expected ] && continue
  mkdir -p "$BASE/$sub"
  cp -R "$d". "$BASE/$sub/"
  cp "$ROOT/tests/data/xml.dcl" "$BASE/$sub/xml.dcl"
done
# (the second page of the pieces reads the memo with its hints from a
# directory of its own, where the document type that takes the hints in is
# the memo's by name)
if [ -f "$BASE/memo/memo-hinted.dtd" ]; then
  mkdir "$BASE/hinted"
  cp "$BASE/memo/memo.xml" "$BASE/memo/memo.dsl" "$BASE/memo/memo.ed" "$BASE/memo/xml.dcl" "$BASE/hinted/"
  cp "$BASE/memo/memo-hinted.dtd" "$BASE/hinted/memo.dtd"
fi
# (DocBook as a book has it: a copy of the outfit for DocBook in docbook/,
# written by the script that writes it into the directory of a book. Where
# the outfit is being worked on and its stamp does not hold, the script
# writes nothing: then its files are laid by hand, without a stamp, and
# what needs a stamped copy is skipped by name.)
OUTFIT="${OUTFIT:-$ROOT/docbook/outfit.py}"
outfit_dir="$(dirname "$OUTFIT")"
outfit=
if [ ! -f "$outfit_dir/dsssl/dazy.dsl" ]; then echo "examples: FAIL -- no dsssl/dazy.dsl beside $OUTFIT"; exit 1; fi
if command -v python3 > /dev/null 2>&1 && python3 -I "$OUTFIT" "$BASE/docbook" > "$WORK/outfit.log" 2>&1; then
  outfit=1
else
  rm -rf "$BASE/docbook"; mkdir -p "$BASE/docbook/dsssl"
  cp "$outfit_dir/dazy.dtd" "$outfit_dir/xml.dcl" "$outfit_dir/catalog" "$BASE/docbook/"
  # (all of dsssl/: the stylesheets, their README, and the style sheet
  # and the script the HTML side writes beside its pages)
  for f in "$outfit_dir"/dsssl/*; do [ -f "$f" ] && cp "$f" "$BASE/docbook/dsssl/"; done
  if [ -f "$outfit_dir/docbook.ed" ]; then cp "$outfit_dir/docbook.ed" "$BASE/docbook/"; else cp "$ROOT/app/handles/docbook.ed" "$BASE/docbook/"; fi
fi
export DAZY_OUTFIT="$OUTFIT"
# (and the book's own copy, docbook/ in its directory, which is not in the
# repository: written where it is not there, a newer outfit taken in the
# place of an unchanged copy; laid by hand where the script writes nothing
# and no copy is there)
if command -v python3 > /dev/null 2>&1 && python3 -I "$OUTFIT" "$BOOK/docbook" >> "$WORK/outfit.log" 2>&1; then :
elif [ ! -f "$BOOK/docbook/dsssl/dazy.dsl" ]; then
  rm -rf "$BOOK/docbook"; cp -R "$BASE/docbook" "$BOOK/docbook"
fi
# (the language server for DSSSL, with which a stylesheet is edited beside
# its pages: beside the pieces, or beside the engine)
server=
for d in "$pieces" "${DAZZLE_WEB:-}"; do
  if [ -n "$d" ] && [ -f "$d/dssslls.wasm" ] && [ -f "$d/dssslls.mjs" ]; then
    cp "$d/dssslls.wasm" "$d/dssslls.mjs" "$BASE/"; server=1; break
  fi
done
ln -s "$NODE" "$WORK/bin/node"
export PATH="$WORK/bin:$PATH"
export DAZY_BOOK="$BOOK"
export DAZY_TOOLS="$ROOT/tools"

# ---- what a command may need ----
docbook=1
[ -f "$BOOK/docbook.dtd" ] && [ -f "$BOOK/dsssl-stylesheets/print/docbook.dsl" ] && [ -f "$BOOK/iso8879/catalog" ] || docbook=
chrome="${CHROME:-}"
if [ -z "$chrome" ]; then
  for cand in "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" "/Applications/Chromium.app/Contents/MacOS/Chromium" \
      "$(command -v google-chrome 2>/dev/null)" "$(command -v chromium 2>/dev/null)" "$(command -v chromium-browser 2>/dev/null)"; do
    if [ -n "$cand" ] && [ -x "$cand" ]; then chrome="$cand"; break; fi
  done
fi
[ -n "$chrome" ] && [ ! -x "$chrome" ] && chrome=
# (the pages are driven over a WebSocket, which node has of itself since 22)
if [ -n "$chrome" ] && ! "$NODE" -e 'process.exit(typeof WebSocket === "function" ? 0 : 1)' 2>/dev/null; then chrome=; fi
export CHROME="$chrome"

# (the installation script, tried by an example without the network)
install="${INSTALL_SH:-$ROOT/install.sh}"
if [ -f "$install" ] && command -v tar > /dev/null 2>&1; then export DAZY_INSTALL="$install"; else install=; fi
# (the application itself, for an example that goes through it as its user
# does: DAZY_APP, or built here once, when the first command needs it)
app="${DAZY_APP:-}"
app_asked=
the_application() {
  [ -z "$app_asked" ] || return 0
  app_asked=1
  if [ -n "$app" ]; then
    [ -x "$app/dazy" ] || app=
  else
    local scaly="${SCALY:-$(command -v scaly 2>/dev/null)}"
    if [ -n "$scaly" ] && ( cd "$ROOT" && DAZZLE_WEB="${DAZZLE_WEB:-$pieces}" app/build.sh "$WORK/app" "$scaly" ) > "$WORK/app.log" 2>&1 && [ -x "$WORK/app/dazy" ]; then
      app="$WORK/app"
    fi
  fi
  export DAZY_APP="$app"
}

# (can the engine lay a file beside the pages it writes? lib/copies.mjs
# asks it, as the stylesheets do; asked once, when a command needs it)
copies=
copies_asked=
the_copies() {
  [ -z "$copies_asked" ] || return 0
  copies_asked=1
  mkdir -p "$WORK/copies" && cp "$pieces"/*.mjs "$pieces"/engine.wasm "$HERE/lib/copies.mjs" "$WORK/copies/" 2>/dev/null
  if [ "$(cd "$WORK/copies" && "$NODE" copies.mjs 2>/dev/null)" = yes ]; then copies=1; fi
}

if [ $# -gt 0 ]; then
  DIRS=("$@")
else
  DIRS=()
  for d in "$HERE"/[0-9][0-9]-*/; do DIRS+=("$(basename "$d")"); done
fi

failed=0; ran=0; skipped=()
# one pass over the directories: the commands that need no browser
# (`plain`), or those that do (`browser`)
pass() {
  local kind="$1" name src run cmd base need ok f any
  for name in "${DIRS[@]}"; do
    name="${name%/}"
    src="$HERE/$name"
    [ -d "$src" ] || { echo "examples: no directory $name" >&2; exit 2; }
    run="$WORK/$kind-$name"
    : > "$WORK/bases"
    any=
    for cmd in "$src"/*.cmd; do
      [ -f "$cmd" ] || continue
      base="$(basename "$cmd" .cmd)"
      need="$(sed -n 's/^# needs: *//p' "$cmd" | tr '\n' ' ')"
      case " $need " in *" chrome "*) [ "$kind" = browser ] || continue ;; *) [ "$kind" = plain ] || continue ;; esac
      case " $need " in *" docbook "*) if [ -z "$docbook" ]; then skipped+=("$name/$base (no DocBook beside the book)"); continue; fi ;; esac
      case " $need " in *" outfit "*) if [ -z "$outfit" ]; then skipped+=("$name/$base (the outfit's stamp does not hold, or no python3: python3 docbook/outfit.py --check)"); continue; fi ;; esac
      case " $need " in *" server "*) if [ -z "$server" ]; then skipped+=("$name/$base (no language server for DSSSL beside the engine)"); continue; fi ;; esac
      case " $need " in *" chrome "*) if [ -z "$chrome" ]; then skipped+=("$name/$base (no browser, or a node without WebSocket: set CHROME)"); continue; fi ;; esac
      case " $need " in *" install "*) if [ -z "$install" ]; then skipped+=("$name/$base (no installation script, or no tar)"); continue; fi ;; esac
      case " $need " in *" curl "*) if ! command -v curl > /dev/null 2>&1; then skipped+=("$name/$base (no curl)"); continue; fi ;; esac
      case " $need " in *" python "*) if ! command -v python3 > /dev/null 2>&1; then skipped+=("$name/$base (no python3)"); continue; fi ;; esac
      case " $need " in *" copies "*) the_copies; if [ -z "$copies" ]; then skipped+=("$name/$base (this engine cannot lay a file beside the pages it writes: a dazzle with the flow object file-copy)"); continue; fi ;; esac
      case " $need " in *" application "*) the_application; if [ -z "$app" ]; then skipped+=("$name/$base (no application: set DAZY_APP to a directory app/build.sh wrote, or SCALY to build one)"); continue; fi ;; esac
      if [ -z "$any" ]; then
        any=1
        cp -R "$BASE" "$run"
        for f in "$src"/*; do
          [ -f "$f" ] || continue
          # (index.html is the sample page's, which no example uses)
          if [ -e "$run/$(basename "$f")" ] && [ "$(basename "$f")" != index.html ]; then
            echo "examples: $name/$(basename "$f") has the name of a file every command finds (a piece, a helper)" >&2; exit 2
          fi
          cp "$f" "$run/"
        done
        ( cd "$run" && find . -type f | sed 's|^\./||' | sort ) > "$WORK/inputs"
      fi
      ( cd "$run" && sh "./$base.cmd" > "$base.out" 2> "$base.err" )
      [ -s "$run/$base.err" ] || rm -f "$run/$base.err"
      echo "$base" >> "$WORK/bases"
      ran=$((ran + 1))
    done
    [ -n "$any" ] || continue
    # what the commands left behind: every file that was not there before
    ( cd "$run" && find . -type f | sed 's|^\./||' | sort ) | comm -23 - "$WORK/inputs" > "$WORK/made"
    if [ -n "$RECORD" ]; then
      while IFS= read -r base; do rm -f "$src/expected/$base.out" "$src/expected/$base.err"; done < "$WORK/bases"
      while IFS= read -r f; do
        case "$f" in *.pdf) continue ;; esac
        mkdir -p "$src/expected/$(dirname "$f")"; cp "$run/$f" "$src/expected/$f"
      done < "$WORK/made"
      echo "$name: recorded ($(tr '\n' ' ' < "$WORK/bases" | sed 's/ $//'))"
      continue
    fi
    ok=1
    while IFS= read -r f; do
      case "$f" in
        *.pdf)
          if [ "$(head -c 5 "$run/$f")" != "%PDF-" ]; then echo "$name: $f is not a PDF"; ok=0; fi ;;
        *)
          if [ ! -f "$src/expected/$f" ]; then
            echo "$name: $f was written and is not expected:"; sed 's/^/    /' "$run/$f" | head -20; ok=0
          elif ! diff -u "$src/expected/$f" "$run/$f" > "$WORK/diff"; then
            echo "$name: $f differs:"; sed 's/^/    /' "$WORK/diff" | head -60; ok=0
          fi ;;
      esac
    done < "$WORK/made"
    while IFS= read -r base; do
      for f in "$base.out" "$base.err"; do
        if [ -f "$src/expected/$f" ] && [ ! -f "$run/$f" ]; then echo "$name: $f was expected and not written"; ok=0; fi
      done
    done < "$WORK/bases"
    if [ $ok = 1 ]; then echo "$name: ok ($(tr '\n' ' ' < "$WORK/bases" | sed 's/ $//'))"; else failed=$((failed + 1)); fi
    rm -rf "$run"
  done
}

pass plain
plain=$ran
echo "-- the pages in a browser --"
pass browser
for s in "${skipped[@]}"; do echo "examples: SKIPPED $s"; done
[ -n "$RECORD" ] && exit 0
if [ $failed = 0 ]; then
  echo "examples: $plain commands and $((ran - plain)) in a browser, all as the book shows them"
else
  echo "examples: FAIL ($failed directories)"; exit 1
fi
