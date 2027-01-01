#!/usr/bin/env bash
# tests/web.sh -- the document of an editor as a page holds it, and the page
# the engine sets from it.
#
#   tests/web.sh [scaly-binary]   (default: SCALY, else the `scaly` on the PATH)
#
# Builds web/core.scaly as a library (web/build.sh) and runs
# tests/web/probe.mjs under node: a document is opened in the library, set
# by dazzle's engine (also a library, in an instance of its own), and what
# the engine says of the page -- which characters of which element every
# run of text is -- is held against the document in the library; then the
# document is changed where the page was "clicked", set again, and taken
# back. Then tests/web/reading.mjs: the view (web/view.mjs) over elements
# that are no browser's, its text area held against the caret's paragraph
# after every key, and what is typed into it against the document. And
# tests/web/blocks.mjs: what the pages say block by block (web/blocks.mjs)
# against the document, and the elements the view writes of it. And
# tests/web/book.mjs: a book (tests/data/book.xml) whose pages show text of
# the document more than once and set text in a mode that is shown nowhere
# else -- every character at its one place. And tests/web/files.mjs: a
# document is written as the files it was read from, changed where it
# changed, a text cut in pieces and put together again with its references
# and comments (the library alone, no engine). And tests/web/docbook.mjs: the
# commands of a hand over a document of DocBook's shape, with DocBook's
# handles (app/handles/docbook.json) -- after each the document valid,
# written, read by a second core as the same, its file set as the pages
# shown.
#
# And once more against DocBook as it is declared (docbook/dazy.dtd, some
# four hundred elements where the fixture's document type has three dozen):
# the same commands, and what only that one has -- titles that must be
# there, attributes that must be given.
#
# With an engine that keeps what it made (dazzle's Session): docbook.mjs
# once more, and tests/web/keys.mjs -- the same keys drawn by chance given
# to an editor with such an engine and to one whose engine sets the whole
# document every time, their pages held against each other; once more
# with a stylesheet that says on every page how many pages there are,
# for which the engine keeps nothing a key could be set from and answers
# so: every key is the document set, none an error. And
# tests/web/far.mjs: a key in the middle of a long book -- how many pages
# the engine says for it, which is a few. tests/web/work.mjs: what such a
# key makes the PAGE do, by count -- the pages worked out, the files
# written to say which are another than they lie there (one of fifty), the
# canvases drawn, the pages read for a screen reader --, in a book held as
# the application holds one. tests/web/changes.mjs: a hand
# that does not rest -- the Enter key and the key that takes back in turn,
# some hundred times, beside DocBook's document type, the whole document
# never asked for between them: each is set, and the engine's memory holds
# (an engine before 2026-12-24 set nothing after some sixty).
# tests/web/names.mjs: what a
# bar out of the document type is made of -- the elements a document uses
# in text, one laid over text by its name and taken from it.
# tests/web/links.mjs: the links a stylesheet makes are followed -- the
# line of a chapter in the contents, a reference.
# tests/web/targets.mjs: what a reference may refer to, by its title --
# read out of the text of a document, found by what is typed.
# tests/web/notes.mjs: footnotes that stand at the foot of their pages are
# edited there -- a click in one, what is typed, a walk through the
# document step by step, what is selected over one, one that comes in and
# goes, one that goes to the next page with its line (the book with
# footnotes of tests/web/noted.mjs, which the keys of tests/web/keys.mjs
# are typed into once more); with an engine built from a dazzle before
# 2026-12-24, which sets a footnote where it is called, both SKIP by name
# what is of footnotes at the foot of a page.
# tests/web/shown.mjs: what is a whole only while the pages show nothing of
# it -- an index term a stylesheet leaves out where it stands, and shows
# there with a switch.
# tests/web/filing.mjs: the index of a DocBook text as it will be filed,
# said without a page (web/filing.mjs) -- against the index the dazy
# stylesheets set on the pages of a book with every case of filing, by
# letters and with the signs first; what is wrong with an index, and
# tools/index.py saying the same of the files (that part SKIPPED by name
# without a python3); what answers to something typed.
# tests/web/terms.mjs: index terms made, changed and taken away
# (web/terms.mjs) -- at a word, as a range over what is selected and over
# a section, another wording in every term of a line, two entries made
# one, an entry under another, where a word stands and is not indexed --,
# each one step of the history, with the fixture's document type and
# DocBook's own, an engine that sets anew and one that keeps; and the
# switch that shows the terms where they stand, a definition beside the
# stylesheet. tests/web/index.mjs: the panel of the index and the card of
# a term (web/index.mjs) over elements that are no browser's.
# tests/web/walked.mjs: the switches of the application's editor, each
# against a host's: what is copied as the page sets it, code and what is
# set low through the clipboard, the Enter key on from a heading behind
# which no paragraph may stand, the command a refusal was of.
# tests/web/exact.mjs: every place is its own -- a step rests at the tags
# in a line, the caret shows where it is, what is typed stands there.
# tests/web/hosted.mjs: the view as a page has it that says nothing of what
# a page for a book asks for -- every page drawn and said, one call of
# `on_change` a command, a changed scale drawn, the key with Alt the key
# without it --, each against a view that sets the option.
# tests/web/hints.mjs: the processing instructions `ed` of a document type
# -- tips and what a hand calls its elements -- read with it, held against
# it, and made the editor's handles; DocBook's (app/handles/docbook.ed)
# laid under a DocBook document, and held strictly against DocBook's own
# document type (docbook/dazy.dtd); the icons of the roles.
# tests/web/code.mjs: the text surface a stylesheet is edited on -- what it
# tells of a change, what it takes back, lines folded away, what it draws.
# tests/web/sheets.mjs: the stylesheet of a document edited beside it --
# what the language server for DSSSL says of its texts (colours, problems,
# what can stand at a place, definitions, the rules for an element, another
# name), the document set again with the stylesheet as it is typed, one the
# engine refuses, the fixes the server offers put in, what can be folded,
# a text found and replaced in all files, a stylesheet of one's own over
# another, saving; SKIPPED by name where the engine's directory has no
# language server (dssslls.wasm, dssslls.mjs).
# tests/web/rules.mjs: which rule of the stylesheet set a part of a page --
# from an element to the rule that set it, with its mode and the rules it
# was come to from, and from a rule to what it set; with the stylesheet
# typed into, set again, and the document changed, an editor that keeps its
# pages held against one that sets everything. With an engine built from a
# dazzle whose --origins does not name the rules yet, what is of the rule
# that set is SKIPPED by name; without a language server all of it.
# docbook/tests/editor.mjs: the editor over the dazy stylesheets for DocBook
# (docbook/dsssl) with DocBook's own document type -- every element of the
# catalogue that takes text comes in, is typed into, emptied and taken away
# on the page --, with an engine that sets anew and with one that keeps.
# tests/web/plain.mjs: a stylesheet made from the document type
# (web/plain.mjs) -- for the letter with hints and without, for the memo of
# the book's examples, for a report that uses every role of a paragraph and
# of a line, for a manual that is a document as a whole (a title page,
# numbered sections, the contents, footnotes, terms, a table with a head)
# and for DocBook with its hints: the engine sets the documents without a message, the
# language server finds no problem in it, every element that takes text
# has a place, and an editor types, splits and joins on those pages; with
# python3, a document for every element of DocBook
# (docbook/tests/every-element.py) is set too, else that part is SKIPPED by
# name.
#
# The engine: DAZZLE_WEB names a directory with engine.wasm, engine.mjs,
# library.mjs and wasi.mjs (what dazzle's web/build.sh dazzle <dir> writes),
# and for the stylesheet's test dssslls.wasm and dssslls.mjs (its
# web/build.sh dssslls <dir>); without it the engine, and the language
# server where that dazzle has one, are built from the dazzle the package
# opensp under packages/ belongs to.
#
# Needs node and a wasi-sdk; SKIPPED by name without one of them.
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE/.." || exit 2
SCALY="${1:-${SCALY:-$(command -v scaly 2>/dev/null)}}"
if [ -z "$SCALY" ]; then
  echo "no scaly on the PATH: install Scaly (https://scaly.io) or set SCALY" >&2
  exit 2
fi
NODE="${NODE:-$(command -v node 2>/dev/null)}"
if [ -z "$NODE" ] || ! "$NODE" -e 0 2>/dev/null; then
  echo "dazy-web: SKIP (no node that starts)"; exit 0
fi

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

web/build.sh "$WORK/core" "$SCALY" > "$WORK/core.log" 2>&1
rc=$?
if [ "$rc" -eq 3 ]; then echo "dazy-web: SKIP (no wasi-sdk: set WASI_SDK)"; exit 0; fi
if [ "$rc" -ne 0 ]; then echo "dazy-web: FAIL (build of the library)"; tail -8 "$WORK/core.log"; exit 1; fi

engine="${DAZZLE_WEB:-}"
if [ -z "$engine" ]; then
  dazzle="$(cd -P packages/opensp 2>/dev/null && cd ../.. && pwd)"
  if [ -z "$dazzle" ] || [ ! -x "$dazzle/web/build.sh" ]; then
    echo "dazy-web: FAIL -- no dazzle to build the engine from (packages/opensp is not in a dazzle checkout; or set DAZZLE_WEB)"; exit 1
  fi
  engine="$WORK/engine"
  scalyc="$(dirname "$SCALY")/$(basename "$SCALY" | sed 's/^scaly/scalyc/')"
  if ! (cd "$dazzle" && web/build.sh dazzle "$engine" "$scalyc") > "$WORK/engine.log" 2>&1; then
    echo "dazy-web: FAIL (build of the engine)"; tail -8 "$WORK/engine.log"; exit 1
  fi
  if grep -q dssslls "$dazzle/web/build.sh" 2>/dev/null; then
    if ! (cd "$dazzle" && web/build.sh dssslls "$engine" "$scalyc") > "$WORK/server.log" 2>&1; then
      echo "dazy-web: FAIL (build of the language server)"; tail -8 "$WORK/server.log"; exit 1
    fi
  fi
fi
for f in engine.wasm engine.mjs library.mjs wasi.mjs; do
  if [ ! -f "$engine/$f" ]; then echo "dazy-web: FAIL -- no $f in $engine"; exit 1; fi
done

"$NODE" --no-warnings tests/web/probe.mjs "$WORK/core" "$engine" tests/data
probe=$?
# what whoever reads the screen to its user is given: the view over a text
# area that is no more than its text and its selection, without a browser
"$NODE" --no-warnings tests/web/reading.mjs "$WORK/core" "$engine" tests/data
reading=$?
# what the pages say to whoever cannot see them, block by block
"$NODE" --no-warnings tests/web/blocks.mjs "$WORK/core" "$engine" tests/data
blocks=$?
# text shown more than once, and its one place
"$NODE" --no-warnings tests/web/book.mjs "$WORK/core" "$engine" tests/data
book=$?
# a document written as the files it was read from
"$NODE" --no-warnings tests/web/files.mjs "$WORK/core" tests/data
files=$?
# the commands of a hand over a document of DocBook's shape
"$NODE" --no-warnings tests/web/docbook.mjs "$WORK/core" "$engine" tests/data app/handles/docbook.json
docbook=$?
# ... against DocBook as it is declared
"$NODE" --no-warnings tests/web/docbook.mjs "$WORK/core" "$engine" tests/data app/handles/docbook.json docbook/dazy.dtd
declared=$?
# ... and again with an engine that keeps what it made, against both
"$NODE" --no-warnings tests/web/docbook.mjs "$WORK/core" "$engine" tests/data app/handles/docbook.json kept
kept=$?
"$NODE" --no-warnings tests/web/docbook.mjs "$WORK/core" "$engine" tests/data app/handles/docbook.json kept docbook/dazy.dtd
[ $? -eq 0 ] || kept=1
"$NODE" --no-warnings tests/web/keys.mjs "$WORK/core" "$engine" tests/data app/handles/docbook.json
keys=$?
# a key far into a long book
"$NODE" --no-warnings tests/web/far.mjs "$WORK/core" "$engine" tests/data app/handles/docbook.json
far=$?
# ... and what the page does for it, by count
"$NODE" --no-warnings tests/web/work.mjs "$WORK/core" "$engine" tests/data app/handles/docbook.json
work=$?
# changes that are more than text, one behind the other and none waited for
"$NODE" --no-warnings tests/web/changes.mjs "$WORK/core" "$engine" tests/data app/handles/docbook.json docbook/dazy.dtd
changes=$?
# the elements of the document type by their names
"$NODE" --no-warnings tests/web/names.mjs "$WORK/core" "$engine" tests/data app/handles/docbook.json
names=$?
# the links of the pages followed
"$NODE" --no-warnings tests/web/links.mjs "$WORK/core" "$engine" tests/data
links=$?
# what a reference may refer to, found by its title
"$NODE" --no-warnings tests/web/targets.mjs tests/data
targets=$?
# footnotes at the foot of their pages
"$NODE" --no-warnings tests/web/notes.mjs "$WORK/core" "$engine" tests/data
notes=$?
# a whole, unless the pages show it
"$NODE" --no-warnings tests/web/shown.mjs "$WORK/core" "$engine" tests/data app/handles/docbook.json
shown=$?
# the application's switches, each against a host's editor
"$NODE" --no-warnings tests/web/walked.mjs "$WORK/core" "$engine" tests/data app/handles/docbook.json
walked=$?
# the index as it will be filed, against the stylesheets and against tools/index.py
"$NODE" --no-warnings tests/web/filing.mjs "$WORK/core" "$engine" docbook tools/index.py "$(command -v python3 2>/dev/null)"
filing=$?
# index terms made and changed, and the panel that shows the index
terms=0
for more in "" "kept" "docbook/dazy.dtd" "kept docbook/dazy.dtd"; do
  # shellcheck disable=SC2086
  "$NODE" --no-warnings tests/web/terms.mjs "$WORK/core" "$engine" tests/data app/handles/docbook.json $more || terms=1
done
"$NODE" --no-warnings tests/web/index.mjs "$WORK/core" "$engine" tests/data app/handles/docbook.json
[ $? -eq 0 ] || terms=1
# a view that says nothing of what a page for a book asks for
"$NODE" --no-warnings tests/web/hosted.mjs "$WORK/core" "$engine" tests/data
hosted=$?
# every place its own
"$NODE" --no-warnings tests/web/exact.mjs "$WORK/core" "$engine" tests/data app/handles/docbook.json
exact=$?
# what a document type says to whoever edits its documents
"$NODE" --no-warnings tests/web/hints.mjs "$WORK/core" "$engine" tests/data app/handles/docbook.ed app/handles/docbook.json docbook/dazy.dtd
hints=$?
# the text surface of a stylesheet
"$NODE" --no-warnings tests/web/code.mjs "$WORK/core"
code=$?
# the stylesheet beside its document
"$NODE" --no-warnings tests/web/sheets.mjs "$WORK/core" "$engine" tests/data
sheets=$?
# which rule set what
"$NODE" --no-warnings tests/web/rules.mjs "$WORK/core" "$engine" tests/data
rules=$?
# the editor over the stylesheets for DocBook
"$NODE" --no-warnings docbook/tests/editor.mjs "$WORK/core" "$engine" tests/data app/handles/docbook.json docbook/dazy.dtd docbook/dsssl
docsheets=$?
"$NODE" --no-warnings docbook/tests/editor.mjs "$WORK/core" "$engine" tests/data app/handles/docbook.json docbook/dazy.dtd docbook/dsssl kept
[ $? -eq 0 ] || docsheets=1
# a stylesheet made from the document type
every=""
if command -v python3 > /dev/null 2>&1 && mkdir "$WORK/every" && cp docbook/dazy.dtd "$WORK/every/dazy.dtd" \
  && python3 -I docbook/tests/every-element.py docbook/dazy.dtd "$WORK/every" > "$WORK/every.log" 2>&1; then
  every="$WORK/every"
fi
# (the memo of the book's examples, found by the names of its directories:
# the number before one is the book's to change)
memo="$(ls -d book/examples/*-setup/memo 2> /dev/null | head -1)"
memo_hints="$(ls book/examples/*-hints/memo/memo.ed 2> /dev/null | head -1)"
if [ -z "$memo" ] || [ -z "$memo_hints" ]; then
  echo "dazy-plain: FAIL -- the memo of the book's examples is not where it is looked for (book/examples/*-setup/memo and book/examples/*-hints/memo/memo.ed)"
  plain=1
else
  "$NODE" --no-warnings tests/web/plain.mjs "$WORK/core" "$engine" tests/data "$memo" "$memo_hints" app/handles/docbook.ed app/handles/docbook.json docbook/dazy.dtd $every
  plain=$?
fi
[ "$plain" -eq 0 ] && [ "$hosted" -eq 0 ] && [ "$filing" -eq 0 ] && [ "$terms" -eq 0 ] && [ "$docsheets" -eq 0 ] && [ "$shown" -eq 0 ] && [ "$walked" -eq 0 ] && [ "$notes" -eq 0 ] && [ "$code" -eq 0 ] && [ "$sheets" -eq 0 ] && [ "$rules" -eq 0 ] && [ "$changes" -eq 0 ] && [ "$hints" -eq 0 ] && [ "$exact" -eq 0 ] && [ "$links" -eq 0 ] && [ "$targets" -eq 0 ] && [ "$names" -eq 0 ] && [ "$probe" -eq 0 ] && [ "$reading" -eq 0 ] && [ "$blocks" -eq 0 ] && [ "$book" -eq 0 ] && [ "$files" -eq 0 ] && [ "$docbook" -eq 0 ] && [ "$declared" -eq 0 ] && [ "$kept" -eq 0 ] && [ "$keys" -eq 0 ] && [ "$far" -eq 0 ] && [ "$work" -eq 0 ]
