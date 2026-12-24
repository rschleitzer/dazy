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
#      sheets/stoppers.xml -- valid, and full of what a stylesheet may
#      stumble over -- is set by all three; sheets/switches.py sets
#      sheets/switches.xml with each switch for index terms, annotations
#      and remarks on and off; sheets/more.py sets sheets/more.xml -- title
#      pages, numbered listings, callouts, a reference page, an index made
#      of the index terms, footnotes -- as it is and with one parameter
#      after the other defined otherwise; every parameter of param.dsl has
#      its comment over it and its name in the README of the stylesheets.
#      (The editor over these stylesheets is tests/editor.mjs, run with
#      the editor's other tests under node.)
#
#   6. The outfit (outfit.sh): its stamp, ../dazy.outfit, says the files as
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
  said="$(python3 -I - "$SHEETS/param.dsl" "$SHEETS/README.md" <<'PARAMETERS'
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
)"
  case "$said" in
    "ok "*) echo "ok    ${said#ok } parameters, each with its comment over it in param.dsl and its name in the README of the stylesheets" ;;
    *) fail "param.dsl: $(echo "$said" | tr '\n' ';' | cut -c1-400)" ;;
  esac
  # The files of the stylesheets are read as SGML: a less-than sign before
  # a letter, an exclamation mark, a question mark or a slash and an
  # ampersand before a letter are markup there, in a string and in a comment
  # too, and what they swallow is lost without a message. And they are ASCII.
  markup="$(cd "$SHEETS" && grep -nE '<[!?/A-Za-z]|&[A-Za-z#]' param.dsl lib.dsl names.dsl text*.dsl labels.dsl pages.dsl titlepage.dsl book.dsl contents.dsl sections.dsl blocks.dsl lists.dsl verbatim.dsl tables.dsl inlines.dsl people.dsl links.dsl media.dsl math.dsl messages.dsl synopses.dsl index.dsl apparatus.dsl others.dsl | head -3)"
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
