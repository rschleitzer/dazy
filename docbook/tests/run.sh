#!/usr/bin/env bash
# docbook/tests/run.sh [schema] [parser]
#
# Holds dazy.dtd against the schema of DocBook and parses the documents of
# this directory with it.
#
#   schema   docbook.rng of DocBook 5.2.1 (or DOCBOOK_RNG). Without it the
#            comparison with the schema is SKIPPED, by name.
#   parser   the engine's parser: the program `onsgmls` or `dazzle` of
#            dazzle (or DAZY_PARSER). Without it its part is SKIPPED, by
#            name. It reads an SGML declaration for XML: XML_DCL, else
#            tests/data/xml.dcl of this repository.
#
# What is run:
#   1. against-schema.py: no element may take LESS than the schema.
#   2. Every document here is valid DocBook by the schema (libxml2's
#      RELAX NG) and parses against dazy.dtd without a message: with
#      xmllint always, with the engine's parser where one is named.
#   3. looser/: documents the schema refuses and the DTD takes -- what a DTD
#      cannot say. refused/: documents both refuse -- what a DTD can say.
#   4. One generated document for every element the DTD declares
#      (every-element.py), parsed the same way: xmllint reports a content
#      model that is not deterministic only for an element a document uses.
#      The engine's parser checks every model when it reads the DTD.
#
#   5. The stylesheets (../dsssl), where the engine is named -- `dazzle`
#      as the parser, or DAZY_ENGINE: names.dsl is what names.py makes of
#      the document type; every document of 2, 3 (looser/) and 4 is set to
#      a PDF with exit status 0 and without a message -- nothing the
#      document type takes is refused; sheets/core.py asks the pages of
#      sheets/core.xml what they must say; the two stylesheets over the
#      main one set it too; and sheets/places.py asks whether every
#      element that takes text has a place on the pages, empty and filled;
#      sheets/paragraphs.py whether a rule makes a paragraph for an
#      element that holds paragraphs, or sets one inside the line of what
#      holds it;
#      sheets/stoppers.xml -- valid, and full of what a stylesheet may
#      stumble over -- is set by all three; sheets/switches.py sets
#      sheets/switches.xml with each switch for index terms, annotations
#      and remarks on and off; sheets/more.py sets sheets/more.xml -- title
#      pages, numbered listings, callouts, a reference page, an index made
#      of the index terms, footnotes -- as it is and with one parameter
#      after the other defined otherwise; every parameter of param.dsl has
#      its comment over it and its name in the README of the stylesheets;
#      a book laid as the README says -- the document, a stylesheet of its
#      own over the copy's, the copy -- is set wherever that stylesheet
#      lies; the outfit carries the text of its licence.
#      (The editor over these stylesheets is tests/editor.mjs, run with
#      the editor's other tests under node.)
#
#   6. The stylesheets for HTML (../dsssl/html.dsl), with an engine that
#      has the output option they are written for (`-t sgml-html`; with
#      another SKIPPED, by name): every document of 2, 3 (looser/), 4 and
#      of sheets/ is set to pages without a message, and
#      sheets/htmlpages.py reads every page -- well-formed HTML5 as the
#      stylesheets write it, every id once on its page, every link to a
#      file and an id that are there; it asks the pages of sheets/core.xml
#      and sheets/more.xml what they must say, with the parameters that
#      divide and name the pages defined otherwise, and holds the index
#      page to the order sheets/more.py holds the printed index to, and
#      holds the switch between languages on a book in two of them -- a
#      page leads to the same page of the other language, to none that is
#      not there, and is the same bytes without the parameter; with
#      node, sheets/search.mjs runs the script of the search against the
#      file written for it, and sheets/narrow.mjs opens the pages of a
#      document full of long names in a browser as wide as a phone (390
#      px): no page is wider than its window, no table wider than its page
#      (a Chrome started here without a window -- CHROME, else the one of
#      the system; without one SKIPPED, by name); every parameter of html-param.dsl has its
#      comment and its name in the README; the style sheet and the script
#      the stylesheets take in are what a string of a stylesheet can hold.
#
#   7. The outfit (outfit.sh): its stamp, ../dazy.outfit, says the files as
#      they lie here -- it fails where a file of the outfit changed and
#      the stamp did not (python3 docbook/outfit.py --stamp) --, and
#      ../outfit.py writes it into a directory, takes a newer one, leaves
#      a changed copy as it is; with the engine, a document is set with a
#      copy alone.
#
# Needs python3 and xmllint. Exit status 0 when nothing failed.

HERE="$(cd "$(dirname "$0")" && pwd)"
DTD="$HERE/../dazy.dtd"
RNG="${1:-${DOCBOOK_RNG:-}}"
PARSER="${2:-${DAZY_PARSER:-}}"
DCL="${XML_DCL:-$HERE/../../tests/data/xml.dcl}"

WORK="$(mktemp -d "${TMPDIR:-/tmp}/dazy-dtd.XXXXXX")" || exit 2
trap 'rm -rf "$WORK"' EXIT
failed=0
skipped=""

fail() { echo "FAIL  $1"; failed=$((failed + 1)); }

# What xmllint says of a document held against its DTD. Its exit status is
# not enough: a content model that is not deterministic is said and the
# status stays 0.
dtd_says() { (cd "$(dirname "$1")" && xmllint --noout --valid "$(basename "$1")" 2>&1); }

# What the engine's parser says of it.
if [ -n "$PARSER" ]; then
  if [ ! -x "$PARSER" ]; then echo "run.sh: no program at $PARSER" >&2; exit 2; fi
  if [ ! -f "$DCL" ]; then echo "run.sh: no SGML declaration at $DCL (XML_DCL)" >&2; exit 2; fi
  printf 'SGMLDECL "%s"\n' "$DCL" > "$WORK/catalog"
  printf '(root (make sequence))\n' > "$WORK/nothing.dsl"
fi
engine_says() {
  case "$(basename "$PARSER")" in
    *dazzle*) (cd "$(dirname "$1")" && SP_ENCODING=utf-8 "$PARSER" -t sgml -c "$WORK/catalog" -d "$WORK/nothing.dsl" "$(basename "$1")" 2>&1 >/dev/null) ;;
    *)        (cd "$(dirname "$1")" && SP_BCTF=utf-8 "$PARSER" -s -c "$WORK/catalog" "$(basename "$1")" 2>&1) ;;
  esac
}
schema_takes() { xmllint --noout --relaxng "$RNG" "$1" 2>&1 | grep -q " validates$"; }

# Is the document taken ($2 = yes) or refused ($2 = no) by the DTD, with
# each parser there is?
parsed() {
  local said
  said="$(dtd_says "$1")"
  if [ "$2" = yes ] && [ -n "$said" ]; then fail "$3: xmllint: $(echo "$said" | head -1)"; return 1; fi
  if [ "$2" = no ] && [ -z "$said" ]; then fail "$3: xmllint takes it"; return 1; fi
  if [ -n "$PARSER" ]; then
    said="$(engine_says "$1")"
    if [ "$2" = yes ] && [ -n "$said" ]; then fail "$3: the engine's parser: $(echo "$said" | head -1)"; return 1; fi
    if [ "$2" = no ] && [ -z "$said" ]; then fail "$3: the engine's parser takes it"; return 1; fi
  fi
  return 0
}

echo "== dazy.dtd against the schema"
if [ -n "$RNG" ]; then
  if [ ! -f "$RNG" ]; then echo "run.sh: no schema at $RNG" >&2; exit 2; fi
  if python3 -I "$HERE/../against-schema.py" "$DTD" "$RNG" > "$WORK/against.txt"; then
    sed -n '/^== Summary/,$p' "$WORK/against.txt" | sed 1,2d
  else
    sed -n '/^== Summary/,$p' "$WORK/against.txt" | sed 1,2d
    fail "against-schema.py: the DTD takes less than the schema, or a model is not deterministic"
  fi
else
  echo "SKIPPED  against-schema.py, and the documents against the schema: no schema named (DOCBOOK_RNG)"
  skipped="$skipped schema"
fi
[ -n "$PARSER" ] || { echo "SKIPPED  the engine's parser: none named (DAZY_PARSER)"; skipped="$skipped parser"; }

echo
echo "== Valid DocBook, and taken"
for document in "$HERE"/*.xml; do
  name="$(basename "$document")"
  if [ -n "$RNG" ] && ! schema_takes "$document"; then fail "$name: not valid by the schema"; continue; fi
  parsed "$document" yes "$name" && echo "ok    $name"
done

echo
echo "== Not valid DocBook, and taken: what a DTD cannot say"
for document in "$HERE"/looser/*.xml; do
  name="looser/$(basename "$document")"
  if [ -n "$RNG" ] && schema_takes "$document"; then fail "$name: valid by the schema"; continue; fi
  parsed "$document" yes "$name" && echo "ok    $name"
done

echo
echo "== Not valid DocBook, and refused: what a DTD can say"
for document in "$HERE"/refused/*.xml; do
  name="refused/$(basename "$document")"
  if [ -n "$RNG" ] && schema_takes "$document"; then fail "$name: valid by the schema"; continue; fi
  parsed "$document" no "$name" && echo "ok    $name"
done

echo
echo "== A document for every element"
mkdir "$WORK/every"
cp "$DTD" "$WORK/every/dazy.dtd"
if python3 -I "$HERE/every-element.py" "$DTD" "$WORK/every" > "$WORK/every.txt"; then
  count=0
  for document in "$WORK"/every/*.xml; do
    parsed "$document" yes "the document for $(basename "$document" .xml)" && count=$((count + 1))
  done
  echo "ok    $count documents, one for each element declared"
else
  fail "every-element.py"
fi

echo
echo "== The stylesheets"
ENGINE="${DAZY_ENGINE:-}"
if [ -z "$ENGINE" ]; then case "$(basename "${PARSER:-none}")" in *dazzle*) ENGINE="$PARSER" ;; esac; fi
SHEETS="$HERE/../dsssl"
OUTFIT_DCL="$HERE/../xml.dcl"
# What the engine says when it sets a document to a PDF with a stylesheet:
# nothing, where all is well.
set_says() {
  local said
  said="$(cd "$(dirname "$2")" && SP_ENCODING=utf-8 "$ENGINE" -t pdf -o "$WORK/set.pdf" -d "$1" "$OUTFIT_DCL" "$(basename "$2")" 2>&1)"
  local status=$?
  if [ $status -ne 0 ] || [ -n "$said" ]; then echo "status $status: $(echo "$said" | head -1)"; fi
}
if [ -z "$ENGINE" ]; then
  echo "SKIPPED  the stylesheets: no engine named (DAZY_ENGINE, or dazzle as the parser)"
  skipped="$skipped stylesheets"
elif [ ! -x "$ENGINE" ]; then
  echo "run.sh: no program at $ENGINE" >&2; exit 2
else
  if python3 -I "$SHEETS/names.py" "$DTD" --print | cmp -s - "$SHEETS/names.dsl"; then
    echo "ok    names.dsl is what names.py makes of the document type"
  else
    fail "names.dsl is not what names.py makes of dazy.dtd: python3 -I dsssl/names.py dazy.dtd"
  fi
  count=0
  for document in "$HERE"/*.xml "$HERE"/looser/*.xml; do
    said="$(set_says "$SHEETS/dazy.dsl" "$document")"
    if [ -n "$said" ]; then fail "${document#"$HERE"/} is not set: $said"; else count=$((count + 1)); fi
  done
  echo "ok    $count documents of this directory and of looser/ set to a PDF, without a message"
  if [ -f "$WORK/every.txt" ] && ls "$WORK"/every/*.xml > /dev/null 2>&1; then
    count=0
    for document in "$WORK"/every/*.xml; do
      said="$(set_says "$SHEETS/dazy.dsl" "$document")"
      if [ -n "$said" ]; then fail "the document for $(basename "$document" .xml) is not set: $said"; else count=$((count + 1)); fi
    done
    echo "ok    $count documents, one for each element declared, set to a PDF, without a message"
    if python3 -I "$HERE/sheets/places.py" "$ENGINE" "$SHEETS/dazy.dsl" "$OUTFIT_DCL" "$WORK/every" > "$WORK/places.txt"; then
      sed 's/^/ok    /' "$WORK/places.txt"
    else
      grep -v '^FAIL' "$WORK/places.txt" | sed 's/^/      /'
      while read -r line; do fail "${line#FAIL  }"; done < <(grep '^FAIL' "$WORK/places.txt")
    fi
    # no paragraph made in the rule of an element that holds paragraphs,
    # and none set inside the line of what holds it: the documents for
    # every element, and those of this directory, which have text in them
    if python3 -I "$HERE/sheets/paragraphs.py" "$ENGINE" "$SHEETS/dazy.dsl" "$OUTFIT_DCL" "$WORK/every" "$HERE"/*.xml "$HERE"/looser/*.xml "$HERE/sheets/core.xml" "$HERE/sheets/more.xml" > "$WORK/paragraphs.txt"; then
      sed 's/^/ok    /' "$WORK/paragraphs.txt"
    else
      grep -v '^FAIL' "$WORK/paragraphs.txt" | sed 's/^/      /'
      while read -r line; do fail "${line#FAIL  }"; done < <(grep '^FAIL' "$WORK/paragraphs.txt")
    fi
    # what a switch of the stylesheets gives a place: the parts of an index term
    if python3 -I "$HERE/sheets/places.py" "$ENGINE" "$SHEETS/dazy.dsl" "$OUTFIT_DCL" "$WORK/every" --define '(define %show-indexterms% #t)' --only primary,secondary,tertiary,see,seealso > "$WORK/places.txt"; then
      echo "ok    with %show-indexterms%: $(cat "$WORK/places.txt")"
    else
      while read -r line; do fail "with %show-indexterms%: ${line#FAIL  }"; done < <(grep '^FAIL' "$WORK/places.txt")
    fi
  fi
  # the switches for what is in a document for whoever writes it
  said="$(dtd_says "$HERE/sheets/switches.xml")"
  if [ -n "$said" ]; then fail "sheets/switches.xml is not valid: $(echo "$said" | head -1)"; fi
  if python3 -I "$HERE/sheets/switches.py" "$ENGINE" "$SHEETS/dazy.dsl" "$OUTFIT_DCL" "$HERE/sheets/switches.xml" "$WORK" > "$WORK/switches.txt"; then
    echo "ok    $(cat "$WORK/switches.txt")"
  else
    while read -r line; do fail "switches.xml: ${line#FAIL  }"; done < "$WORK/switches.txt"
  fi
  # what the stylesheets do beyond the core, and what their parameters
  # change: title pages, numbered listings and callouts, a reference page,
  # a bibliography, an index made of the index terms, footnotes, the end of
  # a sequence of pages
  said="$(dtd_says "$HERE/sheets/more.xml")"
  if [ -n "$said" ]; then fail "sheets/more.xml is not valid: $(echo "$said" | head -1)"; fi
  if python3 -I "$HERE/sheets/more.py" "$ENGINE" "$SHEETS/dazy.dsl" "$OUTFIT_DCL" "$HERE/sheets/more.xml" "$WORK" > "$WORK/more.txt"; then
    echo "ok    $(cat "$WORK/more.txt")"
  else
    while read -r line; do fail "more.xml: ${line#FAIL  }"; done < "$WORK/more.txt"
  fi
  # Every parameter has its comment over it (a chapter of a book is made
  # of param.dsl), and the README of the stylesheets names every one.
  parameters_say() {
    python3 -I - "$1" "$SHEETS/README.md" <<'PARAMETERS'
import re, sys
lines = open(sys.argv[1]).read().split('\n')
readme = open(sys.argv[2]).read()
names, bare, unnamed = [], [], []
for i, line in enumerate(lines):
    found = re.match(r'\(define \(?([^\s()]+)', line)
    if not found:
        continue
    names.append(found.group(1))
    if i == 0 or not lines[i - 1].startswith(';; '):
        bare.append(found.group(1))
    if '`' + found.group(1) + '`' not in readme and '`(' + found.group(1) + ')`' not in readme:
        unnamed.append(found.group(1))
if bare:
    print('without a comment over them: ' + ' '.join(bare))
if unnamed:
    print('not named in the README: ' + ' '.join(unnamed))
if not bare and not unnamed:
    print('ok ' + str(len(names)))
PARAMETERS
  }
  said="$(parameters_say "$SHEETS/param.dsl")"
  case "$said" in
    "ok "*) echo "ok    ${said#ok } parameters, each with its comment over it in param.dsl and its name in the README of the stylesheets" ;;
    *) fail "param.dsl: $(echo "$said" | tr '\n' ';' | cut -c1-400)" ;;
  esac
  # The files of the stylesheets are read as SGML: a less-than sign before
  # a letter, an exclamation mark, a question mark or a slash and an
  # ampersand before a letter are markup there, in a string and in a comment
  # too, and what they swallow is lost without a message. And they are ASCII.
  #      (every file but those that ARE documents: the stylesheets one
  #      names to the engine, which begin with their document type)
  texts_of_sheets() { (cd "$SHEETS" && for sheet in *.dsl; do [ "$(head -c 9 "$sheet")" = '<!DOCTYPE' ] || echo "$sheet"; done); }
  markup="$(cd "$SHEETS" && grep -nHE '<[!?/A-Za-z]|&[A-Za-z#]' $(texts_of_sheets) | head -3)"
  [ "$(texts_of_sheets | wc -l)" -ge 40 ] || fail "the files of the stylesheets that are no documents: only $(texts_of_sheets | wc -l | tr -d ' ') found"
  if [ -n "$markup" ]; then fail "markup in a file of the stylesheets: $markup"; fi
  beyond="$(python3 -I -c 'import sys
for path in sys.argv[1:]:
    for number, line in enumerate(open(path, "rb"), 1):
        if any(byte > 126 or (byte < 32 and byte not in (9, 10, 13)) for byte in line):
            print(f"{path}:{number}")
            break' "$SHEETS"/*.dsl | head -3 | tr '\n' ' ')"
  if [ -n "$beyond" ]; then fail "a character beyond ASCII in a file of the stylesheets: $beyond"; fi
  [ -n "$markup$beyond" ] || echo "ok    the files of the stylesheets are ASCII and hold no markup in their text"
  if python3 -I "$HERE/sheets/core.py" "$ENGINE" "$SHEETS/dazy.dsl" "$OUTFIT_DCL" "$HERE/sheets/core.xml" "$WORK" > "$WORK/core.txt"; then
    echo "ok    $(cat "$WORK/core.txt")"
  else
    while read -r line; do fail "core.xml: ${line#FAIL  }"; done < "$WORK/core.txt"
  fi
  for over in scaly.dsl standard.dsl; do
    said="$(set_says "$SHEETS/$over" "$HERE/sheets/core.xml")"
    if [ -n "$said" ]; then fail "core.xml is not set by $over: $said"; else echo "ok    core.xml set by $over, a stylesheet over the main one"; fi
  done
  # what the document type takes and a stylesheet may stumble over
  said="$(dtd_says "$HERE/sheets/stoppers.xml")"
  if [ -n "$said" ]; then fail "sheets/stoppers.xml is not valid: $(echo "$said" | head -1)"; fi
  count=0
  for sheet in dazy.dsl scaly.dsl standard.dsl; do
    said="$(set_says "$SHEETS/$sheet" "$HERE/sheets/stoppers.xml")"
    if [ -n "$said" ]; then fail "sheets/stoppers.xml is not set by $sheet: $said"; else count=$((count + 1)); fi
  done
  [ "$count" -lt 3 ] || echo "ok    stoppers.xml set by all three: references that name nothing, numbers that are none, cells that name no column"
  # How a book lies (../README.md, "How a book gets it"): the document, a
  # stylesheet of its own beside it, the copy of the outfit under it. The
  # engine reads the catalogue that lies beside each file it reads, and a
  # declaration named there is a stylesheet's too -- so the outfit's
  # catalogue names none, and a stylesheet is set wherever it lies.
  book="$WORK/arranged"
  mkdir -p "$book/docbook/dsssl" "$book/style"
  (cd "$HERE/.." && cp LICENSE catalog dazy.dtd xml.dcl "$book/docbook/" && cp dsssl/*.dsl "$book/docbook/dsssl/")
  public="$(sed -n 's/^PUBLIC "\([^"]*\)".*/\1/p' "$HERE/../catalog")"
  printf '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE book PUBLIC "%s" "docbook/dazy.dtd">\n<book xmlns="http://docbook.org/ns/docbook" version="5.2"><title>A Book</title>\n<chapter><title>One</title><para>Text.</para></chapter>\n</book>\n' "$public" > "$book/book.xml"
  printf '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE book PUBLIC "%s">\n<book xmlns="http://docbook.org/ns/docbook" version="5.2"><title>A Book</title>\n<chapter><title>One</title><para>Text.</para></chapter>\n</book>\n' "$public" > "$book/public.xml"
  own_sheet() {
    printf '<!DOCTYPE style-sheet PUBLIC "-//James Clark//DTD DSSSL Style Sheet//EN" [\n<!ENTITY dazy.dsl SYSTEM "%s" CDATA DSSSL>\n]>\n<style-sheet>\n<style-specification use="dazy">\n<style-specification-body>\n(define %%bf-size%% 12pt)\n</style-specification-body>\n</style-specification>\n<external-specification id="dazy" document="dazy.dsl">\n</style-sheet>\n' "$2" > "$1"
  }
  own_sheet "$book/book.dsl" "docbook/dsssl/dazy.dsl"
  own_sheet "$book/style/book.dsl" "../docbook/dsssl/dazy.dsl"
  own_sheet "$book/docbook/inside.dsl" "dsssl/dazy.dsl"
  book_says() {
    local said
    said="$(cd "$book" && SP_ENCODING=utf-8 "$ENGINE" -t pdf -o book.pdf "$@" 2>&1)"
    local status=$?
    if [ $status -ne 0 ] || [ -n "$said" ]; then echo "status $status: $(echo "$said" | head -1)"; fi
  }
  held=0
  said="$(book_says -d book.dsl docbook/xml.dcl book.xml)"
  if [ -n "$said" ]; then fail "a stylesheet of its own beside the document, over the copy's: $said"; else held=$((held + 1)); fi
  said="$(book_says -d style/book.dsl docbook/xml.dcl book.xml)"
  if [ -n "$said" ]; then fail "a stylesheet of its own in a directory of its own: $said"; else held=$((held + 1)); fi
  said="$(book_says -d docbook/inside.dsl docbook/xml.dcl book.xml)"
  if [ -n "$said" ]; then fail "a stylesheet beside the outfit's catalogue is not set (the catalogue names a declaration?): $said"; else held=$((held + 1)); fi
  said="$(book_says -c docbook/catalog -d book.dsl docbook/xml.dcl public.xml)"
  if [ -n "$said" ]; then fail "the outfit's catalogue given with -c, for a document that names only the public identifier: $said"; else held=$((held + 1)); fi
  [ "$held" -lt 4 ] || echo "ok    a book as the README lays it -- the document, its own stylesheet over the copy's, the copy -- is set: the stylesheet beside the document, in a directory of its own, beside the outfit's catalogue; and with that catalogue given, a document that names only the public identifier"
  # ... and what the README warns of is so: a catalogue beside a
  # stylesheet that names a declaration stops it
  printf 'SGMLDECL "docbook/xml.dcl"\n' > "$book/catalog"
  said="$(book_says -d book.dsl docbook/xml.dcl book.xml)"
  rm -f "$book/catalog"
  case "$said" in
    "status 1:"*"unknown declaration type"*) echo "ok    and a catalogue beside a stylesheet that names an SGML declaration stops it, as the README says: the stylesheet is read as XML" ;;
    *) fail "a catalogue that names a declaration beside a stylesheet does not stop it as the README says: ${said:-set without a message}" ;;
  esac
  # the outfit carries the text of its licence, and the stylesheets point at it
  if cmp -s "$HERE/../LICENSE" "$HERE/../../LICENSE" && python3 -I "$HERE/../outfit.py" --list | grep -qx "LICENSE" \
     && ! grep -l "LICENSE of the repository" "$SHEETS"/*.dsl "$SHEETS/README.md" > /dev/null \
     && grep -q "LICENSE of the outfit" "$SHEETS/dazy.dsl"; then
    echo "ok    the outfit carries the text of its licence (LICENSE, the repository's), and the stylesheets name that file"
  else
    fail "the licence of the outfit: docbook/LICENSE is not the repository's, is not a file of the outfit, or a stylesheet points elsewhere"
  fi
fi

echo
echo "== The stylesheets for HTML"
HTML="$SHEETS/html.dsl"
NODE="${NODE:-$(command -v node || true)}"
# The output option the stylesheets are written for: a line end behind a
# start tag written as a line end. An engine without it takes the option
# for `-t sgml` and writes a character reference there.
html_engine() {
  printf '(declare-flow-object-class element "UNREGISTERED::James Clark//Flow Object Class::element")\n(root (make element gi: "p" (literal "\n" "x")))\n' > "$WORK/option.dsl"
  printf '<!DOCTYPE d [<!ELEMENT d (#PCDATA)>]><d>x</d>\n' > "$WORK/option.sgml"
  [ "$("$ENGINE" -t sgml-html -d "$WORK/option.dsl" "$WORK/option.sgml" 2>/dev/null | tr -d '\r\n')" = "<p>x</p>" ]
}
if [ -z "$ENGINE" ] || [ ! -x "$ENGINE" ]; then
  echo "SKIPPED  the stylesheets for HTML: no engine named (DAZY_ENGINE, or dazzle as the parser)"
  skipped="$skipped html"
elif ! html_engine; then
  echo "SKIPPED  the stylesheets for HTML: this engine has no -t sgml-html (dazzle of 2026-12-25)"
  skipped="$skipped html"
else
  html_says() {
    if python3 -I "$HERE/sheets/htmlpages.py" "$@" > "$WORK/html.txt" 2>&1; then
      grep -v '^SKIPPED' "$WORK/html.txt" | sed 's/^/ok    /'
      if grep -q '^SKIPPED' "$WORK/html.txt"; then grep '^SKIPPED' "$WORK/html.txt"; skipped="$skipped pictures"; fi
    else
      while read -r line; do fail "HTML: ${line#FAIL  }"; done < <(head -12 "$WORK/html.txt")
    fi
  }
  mkdir "$WORK/html-here" "$WORK/html-every" "$WORK/html-core"
  html_says documents "$ENGINE" "$HTML" "$OUTFIT_DCL" "$WORK/html-here" "$HERE"/*.xml "$HERE"/looser/*.xml "$HERE"/sheets/*.xml
  if ls "$WORK"/every/*.xml > /dev/null 2>&1; then
    html_says documents "$ENGINE" "$HTML" "$OUTFIT_DCL" "$WORK/html-every" "$WORK"/every/*.xml
  fi
  html_says core "$ENGINE" "$HTML" "$OUTFIT_DCL" "$HERE/sheets/core.xml" "$HERE/sheets/more.xml" "$WORK/html-core"
  html_says alternates "$ENGINE" "$HTML" "$OUTFIT_DCL" "$WORK/html-alternates"
  if [ -z "$NODE" ]; then
    echo "SKIPPED  the script of the search under node: no node (NODE)"
    skipped="$skipped search"
  elif [ ! -f "$WORK/html-core/html-set/dazy-index.js" ]; then
    fail "the script of the search: the pages it is run against were not written"
  elif "$NODE" "$HERE/sheets/search.mjs" "$WORK/html-core" > "$WORK/search.txt" 2>&1; then
    echo "ok    $(cat "$WORK/search.txt")"
  else
    while read -r line; do fail "the script of the search: $line"; done < <(head -12 "$WORK/search.txt")
  fi
  # The pages on a narrow screen, in a browser of this machine.
  CHROME="${CHROME:-}"
  if [ -z "$CHROME" ]; then
    for c in "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" "$(command -v google-chrome || true)" "$(command -v chromium || true)" "$(command -v chromium-browser || true)"; do
      if [ -n "$c" ] && [ -x "$c" ]; then CHROME="$c"; break; fi
    done
  fi
  if [ -z "$NODE" ] || [ -z "$CHROME" ] || [ ! -x "$CHROME" ]; then
    echo "SKIPPED  the pages on a narrow screen: no node or no Chrome (NODE, CHROME)"
    skipped="$skipped narrow"
  elif [ ! -f "$WORK/html-core/html-names/names.html" ]; then
    fail "the pages on a narrow screen: the pages of long names were not written"
  elif "$NODE" "$HERE/sheets/narrow.mjs" "$CHROME" 390 "$WORK/html-core/html-names" "$WORK/html-core/html-core" "$WORK/html-core/html-more" --tables > "$WORK/narrow.txt" 2>&1; then
    echo "ok    $(cat "$WORK/narrow.txt")"
  else
    while read -r line; do fail "the pages on a narrow screen: $line"; done < <(head -12 "$WORK/narrow.txt")
  fi
  said="$(parameters_say "$SHEETS/html-param.dsl")"
  case "$said" in
    "ok "*) echo "ok    ${said#ok } parameters of the pages, each with its comment over it in html-param.dsl and its name in the README of the stylesheets" ;;
    *) fail "html-param.dsl: $(echo "$said" | tr '\n' ';' | cut -c1-400)" ;;
  esac
  # The style sheet and the script are taken into a STRING of the
  # stylesheet, as text that is no markup: a quotation mark would end the
  # string and a backslash escape what follows it, the marked section
  # they stand in ends at its own end alone, and they are ASCII as the
  # stylesheets are.
  said="$(python3 -I - "$SHEETS/dazy.css" "$SHEETS/dazy-search.js" <<'TAKEN'
import sys
for path in sys.argv[1:]:
    data = open(path, 'rb').read()
    name = path.rsplit('/', 1)[-1]
    if any(byte > 126 or (byte < 32 and byte not in (9, 10)) for byte in data):
        print(name + ': a character beyond ASCII')
    if b'"' in data:
        print(name + ': a quotation mark')
    if b'\\' in data:
        print(name + ': a backslash')
    if data.count(b'<![CDATA[') != 1 or data.count(b']]>') != 1 or data.index(b'<![CDATA[') > 8 or len(data) - data.index(b']]>') > 12:
        print(name + ': not one marked section from its first line to its last')
TAKEN
)"
  if [ -n "$said" ]; then fail "what the stylesheets take in as a string: $(echo "$said" | tr '\n' ';')"; else echo "ok    the style sheet and the script of the pages can stand in a string of a stylesheet: ASCII, no quotation mark, no backslash, one marked section"; fi
fi

echo
echo "== The outfit"
while read -r line; do
  case "$line" in
    FAIL*) fail "${line#FAIL  }" ;;
    ok*|SKIPPED*) echo "$line" ;;
  esac
done < <("$HERE/outfit.sh" "$ENGINE" 2>&1)

echo
[ -z "$skipped" ] || echo "skipped:$skipped"
if [ "$failed" -gt 0 ]; then echo "$failed failed"; exit 1; fi
echo "nothing failed"
