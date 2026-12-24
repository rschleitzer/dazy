# The dazy stylesheets for DocBook

DSSSL stylesheets for DocBook 5.2.1 as `../dazy.dtd` declares it, written
for dazzle and for an editor that works on the page: a book, an article, or
any element of DocBook by itself, set to a PDF and to the pages the editor
shows. They are written new -- no rule is taken from another stylesheet --
and are MIT, as the repository.

    cd <where the document is>
    SP_ENCODING=utf-8 dazzle -t pdf -o book.pdf -d <here>/dazy.dsl <here>/../xml.dcl book.xml

The SGML declaration for XML is named as a file before the document, not in
a catalogue: a catalogue's `SGMLDECL` is applied to the stylesheet too,
which is SGML and not XML.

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
| `book.dsl` | sets, books, parts, components; the title page out of `info` |
| `contents.dsl` | the table of contents, the lists of titles, `toc` |
| `sections.dsl` | every `title`, by what it is the title of; sections |
| `blocks.dsl` | paragraphs, admonitions, formal objects, quotations, footnotes |
| `lists.dsl` | lists with marks, lists of terms, procedures, questions, glossaries |
| `verbatim.dsl` | listings and whatever keeps its lines |
| `tables.dsl` | CALS tables and HTML tables |
| `inlines.dsl` | what stands in a line |
| `links.dsl` | links and cross references |
| `media.dsl` | pictures |
| `math.dsl` | equations; MathML with the engine's flow objects for mathematics |
| `synopses.dsl` | command, function and class synopses; EBNF |
| `apparatus.dsl` | bibliographies, indexes, reference pages |
| `others.dsl` | the `default` rule: every element that has no rule of its own |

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
  `titles-heading`, `titles-line`). A stylesheet over this one that writes
  a line of its own does the same; `scaly.dsl` and `standard.dsl` show it.
- **Nothing the document type takes stops the engine.** A reference to
  nothing is set as `???`, a picture without a file as nothing, an unknown
  language as the default one; an element without a rule goes to the
  `default` rule, which sets it by what the document type says of it -- a
  piece of a line, a paragraph, or a group of what it holds.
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
- **Every sequence of pages ends with a place that leaves no ink**
  (`pages-end`: a paragraph of no height with a rule of no size in its
  line): the engine says where an empty element stands when the next thing
  is put on the page, and makes a page only for what has a place on one.
  A rule on a line of its own would do the same and is DRAWN by the engine
  though it has no length -- a speck at the end of every chapter.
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

The names of the DocBook DSSSL Stylesheets 1.79 are kept where the meaning
is the same, so a customisation written for those reads mostly as it did.

**Here, with the old name and meaning:** `%paper-type%` `%page-width%`
`%page-height%` `%left-margin%` `%right-margin%` `%top-margin%`
`%bottom-margin%` `%header-margin%` `%footer-margin%` `%text-width%`
`%two-side%` `%chap-app-running-heads%` `%chap-app-running-head-autolabel%`
`%body-font-family%` `%title-font-family%` `%mono-font-family%`
`%admon-font-family%` `%guilabel-font-family%` `%bf-size%`
`%line-spacing-factor%` `%hsize-bump-factor%` `%smaller-size-factor%`
`%footnote-size-factor%` `%verbatim-size-factor%` `%ss-size-factor%`
`%ss-shift-factor%` `%default-quadding%` `%hyphenation%` `%para-sep%`
`%block-sep%` `%para-indent%` `%para-indent-firstpara%`
`%body-start-indent%` `%blockquote-start-indent%` `%blockquote-end-indent%`
`%head-before-factor%` `%head-after-factor%` `%chapter-autolabel%`
`%section-autolabel%` `%label-preface-sections%`
`%generate-book-titlepage%` `%generate-part-titlepage%`
`%generate-article-titlepage%` `%generate-set-titlepage%`
`%generate-set-toc%` `%generate-book-toc%` `%generate-part-toc%`
`%generate-article-toc%` `%generate-heading-level%` `%show-ulinks%`
`%show-comments%` `%graphic-default-extension%` `%default-language%`
`%gentext-language%`.

**Other defaults than 1.79:** the paper is A4 (was US letter), the text
10.5pt (10pt), the margins 25 mm and 28 mm at the foot, sections are
numbered (`%section-autolabel%` `#t`), the monospaced face is Courier New,
and the title of a figure stands under it (1.79 as it was released has
every title over its object: the list of `($object-titles-after$)` is
empty there).

**New, or under another name:**

| 1.79 | here |
| --- | --- |
| `($generate-book-lot-list$)` | `%generate-book-lot-list%`, a list of names |
| `(toc-depth nd)` | `%toc-section-depth%` |
| `($object-titles-after$)` | `%figure-title-after%`, `%table-title-after%`, `%example-title-after%` |
| `%block-start-indent%` | `%admon-indent%`, `%list-indent%`, `%term-indent%` |
| `%body-width%` | `%text-width%` |
| `%programlisting-size-factor%` | `%verbatim-size-factor%` |
| `%table-rules%`, `%object-rule-thickness%` | `%table-frame-default%`, `%table-rule-thickness%`, `%table-cell-margin%` |
| `%refentry-new-page%` | `%component-pages%`: `#f` makes the body one flow, a chapter beginning where the one before it ends |
| the templates of the localisation | `%component-label-with-name%` (`#f` for "3" in place of "Chapter 3"), `%label-title-sep%`, `%formal-number-sep%`, `%formal-number-by-component%` |
| a rule of one's own | `%link-color-rgb%`, `%equation-autolabel%`, `%footnote-number-restarts%` |
| `%show-comments%` for `remark` alone | `%show-annotations%`, `%show-indexterms%`, `%indexterm-color-rgb%` beside it |
| -- | `%math-font-family%`, `%graphic-max-height%`, `%verbatim-keep-lines%` |

**Not yet** (set as if they had their default, or the thing they steer is
not here): `%admon-graphics%` `%admon-graphics-extension%`
`%admon-graphics-path%` (admonitions have a word, no picture);
`%number-programlisting-lines%` and the other `%number-*-lines%`,
`%linenumber-length%` `%linenumber-mod%` `%linenumber-padchar%`
`%indent-*-lines%` (no line numbers); `%callout-default-col%`
`%callout-fancy-bug%` (a `co` is its number in parentheses; areas are not
marked); `%page-n-columns%` `%page-column-sep%` `%titlepage-n-columns%`
(one column); `%page-number-restart%` `%article-page-number-restart%`;
`%figure-rules%` `%example-rules%` `%equation-rules%` and the
`%informal*-rules%`; the `%*-title-quadding%` and `%*-subtitle-quadding%`
(headings stand at the start, the title page in the middle);
`%always-format-variablelist-as-table%`
`%may-format-variablelist-as-table%` `%default-variablelist-termlength%`
(terms stand over what they mean); `%simplelist-column-width%`;
`%funcsynopsis-style%` `%funcsynopsis-decoration%`
`%kr-funcsynopsis-indent%` (ANSI); `%refentry-generate-name%`
`%refentry-keep%` `%refentry-name-font-family%` `%refentry-xref-italic%`
`%refentry-xref-manvolnum%`; `%generate-reference-titlepage%`
`%generate-reference-toc%`, `%generate-article-titlepage-on-separate-page%`
and the `-on-titlepage` switches (a reference is set as a part is, an
article's title stands at the head of its first page); `%generate-partintro-on-titlepage%`;
`%titlepage-in-info-order%` (the title page IS in the order of the
document); `%footnote-ulinks%`; `%honorific-punctuation%`
`%author-othername-in-middle%`; `%content-title-end-punct%`
`%default-title-end-punct%`; `%qanda-inherit-numeration%`;
`%default-simplesect-level%`; `%epigraph-start-indent%`
`%epigraph-end-indent%`; `%formal-object-title-font-weight%`
`%table-title-font-weight%`; `%graphic-extensions%` (the engine shows PNG,
JPEG and SVG); `%olink-outline-ext%`; `%min-leading%` `%visual-acuity%`
`%verbatim-default-width%` `%writing-mode%`.

## What is not here

- **HTML.** These are stylesheets for pages.
- **Footnotes at the foot of the page.** A footnote has its number where it
  stands and its text behind its chapter: the engine's backend for PDF has
  no foot of the page to set it at.
- **Page numbers that go on behind a part numbered otherwise.** The pages
  before the first chapter are numbered i, ii, iii; the first chapter then
  begins on the page its sheet is, 5 behind iv.
- **Line numbers in listings, callout areas marked in a listing, an index
  made from `indexterm`** (an `index` written out in the document is set;
  an `indexterm` is shown where it stands or is nothing on the page, and
  no index is made of the terms), text in several columns, floats,
  hyphenation, a frame or a shade behind a block other than a table cell,
  a listing kept on one page (asked for, and not done by the engine).
- **`xrefstyle`, `xreflabel` beyond the label itself, `olink` resolved** (an
  `olink` is its content, or its `targetptr`).
- **Rules of their own for every element.** 329 of the 412 have one.
  The rest -- most of what stands in `info`, the elements for messages,
  tasks' finer parts, assemblies -- go to the `default` rule, which sets
  each readably and so that it can be edited, and nothing more.
- **MathML edited on the page.** The signs of a formula are set one by one,
  each spaced by its class; a formula comes and goes as a whole. What is
  set: `math mrow mi mn mo mtext mspace mfrac msup msub msubsup msqrt`.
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
annotations and remarks on and off; `stoppers.xml` is valid and full of
what a stylesheet may stumble over. The files themselves are held to be
ASCII and free of markup in their text. `../tests/editor.mjs` is the
editor over these stylesheets, under node: the commands of DocBook's
handles, every element of the catalogue, and an index term written and
edited on the page with the switch on.

`names.dsl` is made anew when the document type changes:

    python3 -I names.py ../dazy.dtd
