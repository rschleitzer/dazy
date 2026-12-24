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
[ -z "$skipped" ] || echo "skipped:$skipped"
if [ "$failed" -gt 0 ]; then echo "$failed failed"; exit 1; fi
echo "nothing failed"
