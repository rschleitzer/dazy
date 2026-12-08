# tests/data

`xml.dcl` is the SGML declaration for XML that OpenSP distributes
(`pubtext/xml.dcl`, Copyright (c) James Clark, under the licence of OpenSP,
which is the MIT licence this repository has too). The parser reads a
document as XML when this declaration goes before it.

`letter.dtd`, `letter.xml` and `letter.dsl` are a small document type of
this repository's own, a document of it and a stylesheet that sets it:
what `tests/web.sh` opens, changes and has set. `letter.aff` and `letter.dic`
are the rules and the words of a small dictionary for that letter, written
here too: no dictionary of a language.

`book.dtd`, `book.xml` and `book.dsl` are a small book of this repository's
own and the stylesheet that sets it as books are set: the title of the book
on its title page and at the head of every page, the title of a chapter in
the contents, in its heading and in every reference to the chapter, the
first paragraph of an item in a mode, a table that goes over a page with
its head again. What `tests/web/book.mjs` holds: of all these showings a
text has one place.

`docbook.dtd`, `docbook.xml`, `docbook.dsl` — a book of DocBook's shape: a DTD of
three dozen of DocBook's elements, each with the content DocBook gives it as far
as these elements go; a document written as a hand writes one (lines,
indentation, comments, a reference to a character) with lists whose items hold
paragraphs, sections in sections, text that keeps its lines, a list of terms, a
table as CALS has it and a figure; and a stylesheet that makes its pages as the
stylesheets for DocBook make theirs -- a heading and the first paragraph of an
item in a mode, the cells of a table by the rule of its row. The commands of a
hand are drawn by chance over it (`Check.scaly`) and worked through the editor
one by one (`tests/web/docbook.mjs`).
