# The dazy stylesheets for DocBook

DSSSL stylesheets for DocBook 5.2.1 as `../dazy.dtd` declares it, written
for dazzle and for an editor that works on the page: a book, an article, or
any element of DocBook by itself, set to a PDF and to the pages the editor
shows. They are written new -- no rule is taken from another stylesheet --
and are MIT: the text of the licence is the file `LICENSE` of the outfit,
in the directory above this one.

    cd <where the document is>
    SP_ENCODING=utf-8 dazzle -t pdf -o book.pdf -d <here>/dazy.dsl <here>/../xml.dcl book.xml

The SGML declaration for XML is named as a file before the document, not in
a catalogue: a catalogue's `SGMLDECL` is applied to the stylesheet too,
which is SGML and not XML -- that of a catalogue given with `-c`, and that
of a file named `catalog` beside the stylesheet. The outfit's catalogue
names none.

This is the print side, and its core: what a technical book uses. What is
not here stands at the end.

## The files

One specification, `dazy`, in `dazy.dsl`; the files by subject are entities
of it, read in this order:

| file | what is in it |
| --- | --- |
| `param.dsl` | every parameter, with what it means |
| `lib.dsl` | small procedures on nodes, strings and lengths; colours |
| `names.dsl` | three lists made from the document type by `names.py`: the elements that take text, those declared empty, those that stand in a line |
| `text.dsl`, `text-en.dsl`, `text-de.dsl` | the words the stylesheets write, by language |
| `labels.dsl` | titles, numbers, labels: what an element is called and counted as |
| `pages.dsl` | page sequences, heads and feet, the `root` rule |
| `titlepage.dsl` | the title pages: what stands on the front and on the back of each, as lists |
| `book.dsl` | sets, books, parts, components; what an `info` holds |
| `contents.dsl` | the table of contents, the lists of titles, `toc` |
| `sections.dsl` | every `title`, by what it is the title of; sections |
| `blocks.dsl` | paragraphs, admonitions, formal objects, quotations, footnotes |
| `lists.dsl` | lists with marks, lists of terms, procedures, questions, glossaries |
| `verbatim.dsl` | listings and whatever keeps its lines; line numbers, callouts |
| `tables.dsl` | CALS tables and HTML tables |
| `inlines.dsl` | what stands in a line |
| `people.dsl` | the names of persons, affiliations, addresses |
| `links.dsl` | links and cross references |
| `media.dsl` | pictures |
| `math.dsl` | equations; MathML with the engine's flow objects for mathematics |
| `messages.dsl` | the messages a program gives |
| `synopses.dsl` | command, function and class synopses; EBNF |
| `index.dsl` | an index made of the index terms of the document |
| `apparatus.dsl` | bibliographies, an index written out, reference pages |
| `others.dsl` | the `default` rule, for an element a document type of one's own adds |

`scaly.dsl` and `standard.dsl` are two stylesheets OVER the main one, as
examples: the look of a book about a programming language, and the look of
an international standard.

## A stylesheet of one's own

A stylesheet over this one names `dazy.dsl` as an entity, uses its
specification, and says again what it wants otherwise:

    <!DOCTYPE style-sheet PUBLIC "-//James Clark//DTD DSSSL Style Sheet//EN" [
    <!ENTITY dazy.dsl SYSTEM "dazy.dsl" CDATA DSSSL>
    ]>
    <style-sheet>
    <style-specification use="dazy">
    <style-specification-body>

    (define %bf-size% 11pt)                       ; a parameter
    (define (admonition-word nd) ...)             ; a procedure of the stylesheet
    (element sidebar ...)                         ; a rule

    </style-specification-body>
    </style-specification>
    <external-specification id="dazy" document="dazy.dsl">
    </style-sheet>

Three things can be said again: a parameter (`param.dsl` lists them), a
procedure (each file says what its procedures make), and a rule. For one
run a parameter is given on the command line: `-V "(define %two-side% #t)"`.

## How the rules are made, and why

They are made for a page that is edited.

- **Every element that takes text makes its own paragraph or its own piece
  of a line, in its own rule.** A title is set by the rule for `title`,
  which asks what it is the title of; the mark of a list item is set by the
  item's first paragraph, in the paragraph's rule. So every character on a
  page is the document's where it stands, and an element without content
  has a place: a title that is empty yet, a new item behind its bullet.
- **An element that holds paragraphs makes none itself.** A line the
  stylesheet writes -- the word over a note, the heading of the contents,
  the mark of an item that begins with a listing -- is made in a mode, with
  the element it belongs to processed there (`lib.dsl` says why; the modes
  are `word`, `heading`, `mark-alone`, `contents-heading`, `contents-line`,
  `titles-heading`, `titles-line`, `line-numbers`, `line-marks`,
  `index-made`, `link-note`, `verso-again`). A stylesheet over this one that writes
  a line of its own does the same; `scaly.dsl` and `standard.dsl` show it.
- **Nothing the document type takes stops the engine.** A reference to
  nothing is set as `???`, a picture without a file as nothing, an unknown
  language as the default one. Each of the 412 elements has a rule of its
  own; an element a document type of one's own adds goes to the `default`
  rule, which sets it by what the document type says of it -- a piece of a
  line, a paragraph, or a group of what it holds.
- **Numbers come from where an element stands**, never from a walk over the
  document: the number of a chapter, of a section in its section, of a
  figure in its chapter.
- **A table and an example have their titles where the document has
  them**, over them; a figure has its title under it, as a caption
  (`%figure-title-after%`, `%table-title-after%`, `%example-title-after%`).
  Under it, the places of the page are not in the order of the document:
  whoever edits finds the place behind the picture above the title.
- **What is in a document for whoever writes it has a switch each**:
  `%show-comments%` for a `remark` and `%show-annotations%` for an
  `annotation` (both `#t`: what a page does not show cannot be edited on
  it), `%show-indexterms%` for an `indexterm` (`#f`: a document looks as it
  always did). An index term that is shown stands where it is in the
  text, small, in a colour of its own (`%indexterm-color-rgb%`), between
  single angle marks: what it is filed under (`primary, secondary,
  tertiary; see ...; see also ...`), three dots behind it where it begins
  a range, three dots and the term of the beginning again where it ends
  one, and behind an `@` the elements its `zone` names. Each part is a
  piece of that line by its own rule and has its place, empty too; an
  index term between two paragraphs is a line of its own. A document that
  goes out sets all three `#f`.
- **A sequence of pages whose end is open ends with a place that leaves
  no ink** (`pages-end`: a paragraph of no height with a rule of no size
  in its line): the engine says where an empty element stands when the
  next thing is put on the page, and makes a page only for what has a
  place on one. A rule on a line of its own would do the same and is DRAWN
  by the engine though it has no length -- a speck at the end of every
  chapter. And it is made ONLY where an element without content has
  nothing set behind it (`open-end?` in `pages.dsl`): it stands behind the
  room the last block asks for under itself, and where that room did not
  fit on the page it stood alone on the next -- a page of a head and a
  number at the end of a chapter.
- **A title page is lists.** `(book-titlepage-recto-elements)` names what
  stands on the front of a book's title page, `(book-titlepage-verso-elements)`
  what stands on its back, and so for `set`, `part`, `reference` and
  `article` -- the names of 1.79, with the elements of DocBook 5 in them
  (`orgname` and `org` where `corpauthor` was). What both lists name --
  the title, the authors -- has its place on the front and is said again
  on the back, small; what neither names is set on the back too
  (`%titlepage-shows-rest%`), so nothing written into an `info` is on no
  page; each element is set by its own rule, in the order of the document
  or in that of the list (`%titlepage-in-info-order%`). A stylesheet over
  this one defines a list again.
- **A footnote stands at the foot of the page it is called on**
  (`bop-footnotes`; with an engine that has `page-footnote`, a dazzle of
  2026-12-24 or newer -- an older one sets what the footnote holds where
  it is called, and wants `bop-footnotes` `#f`): the engine puts a rule
  over the first of a page and takes what does not fit to the foot of the
  next. The group around a footnote says every characteristic of its text
  anew -- it would have the indent, the face, the weight and the colour of
  the place that calls it else --, and where a text is shown again (the
  contents, the head of a page) a footnote in it is nothing. `#f`: behind
  its chapter, among the notes. With `%footnote-ulinks%` the address of a
  link is a footnote too.
- **The lines of a listing have numbers, and the areas of a callout their
  marks, in columns of their own beside it.** A stylesheet cannot go
  through a listing line by line -- its text is the document's and stays
  one paragraph --, so the numbers and the marks are a table of one row
  with the listing in the middle; the engine does not divide the row of a
  table between two pages, so a listing of more than
  `%linenumber-max-lines%` lines is set without them. A line that is
  longer than the text is wide is broken where the text ends
  (`%verbatim-wrap%`; not beside numbers or marks).
- **An index that holds no entries is made of the index terms**
  (`index.dsl`): every term of the book a line under what it is filed
  under, with the number of its page, which leads there; a range from
  where it begins to its end, `see` and `see also`, a letter over each
  group. The order is that of an alphabet the stylesheet writes down (the
  engine compares texts only by a language a stylesheet defines): by the
  letters and digits of a term, whatever signs stand in it or before it
  -- `-a` under A, `%bf-size%` under B, `color:` beside `color`
  (`%index-file-by-letters%`; `#f` files a term that begins with a sign
  among the signs, before the digits) --, a letter with a mark behind the
  plain one, small before capital. Terms are ONE line only where their
  text is the same: `-a` and `-A`, `Enter` and `enter()` are two, side by
  side, and so are two terms that say the same `sortas`. Over what begins
  with a digit stands "Numbers", and "Symbols" over what has neither
  letter nor digit. The number of a page is the engine's to set and not a
  stylesheet's to look at: a term that stands twice on one page has that
  number twice, and a range on one page says it twice with the dash
  between.
- **The head of a table has the line of the table's frame over it as its
  own**: the engine draws the frame where a table begins and ends, and
  sets the head again on every page the table goes on to -- without a
  line over it, so the cells of the head's first row ask for it.
- **A reference says what it is told to** (`xrefstyle`): `select: label
  title page` for pieces with a comma between them (`label`, `labelname`,
  `labelnumber`, `title`, `quotedtitle`, `page`, `Page`, `pageabbrev`),
  `template: see %t (%n), p. %p` for a text with its places filled. An
  `xreflabel` of the target is said as it stands.
- **A listing of up to `%verbatim-keep-lines%` lines asks to stand on one
  page** (`keep: 'page`), and every heading and every title of a formal
  object asks to stay with what follows it (`keep-with-next?:`). The
  engine's backend for PDF does not keep a listing whole yet: until it
  does, a listing is divided where the page ends.
- **The files are ASCII.** Other characters are written by their numbers
  (`\U-2014;`), and so are a less-than sign before `!`, `?`, `/` or a
  letter and an ampersand before a letter, in strings too: the files are
  read as SGML, and `"<!--"` in a string begins a comment.

## Generated text

The words are in `text-en.dsl` and `text-de.dsl` (written for these
stylesheets); another language is another such file, a list of pairs, and a
line in `words-of`. The language of an element is the nearest `xml:lang`
above it, its first two letters; one that has no file is set in
`%default-language%`. A template says how a label or a reference reads:
`("label-chapter" "Chapter %n")`, `("xref-section" "Section %n")`.

## Parameters

`param.dsl` holds every parameter with a comment over it that says what it
does. The names of the DocBook DSSSL Stylesheets 1.79 are kept where the
meaning is the same, so a customisation written for those reads mostly as
it did.

**Here, with the old name and meaning:**

- *pages:* `%paper-type%` `%page-width%` `%page-height%` `%left-margin%`
  `%right-margin%` `%top-margin%` `%bottom-margin%` `%header-margin%`
  `%footer-margin%` `%two-side%` `%page-number-restart%`
  `%article-page-number-restart%` `%chap-app-running-heads%`
  `%chap-app-running-head-autolabel%`
- *type:* `%body-font-family%` `%title-font-family%` `%mono-font-family%`
  `%admon-font-family%` `%guilabel-font-family%`
  `%refentry-name-font-family%` `%visual-acuity%` `%bf-size%`
  `%line-spacing-factor%` `%min-leading%` `%hsize-bump-factor%`
  `%smaller-size-factor%` `%footnote-size-factor%` `%verbatim-size-factor%`
  `%ss-size-factor%` `%ss-shift-factor%` `%default-quadding%`
  `%hyphenation%`
- *spacing and indents:* `%para-sep%` `%block-sep%` `%para-indent%`
  `%para-indent-firstpara%` `%body-start-indent%`
  `%blockquote-start-indent%` `%blockquote-end-indent%`
  `%epigraph-start-indent%` `%epigraph-end-indent%`
- *headings and titles:* `%head-before-factor%` `%head-after-factor%`
  `%division-title-quadding%` `%division-subtitle-quadding%`
  `%component-title-quadding%` `%component-subtitle-quadding%`
  `%article-title-quadding%` `%article-subtitle-quadding%`
  `%section-title-quadding%` `%section-subtitle-quadding%`
  `%formal-object-title-font-weight%` `%table-title-font-weight%`
  `%default-title-end-punct%` `%content-title-end-punct%`
- *labels and numbers:* `%chapter-autolabel%` `%section-autolabel%`
  `%label-preface-sections%` `%qanda-inherit-numeration%`
  `%default-simplesect-level%`
- *title pages:* `%generate-set-titlepage%` `%generate-book-titlepage%`
  `%generate-part-titlepage%` `%generate-reference-titlepage%`
  `%generate-article-titlepage%`
  `%generate-article-titlepage-on-separate-page%`
  `%generate-partintro-on-titlepage%` `%titlepage-in-info-order%`
  `%author-othername-in-middle%` `%honorific-punctuation%`, and the lists
  `(set-titlepage-recto-elements)` `(set-titlepage-verso-elements)`
  `(book-titlepage-recto-elements)` `(book-titlepage-verso-elements)`
  `(part-titlepage-recto-elements)` `(part-titlepage-verso-elements)`
  `(reference-titlepage-recto-elements)`
  `(reference-titlepage-verso-elements)`
  `(article-titlepage-recto-elements)` `(article-titlepage-verso-elements)`
  in `titlepage.dsl`
- *contents:* `%generate-set-toc%` `%generate-book-toc%`
  `%generate-part-toc%` `%generate-part-toc-on-titlepage%`
  `%generate-reference-toc%` `%generate-reference-toc-on-titlepage%`
  `%generate-article-toc%` `%generate-article-toc-on-titlepage%`
  `%generate-heading-level%`
- *formal objects:* `%figure-rules%` `%table-rules%` `%example-rules%`
  `%equation-rules%` `%informalfigure-rules%` `%informaltable-rules%`
  `%informalexample-rules%` `%informalequation-rules%`
  `%object-rule-thickness%`
- *lists:* `%simplelist-column-width%`
  `%may-format-variablelist-as-table%`
  `%always-format-variablelist-as-table%`
  `%default-variablelist-termlength%`
- *listings:* `%verbatim-default-width%` `%number-programlisting-lines%`
  `%number-screen-lines%` `%number-synopsis-lines%`
  `%number-funcsynopsisinfo-lines%` `%number-literallayout-lines%`
  `%number-address-lines%` `%linenumber-mod%` `%linenumber-length%`
  `%linenumber-padchar%` `($linenumber-space$)`
  `%indent-programlisting-lines%` `%indent-screen-lines%`
  `%indent-synopsis-lines%` `%indent-funcsynopsisinfo-lines%`
  `%indent-literallayout-lines%` `%indent-address-lines%` (the lines are
  moved in by the width of the string; the string itself is not written
  before each) `%callout-fancy-bug%`
- *synopses and reference pages:* `%funcsynopsis-style%`
  `%kr-funcsynopsis-indent%` `%funcsynopsis-decoration%`
  `%refentry-generate-name%` `%refentry-new-page%` `%refentry-keep%`
  `%refentry-xref-italic%` `%refentry-xref-manvolnum%`
- *bibliographies and glossaries:* `biblio-filter-used` `biblio-number`
  `biblio-xref-title` `firstterm-bold`
- *footnotes, links, language, pictures:* `bop-footnotes`
  `%footnote-ulinks%` `%show-ulinks%` `%default-language%`
  `%gentext-language%` `%graphic-default-extension%`
  `%graphic-extensions%`
- *admonitions:* `%admon-graphics%` `%admon-graphics-path%`
  `%admon-graphics-extension%` `($admon-graphic$)`
  `($admon-graphic-width$)` (no pictures come with the stylesheets: the
  path names where one's own are, a file for each kind of admonition by
  its name)
- *what is for whoever writes:* `%show-comments%`

**Other defaults than 1.79:** the paper is A4 (was US letter), the text
10.5pt (10pt), the margins 25 mm and 28 mm at the foot, sections are
numbered (`%section-autolabel%` `#t`), the monospaced face is Courier New,
the title of a figure stands under it (1.79 as it was released has every
title over its object: the list of `($object-titles-after$)` is empty
there), a footnote stands at the foot of its page (`bop-footnotes` `#t`;
1.79 `#f`, and at the foot only with its backend for TeX), a title page is
in the order of the document (`%titlepage-in-info-order%` `#t`), no least
room between lines is asked (`%min-leading%` `#f`; 2pt), the mark of a
callout is a number in parentheses (`%callout-fancy-bug%` `#f`: few fonts
have the circles), and an admonition has no picture by default as there.

**New, or under another name:**

| 1.79 | here |
| --- | --- |
| `($generate-book-lot-list$)` | `%generate-book-lot-list%`, a list of names |
| `(toc-depth nd)` | `%toc-section-depth%` |
| `($object-titles-after$)` | `%figure-title-after%`, `%table-title-after%`, `%example-title-after%` |
| `%block-start-indent%` | `%admon-indent%`, `%list-indent%`, `%term-indent%` |
| `%body-width%` | `%text-width%` |
| the templates of the localisation | `%component-label-with-name%` (`#f` for "3" in place of "Chapter 3"), `%label-title-sep%`, `%formal-number-sep%`, `%formal-number-by-component%` |
| a rule of one's own | `%link-color-rgb%`, `%equation-autolabel%`, `%footnote-number-restarts%`, `%component-pages%` (`#f` makes the body one flow, a chapter beginning where the one before it ends) |
| `%show-comments%` for `remark` alone | `%show-annotations%`, `%show-indexterms%`, `%indexterm-color-rgb%` beside it |
| what is in `info` and on no list of a title page is set nowhere | `%titlepage-shows-rest%` (`#t`: on the back of the title page) |
| a long line of a listing runs over the margin | `%verbatim-wrap%` (`#t`: it is broken) |
| no index is made (a script makes one of the HTML) | `%index-file-by-letters%`, for the index made of the index terms |
| -- | `%math-font-family%`, `%graphic-max-height%`, `%verbatim-keep-lines%`, `%linenumber-max-lines%`, `%table-frame-default%`, `%table-rule-thickness%`, `%table-cell-margin%` |

**Not here, and why:**

| parameter of 1.79 | why not |
| --- | --- |
| `tex-backend` `mif-backend` `rtf-backend` `default-backend` `(print-backend)` | the stylesheets are written for one engine and branch for none |
| `%page-n-columns%` `%titlepage-n-columns%` `%page-column-sep%` `%page-balance-columns?%` | the engine sets one column |
| `%writing-mode%` | the engine sets from left to right |
| `formal-object-float` | the engine has no floats |
| `%callout-default-col%` | the marks of the areas stand in a column of their own beside the listing, not in its lines |
| `($table-element-list$)` | a table is made of what the document has, by the rules for its parts |
| `%olink-outline-ext%` | an `olink` is not resolved: there is no database of other documents |
| `biblio-citation-check` | a stylesheet for a page that is edited does not complain of a citation without an entry |
| `image-library` `image-library-filename` | nothing in the print stylesheets of 1.79 uses them either |
| `admon-graphic-default-extension` | one name for it: `%admon-graphics-extension%` |
| `%programlisting-size-factor%` | one name for it: `%verbatim-size-factor%` |

## What is not here

- **HTML.** These are stylesheets for pages.
- **Page numbers that go on behind a part numbered otherwise.** The pages
  before the first chapter are numbered i, ii, iii; the first chapter then
  begins on the page its sheet is, 5 behind iv
  (`%page-number-restart%` begins every chapter at 1).
- **What the engine does not do yet**: text in several columns, floats,
  hyphenation, a frame around a block (a `box` is given its background
  and no border), a listing kept on one page and a heading kept with what
  follows it
  (asked for, and not done), margins that change sides on a page printed
  on both, a mark where a long line of a listing was broken, line numbers
  and callout marks beside a listing that is longer than a page (the row
  of a table is not divided), a page number said once for a term that
  stands twice on a page, a matrix (`mml:mtable` is set in a row), the
  degree of a root in the hook of its sign; a word that is wider than the
  column of its cell and has no place to be broken at runs into the next
  cell (a line is broken at a space and behind a hyphen, never in a word),
  and the head of a table may stand alone at the foot of a page.
- **`olink` resolved** (an `olink` is its content, or its `targetptr`), and
  the named styles of `xrefstyle` (only `select:` and `template:`).
- **An index of anything but the alphabet the stylesheet knows.** The
  letters of the Latin alphabet with their marks are in their order; a
  term in another script is filed behind them, under its first letter, in
  the order of the document. And three things of an index only the engine
  can do: the word of an entry said again where its lines go on, on the
  next page (a stylesheet does not know where a page ends); two columns
  (a table of two cells is one row, and a row is not divided between
  pages; rows of pairs would read across the page, not down it); a page
  number once for a term that stands twice on a page.
- **MathML edited on the page.** The signs of a formula are set one by one,
  each spaced by its class; a formula comes and goes as a whole. What is
  set: `math mrow mi mn mo mtext mspace mfrac msup msub msubsup msqrt
  mroot mover munder munderover mstyle mpadded mtable mtr mtd`
  (`mphantom` is nothing).
- **Places for what describes the document**: `titleabbrev`, `alt`,
  `keyword`, `subjectterm`, `biblioid`, `refmiscinfo`, `meta` take text and
  are on no page; the parts of an `indexterm` are on one only with
  `%show-indexterms%`, and an index term in the `info` of a chapter or a
  section not then either.

## Tests

`../tests/run.sh <schema> <dazzle>` sets every document of `../tests` and a
generated document for every element the document type declares to a PDF
(none may be refused, none may make the engine say anything), holds
`names.dsl` against the document type, asks the pages of
`../tests/sheets/core.xml` what they must say (`core.py`: numbers, labels,
the lines of the contents and the pages they name, references, emphasis,
links, the outline of the PDF), and asks whether every element that takes
text has a place on the pages, empty and with a text in it (`places.py`;
once more for the parts of an index term with `%show-indexterms%`).
`switches.py` sets `switches.xml` with each switch for index terms,
annotations and remarks on and off; `more.py` sets `more.xml` -- title
pages, numbered listings, callouts, a reference page, a bibliography, an
index made of the index terms, footnotes -- as it is and with one
parameter after the other defined otherwise, and holds that the end of a
sequence of pages costs no page; `stoppers.xml` is valid and full of what
a stylesheet may stumble over. The files themselves are held to be ASCII
and free of markup in their text (a name like that of the procedure that
asks whether one string is before another ends in what begins a
processing instruction), and every parameter of `param.dsl` to have its
comment over it and its name in this file. `../tests/editor.mjs` is the
editor over these stylesheets, under node: the commands of DocBook's
handles, every element of the catalogue, a footnote typed into and
clicked into at the foot of its page, and an index term written and
edited on the page with the switch on.

`names.dsl` is made anew when the document type changes:

    python3 -I names.py ../dazy.dtd
