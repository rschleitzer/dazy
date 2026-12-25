# dazy.dtd

A document type definition for documents written in
[DocBook](https://docbook.org) 5.2.1, for an editor and for other tools that
work from a DTD: what an element may hold and what may come in at a place
is asked of the content models it declares.

## What it is, and what it is not

DocBook 5 is defined by a RELAX NG schema with Schematron rules. A DTD was
published for DocBook 5.0, as a convenience and not normative; for 5.1 and
5.2 there is none.

`dazy.dtd` is such a DTD for 5.2.1. It is **not DocBook's own**, and DocBook
asks that a schema which was changed is labelled a variant: this one is
*dazy*, with the public identifier

    -//dazy//DTD DocBook V5.2.1-Based Variant dazy V1.0//EN

It was written on by hand from the DTD of DocBook 5.0, keeping that file's
ways: the namespace of DocBook as a `#FIXED` attribute `xmlns` of every
element, XLink through `xmlns:xlink`, parameter entities for the attributes
that many elements share. New are parameter entities for the titles of an
element and for what an info holds. The copyright and permission notice of
the schema stands at its head.

It declares the 390 elements of DocBook 5.2.1 (the 362 of 5.0 and the 28 that
came with 5.1 and 5.2) and 22 of MathML.

## How a document names it

    <?xml version="1.0" encoding="UTF-8"?>
    <!DOCTYPE book PUBLIC
        "-//dazy//DTD DocBook V5.2.1-Based Variant dazy V1.0//EN"
        "dazy.dtd">
    <book xmlns="http://docbook.org/ns/docbook" version="5.2">

The DTD fixes the namespaces, so a parser that reads it knows them also
where the document does not say them. A document that is to be read
without its DTD says them itself, as any DocBook document does.

## How a book gets it

A book keeps a copy in its own directory, with the stylesheets and the
SGML declaration it is set with: `python3 outfit.py <directory>` writes
that copy -- the outfit for DocBook, with a stamp of its version
(`dazy.outfit`) and the text of its licence (`LICENSE`, MIT) --, says how
a document is set with it by dazzle, and is run again when the book takes
a newer one; a copy that was changed it leaves as it is. The README of the
repository says the rest ("The outfit for DocBook").

A book then lies so:

    book.xml            the document: <!DOCTYPE book PUBLIC "..." "docbook/dazy.dtd">
    book.dsl            its own stylesheet, over the outfit's:
                        <!ENTITY dazy.dsl SYSTEM "docbook/dsssl/dazy.dsl" CDATA DSSSL>
    docbook/            the copy, as it was written -- nothing is laid into it

    SP_ENCODING=utf-8 dazzle -t pdf -o book.pdf -d book.dsl docbook/xml.dcl book.xml

The same copy makes pages of HTML of it -- a directory of pages with
their style sheet, an index and a box that searches it (`dsssl/README.md`,
"HTML"). dazzle is started beside the document, as for the PDF, and told
the directory the pages go to, which it makes: the pictures the document
names from where it lies (`fig/plan.svg`) are read from there and copied
beside the pages, so the directory holds all a reader needs and can be
moved or sent as it is (a dazzle that has the flow object `file-copy`;
with an older one the pages address a picture where the document has
it, `../fig/plan.svg`):

    SP_ENCODING=utf-8 dazzle -t sgml-html -V '(define %html-dir% "site")' -d docbook/dsssl/html.dsl docbook/xml.dcl book.xml

The SGML declaration is named as a file before the document, and nowhere
else. **A file named `catalog` beside a stylesheet must not name one**
(`SGMLDECL`): dazzle reads the catalogue that lies beside each file it
reads, a declaration named there is the stylesheet's too, and a
stylesheet read as XML fails at once ("unknown declaration type
"element""). So the outfit's catalogue names the document type and no
declaration; a book that has a catalogue of its own for other things --
character entity sets -- leaves `SGMLDECL` out of it, or lays its
stylesheet into a directory of its own (`style/book.dsl`, over
`../docbook/dsssl/dazy.dsl`). The same holds for a catalogue given with
`-c`.

## How it stands to DocBook 5.2.1

**Valid is what this DTD takes, and it takes every valid DocBook 5.2.1
document** that keeps to what a DTD can declare at all (see *What it cannot
take*). Where a DTD cannot say what the schema says, it takes more, never
less.

What a DTD can say, this one says as the schema does. The schema defines 371
of the 390 elements once, and 354 of those take exactly the sequences of
children the schema takes: the titles of a chapter each at most once and in
any order, with the title or else an info demanded; a section that holds
nothing but its title; sections of one kind or of the other. The other 17
take more: 16 hold mixed content, and one is `indexdiv`. The remaining 19
names the schema defines several times, by where the element stands, and a
DTD declares a name once: those declarations take what any of the
definitions takes. All 390 have the attributes the schema gives them, with
the schema's values where an attribute has a list of them, and an attribute
is `#REQUIRED` where every definition demands it.

### What it takes more

- **Mixed content has no order, no counts and no either-or.** Where text is
  taken, the elements beside it are taken in any order and number. So the
  info of a `para` or `simpara` is taken anywhere, not only first; the info
  and the textobject of `literallayout`, `screen`, `synopsis`,
  `programlisting`, `synopsisinfo`, `funcsynopsisinfo` and
  `classsynopsisinfo` likewise; a cell (`entry`, `th`, `td`) takes text and
  blocks together where the schema has one or the other; a `personname`,
  `bibliomixed` or `bibliomset` takes `firstname` beside `givenname`, and
  the parts of a name beside text; a `template` needs no `templatename`;
  a `foreignphrase` takes the inlines of both its definitions.
- **An element has one declaration, whatever it is in.** The 19 names with
  several definitions are `info`, `caption`, `meta`, `imagedata`,
  `indexterm`, `area`, `group`, the inlines `emphasis`, `phrase`, `quote`,
  `firstterm`, `glossterm` and `foreignphrase`, and of tables `table`,
  `informaltable`, `thead`, `tfoot`, `tbody` and `row`. Where the
  definitions can be told apart by what the element holds, the declaration
  says them as alternatives: a `table` is a CALS table with its title or an
  HTML table with its caption, not half of each. But what an element holds
  is then not bound to where it stands: the body of an HTML table takes the
  rows of a CALS table; an `emphasis` takes every inline also where the
  schema, inside one of the simpler inlines, lets it hold fewer; a `caption`
  takes blocks and text; a `group` takes the arguments of a command among
  the parameters of a function. The attributes are united the same way: an
  attribute of an HTML table is taken on a CALS table.
- **An `info` may have a title where the schema forbids or demands one.**
  The schema wants the title of a chapter once, in the chapter or in its
  info; it is one `info` to a DTD. A title in both places is taken, and so is
  an info that stands for the title and has none.
- **An `indexdiv` may end without an index entry.** The schema ends it with
  index entries or with a segmented list, which is a block like those that
  may stand before it; no deterministic content model says that.
- **Attributes are declared one by one.** The schema takes `linkend` or the
  attributes of XLink, `fileref` or `entityref`, `otherclass` only beside
  `class="other"`; the DTD takes each by itself, together, or neither.
- **A datatype is `CDATA`.** A number, a date, a URI is checked by the
  schema and not here. The DTD of 5.0 declared numbers as `NMTOKEN`, which
  refuses `+3`; this one does not.
- **The Schematron rules are not said**: that the root has a `version`, that
  a footnote holds no footnote, that a `linkend` points to an element of the
  right kind.

`tests/looser/` has documents for these, but for the Schematron rules: not
valid DocBook, and taken.

### What it says where the schema says nothing

An `orderedlist` that says neither has `continuation="restarts"` and
`inheritnum="ignore"`: the DTD declares them with these defaults, as the
DTDs of DocBook 4 did. The schema of DocBook 5 gives them none, and nothing
else is meant by a list without them; but a stylesheet that asks for the
value gets none then, and the DSSSL stylesheets written for DocBook stop at
a counted list whose `inheritnum` is missing. A parser that reads the DTD
hands the stylesheet the value; the document is not written otherwise, and
what is valid is the same. The other defaults (`choice`, `rep`) are the
schema's own.

### What it cannot take

- **Elements of other namespaces.** The schema takes any element of another
  namespace in `info`, `meta`, `biblioentry`, `biblioset`, `bibliomixed` and
  `bibliomset`, any element of MathML in the three kinds of equation and in
  `imagedata`, and any of SVG in `imagedata`. A DTD declares names, not
  namespaces: of these only the MathML below is declared.
- **Attributes of other namespaces**, which the schema takes on every
  element.
- **Namespace declarations other than the fixed ones.** `xmlns` and
  `xmlns:trans` are declared on every element of DocBook, `xmlns:xlink` on
  the 362 that take an XLink attribute, `xmlns:mml` on every element of
  DocBook and on `mml:math`. Another prefix for one of these namespaces, or
  the declaration of another namespace, is an attribute the DTD does not
  know.

### The MathML it declares

`mml:math` is taken in `equation`, `informalequation`, `inlineequation` and
`imagedata`. Declared, with the prefix `mml` fixed, are 22 elements of
presentation MathML — `math`, `mrow`, `mi`, `mn`, `mo`, `mtext`, `mspace`,
`mfrac`, `msub`, `msup`, `msubsup`, `msqrt`, `mroot`, `mover`, `munder`,
`munderover`, `mtable`, `mtr`, `mtd`, `mstyle`, `mpadded`, `mphantom` — and
21 of their attributes, all `CDATA`. Content MathML, and the rest of
presentation MathML, is not.

### Against the DTD of DocBook 5.0

A document that parsed against the DTD of 5.0 may be refused by this one
where that DTD took what was not valid DocBook: a chapter, a section, a
figure with neither a title nor an info; the same title twice; the info of
a CALS table before its title; `colspec` before the rows of an HTML table;
XLink attributes on the six elements that have `linkend` alone; an
`xlink:type` that is none of XLink's; an `anchor`, `co`, `areaset` or
`production` without an `xml:id`; a `footnoteref`, `coref` or
`synopfragmentref` without a `linkend`. And DocBook itself changed twice
so that less is valid: a `secondary` needs its `primary`, and an `entrytbl`
its `cols`. Everything else that is valid DocBook 5.0 is taken.

In the other direction the DTD of 5.0 refused valid DocBook 5.0 in some
places (an `alt` in a table, an info in an HTML table, the inline content of
an HTML caption, a segmented list in an index beside other blocks); the
program below says where, when it is given that DTD and the schema of 5.0.

## How it is checked

`against-schema.py` reads a DTD and a RELAX NG schema and holds one against
the other, element by element (Python 3, the standard library alone):

    python3 -I against-schema.py --models dazy.dtd docbook.rng

For every element it says whether the DTD takes the same as the schema, more,
or **less** — of the names of its children and of text, of its content model,
of the names of its attributes, and of their types and values. The content
models are compared as languages: every definition of the schema is walked
together with the declaration of the DTD, one child at a time, until one of
the two takes a child the other does not or may end where the other may not.
Less is an error and the exit status says so; for a model that takes more,
`--models` lists where it first goes beyond the schema. Reported apart are
the wildcards and what the DTD declares in their namespaces, the namespaces
the DTD fixes, the elements the schema defines several times, the attributes
the DTD gives a default, the attributes the schema takes only one way or the
other, and any content model that is not deterministic. Datatypes and the
Schematron rules are not compared.

`tests/run.sh [docbook.rng] [parser]` (bash, python3, xmllint) runs it and
then parses, against `dazy.dtd`:

- the documents of `tests/`, each valid DocBook 5.2.1 by the schema, which
  together use the 28 elements that are new since 5.0, the new attributes,
  and what else changed in the content of the old ones;
- `tests/looser/`, which the schema refuses and the DTD takes, and
  `tests/refused/`, which both refuse;
- one generated document for every element the DTD declares
  (`tests/every-element.py`), so that a parser which looks at a content
  model only when a document uses it has seen them all.

Each is parsed with `xmllint` (libxml2), and with the parser of
[dazzle](https://github.com/rschleitzer/dazzle) where its program `onsgmls`
or `dazzle` is named; that parser checks every content model for ambiguity
when it reads the DTD. The schema is not in this repository: it is
`docbook.rng` of the DocBook 5.2.1 distribution. Without it, and without a
parser named, the script says by name what it skipped.

### Against a later DocBook

Run `against-schema.py` with the new schema. It lists the elements the DTD
lacks, and for every other element what it takes less: a child, a sequence
with the definition that takes it, an attribute, a value. Declare what is
missing, by hand, until nothing is less; then read what is *more* with
`--models` and see that each case is one a DTD cannot say. The parsers of
`tests/run.sh` say whether the models are still deterministic.
