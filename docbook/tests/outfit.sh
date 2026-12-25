#!/usr/bin/env bash
# docbook/tests/outfit.sh [engine]
#
# Holds the outfit for DocBook (../outfit.py) and its stamp (../dazy.outfit):
#
#   1. The stamp says the files as they lie here. It fails where a file of
#      the outfit changed and the stamp did not:  python3 docbook/outfit.py --stamp
#   2. The outfit written into a directory is every file of it and the
#      stamp, unchanged by its own check; written again, nothing is written.
#   3. Where the engine is named (`dazzle`, or DAZY_ENGINE): a document
#      beside the copy, which names its document type by the public
#      identifier alone, is set to a PDF with the copy and nothing else,
#      without a message -- the PDF the outfit here makes of it.
#   4. A copy that was changed is left as it is, and named; a file with
#      other line ends is no change; a directory without a stamp that has
#      other files of these names is not written into.
#   5. A newer outfit -- a copy of this one outside the repository, with a
#      file changed, one more and one less, stamped there -- is taken by an
#      unchanged copy: the version goes on by one, the files are the newer
#      ones, the one that went is gone. An older outfit does not write over
#      it, and an outfit whose stamp does not hold writes nothing.
#
# Nothing is written into the repository. Needs python3. Exit status 0
# when nothing failed.

HERE="$(cd "$(dirname "$0")" && pwd)"
OUTFIT="$HERE/../outfit.py"
ENGINE="${1:-${DAZY_ENGINE:-}}"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/dazy-outfit.XXXXXX")" || exit 2
trap 'rm -rf "$WORK"' EXIT
failed=0
fail() { echo "FAIL  $1"; failed=$((failed + 1)); }
ok() { echo "ok    $1"; }
py() { python3 -I "$@"; }

if said="$(py "$OUTFIT" --check)"; then ok "$said"; else
  fail "$said"
  echo "      (what follows needs a stamp that holds)"
  echo "$failed failed"; exit 1
fi
version="$(sed -n 's/^version: //p' "$HERE/../dazy.outfit")"

# ---- written into a directory ----
copy="$WORK/book/docbook"
said="$(py "$OUTFIT" "$copy")"; status=$?
listed="$( (py "$OUTFIT" --list; echo dazy.outfit) | sort)"
lying="$(cd "$copy" 2>/dev/null && find . -type f | sed 's|^\./||' | sort)"
if [ $status -eq 0 ] && [ "$listed" = "$lying" ] && cmp -s "$HERE/../dazy.outfit" "$copy/dazy.outfit" && py "$OUTFIT" --check "$copy" > /dev/null; then
  ok "written into a directory: $(echo "$lying" | wc -l | tr -d ' ') files with the stamp, unchanged by its check"
else fail "the outfit written into a directory: status $status, $(echo "$said" | head -1)"; fi
case "$said" in *"dazzle -t pdf"*"dsssl/dazy.dsl"*"xml.dcl"*"<!DOCTYPE book PUBLIC"*) ok "and it says how a document is set with it and names its document type" ;;
  *) fail "it does not say how a document is set" ;; esac
before="$(cd "$copy" && find . -type f -exec stat -f '%m %N' {} + 2>/dev/null || find . -type f -exec stat -c '%Y %n' {} +)"
said="$(py "$OUTFIT" "$copy")"; status=$?
after="$(cd "$copy" && find . -type f -exec stat -f '%m %N' {} + 2>/dev/null || find . -type f -exec stat -c '%Y %n' {} +)"
if [ $status -eq 0 ] && [ "$before" = "$after" ] && echo "$said" | grep -q "nothing to write"; then ok "written again: nothing to write"; else fail "written again: status $status, $(echo "$said" | head -1)"; fi

# ---- it prints with dazzle alone ----
public="$(sed -n 's/^PUBLIC "\([^"]*\)".*/\1/p' "$copy/catalog")"
cat > "$WORK/book/book.xml" <<XML
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE book PUBLIC "$public">
<book xmlns="http://docbook.org/ns/docbook" version="5.2" xml:lang="en">
  <title>A book beside a copy</title>
  <chapter xml:id="one"><title>The first</title>
    <para>Set with the copy and <emphasis>nothing else</emphasis>, see <xref linkend="two"/>.</para>
    <itemizedlist><listitem><para>an item</para></listitem></itemizedlist>
  </chapter>
  <chapter xml:id="two"><title>The second</title><para>Text.</para></chapter>
</book>
XML
if [ -z "$ENGINE" ]; then
  echo "SKIPPED  a document set with the copy alone: no engine named (DAZY_ENGINE)"
elif [ ! -x "$ENGINE" ]; then
  echo "outfit.sh: no program at $ENGINE" >&2; exit 2
else
  said="$(cd "$WORK/book" && SP_ENCODING=utf-8 "$ENGINE" -t pdf -o book.pdf -d docbook/dsssl/dazy.dsl docbook/xml.dcl book.xml 2>&1)"; status=$?
  mkdir "$WORK/here" && cp "$WORK/book/book.xml" "$WORK/here/"
  (cd "$WORK/here" && SP_ENCODING=utf-8 "$ENGINE" -t pdf -o book.pdf -d "$HERE/../dsssl/dazy.dsl" "$HERE/../xml.dcl" book.xml > /dev/null 2>&1)
  if [ $status -eq 0 ] && [ -z "$said" ] && [ -s "$WORK/book/book.pdf" ] && cmp -s "$WORK/book/book.pdf" "$WORK/here/book.pdf"; then
    ok "a document that names the document type by its public identifier is set with the copy alone, without a message: the PDF the outfit here makes"
  else fail "a document set with the copy alone: status $status, $(echo "$said" | head -1)"; fi
  # (and a document the document type does not take is refused there: the copy's DTD was read)
  sed 's|<para>Text.</para>|<nonsense/>|' "$WORK/book/book.xml" > "$WORK/book/wrong.xml"
  said="$(cd "$WORK/book" && SP_ENCODING=utf-8 "$ENGINE" -t pdf -o wrong.pdf -d docbook/dsssl/dazy.dsl docbook/xml.dcl wrong.xml 2>&1)"
  case "$said" in *nonsense*) ok "and one the document type does not take is said: the copy's document type was read" ;; *) fail "the copy's document type was not read: $(echo "$said" | head -1)" ;; esac
fi

# ---- a copy that was changed ----
printf ';; a line of the book'"'"'s own\n' >> "$copy/dsssl/param.dsl"
changed="$(cat "$copy/dsssl/param.dsl")"
said="$(py "$OUTFIT" "$copy")"; status=$?
if [ $status -eq 1 ] && echo "$said" | grep -q "CHANGED -- dsssl/param.dsl" && [ "$(cat "$copy/dsssl/param.dsl")" = "$changed" ]; then ok "a copy that was changed is left as it is, and the file is named"; else fail "a changed copy: status $status, $(echo "$said" | head -1)"; fi
py "$OUTFIT" --check "$copy" > /dev/null && fail "the check takes a changed copy for an unchanged one"
cp "$HERE/../dsssl/param.dsl" "$copy/dsssl/param.dsl"
# (line ends of two characters: what a checkout may make of a file)
python3 -I -c 'import sys; p = sys.argv[1]; d = open(p, "rb").read().replace(b"\n", b"\r\n"); open(p, "wb").write(d)' "$copy/dsssl/lib.dsl"
if ! cmp -s "$HERE/../dsssl/lib.dsl" "$copy/dsssl/lib.dsl" && py "$OUTFIT" --check "$copy" > /dev/null; then ok "a file with other line ends is no change"; else fail "a file with other line ends is taken for a changed one"; fi
cp "$HERE/../dsssl/lib.dsl" "$copy/dsssl/lib.dsl"
mkdir -p "$WORK/other" && echo "another document type" > "$WORK/other/dazy.dtd"
said="$(py "$OUTFIT" "$WORK/other")"; status=$?
if [ $status -eq 1 ] && [ "$(cat "$WORK/other/dazy.dtd")" = "another document type" ] && [ ! -e "$WORK/other/xml.dcl" ]; then ok "a directory without a stamp that has another file of such a name is not written into"; else fail "a directory with a file of its own: status $status, $(echo "$said" | head -1)"; fi

# ---- a newer outfit, made outside the repository ----
newer="$WORK/newer"
mkdir -p "$newer/docbook/dsssl" "$newer/app/handles"
(cd "$HERE/.." && cp outfit.py dazy.outfit LICENSE catalog dazy.dtd xml.dcl "$newer/docbook/" && cp dsssl/*.dsl dsssl/*.css dsssl/*.js dsssl/README.md "$newer/docbook/dsssl/" && cp ../app/handles/docbook.ed "$newer/app/handles/") || fail "the outfit copied to work on"
printf ';; newer\n' >> "$newer/docbook/dsssl/param.dsl"
printf ';; one more\n' > "$newer/docbook/dsssl/more.dsl"
rm "$newer/docbook/dsssl/standard.dsl"
said="$(py "$newer/docbook/outfit.py" "$WORK/nowhere")"; status=$?
if [ $status -eq 1 ] && [ ! -e "$WORK/nowhere" ]; then ok "an outfit whose stamp does not hold writes nothing"; else fail "an outfit whose stamp does not hold: status $status, $(echo "$said" | head -1)"; fi
py "$newer/docbook/outfit.py" --check > /dev/null && fail "the check takes a changed outfit for a stamped one"
said="$(py "$newer/docbook/outfit.py" --stamp)"
next="$(sed -n 's/^version: //p' "$newer/docbook/dazy.outfit")"
if [ "$next" = "$((version + 1))" ] && py "$newer/docbook/outfit.py" --check > /dev/null; then ok "an outfit that changed is stamped with the next version ($version, then $next)"; else fail "stamping a changed outfit: $said"; fi
said="$(py "$newer/docbook/outfit.py" "$copy")"; status=$?
if [ $status -eq 0 ] && echo "$said" | grep -q "was version $version and is version $next" && cmp -s "$newer/docbook/dsssl/param.dsl" "$copy/dsssl/param.dsl" \
  && [ -f "$copy/dsssl/more.dsl" ] && [ ! -e "$copy/dsssl/standard.dsl" ] && py "$newer/docbook/outfit.py" --check "$copy" > /dev/null \
  && echo "$said" | grep -q "changed: dsssl/param.dsl" && echo "$said" | grep -q "new: dsssl/more.dsl" && echo "$said" | grep -q "gone: dsssl/standard.dsl"; then
  ok "an unchanged copy takes the newer outfit: what changed, what is new and what went are said, and are so"
else fail "a newer outfit taken: status $status, $(echo "$said" | head -3 | tr '\n' ' ')"; fi
said="$(py "$OUTFIT" "$copy")"; status=$?
if [ $status -eq 1 ] && echo "$said" | grep -q "newer than this outfit" && [ -f "$copy/dsssl/more.dsl" ]; then ok "an older outfit does not write over a newer copy"; else fail "an older outfit over a newer copy: status $status, $(echo "$said" | head -1)"; fi
# (a copy that was half written -- some files the newer ones, the stamp the old -- is not a changed one)
half="$WORK/half/docbook"
py "$OUTFIT" "$half" > /dev/null && cp "$newer/docbook/dsssl/param.dsl" "$half/dsssl/param.dsl"
said="$(py "$newer/docbook/outfit.py" "$half")"; status=$?
if [ $status -eq 0 ] && py "$newer/docbook/outfit.py" --check "$half" > /dev/null; then ok "a copy half written is taken on, not held for a changed one"; else fail "a copy half written: status $status, $(echo "$said" | head -1)"; fi

echo
if [ "$failed" -gt 0 ]; then echo "$failed failed"; exit 1; fi
echo "nothing failed"
