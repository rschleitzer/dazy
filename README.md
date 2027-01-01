# dazy

An editor for documents that [dazzle](https://github.com/rschleitzer/dazzle)
sets: what is edited is the page as it prints. The lines and pages in the
editor are laid out by the engine that writes the PDF, so the two cannot
differ.

It is written in [Scaly](https://scaly.io), built for WebAssembly and drawn
on a canvas.

The name is spoken like "daisy".

## Try it

In a browser, with nothing installed: <https://rschleitzer.github.io/dazy/>
-- a letter and a small book in DocBook, each edited on its pages. Those
pages read no file of your machine and save nothing; the application does.

## Install it

The application -- the editor for the texts of a directory of your machine
-- is installed with nothing built and without administrator rights, and
from there to the first sentence of a book it is three lines.

macOS and Linux:

```sh
curl -fsSL https://raw.githubusercontent.com/rschleitzer/dazy/main/install.sh | sh
mkdir mybook
~/.dazy/bin/dazy mybook
```

Windows (PowerShell):

```powershell
irm https://raw.githubusercontent.com/rschleitzer/dazy/main/install.ps1 | iex
mkdir mybook
& "$env:USERPROFILE\.dazy\bin\dazy.cmd" mybook
```

`dazy` says an address of this machine (`http://127.0.0.1:<port>/`). Opened
in a browser, the page finds the directory empty and offers *begin a book
here*: it lays the outfit for DocBook into it and makes `book.xml`, set and
ready to be typed into. Ctrl+S (on a Mac Cmd+S) saves it, the button *PDF*
writes `book.pdf` beside it. The program runs until it is stopped (Ctrl+C);
it listens on this machine alone.

- **What there is an archive for**: macOS on Apple silicon
  (the programs are built for macOS 13 and newer, and run by the release
  workflow on macOS 26), Linux on x86-64 and on arm64 with glibc
  2.34 or newer (RHEL 9, Debian 12, Ubuntu 22.04 and what came after),
  Windows 10 and newer on x64, Windows 11 on arm64. For a Mac with an Intel
  processor `2026-12-29-e93ed2b` is the last release. Elsewhere dazy is built
  (see *Building*).
- **What is installed, and where**: everything under `~/.dazy` (Windows:
  `%USERPROFILE%\.dazy`; `DAZY_PREFIX` names another place) -- `app/` is
  the archive of the release as it unpacks (the program `dazy-serve`, the
  page with the engine, the outfit for DocBook and the handbooks -- the
  three books of The dazy Book as pages, which *help* in the page and the
  key F1 open --, the licences, `VERSION`), `bin/dazy` the command. Nothing else is written: the installer SAYS the
  line that puts `dazy` on the `PATH`. What the program keeps for you -- the
  directories opened last -- lies in `~/.config/dazy` (Windows:
  `%APPDATA%\dazy`).
- **What the installer checks**: it takes the archive for this system from
  the newest release (`DAZY_VERSION=2026-12-24-0123abc` names another),
  holds it against the checksum published beside it, starts the program
  once, and only then puts it in the place of an older one. Run again, it
  takes a newer release. `dazy --version` says which one is installed.
  Where the newest release has no archive for this system yet -- a release
  is laid out without a system no machine was to be had for, and that one
  is handed in later -- the installer says so and installs nothing: run it
  again later, or name the release before it with `DAZY_VERSION`.
- **Gone again**: `curl -fsSL .../install.sh | sh -s -- uninstall`, on
  Windows `$env:DAZY_UNINSTALL = '1'` before the line that installs; or
  remove the directory.
- **By hand**: the archives hang on the
  [releases](https://github.com/rschleitzer/dazy/releases), a `.sha256`
  beside each. Unpack the one of your system and start `dazy <directory>`
  in it (Windows: `dazy.cmd`).
- **The programs are not signed.** No certificate of Apple's or of
  Microsoft's says who built them; the checksum says only that an archive
  is the one this repository's release workflow published. What that means
  in practice: installed by the scripts above the program starts, because
  what `curl` and PowerShell fetch is not marked as come from the web. An
  archive fetched with a BROWSER is marked: macOS then refuses to start the
  program in it until the mark is taken off (`xattr -dr
  com.apple.quarantine <the unpacked directory>`), and Windows shows
  "Windows protected your PC" before its first start (*More info*, *Run
  anyway*; or `Unblock-File` on the archive before it is unpacked). A
  scanner may hold back a program it has never seen. Whoever would rather
  not trust a program built elsewhere builds it: three commands, below.
- **What differs between the systems**: asking for a directory in the page
  opens the system's own dialog -- on macOS and Windows always, on Linux
  through `zenity` or `kdialog` where one is installed (without one a
  directory is named when `dazy` is started). The pages are set with the
  machine's fonts where it has the usual ones (Times New Roman, Arial,
  Courier New, or Liberation and DejaVu), else with the standard fonts of
  a PDF. On Windows and Linux the program is new: it is built and run by
  the release workflow there -- installed, started at an empty directory,
  a book begun, a sentence typed and saved --, and has not been lived with
  as on macOS.

A release also holds the editor for a web page of your own
(`dazy-<day>-<commit>-web.zip`: the core, the modules, the engine they
were built against, the language server for DSSSL) and The dazy Book, its
three books as a PDF each: `-install.pdf`, `-user.pdf`, `-developer.pdf`
-- and the same three in German, Das dazy-Buch: `-install.de.pdf`,
`-user.de.pdf`, `-developer.de.pdf`.

All of this, and what follows it -- what the program keeps and reads for
you, dictionaries, hyphenation patterns, fonts, a newer release, taking
dazy away, the archive for a web page --, is the subject of the first of
those books, *Installation* (`book/chapters/install-*.xml`; see *The
book*).

## What is here

The document an editor works on, in `packages/dazy/<version>/dazy/`:

- `Tree.scaly` — a tree of elements and text that is changed through steps:
  replace, split, join, wrap, unwrap, attribute. Each step answers the step
  that takes it back; a run of steps and the run of their inverses, last
  first, leave the document as it was, to the character of the XML it
  writes.
- `Load.scaly` — a document read into the tree. The parser is dazzle's (the
  port of OpenSP): it reads the document with its DTD, and what it says
  becomes elements and text.
- `Document.scaly` — the tree held against that DTD. A step is taken only if
  the document is valid after it: the content of every element it touched is
  run through the parser's own automaton of the content model, attributes
  are held against their declarations, IDs are kept apart. A step that is
  not valid changes nothing and says what was wrong and where. A place in
  the document (a holder and an offset) is carried through a step, so a
  caret stays where it was in the text. Parts of a document can be closed to
  the user by rule (an element by name, or by the value of an attribute):
  locked, nothing in it changes; atomic, it goes or stays as a whole. The
  host may still change them. What was done is kept in groups that are taken
  back and taken again as one. For a long session the document is copied
  onto a fresh page with the last groups of its history, and the old page
  goes back; numbers of nodes that died are given out again.

- `Source.scaly` — the files a document was read from, kept, and what of
  them every node of the tree is: its tags or its characters, and what stood
  before it that no tree has -- the line it begins and how far it is
  indented, a comment. The files are read a second time beside the tree the
  parser made of them, tag by tag and character by character, and a
  document is written from them. A file that is one element is known as
  that element's; an element becomes a file of its own, and a file stops
  being one.

- `Session.scaly` — a document held open for a host: steps asked with a
  holder, offsets and a text or a name; a handful of places (a caret, the
  ends of a selection) carried through every step, taken, taken back or
  taken again; and the origins dazzle names for the text of a page (an
  element by its index in the order of the document, an offset in its own
  characters) turned into a node and a place, and back. A place moves by
  the steps of a caret: a character, a word, a paragraph, through the
  elements that begin and end on the way; the word and the paragraph around
  it are a selection (a word is its letters and digits: the comma behind it
  is none of it). And the commands of a hand, each taken as a whole or
  not at all: what is selected goes -- out of the elements it reaches into,
  and two paragraphs it reaches into become one --, text is typed in its
  place, the Enter key makes two paragraphs of one, lines of text put in
  become paragraphs.

The same as a library for a web page, in `web/`: `core.scaly` exports a
session in numbers (`scaly build --target wasm32-wasip1 --library`),
`core.mjs` is what a page holds it with, `build.sh` builds both into a
directory. The page itself is set by dazzle's engine, a library in an
instance of its own; what crosses between the two is the XML the core
writes.

And the editor for the texts of this machine, in `app/`: `serve.scaly` is a
program that serves the editor's page to a browser of this machine and is
that page's hands at the directories that are open -- it says what files
are in one, hands them out, writes one back, and makes one where none
is --, `page/` is the page, and `build.sh` builds both:

```sh
app/build.sh <dir>
<dir>/dazy [--port n] [--fonts <directory>]... [--no-fonts] [--dictionary <language>=<path without .aff and .dic>]... [--hyphenation <directory of patterns>]... [<directory> [document [stylesheet [declaration]]]]
<dir>/dazy --version
```

(On Windows the program is `dazy-serve.exe` and its starter `dazy.cmd`. The
program finds its page in the directory `page` beside itself; `--page
<directory>` names another.)

It says an address of this machine; a browser opens the directory there,
or, started without one, what there is to open.

The tests (`Check.scaly`) draw thousands of steps by chance. After every
step that was taken the whole document is valid, and every so often the XML
it writes is handed to the parser, which must find nothing to say. A
session of twelve thousand groups, copied every two hundred, must not grow.

`tests/web.sh` opens a document in the library under node, has the engine
set it and holds every run of text on the page against the document — as
opened, after typing where the page was "clicked", after a paragraph was
split, and after three hundred keystrokes; everything taken back, the page
is byte for byte the first page.

The beginning of the editor itself is in `web/` too: `geometry.mjs` reads
from the engine's page description where every character of the document
stands and which character stands at a point; `editor.mjs` is the editor
without a screen — the document, its page, a caret, and what a hand does as
commands by name (so far: a click, typing, backspace and delete within a
text, undo and redo; the caret by characters, words, lines, paragraphs and
pages, to the ends of a line and of the document; the selection, which every
one of these movements extends when asked to, and the word, the paragraph
and everything selected at once; typing in the place of what is selected,
backspace and delete over a character, a word, a line break or the boundary
of two paragraphs, the Enter key, a line break within a paragraph; copy, cut
and paste as text, a line for every paragraph); `view.mjs` and `app/` put it on a screen: the pages on
canvases (dazzle's `pages.mjs`), the caret and the selection over them, the
mouse (a click, dragging, the second and third click), keys through a text
area nobody sees, so that dead keys and input methods compose as they do
everywhere. The Shift key is said once: it makes any movement extend the
selection. The key beside an arrow that takes the larger step is the Ctrl
key (a word, a paragraph, with Home and End the document), and on a Mac the
Option key (a word, a paragraph) and the Command key (a line, the document). `web/app/build.sh <dir>` builds the page with a sample document
and a bar of buttons made from what the sample says a hand calls its
elements and attributes (`tests/data/letter.json`, which the test takes too).
`tests/web.sh` drives geometry and editor under node: every character that
is set has two edges, each edge is a place of the document, and the core
shows that place by that edge again; the caret walks the whole document a
step at a time, every place showing on the page in reading order, and the
same way back.

A stylesheet for books shows text of the document more than once: a title
stands in its heading, in the table of contents, at the head of pages and
in every reference to its chapter. It has one place all the same, where the
caret stands in it and a click is in it (`geometry.mjs`): not in a line the
engine says is set again -- a header, a footer, the head of a table on the
page the table goes on to --, and of the showings left the one that stands
where the document has it, behind where what comes before it begins and
before where what comes behind it begins, which the engine's marks say.
That text was set in a mode says nothing: the DSSSL stylesheets for DocBook
set the first paragraph of every list item and every title in one, and
nowhere else. `tests/web/book.mjs` holds a small book of this repository
that way (`tests/data/book.xml`), and any other document from a directory:

```sh
node tests/web/book.mjs <core-dir> <engine-dir> <directory> <document> <stylesheet> [declaration]
```

-- every run of its pages against the document, every character at its one
place, and what opening and setting it take. A book of a megabyte and three
hundred pages is opened in a tenth of a second and set in nine tenths: for
such a document the page cannot be set anew for every stroke of a key, and
in the application it is not (below).
Where a line too wide for its cell lies over the cell beside it, a point is
in both; and in a table whose cells are not the paragraphs' own elements a
point is in the line nearest to it, not in the cell whose column it is in.

A canvas says nothing to whoever reads the screen to its user. So the text
area nobody sees is not empty: it holds the paragraph the caret is in, as
plain text, and its selection is the editor's (`editor.reading`: a line
feed for a line break, U+FFFC for another element without content; a
selection that reaches out of the paragraph as far as it lies in it). A
screen reader reads characters, words and what is selected from it as from
any text area; the host names it (`label`) and the pages (`page_label`).
What is typed is then what has changed in the text area since it was given
its text (`difference`, `editor.retype`): a character, a letter in the
place of the one before it, what an input method made. The lines of the
text area are the lines of the page: where the page begins a new line of
the paragraph the text has a line feed the document has not (`breaks`
says where; they are never counted where the text is changed), so reading
line by line reads the lines one sees, and a step down is a step into the
next line of the text. A selection the text area is given by another hand
than the view's — by what reads the screen, by a key that is the
browser's — becomes the editor's (`editor.select`).

What only the looks of the page say is said in words, in an element that
is read out when it changes (`aria-live`, polite): the caret has come into
a part that is locked or has left it, an element stands at it that comes
and goes as a whole (with what it says), it is in a misspelled word or a
word just typed is one, it has come to another page. What has not changed
is not said again. The words are the host's (`announce(kind, details)`,
English without it, `null` for none).

Without a pointer: the menu key and Shift+F10 ask for the menu of the
misspelled word the caret is in (`on_misspelled`, with `keyboard: true` and
where the caret is); F2 and Alt+Enter ask for the element that comes and
goes as a whole at the caret (`on_atom`, likewise) — F2 as a cell of a
sheet is opened with it, Alt+Enter as the key beside it that asks for what
a thing is; in the application they open the card of that element (a
reference: what it refers to). F10 and F8 alone are left to whoever shows the editor.

What the pages say is beside them, for whoever reads the screen with
other keys than the caret's (`blocks.mjs`): every page is a group with its
name, its canvas is hidden from that reader, and beside the canvas stand
elements nobody sees -- the text of the page as paragraphs in the order it
is read, a heading where the host names one (`roles: { title: { heading:
1 } }`), the items of the editor's lists as a list, the cells of its table
as a table with its rows. The text is what the page shows and not how it
is broken: lines of a paragraph are joined with a blank, a word the page
divided is a word again, a line the document breaks is a line; the number
the stylesheet gives an item is read with it, a running head is not read a
second time, a footer is read after the paragraphs. The elements are
written a moment after a page was set, not with every key
(`blocks_wait`), and only for a page that says something else than before.

`blocks.mjs` needs no editor: it reads the engine's page description
(`--origins`) and nothing else, so a page that only shows a document can
say it the same way --

```js
import { page_blocks, write_blocks, unseen } from './blocks.mjs';
const pages = page_blocks(description, { role });   // one list of blocks a page
write_blocks(unseen(element), pages[0]);            // beside the canvas of the first
```

-- where `role(element)` says what an element is (`{ heading: 2 }`, `{ item:
id, level: 1 }`, `{ cell: id, row: id, table: id }`, nothing for a
paragraph). The page description names elements by their index in the
order of the document, not by their names: what they are whoever has the
document knows. Without `role` every block is a paragraph.

`tests/web/reading.mjs` runs the view under node over elements that are
only what it asks of them, and holds the text area against the caret's
paragraph after every key; `tests/web/blocks.mjs` holds what the pages say
against the document, every character once and in its order. No screen
reader has read it yet.

What makes a paragraph is the stylesheet's to say, not the editor's: the
engine names for every line the element its paragraph was made for, and
marks the elements that made one. (What breaks a line within a paragraph
the stylesheet does not say: the editor is given the name of that element,
or has no such key.) A paragraph without content is set as the engine sets
it -- with this stylesheet, without a line of its own --, and the caret
stands in it all the same. So it does where the paragraph is made by the
rule of ANOTHER element, in a mode -- the first paragraph of a list item,
which the rule of the item sets behind its bullet; a heading, which the
rule of its section sets behind its number: such an element has no mark of
its own, the engine names it with the line, and while it has no content
the caret stands in that line behind what the stylesheet wrote there (an
item that just came in: behind its bullet), and a click there is in it. Of
two such lines of one element -- a heading and its line in the contents --
it is the one behind where the element before it begins.

An element the host has said comes and goes as a whole (a field, say) is
one thing to the caret too: a step crosses it, a click on its text selects
it (one that has no character of its own -- a reference, whose text the
stylesheet writes -- is selected by a click on that text where the editor
is told so, `written`: the application is; without it such a click is a
place beside the element), it is a
word of its own, the backspace key behind it takes it, and what is copied
over it has its text. The host fills one (`editor.fill`: its content
becomes a text, a line break where the text has a line feed) -- a step of
the host's, taken also where the user may change nothing; the page tells a
plain click on one (`view.on_atom`), which is where a field asks what it is
to say. And one is dissolved (`editor.dissolve`): its text takes its place
as text. That is a command of the user's, refused in a part that is
locked; for the elements named in `dissolving` the backspace key behind
them does it instead of taking them. And one comes in at the caret
(`editor.place`: by name, with what it says and its attributes, the caret
behind it) -- a command of the user's too, one thing to take back; the
element comes in empty and has its attributes then; one that is not valid
without an attribute -- a reference, and what it refers to -- comes in with
that attribute.

A mark is an element laid over text. The editor knows none of its own: it
is given, for these documents, what a hand calls a mark and the element that
is it (`marks: { bold: 'b' }`), and Ctrl+B lays that element over what is
selected -- one mark over all of it, in as many pieces as the elements it
reaches into make, around the elements it covers -- or takes it away, splitting
the marks the selection ends in. With nothing selected the document stays,
and what is typed next has the mark the other way. Text that is typed goes
on as the character before it is: behind a mark it is in the mark, before
it not.

Two marks may be ONE element, told apart by the value of an attribute
(`marks: { italic: 'emphasis', bold: { element: 'emphasis', attribute:
'role', values: ['strong', 'bold'] } }`): the element without the
attribute is the one mark, the element with it the other, and a text has
both -- one element in the other, each laid and taken by itself, from the
keys, the buttons and the clipboard (`Session.mark_as`, `marked_as`;
`marks_now` says each as it is). THE ORDER IS FIXED: where the two cover
the same text the element without the attribute is the outer one --
the plain element around the one an attribute makes special, as a reader
who knows the element alone sees the stretch that is emphasised whole --,
whichever was laid first and wherever the selection was made, so that a
mark switched off and on again writes the file as it was. Where they cover
different text a mark's tags stand where the selection ended, and no tag
that is there is moved. A document type that does not take the element in
itself keeps one of them on a text: the mark laid takes the place of the
other, its attribute set or taken.

A mark may say more than that it is there -- a size, a colour. That is an
attribute of its element, and the editor is given what a hand calls such a
mark, its element and the attributes that are its value (`values: { size: {
element: 'span', attributes: ['size'] }, colour: { element: 'span',
attributes: ['red', 'green', 'blue'] } }`). `set_value('size', '14')` lays
it over what is selected: elements of the name the selection reaches into
are split at its ends, those in it take the attribute, what is in none
comes into a new one, and those that have come to say the same side by side
are one again; `set_value('size', null)` takes the attribute away, and an
element left without any attribute goes. Marks of one element are attributes
of the same elements, each set and taken on its own. `value_now` says what
the selection has: the value, none, or not the same all over. With nothing
selected the document stays, and what is typed next has the value.

An attribute of a paragraph is set the same way: the editor is given what a
hand calls it and the attribute that is it (`attributes: { align: {
attribute: 'align' }, indent: { attribute: 'indent', steps: ['1', '2', '3']
} }`), and sets it at every paragraph the selection touches, to a value, or
a step up or down the values it goes through (below the first of them the
attribute is taken away). What the attribute does to the page is the
stylesheet's; what it may be is the DTD's, and a paragraph that does not
take it stays as it is.

A list is an element that holds items, and an item is a paragraph with
another name. The editor is given the lists of these documents, each the
element that is the list and the element that is its item, and the element
a plain paragraph is (`paragraph: 'p', lists: { bullets: { list: 'ul',
item: 'li' }, numbers: { list: 'ol', item: 'li' } }`). Switching a list on
makes every paragraph the selection touches an item of one -- one list with
the lists of its kind before and behind --, an item of another kind an item
of this; switching it off, the Enter key in an item without content and the
backspace key at the beginning of an item make the item a plain paragraph
again, in the place of its list, which is parted around it. Not here: the
attributes of a paragraph that becomes an item (they go with its name).

Or an item HOLDS paragraphs, as DocBook's does (`holds: true` with a list):
the paragraph keeps its name, the item comes around it and the list around
that, and goes again with them. The Enter key in an item makes of the
paragraph two and of the item two between them; in the one paragraph of an
item, without content, the list ends. The Tab key makes the item of the
caret the one item of a list in the item before it -- one list with the
list that item ends with --, and with Shift it comes out again: an item of
the list around, behind the item its list stood in, and what stood behind
it there (the items after it, what followed the list) is its own, so that
nothing changes its place in the text.

A table is rows of cells, and the editor is given the elements that are
the three (`table: { table: 'table', row: 'row', cell: 'cell', border: {
attribute: 'border', on: 'yes' } }`). One comes in behind the paragraph of
the caret, so many rows and columns of cells without content -- behind what
holds that paragraph where the document takes no table there, and with a
plain paragraph behind it where nothing follows; a row comes in over or
under the row of the caret, a column left or right of its column, and the
row or the column of the caret goes, the last one with its table. The Tab
key goes to the next cell and selects what is in it, behind the last cell
into a row it makes -- also from a cell of what is no row by its name, the
head of a table that is a row of a name of its own, into which the key
came back from the row behind it and out of which it did not lead
(`Check.test_tab_in_a_head`); the Enter key in a cell breaks a line. A cell stays
where it is: what is selected from one cell into another, or from outside
into one, is not taken out and not typed over. On the page the cells of a
row are paragraphs side by side, which the marks of the page description
show: a click is in the cell whose column it is in, and a line up or down
stays in the column. Not here: cells that span rows or columns, widths of
columns, and what is selected across cells taken out of each.

A table as CALS has it is the same table with more around it, and the
editor is given that too (`table: { table: 'tgroup', row: 'row', cell:
'entry', around: 'informaltable', body: 'tbody', columns: 'cols', column:
'colspec', column_name: 'colname', paragraphs: true }`): one comes in with
the element around it, its rows in a body and its columns counted; a column
comes and goes in the head and in the body alike, the count goes with it,
and so does the element that describes the column -- one like its
neighbour's, without its name --; the only row of a head goes with the
head, the Tab key goes from the head on into the body. A cell may hold
paragraphs: the Enter key in a cell that holds its text itself makes of the
text two paragraphs, and in a paragraph of a cell it is the Enter key of any
paragraph.

A section is a title and what follows it, sections among that (`sections:
{ title: 'title', levels: ['sect1', 'sect2', ...] }`, or one name for
sections that stand in sections of their own name; both, where a document
type has both). The paragraph of the caret becomes the heading of a new
section on the level of the one it is in: that one ends before it, and
what followed the paragraph there is the new section's -- a section IN the
one it is in where that would be left with its heading alone (the editor
looks at that itself: DocBook since 5.1 takes a section that is its title
and nothing else), and an empty
paragraph under the heading where nothing followed. A section goes one
deeper, the last section in the section before it, and the sections in it
with it; or less deep, behind the section it stood in, and what stood
behind it there is its own. The Backspace key at the beginning of a heading
makes the heading a paragraph, and its section goes: what it held follows
what stood before it. A section keeps its attributes through all of that.

A list of terms (`entries: { list: 'variablelist', entry: 'varlistentry',
term: 'term', item: 'listitem' }`): the paragraph of the caret becomes the
term of an entry, with an empty paragraph under it for what is said of it;
in an entry a new entry comes in behind it. The Enter key in a term goes on
to what is said of it; the Backspace key at the beginning of a term makes
the term a paragraph again, and what was said of it follows.

In text that keeps its lines (`verbatim: ['programlisting', ...]`) the
Enter key is the end of a line, as a file has it. Everywhere else the end
of a line of the file and the indentation of the next are what a page sets
them as, one space: the caret crosses a run of white space in one step,
the Backspace key takes it as one, and a click does not leave the caret
inside it. The end of a line with nothing behind it -- a file that is not
indented -- is such a run too: the Backspace key behind it takes the line
end and nothing else, also in the first paragraph of an item, in a heading
and in a term, where the same key at the BEGINNING takes the item out of
its list, the section or the entry away (it took a line end in the middle
for that beginning); and a step by a word goes over it to the word, where
it rested between the two characters a line end is and the word taken away
from there left one of them standing (`tests/web/docbook.mjs`,
`Check.test_word_over_a_line_end`).

Text is found as the caret would step through it (`find`, on and back,
round the end of the document, with or without its capitals): over the
elements that begin and end in it, not over two paragraphs, and not in an
element that comes and goes as a whole. A blank of the text to find stands
for a run of white space of the document -- the end of a line of the file
and the indentation of the next line, which a page sets as one space --,
found whole and never from its middle: a text is found over the end of a
line of its file, as the page shows it, by an editor of either kind and
with its capitals or without; in text that keeps its lines (`verbatim`)
a blank is one blank (`Core.find`, `found_is`, `keeps_lines`). What is
found is selected;
`replace` puts another text in its place, which is in what the first
character found was in (found bold, it is bold), and finds the next --
the end of a line that was in what is replaced goes with it, every other
line of the file stays as it is written --;
`replace_all` does it for every place, but where the user may not change
the document, and is taken back as one. Ctrl+F is given to whoever shows
the editor (`on_find`); the sample page has a bar for it. Not here: what a
stylesheet does not show is in the document all the same -- the text of an
element its rule sets nothing for (DocBook's `info` under the stylesheets
for DocBook, a footnote where they set none) is found, the arrow keys step
into it, and what is typed there changes the document with nothing on the
page: the caret is not drawn then, and the path and the tree are what say
where it is.

Beside the page the editor answers three things a structured document is
asked: its structure (`outline`, the elements in their order and depth --
or level by level, `core.children`: the elements one element holds, each
with how it begins; `path`, those the caret is in; `go_to`, the caret into
one of them), the
attributes an element is declared to have, with their values and, for a
group, the tokens it takes (`attributes_of`, `set_attribute_of` -- the DTD
decides here too), and the document as it is written, with the element of
the caret in it (`source`). The sample page shows the three in a panel.

The elements are seen without a tag in the text: the page stays the page
that prints. An element has an extent on the pages (`extent`): of one that
has lines to itself -- a paragraph, a row of a table, a section -- a box a
page around its lines, of one within a line a box for every line it is in,
of a reference what the stylesheet wrote for it. A view draws it as a frame
over the page, which takes no room (`View.point_at`). And the document says
what it takes at a place -- the catalogue (`catalogue`): at the caret, before
an element the caret is in and behind it, with what stands on both sides
there, asked of the automaton of the content model that decides every step;
of each element whether it takes text and what attributes it must have. An
element of it comes in whole (`make`): with the least it must hold to be
valid, found by the same automaton -- a note with a paragraph, a section
with its title and a paragraph where the document type asks for the title
(the fixture's does, and `docbook/dazy.dtd`; the DTD of DocBook 5.0 asks
for none, and a section comes in as a paragraph), where a model leaves the
choice the
paragraph of these documents (`prefer`; it stays the document's when a
long session is laid on a fresh page, `compact`, where it was forgotten:
`Check.test_preferred_kept`) --, with the attributes given, each where its
declaration puts it whatever order they were named in, so that the file
read again is the same document (`Check.test_made_with_attributes`: two
attributes came in the other way round), the caret in
the first place for text it has. What takes text is at the caret a mark
like any other (`mark_named`). `web/path.mjs` makes of this a row for a
page: the elements the caret is in by name, the frame of the one the
pointer is over, a card of the one clicked -- its attributes as its
declaration takes each, a list for a group and for what refers to an ID,
and what may come in before and behind it -- and "insert", the catalogue of
the caret and of the places before and behind its paragraph, narrowed by
what is typed (the Enter key takes the element of the name typed before
one that only has it in its name: `title`, not `subtitle`). Held by a test that at every place of
a document tries every element its DTD declares: what the catalogue offers
comes in and leaves the document valid, what it does not offer is refused
(`Check.test_catalogue`: 253 places, 36 elements); and through the editor
(`tests/web/docbook.mjs`): of every element the characters that are set lie
in its extent and no other element's do, and what comes in is written,
read again and set as the pages shown. Not here: tags in the text; an
element that must hold one which must have an attribute is named and not
made (in the fixture's document type a figure, whose picture must name its
file; in DocBook 5.0 a `calloutlist`, a `programlistingco`, a `screenco` --
a figure there may be a paragraph and is made); what comes in is the
least, not what a hand would want (a row has one cell).

**The caret stands between elements, too.** A place in an element that
takes no text -- before the first paragraph of a section, between two
items of a list, behind the last chapter of a book -- is where a tag would
stand if the page showed tags, and where an element comes in. No character
shows such a place and no step over characters rests there; the caret is
put there by name. `leave` takes it out of what it is in, to the place
before that or behind it: from text out of the paragraph, from there out of
the element around (Alt+Up and Alt+Down; on a Mac with the Command key
too -- in a view that was made with `leaves`, as the application's is: a
page that embeds the editor and shows no such place has the keys as they
are without Alt). There the arrow keys are steps among the elements, over ONE TAG --
into the element that begins there, out of the one that ends --: left and
right, and up and down, which come into a paragraph on its first line or
its last, at the x a run of such steps keeps. The key of the larger step
with up or down (Ctrl; Option on a Mac) is a step over a whole element,
and with the Shift key up and down select elements one after the other. The page shows the place as a line across
it, in the white between what stands before and what stands behind -- of
the places that share one white (the end of a paragraph, of its item, of
the list, the beginning of the next section) each at its own height, in
the order of the document, and as wide as the element it is in --, with
the two tags it stands between written before the line: the only tags the
page ever shows, and they take no room. `caret()` says it
(`{ page, x, top, width, between: { within, before, behind } }`), and
`between()` the place. **An editor given `stops` rests there by the arrow
keys alone**: a step left or right out of a paragraph, and a step down
out of its last line or up out of its first, does not go into the next
one at once but to the place behind it, or before it, and on from there
over one tag at a time -- into the next paragraph in two steps where the
two stand side by side, in more where elements end and begin between
them. (A step with the Shift key, a step over a word and the keys that
erase go on as ever, and so do the steps up and down among the cells of a
table; the application has `stops`, the sample page not.)
**What the document takes there is shown at once**, the catalogue of the
place in a card under the caret for as long as the caret is there
(`web/path.mjs`): it takes no key until it is asked to -- the arrows go on
moving the caret, and it follows --, the Enter key puts the keys into its
field, a click on a name takes that element, the Escape key sends it away
until the caret stands elsewhere. An element chosen comes in whole, also
one that takes text. Text typed there never becomes text of the document:
it narrows the catalogue, and the Enter key takes the name that is marked
there: the best of what is left, the only one where one is left, or the
one the arrows down and up have marked -- "p", "a", Enter is a paragraph (`View.on_between`; without a page that
shows a catalogue such text is refused and says why, and the Enter key
begins the handles' `paragraph`). The key that erases
selects the element before the caret, or behind it, and pressed again
takes it, if the document can lose it -- an element with no character in
it has nothing to show as selected and goes at once. For who is told the screen the
place is said in words ("Between title and para, in sect1"). **The
structure is a tree beside the pages** (`web/tree.mjs`): a row for an
element with how it begins (of a section its heading), opened a level at a
time -- a book of a megabyte is a dozen rows until one is opened --, and
BETWEEN the rows the places between elements: the pointer over one shows a
line, a click puts the caret there. A click on a row puts the caret into
the element, a double click selects it as a whole, the pointer over it
draws its extent on the pages; the other button of the pointer opens a
menu for the element -- select it, lay an element around it, take its
tags away, or take it out of the document with all that is in it
(`erase_element`: one thing to take back; what the document cannot lose
stays, and the page says why). The tree follows the caret: what the caret
is in is opened and marked, and what was opened to follow it closes behind
it. Held by the package's tests (`Check.test_between`: every place of a
document of DocBook's shape gone through over one tag at a time and back
the same way, 1362 of them, 90 between elements), through the editor
(`tests/web/docbook.mjs`: every place between elements has room on a page,
under the place before it, and its catalogue is that of the place; what is
typed, entered, erased and selected there is written, read again and set
as the pages shown), and among the keys drawn by chance for the two
engines (`tests/web/keys.mjs`). In a book of 314 pages a step between
elements is on the screen in 10 ms, as a step in text is.

**Elements go into a new element, and tags go.** Elements selected as
wholes -- between elements with the Shift key, or one by its row in the
tree -- are laid into an element that comes in their place: a paragraph
into a note, a paragraph and the list behind it into a section. What can
be laid around them the DTD's automaton says, as it says the catalogue
(`wrappers()`: the element the document takes there in their place and
whose own content takes them -- alone, or behind what it must hold before
them, the title of a section; an element that would have to hold
something BEHIND them is none of these: DocBook's list takes a paragraph
before its items and is no list around that paragraph). With elements
selected, that is what the card under the caret shows, named with what
comes in with it ("sect2 + title"), narrowed and taken as the catalogue
is; `wrap_in(name)` lays it around them, as one thing to take back -- the
caret goes into the first place for text of what came in with it, and
where nothing came in the new element is selected. The other way:
`unwrap_element(node)` takes the tags of an element away, and what it
held stands in its place, selected -- where the document takes that there
(the tags of a section do not go: its title would stand among
paragraphs). Both are in the card of an element of the path ("wrap in",
"unwrap") and in the menu of its row in the tree. Held by the package's
tests (`Check.test_around`), through the editor (`tests/web/docbook.mjs`:
written, read again, and set as the pages shown -- with an engine that
keeps, at once) and among the keys drawn by chance. In the book of 314
pages a note around a paragraph is on the screen in a fifth of a second,
and what can be laid around a selection is asked in 10 to 20 ms. Not
here: an element that needs more than itself around them -- a list around
paragraphs is two, the list and an item for each; the handles' "bullets"
does that --, and one a hand would want with more than the DTD demands
(with the DTD of DocBook 5.0 a section comes without a title: that DTD
asks for none; with `docbook/dazy.dtd`, which asks for it, it comes with
one and the caret is in it).

Not here: a
click on the page puts the caret into text, never between elements; the
card under the caret lies over what the page shows there (over the lines
above the caret where the window has no room under it);
elements selected as a whole are copied as their text, and nothing puts an
element with its tags in again; the
tree takes no key, and does not show what is selected; paragraphs
without content take no room on the page, so that several of them, and
the places between them, show at one height (the path and the tree tell
them apart). The caret in such a paragraph is where the first character
typed into it will stand, as high as its line and of the shape of its
text: the engine makes no line for the paragraph and says with its mark
the line it would have (an engine built from a dazzle of 2026-12-24 that
says ten numbers with such a mark; `tests/web/exact.mjs` holds the line
typed into against the line said). Such a paragraph makes no page: behind
the last line a page has room for, the caret stands under that line, and
what is typed there begins the next page -- the engine says with the mark
that the line has no room (an eleventh number, 1), and `caret()` says
`over` then. With an older engine it is as high as a
line of the nearest paragraph like it -- one made for an element of its
name, in an element of the name of the one it is in --, where the pages
have one: the line beside it may be a heading's (it was as high as that).

A document may have parts that are written as texts of their own: a host
names the elements that are such islands (`islands`), and with the caret in
one, the beginning and the end of the document (Ctrl+Home, Ctrl+End) and
everything (Ctrl+A) are those of the island.

Spelling (`packages/dazy/0.1.0/dazy/Spell.scaly`): a dictionary as the free
spelling dictionaries are written -- words with the flags of their rules, and
the rules: endings and beginnings with their conditions, what goes together
into compounds, how capitals and the sharp s are read, where a word is parted
-- is read from its two files, and a word is right or not. The words of the
document that are not right are named with their places (a word goes through
the elements that begin and end in it; what the user may not change is not
looked at), and the page shows them underlined -- but for the word that is
being typed. For a word that is wrong there are suggestions (what the
dictionary says is often written for what, related characters, a character
changed about, too many, missing or wrong, two words; compounds only where no
word of the list is near): the sample page shows them in the context menu,
takes the one chosen as one thing to take back, and keeps a word the user
calls right. An answer is remembered, and so are the words that are not
right: after a step that changed nothing but the text of one element only
the words around it are looked up again -- from the end of a paragraph
before the paragraph it is in to the first one behind it, which no word
reaches across --, after anything else all of them (a step that is more
than text, a step taken back, a dictionary or a word of the user's more,
another rule). In a book of a megabyte that is 5 ms for a key where every
word looked up is 30 to 50; a test gives 900 commands drawn by chance and
holds the words kept against every word looked up after each. There may be
several dictionaries, each for
a language (`dictionary(rules, words, language)`): a word is held against
the one whose language its part of the document says -- with an attribute
the host names (`xml:lang`), the nearest around it; `de` and `de-DE` are
one language where no dictionary is nearer --, a part that says none against
the first, and a part in a language no dictionary is for is not looked at.
Not looked at either: what begins or ends in an element the host names (what
is written in no language of people: code, the name of a file, a listing);
what has a digit or an underscore; and, where the host says so, a word all
in capitals or with a capital behind a small letter (DTD, DTDs, DocBook) --
a word with hyphens is then right when its other parts are (LLVM-based). An
apostrophe before a word or behind it is a quotation mark and no part of it,
and what is somebody's (Wirth's) is right if the somebody is. A word the
user calls right is right in every language. No dictionary of a language is
in this repository, and none is given out with dazy: only the small one of
the sample letter (`tests/data/letter.aff`, `letter.dic`);
`DAZY_DICTIONARY=<path> web/app/build.sh` builds the sample page with one of
yours, and the application is started with those of the machine (below).
The free dictionaries have licences of their own, which whoever gives one
out with a program reads: the English lists made from SCOWL may be used,
changed and given out with their notices kept; the German one (igerman98)
is under the GNU General Public License, version 2 or 3. Held against both
(a dictionary of 50 000 words is read in 20 ms, one of 260 000 in 100 ms; a
book of a megabyte is looked through in 30 ms, in a browser 60 ms with the
marks drawn): of 628 places marked in a standard of 313 pages one was a
slip of the pen -- the rest its own terms, and words a list of that size
has not, which is what the user's own words are for. Not here: grammar; a
word that is right and meant otherwise; the spelling of one country told
from another's but by the dictionary given; what a dictionary asks to be
read otherwise before it is looked up (ICONV, but for the typographic
apostrophe) and its rules for numbers written with letters (COMPOUNDRULE)
are named as not understood. What a file asks that is not understood is named, not passed
over (`spell_unknown`). `tests/web/spell.mjs` holds words, or the word lists
laid out as the tests of the file format are, against a dictionary, and asks
it for suggestions.

What is written is read again as the same document: a new attribute takes
the place its declaration gives it among those the element has, as a parser
delivers them, and the probe works a letter over with every command, writes
it, opens it in a second core and holds the two against each other, the
pages they set included. The end of a line within a text is two characters
to the parser -- the end of a record and the start of the next -- and is
written as the one line end it was read from; one of the two alone, which a
file has only as a reference, is written as a reference.

A document is written as the files it was read from. A tree written as it
stands is one line; a file has lines and indentation, comments, a document
type declaration with its subset, characters written as references or in a
marked section, and it may be many files, one for every external entity.
All of that is kept: a document that was not changed is written byte for
byte as the files it was read from, every one of them, and one that was
changed differs from them where it was changed -- a character typed is that
character, in its line of its file (`tests/web/files.mjs`; held so are a
standard of a megabyte in one file and a language reference in 26). In a
text that changed, the characters it still has are the bytes they were read
from -- a reference stays a reference, a comment stays where it stood -- and
what is new is written between them, a line end that came in as the lines
of THAT file end: in two characters where they do (it was one, the only
such line of its file). That holds wherever those characters stand now:
behind an element that came into the text, in one laid around them, in the
second paragraph of a split, in the paragraph they were joined to, behind
a character typed before the first (`Check.test_source`, and
`tests/web/files.mjs`, there with steps drawn by chance too; the
characters of a text that was cut were written as the tree writes them, a
reference as the character, and taking the step back did not always bring
the reference back). A comment in such a text is written once, behind the
character it stood behind. Not here: text that is cut or copied and put in
again is text that came in, its references written as their characters;
and what is cut off a text that was read through the file of an entity. An
attribute that changed is written
into the start tag as it was read: its value between the quotes it had,
an attribute that is new behind the others, one that went gone with the
white space before it -- the lines of the tag, its blanks and the
attributes that did not change are the bytes they were read as (a tag
with a value that refers to an entity is written anew). An element that goes takes the white space before it along,
a comment before it stays; one that comes in begins a line as its
neighbours do; and one that moved -- a paragraph split in two, text wrapped
in a mark -- is the bytes it was read as, where it stands now. The library
says the files (`file_count`, `file_path`, `file`, `file_changed`); writing
them is the host's. Not here: the files are held for XML in UTF-8 whose
entities hold no markup (an entity that is text, or a file, is held), and no
file is read twice; of a document that is not held so the library says why
and where (`source`), and it is written as the tree alone. An element that
was not read and takes elements only -- a list around its items, a section,
a table -- is written as the files are: each thing it holds in a line of
its own, one step further in (how far a step is the files say); what it
holds that was read is the bytes it was read as. So a paragraph that goes
into a list and comes out again leaves the file it was. A comment before an
element that moved out of an element which is gone goes with it. Not here:
an element that was not read and takes text is written on one line; what
was read stays indented as it was where it stands deeper or less deep now.

**A book of many files is edited as one book, and its files stay its
files.** A file that is ONE element -- a chapter in a file of its own,
with nothing beside it but white space and comments -- is known as that
element's (`file_of(node)`; the rows of `children()` say it, and the tree
shows the file's name at the end of the row). Such a file goes where its
element goes: chapters laid into a part stand in the part as the
references to their files, and the files are not touched; a chapter that
comes in behind one comes in behind the reference, in the file around it,
not in the chapter's file. An element becomes a file of its own
(`file_split(node, name)`, the name a path from where the document lies:
`chapters/scope.xml`; an element among elements -- not the document
element, and none that stands in text): a reference stands in its place, the document's own
file declares the entity in its document type declaration -- behind the
others and indented as they are, in a subset it gets if it had none --,
and the element with all in it is the new file, byte for byte what it was
where it stood. And a file stops being one (`file_join(file)`): what it
held stands where the reference stood, and its declaration goes. The two
are each other's way back: a chapter made a file and taken back leaves
every file as it was read. A file is named anew (`file_rename(file,
name)`): its declaration names the new path, the reference stays as it
is, and the application moves the file when the document is saved -- never
onto a file that lies there. An element that is a file and is taken out
of the document takes its reference along: the file is no part of the
document then (`file_live`), is not written any more, and lies where it
lay -- and the step taken back, it is a part of it again, as it was read.
And a file that lies there comes into the document
(`file_include(holder, at, name)`): a reference to it at a place between
elements, declared if it was not -- the application reads the file, the
document is opened anew with it, and it is refused where there is no such
file, where it is a part of the document already, and where the document
does not take there what the file holds. None of these is a step of the document -- the tree
is the same, no page is set, and nothing is taken back with it: the files
are written as they would then be and read again beside the tree, as they
are when a document is opened, so what the library holds afterwards is
what it holds of a document read from those files, and it says no if they
would not be this document. In the tree they are in the menu of a row ("a
file of its own", which asks for the name and proposes one beside the
files of the neighbours, "no file of its own", "name its file anew", and
"a file behind it", which offers the files of the directory that read as
XML); the card of an element in the path has the name of its file, to be
written anew there, and the two commands that make and end one. A file
that holds more than one element is shown at the element it begins with,
its name followed by an ellipsis (`file_begins`). The application writes
a new file when the document is saved -- the new file first, then the
files that refer to it -- and never where a file of that name lies. A
standard of a megabyte is split into its 13 chapters in a third of a
second, and opened from its 14 files it is the same document
(`Check.test_source_modules`, `tests/web/files.mjs`, `tests/app.mjs`). Not
here: a file that holds more than one element, or text, is nobody's -- it
is written as it was read, and an element of it that moves is written
where it stands, into the file around it; a file that stopped being one,
or went with its element, lies where it lay: neither the library nor the
application deletes a file; the element in its new
file keeps the indentation it had where it stood; what was erased before a
file came or went and is brought back by taking steps back is written as
the tree writes it, not as it was read; a file that is brought in is
declared under the name of its file, and what was done before it came
cannot be taken back.

A text is edited where it lies (`app/`). The directory it lies in is read
into the two libraries -- every file of it but what is large or no text: a
book's DTD, its stylesheets with all they include, its figures --, the
document is set, and the save button or Ctrl+S (Cmd+S) writes the files
that changed back where they were read from. Nothing is uploaded and
nothing downloaded. A file another hand has written since it was read is
not written over: that is said, and it stays as that hand left it. The
program listens on 127.0.0.1 alone and answers only a request that names it
by that address; it writes only for its own page, a file that is there
only as that file, a new one -- a part of a document that became a file of
its own -- only where none lies, and reaches nothing whose name begins
with a dot. A file is handed out as itself: one of the same name with
`.gz` or `.br` behind it, lying beside it, is another file of the
directory and not its packed form -- a browser, which says with every
request that it takes those codings, was given that other file for a
chapter; the same holds for a dictionary, a file of patterns and a font
(the page's own files may lie beside their packed forms and are handed
out so; `tests/app.mjs`).

A directory is opened as an editor of code opens one, worked in, and
another opened (`app/serve.scaly`, `app/page/local.mjs`). `dazy` without
a directory starts with the page of what there is to open: the
directories opened last, and "open a directory …". THE USER CHOOSES A
DIRECTORY, NOT THE PAGE: the page asks for one and the program shows the
system's own dialog (on a Mac; elsewhere the page says to open it from a
terminal), and `dazy <directory>` typed in a terminal, where a program
already runs, hands the directory to that one and says the address there
-- as `code .` does. A path is taken only from a program of this user:
such a request carries a secret the running program wrote into a file the
user alone reads, and must not say that it comes from a page; what the
page can name is a KEY, and a key stands only for a directory that was
opened so. Every open directory has its key in the address (`?d=`), and
what the page asks of a directory it asks under it: ONE DIRECTORY A
WINDOW of the browser -- another is the same window going there, or a
second beside it, each saving into its own. In a document the button with
the directory's name shows the same list. Where something was changed
and is not saved, LEAVING IS ASKED ABOUT FIRST, in a line of the bar:
save and go, go without, or stay. A DIRECTORY SAYS ITSELF WHAT IT NEEDS:
its settings (`.dazy/settings.json` in it: `document`, `stylesheet`,
`declaration`) are read with every opening, behind what is named when
the program is started; where no stylesheet is known the page offers the
stylesheets of the directory -- those that write HTML or XML and make no
pages last, and said to; where one of them is what the directory is set
with, a line of the bar says so and leads back to the list --, and the one
chosen is written there, once
(a directory whose only stylesheets are those of a copy of the outfit for
DocBook is set with that copy's, and nothing is chosen or written; one
that has no stylesheet at all is set with one made from the document
type, "A stylesheet made from the document type" below);
where no document is named the one the directory has is opened, of
several the one this browser had open there last, else each is a link.
The settings are the program's to read and write and are not among the
files a directory hands out. What is the machine's is not a
directory's: the dictionaries may be named in the settings of the user
(`settings.json` under `$XDG_CONFIG_HOME/dazy`, else `~/.config/dazy`:
`{"dictionaries": {"de": "/path/to/de_DE"}, "hyphenation":
["/path/to/patterns"]}`), behind those named at the
start; there the program also keeps the directories opened last
(`directories`, twenty) and, for the user alone, where it listens
(`instance`). The list is one program's at a time (a directory beside
it, `directories.turn`, is the turn; it is given back by the program that
has it and by no other, and one left by a program that died is known by
its age -- two seconds --, taken away by whoever finds it so and asked
for anew, so that of several who find it one has it): of several programs started at the
same moment none loses its directory -- two started together had both
read the list before either wrote it --, and a program says the directory
it was started with among those opened last whatever became of the list. A program given a port of its own (`--port`) neither asks
the one that runs nor takes its place, and its address is the directory
it was started with, as before. An option the program does not know, and
one that lacks what it names, is said with how the program is started and
ends it with the status 2 -- it was taken for the name of a directory, or
of a document; a directory whose name begins with two hyphens is named
with a path (`./--name`). The system's dialog is asked for and taken in one
step, so two requests that come at the same moment do not open two. Held in `tests/open.mjs`, which starts
the program itself -- six at once, five times over, and six where a turn
was left, and one beside a turn that is held --, and in a browser
at copies of two books. Not here:
the dialog on a system that is no Mac; a directory taken off the list of
those opened last (one that is gone is not shown); a document or a
stylesheet chosen from within a document, and settings cleared -- the
file is edited by hand; which document was open last is the browser's
memory, by the address of the program, and gone with another port; and
the real dialog was never driven by a test -- its answer is given there
(`DAZY_DIALOG`), at once, so no test holds a dialog open while a second
request comes: that the second is told so (409) is read in the program
and not held.

**The handbooks are in the application.** A build lays the three books of
The dazy Book beside the page as pages of HTML (`app/build.sh`:
`book/tools/set.sh html` into `page/help/`), and the page has an entry for
them: *help* in the first row of its bar, the key F1, and, where no
directory is open and the page has no bar, a line under what there is to
open. They open in a tab of their own, read from the program on this
machine and not from the web, and the keys stay where they were. THEY OPEN
AT THE CHAPTER ABOUT WHERE ONE IS: the part of the page that has the keys
-- the stylesheet beside the pages, the index, the bar a text is found
with --, else the part the pointer rests on (so the structure too, which
never has the keys: a click on a row leaves them in the text), else a
panel that was asked for (the index, the stylesheet; that the structure is
shown says nothing, a wide window begins with it), and at their first
page else; with nothing open yet, at the chapter on starting the
application. Which place is which page is said in ONE table (`PLACES` in
`app/page/help.mjs`: IDs of the books, a section behind a `#`), and
`tests/help.mjs`, in `tests/app.sh`, holds every line of it against the
books of the tree and against the pages of the build -- a chapter given
another ID fails a test, not a click. The program hands the pages out as
it hands out its page; no route was added, and a file `help/index.html`
of a directory that is open is that directory's as ever. The pages of a
set in another language lie under `page/help/<language>/` under the same
names -- the German ones under `page/help/de/` --, `page/help/help.json`
says which languages there are, and the page opens the handbooks in the
first language the browser asks for that is there, in English else. A
build has them in every language the tree has the books in, or it has
none; a set in another language may hold fewer books than the English
one, and a place whose page that language has not opens the English
page. THE PDFs are not in an archive: the first page of the handbooks of
a release, and the first page of each book, lead to the files that hang
on that very release, the pages of each language to the files of that
language -- `-user.pdf`, and `-user.de.pdf` from the German pages
(`DAZY_HELP_PDFS` of the build; `tools/release.sh` names its own and
looks for the address of every book of every language in what it built),
and a build that is no release names none. The engine that
sets the pages is the program `DAZZLE` names, else the engine the build
has anyway, run under node (`dazzle.wasm` with dazzle's `run.mjs`): the
same pages, byte for byte, in 3.5 s and in 5 s for the 77 pages of the
English books.
A build that cannot set them -- no node that starts and no `DAZZLE`, no
python3, a book the engine says an error of -- says so in one line and
goes on: its page has no entry, and the key is the browser's.
`DAZY_HELP=no` leaves them out on purpose. Driven in a Chrome without a
window: the entry and the key from a document, with the keys in the
index and in the stylesheet, with the pointer on the structure, from the
bar to find with and from the page of what there is to open; the search
of the handbooks in their tab; a browser that asks for German at a page
that has the pages twice; a build without them. Not here: help for the
element the caret is in, for a button or for a message of the bar; a
choice of the language in the page itself (the browser's languages
decide, and every page of the handbooks leads to the same page in the
other language); the PDFs of a build that is no release; the handbooks
on the pages to try dazy on (their page is the application's without a
program, and its entry stays hidden).

A file that changes in the directory while its document is open -- another
hand wrote it, a program did -- is noticed and taken in: when the window
gets the keys again, and every two seconds while it is seen (the files are
asked for their sizes and the times they were written). A file of the
document that was not changed here is taken as it lies there; one that was
changed here too is brought together with what lies there, line by line
(`app/page/merge.mjs`: what each hand made of what both began with) -- what
was typed stays, the caret stays in its element, and the document is one
that is changed, to be saved. A part in a new file comes in with the
document that now names it. Where both hands changed the same lines, each
its own way, what lies there goes before what was typed here: those lines
are as they lie in the directory, the rest of what was typed stays, and
the bar says in which file that was, until the next key. Where the two
hands brought together are no document, that file is taken whole as it
lies there, and that is said. A file of the document that is gone from
the directory is said, too: the document has it, and saving writes it
again. A stylesheet or a picture that was written is taken as it lies, and the pages
are set again without the document being opened anew. What lies there and
is no document that opens and sets is not taken in. What the bar says of
it is a line: of many files that came in at once -- a copy of the outfit
written anew, a book made again by a script -- it names the first three and
how many more (what was lost is named up to eight), with all of them for
the pointer that rests on the line, and the line never grows over the
pages. A chapter written into
a book of a megabyte from outside is on its pages within three seconds, up
to two of them the waiting for the next look. Not here: where a file of the
document is taken in, the document is opened anew, and what was done before
cannot be taken back any more; what was typed into lines the other hand
changed too is gone with them and kept nowhere -- there is no "mine" to
choose.

The PDF button writes the document as it stands -- saved or not -- beside
its file, under its name (`book.xml`: `book.pdf`): the engine that set the
pages shown writes it, from the same text with the same stylesheet, so its
pages are those pages; for the book of 314 pages that is 15 MB in 1.8 s,
byte for byte what the engine writes of the files once they are saved. It
is written only beside a document that is there.

The pages are set with the fonts of the machine. The program says the font
files that lie where the system keeps its fonts (`dazy --fonts <directory>`
names a directory in their place, `--no-fonts` none), and the page lays
before the engine those of the families the stylesheets of the directory
name, and of the faces the engine takes where a family is missing or lacks
a character -- Times New Roman, Arial, Courier New and the like --, read
through the program and never written; the canvas draws with the same
files. So the pages are those an engine started on this machine sets, and
the PDF embeds the fonts: of a standard of 313 pages it is 17 MB, written
in 1.9 s, byte for byte what `dazzle -t pdf` writes of those files on this
machine. The line under the bar says the families taken; `?fonts=standard`
sets with the standard fonts, which have no file, and so does a machine
that has none of the families. `tests/app.sh` sets a page with a font
file and holds that its PDF embeds it: with the two synthetic fonts of a
few letters in `tests/fonts` (the ones dazzle's tests set with), so that
it is held wherever the tests run -- also against an unpacked archive on
a machine of a release, which has no dazzle; without them that part is
SKIPPED by name. Not here: a family is found by its name
between quotes in a stylesheet and by the name of its file -- one a
stylesheet puts together, or a file named otherwise than its family, is
not taken; a font file of more than 12 MB is left; nothing notices a font
that comes to the machine while the page is open.

Where the directory has more than one document -- an XML file with a
document type declaration --, the name in the bar is a list of them, and
another one is opened in the place of this one. Ctrl+F (Cmd+F) finds and
replaces (`web/find.mjs`, the bar of the sample page). A command the
document does not take says why in a line: which element does not take
what there, and what it takes (`book takes no text there -- it takes
title, subtitle, info, ...`; `Core.refusal()` has it as `missed`, from the
automaton of the document type; said of THAT refusal also where the
content is declared as characters alone and there is no model to ask, where
what an earlier refusal had named was said again:
`Check.test_refusal_said`), that something refers to what would go,
that this is not to be changed. What a declaration takes at a place is
said with what is most likely meant first -- text, what the document has
already, what the handles call a paragraph or a section, what holds
paragraphs --, eight names of it and how many more there are (the whole
list is the line's tooltip); and a command that goes a level deeper or
less deep says why it does not: an item goes into the item before it and
this is the first of its list, no section stands before this one, a
section is in no section, what is selected reaches over cells of a table
(`Editor.declined` names the command, `on_refused` is told it as `asked`).

The keys are in the text from the moment a document is shown, and stay
there: a page just loaded and a book just begun take what is typed at
their first place, with the caret seen; the Tab key in a paragraph that
is neither an item nor a cell does nothing (`tab_stays` of the view: a
host's Tab goes on to the next thing of its page); a click on a button
that is grey, or on the bar beside its buttons, the menu of a misspelled
word asked for with the pointer and closed with the Escape key, and the
list of references closed without a choice leave them where they were;
and the Enter key behind the switch of the find bar finds. A page up or
down goes as many lines as the fullest page of the document has, less
one (it counted the lines of the FIRST page, which in a book is the title
page: the keys went one line and the window a page -- for a host too).
The end of the document (Ctrl+End, on a Mac Cmd+Down) is the end of its
text, though a footnote stands under it on the last page. In the
application, what is copied as text is as the page sets it (`flowed` of
the editor, `Session.be_flowed`): the end of a line of the file and the
indentation of the next are one space, none stands at the ends of a
paragraph, text that keeps its lines keeps them, and a reference is the
text the page shows for it (`Geometry.written`) -- as text and as HTML; a
host's editor copies as the file has it, as before
(`Check.test_copied_as_set`). The clipboard carries more there
(`carries`): code, tt, kbd and samp of HTML come in as the mark `code` of
the handles, sub and sup as theirs, and go out so; the text of a link
comes in as the element the handles name for an address (`address`:
DocBook's `link` with `xlink:href`) where the document type has it, and
as text where it has not -- one element over exactly that text, whatever
marks it has in it (the place before its first character is kept through
what the marks do; a link with bold text in it began some characters too
early), and what is copied of such an element goes out as `a` with its
address. The Enter key in a heading behind which the
document type takes no paragraph -- the title of a book -- goes on to the
next place for text behind it, the title of the first chapter (`onward`;
nothing is made: a book without a chapter refuses the key as before). An
address written out is no text of a language (`ignore`: `addresses` of
the spelling -- the word before `://` and what follows up to the next
white space), and a word does not reach into an element that is shown
only by a switch (the word before an index term and the term's first
word were one word). In a window narrower than a page the pages are
scaled to fit, down to seven tenths, as they are beside the stylesheet.
Held in `tests/web/walked.mjs` -- each switch against a host's editor --,
`tests/web/notes.mjs`, `tests/web/shown.mjs`, `Check.test_copied_as_set`
and `Check.test_spell_addresses`, and looked at in a browser. Not here: the
text of a link put in where text goes on as the character before it is
(an editor without `exact`) is text; a page up or down in a
book whose pages differ much in their lines is not the page the window
goes.

Words are parted where the stylesheet asks for it and the program has
the patterns of the language: it is started with the directories they
lie in (`dazy --hyphenation /path/to/patterns ...`, or `"hyphenation"`
in the settings of the user) -- `hyph-<language>[-<country>].pat.txt` and
the `.hyp.txt` beside it, as dazzle reads them from the directories
`DAZZLE_HYPHENATION` names; of two files of a name the directory named
first has it --, says them to the page (`GET /hyphenation`), and the page
lays them before the engine and names their directory in its environment:
the pages, and the PDF, are those the command line sets with these
directories. The line under the bar says for which languages patterns are
there. Of many, those of the languages the documents name (`xml:lang`,
`lang`) are taken first, and as many of the others as 12 MB hold;
`?hyphenation=none` sets without. No patterns are in this repository --
each language's are somebody's work under a licence of their own --, and
`tests/app.sh` writes a handful for a language that is none. Not here:
patterns that come to the machine while the page is open; the spelling's
dictionaries and the patterns know nothing of each other.

Spelling in the application: it is started with the dictionaries of the
machine, each for its language (`dazy --dictionary en=/path/en_US
--dictionary de=/path/de_DE ...`: the two files `/path/en_US.aff` and
`.dic`), which lie where the machine keeps them, not in the directory, and
are handed to the page to read and not to write. What is not spelled as the
dictionary of its language has it is marked; the other button of the
pointer on a marked word shows what might be meant, and "is right". A word
called right is kept while the page is open -- and written into `dazy.words`
at the top of the directory that is open, a word a line, if that file is
there: the words are the directory's, one list for the documents in it
and in its subdirectories, read with the next document that is opened. `?language=` names the language of what
says none; without it that is the first dictionary's.

A book is held so: of its pages only those near what the window shows are
drawn (a book has hundreds, and the picture of one is megabytes). The
engine runs in a worker beside the page, so a setting -- seven tenths of a
second for 314 pages -- holds up neither the keys nor the window; and a
hand that types faster than a page is set does not wait for the pages
between: what is typed is in the document at once, and the page is set for
the last key of a run. A click, a step up or down, anything that reads the
page waits for the page of the document as it stands.

**Those are options of the view, and a view that says nothing has none of
them** -- a page that embedded the editor before they came gets what it
had: `new View(editor, container, { near, patience, leaves })`.
 - `near`: only the pages near what is seen are drawn and said beside
   their canvas, the others keep their room. `true` is near what the
   WINDOW shows; an element is near what THAT element shows, for pages
   that scroll in a container. Without it every page is drawn and said,
   wherever it scrolls.
 - `patience` (milliseconds): in a run of commands that is not waited for
   the pages are set and the screen brought up to date after the last of
   them, and in a run that does not end every so often; `on_change` is
   told then. Without it -- 0 -- the pages are set, the screen is up to
   date and `on_change` is told after EVERY command: one call a key.
 - `leaves`: Alt and the arrow up or down (on a Mac Option+Command) take
   the caret out of what it is in, to the place between elements -- for a
   page that shows such a place (`.dazy-gap`, `.dazy-gap-line`,
   `.dazy-gap-tags` have no style of the editor's own) and offers what
   comes in there. Without it the keys are what they are without Alt.
The application and the sample page set all three. And whatever the view
is drawn with -- its `scale` -- may be changed in a command: a scale that
is another draws every page anew at the next turn, and so does
`view.stale = true`. Held by `tests/web/hosted.mjs`, which drives a view
that says nothing, over an observer of what is in sight that it must not
ask: every page drawn and said, every page anew at another scale,
`on_change` after each of five keys that are not waited for, the key with
Alt the key without it, the Tab key left to the page it is in -- and each
against a view that sets the option (`tab_stays` for the last).

And not the whole book is set for a key. The engine is kept as dazzle's
`Session` keeps it: the stylesheet is read once; the pages are said one
by one, and only those that are other than they were are read, their
places found and drawn; and where nothing changed since the pages were set
but the text of one run of an element -- the core says so (`typed`) -- the
engine sets the key from the pages it kept, without the stylesheet and
without the document. And the places of a page -- its lines, the edges of
the characters in them, where its elements begin -- are kept with the page
and found again only for a page that is other; what is decided across
pages (which showing of a text is its place, the lines of an element, the
rows of cells) is put together from them for every key. A character typed
into that book of 314 pages is on the screen 51 ms later -- 37 of them the
engine's, 14 the page's; 55 ms with a dictionary of its language -- where it
was 1.1 s; twenty keys in a second and
a half are one setting of a key. Such
pages are what they are if the stylesheet makes of the new text what it
made of the old: when the hand has rested the whole document is set behind
it, and says what they are (`Editor.loose`, `settle`). HOW LONG it must
have rested is by what that setting costs, for a key that meets it waits
for it, and a writer stops for a second between two words all the time:
seven tenths of a second where the document is set in less than a fifth of
one -- a letter is set in thirty milliseconds --, else four times the
setting where only text was typed and twice where an element came or went
(what counts on behind it is the old number until then), ten seconds at
most (`rest_of` in `app/page/desk.mjs`, by `Editor.whole_ms`, what the
last such setting took). In a book whose setting takes 1.6 s a key behind
a second's rest waited 1.65 s for it; it is on the screen in 45 ms. And a
change the engine answered by setting the whole document itself -- it
does so to give its memory back, the first change of a session and one in
five or six after it -- leaves nothing to settle. Held against each
other, in `tests/web/keys.mjs`: 400 commands
drawn by chance given to an editor whose engine keeps and to one whose
engine sets the whole document every time -- the pages of 204 keys set
from what was kept, and of 49 changes that were more than text, were the
pages of the whole document 270 times of 306 before it was set (the
others, each counted for every key until the document was set: the line
of a chapter in the table of contents and the page it names, the number
of an item behind one that came in, the text of a reference to a heading
that changed, the row of a cell that got its first character and is
still marked as an element a paragraph was made for, see below) and
every time after it, and the
places kept with the pages were after every command those of every page
worked out anew. A step taken back or taken again is
such a key where it is text of one run that comes back -- the characters
typed since the hand last rested go back in a tenth of a second and not in
eight. A key that leaves an element without content is no such key: a
stylesheet makes of an element without content another thing than of one
with another text -- the cell of a table gets its paragraph from the rule
of its row only while it holds text --, so that element is styled anew,
as a change that is more than text, in what it is in. One that gives an
empty element its first character is given to the engine as a key all the
same: an engine of 2026-12-25 sets it from what it kept where the
stylesheet made a paragraph for the empty element -- the first key
behind the Enter key, 38 ms in a book of 558 pages where the whole book
was set for it, 1.9 s --, and where it does not (a cell, the first
paragraph of an item; any such key with an older engine) the element is
styled anew like the one that was emptied. And the first character of a
run that was empty beside other content -- before a phrase a paragraph
begins with -- or of one that shows in pieces, which the engine does not
set from its pages either, is said as the content of its element with no
element come or gone (`changed`), and the engine makes that element
anew: the whole document is set for a key only where the engine refuses
that too. Whatever the engine answers to a key or to a change that is not
"set" means that -- the whole document is set --, and never an error: a
stylesheet that says at the foot of a page how many pages the document has
makes the engine run the document twice and keep nothing a key could be
set from, and every key in such a document was a thrown error where it is
a setting now (`tests/web/keys.mjs` types into such a book). And a key that changes more than text -- the Enter key, a mark, an
element that comes or goes, and such a step taken back -- is not the whole
book set either: the core says what of the document is another (`changed`:
the content of ONE element, and in it the elements that came, went or
stand in another now; every other element is the one it was), and the
engine sets the changed document with what it kept of the one before --
that element is styled by itself, with what its rule found when it was
styled last, no rule of an element around it is evaluated, and what did
not change in it is taken as it was made (a title, which the rule of its
section sets as the heading, in a mode: the section is styled so, and a
mark laid in a heading is on the page with the key). And the pages behind it, which
are the same but for the indexes of their elements, are not said by the
engine and not read again: the editor moves the indexes in the pages it
has, in the places it kept of them and in what it knows of the
paragraphs. The Enter key in that book is on the screen in a fifth of a
second, where it took nine tenths. Such pages, too, are what they are
until the hand rests: the number of an item behind one that came in, the
table of contents, and what refers to a heading from elsewhere, are the
old ones till then. How far a key reaches is held in a book of 168 pages
(`tests/web/far.mjs`): a character, the Enter key in a section and in a
chapter, the first character of a new paragraph, a mark in a paragraph
and one in a heading, an element laid around a paragraph and its tags
taken away, and the steps back -- the engine says one or two pages for
each, and never the book. And a hand that does not rest
(`tests/web/changes.mjs`): the Enter key and the key that takes back in
turn, a hundred and twenty times beside DocBook's document type, with the
whole document never asked for between them -- each is set with what the
engine kept, the file is what it was, and the pages behind them are the
file's (an engine before 2026-12-24 set nothing after sixty-five). Not here: that fifth
of a second is the document written and read whole, and the layout from
the first page; one key in some
hundreds makes a line more that moves lines to other pages, and takes twice
as long as the others (127 ms where 17 pages are other); a text shown
where the stylesheet makes a string of it (a title in the contents of some
stylesheets) follows when the hand rests.

**And the page does for a key what the key changed, not what the book
is.** The engine sets a character typed into a book of 558 pages in 6 ms;
the page around it took 180 more, in a book whose chapters are files of
their own, and none of them for the key:
 - **Which files would be written** is said after every command (the bar
   says "changed"), and the core writes a file from the whole tree -- so
   fifty files were written for every key, 150 ms. A step now says which
   file it is written into where that is one file for certain -- the text
   of a run, an attribute, a step among the content of an element in
   which no element lies that is a file -- and "any of them" otherwise
   (`Core.touched`: a number for each file that is another when the file
   may be); the texts keep what they found of each file and have the core
   write only one that was written into (`Texts.changed`). Asked as after
   every key (`{ soon: true }`), a file that is changed already is not
   written at all -- it is said changed, which a character typed and
   erased again makes more than there is, and 400 ms after the last key
   it is asked for sure.
 - **What the pages say to a screen reader** was worked out for every
   page, and written for those in sight: of a view that draws what is near
   (`near`) only those pages are read, with the one before and the one
   behind each (`only` of `page_blocks`: a word divided at the end of a
   page is read on that page, a paragraph that goes on is said to).
 - **A paragraph that went** was looked for on every page after every key;
   it is looked for where a page that is other marked one before and does
   not now. **The indexes of the elements** behind a paragraph that was
   split are moved on the pages that name one of them, not on the three
   hundred before it (`shift_page`). **Which runs of a line are places of
   the document** is kept with the runs, and the lines of a page are
   filled with theirs anew only where that changed: the page the key is
   on.
What is left of a key beside the engine's part is the places put
together across the pages -- the maps of every element's runs, marks and
lines, made for every key -- and the one page drawn. Measured in a headless
Chrome at copies of two books, the caret in a paragraph of the middle,
`view.run(() => editor.insert(c))` twenty times: the book of 558 pages in
47 files (its engine 6 ms a key) 185 ms before and 22 after; the Enter
key 300 and 130 (the engine's 90: the document written and read whole),
the key behind it 190 to 275 and 22 to 33, two paragraphs made one 290
and 125; a book of 275 pages (7 ms) 85 and 17, 147 and 76, 88 and 19,
148 and 75. `tests/web/work.mjs` holds it by COUNT, which is the same on
every machine: in a book of 67 pages in 49 files, held as the application
holds one, a character, the Enter key, the key behind it, two paragraphs
made one, a step taken back, a mark, the first character before a phrase
-- for each the pages the engine says (one or two), the pages the
geometry works out and those whose lines it fills (the same), the files
written (one; none for a step of the caret, none for a key in a chapter
that is changed already), the canvases drawn (no more than the pages
said), the pages read for a screen reader (five), and never all the pages
looked through; and after each of 110 commands drawn by chance -- among
them a chapter that is a file taken out and brought back -- the files
kept as changed are those found with every file written. Not here: the
places across the pages are not kept from one key to the next; a file is written from the
whole tree, not from its element; the first change of a session, and one
in five or six, is a setting of the whole document in the engine, 1.7 s
in that book.

**The application's bar is out of the document type: every button is an
element, by the name its declaration gives it** (`web/elements.mjs`). A
document type takes more in a paragraph than a hand looks through --
DocBook 147 elements, 83 of them with text --, so the buttons are the
elements the document USES in text, the one used most first (`used()`: 20
in a language reference, 9 in a standard), and a field beside them takes
any other by its name, narrowed while it is typed and taken with the Enter
key or by a click on its name in the list; an element taken so is
one the document uses, and has its button. A button lays its element over
what is selected, or takes it from it -- the element alone, whatever its
attributes (`mark_element`); with nothing selected, what is typed next is
in it. It is pressed where the caret is in such an element, and it cannot
be pressed where the document does not take the element: that is asked of
the document type's automaton at the caret after every command (in an
`emphasis` no `programlisting`, between elements none of them). What an
element is besides its name are its attributes, and they are set in the
card of the element: an attribute the document uses on such elements has
its field there at once, and offers the values it has in the document
(`values_used`) -- an `emphasis` is made strong by its `role`, chosen
among those the document knows; no button stands for an element with a
value. An element that is nothing without an attribute is asked for it
before it is laid, and laid with it in one step (`asked` of the handles:
an `olink` for `targetdoc`, `targetptr` and `localinfo`, a `link` for its
`linkend`); and the one element that is all that is selected -- the one
just laid over a word -- is named in the row below with those it is in,
its card a click away. A command that leaves a document the stylesheet
does not set -- a link without what its rule links by -- is taken back
as if it had not been given, nothing of it left to take again and the
selection what it was before it (`revoke`), and the engine's message is
said in the bar (`View.on_unset`), where the page stood with a changed
document and its old pages. What a hand does to more than one element -- paragraphs the items
of a list, a section begun, a table -- stays a command of the editor,
and its button says the element that comes: `itemizedlist`, `sect1`,
`varlistentry`, `informaltable`. The bar has two rows: what stands in a
line of text -- the elements laid over text, the field for any other, a
reference -- and under it what is done to paragraphs and around them. A document of any type has this bar; one
with a `dazy.json` beside it, or opened with `?bar=handles`, has the bar
out of the handles instead (`web/bar.mjs`: "bold" for an emphasis with a
role -- for a page that keeps the document type out of sight; a host's
bar is that one, and nothing of it changed). Held through the editor in
`tests/web/names.mjs` and by `Check.test_used`. Not here: an element
that stands in text and takes none (a reference, an equation) has no
button -- it comes in through the catalogue of the caret, a reference
through its list; the
field offers what the document takes at the caret, not what it takes over
all that is selected; what a stylesheet needs of an element is known only
when it has refused it -- the handles name what to ask for, the
stylesheet is not read for it; where what is selected reaches into other
elements, the pieces of an element laid over it come without the
attributes asked for.

**Every place in a line is its own, for an editor that is told so**
(`exact`; the application's is). Where an element in a line of text
begins or ends, one point of the page is more than one place of the
document: behind the 2 of H<sub>2</sub>O in its `subscript`, and before
the O outside of it. An editor not told so puts the caret at one of them
and types as the character before the caret is -- which is what a hand
knows from a word processor, and no way to type before the O without a
button. One that is: a step of the caret rests at every tag in the line
-- behind the H, into the subscript, over the 2, out of it, over the O
(`Session.move_on`: a tag is a thing to cross, as a character is) --, a
click puts the caret into the element of the character whose half it is
in, what is typed stands where the caret is, and the buttons and the row
of the path say where that is. And the caret shows it: as high as the
text of the element it is in, where that text stands -- small and low in
a subscript, high in a superscript, large in a heading --, slanted
where that text is and heavier where it is bold (`caret`: `ink`). An element switched on with nothing
selected COMES IN EMPTY, the caret in it (`mark_element`;
`Session.lay_hollow`): the engine says with the mark of an element in a
line how it sets its text -- the size, the baseline, slanted or bold, also
of one that has no character yet --, and the caret is slanted in an
emphasis the moment its button is pressed, before anything is typed. What
is typed is in it, one thing to take back with its coming, until a step
takes the caret out of it; and left empty it goes again as if it had never
come -- when the caret goes elsewhere, when its button is pressed again,
before any other change, when it is taken back while it lies, and before
the application saves (`rest`: it is nothing to write) -- with nothing
left to take back or to take again. A mark of the handles switched with its key does the same
(`toggle`): Ctrl+I lays what the handles call italic, Ctrl+B what they
call bold -- for DocBook an `emphasis` with the `role` that makes it
bold --, and in bold text the caret is heavier; both, and the two
elements lie one in the other, the caret slanted and heavy. THE CARET
FOLLOWS THE BUTTON THE OTHER WAY TOO: a mark switched OFF where the caret
stands in its text is PARTED there (`Session.place_part`) -- its element
split at the caret, the caret between the halves, in what it stood in
besides: bold switched off in text that is bold and italic leaves the
caret in the emphasis around the two halves, slanted and no longer heavy
--, and caret, buttons and the row of the path say at once how what is
typed next will be set, because the place it will stand in is there. No
style is guessed: the shape is that of the text of the element the caret
is kept in, and where that element has no text of its own to say it --
an emphasis that a bold one fills -- it is parted too and laid again
empty between its halves, of which the engine says how it sets its text;
with the first character typed its halves are one again around that
character. At the END of a mark's text nothing is parted: the caret goes
out of the mark, and switched on again right behind a mark, or right
before one, it goes into that mark instead of laying a second beside it.
Several switches are ONE place, made anew from where the caret stood for
each, so that a mark switched twice is the document as it was; and the
place goes as the empty element goes -- the halves one again, nothing to
take back or again -- when the caret leaves without a character typed,
when it is taken back, before any other change and before the
application saves. Typed into, it is one thing to take back with its
text. An element switched by its name does the same. A step that extends the selection
takes a character every time, and so does a step over a word. Held in
`tests/web/exact.mjs` and by `Check.test_moves` and
`Check.test_marks_of_a_kind`. Not here: two places
whose text is set alike -- a `phrase` in a paragraph -- show the same
caret, and only the row of the path tells them apart; an element without
a character that stands in the document has no place in it for the keys,
as before; in a PARAGRAPH all of whose text is in elements -- one that is
a single emphasis -- the caret between the halves of a parted mark has
the shape of the character it stands at, since the paragraph shows no
text of its own; the first step of the caret out of a place made for
what is typed next takes the place away and leaves the caret where it
stood before the mark was switched. (While such a place lies, or an
element laid empty, the application does not say "changed" for it and its
save button stays as it was: the place is nothing to write.)

**The card of an element opens at the element** (`on_context` of a
`View`, `card_at` of the path's bar; the application's page has it). A
click with the other button on a page puts the caret there and opens the
card of the innermost element it is in, where the pointer is -- over it
where the window has no room under it --, with the keys in the first of
its attributes: on a `uri`, the address is typed and taken with the Enter
key. The menu key and Shift+F10 open it at the caret. It is the card the
row of the path opens: the attributes, what comes in before and behind
the element, what can be laid around it, its file. On a misspelled word
the menu is that word's, and its last line is the element's (`more` of
`words`). Not here: the card of an element further out is opened from the
row; a card opened so does not close when a value is taken -- the Escape
key or a click elsewhere closes it; a view that is not listened to has
the browser's menu there, as before.

**The links of the page are followed** (`links` of a `View`; the
application's page has it). What a stylesheet makes a link -- the line of
a chapter in the table of contents with the number of its page, a
reference -- the engine says with its box and where it goes, and the PDF
has it; on the page a click on the line of a table of
contents puts the caret where the line goes, the tree beside the pages
open there. A reference in a paragraph is text a caret stands beside: a
click there is a click as ever, and with the command key held (Command on
a Mac, Ctrl elsewhere) it follows. The pointer is a hand where a click
would follow. Where the link goes is an element: the one the engine names
by its place in the document, moved with the pages where elements came or
went before it, or the one of an ID (`Editor.link_at`, `follow`;
`Geometry.link_at`). The caret is put at the first place for text in it:
in the element itself where its declaration takes text, else in the first
in it whose declaration does -- at the beginning of the heading of a
section, by what the document type declares and by no name
(`first_for_text`). Held in `tests/web/links.mjs` and by
`Check.test_used`.

**A link lands where what it leads to stands** (`lands` of a `View`, with
`links`; the application's). THE NUMBER OF A PAGE IN AN INDEX IS FOLLOWED
WITH A PLAIN CLICK, and the caret is then on that page, before the word
the index term is for. Two things were in the way. The line of an index
holds text of the document -- the term's own words, set again there --,
so a click in it was a click, and the number led nowhere without the
command key: a click follows now also where the point is on text the
stylesheet wrote in such a line and no element's own (a reference's text
is its element's: a plain click on one selects it, as before). And the
link leads to the index term, which the stylesheet leaves out where it
stands: the caret went INTO it, and the only place the pages have for its
text is the line of the index -- the caret stood where the click was. It
goes BEHIND such an element now (`Editor.land`: one that is a whole only
while the pages show nothing of it, and what is in one), behind those
like it that follow it at once, and is shown by what stands there; one
that ends its paragraph has the caret before it, and one that stands
between two paragraphs at the beginning of the text behind it. With the
index terms shown (the switch "terms") the link goes into the term, at
the beginning of its first part. And wherever the caret stands behind
such an element, it is shown by the character that follows it, not by
the element's last character in the index at the back of the book -- for
an editor that was told what is a whole only while it is not shown; a
host's shows a place as it did. Held in `tests/web/links.mjs` (a link in
a line that shows a term's text again, to a term in a paragraph, two side
by side, one at the end of its paragraph, one between two paragraphs,
and shown) and clicked in a browser on the dazy book: three numbers of
its index, each landing on the page that prints that number.

**What a reference refers to is found by its title** (`web/targets.mjs`,
the application's): the button of the bar and the field of a card show
everything that has an ID with its heading, its element and the ID, and
find it by words of either; without the module both have a list of the
IDs, as before. Held in `tests/web/targets.mjs`.

**And there is a way back.** Where the caret was before a link, a row of
the structure or a line of the index was followed is kept, sixteen such
places, each carried along by what is typed in the meantime; two buttons,
or Alt+Shift with B and F, go back and forward (`Editor.jump`, `go_back`,
`go_forth`; held in `tests/web/links.mjs`). While a reference is selected
the page says what it leads to and which click goes there. A reference
right beside the caret is named in the row of elements, apart from those
the caret is in, and its card is a click away (`path_bar`'s `beside`,
`Editor.atom_beside`).

**And with the command key a click goes where the DOCUMENT says a text
leads**, where the stylesheet made no link of it (`Editor.leads_at`) --
by what a document type declares and by two things that belong to no
document type, with no name of an element or an attribute in it. The
character under the pointer, the element it is in and those around that
one as far as they take text are asked, the innermost first: an attribute
declared to refer to an ID (IDREF, IDREFS) leads to the element of that
ID; XLink's `href` -- an attribute `href` whose prefix stands for XLink's
namespace, said in the document or laid down by the document type
(`declared_value`) -- leads to its address, or, where it begins with #,
to the element of that ID; and an address written in the text itself
(http, https, mailto) leads there, as in an editor of programs. While the
key is held, the pointer is a hand where a click would lead and a line
beside it says where: the address, or the element. An address is the
page's to open (`on_address` of a `View`): the application opens one of
the web or of mail beside itself and says so, and only says any other.
Held in `tests/web/links.mjs`. Not here: what only a document type's own
meaning makes a link -- DocBook's `olink`, whose `targetdoc` and
`targetptr` are text to the document type and need a table of documents
kept outside the document; a `uri` whose text is an address without its
scheme; an element that refers and has no text of its own under the
pointer (a reference the stylesheet made no link of); no way back to
where the caret came from; a view that is not told so follows nothing,
and a click there is what it was.

**Footnotes are edited at the foot of the page**, where a stylesheet puts
them there (`page-footnote`, which dazzle sets at the foot of the page a
footnote is called on; an engine built from a dazzle of 2026-12-24 or
newer, which says with a page which of its lines are a footnote's and where
each is called -- with an older one, or a stylesheet that sets them
elsewhere, they are edited where they stand). A footnote's text stands on
its page under text the document has behind it, and the editor goes by the
document: a click in a footnote puts the caret into it, and what is typed
stands there; a step from the line that calls it goes through the call into
the footnote at the foot of the page and from its end back into the line;
the place behind a footnote is in that line, and what is typed there is
text of the line (in the document a footnote is an element in a line that
holds paragraphs: nothing typed behind it goes into it). What is selected
is shown as the document has it -- in a footnote, from text into one, and
from text to text over one, which is then shown selected whole at the foot
of its page --, and copied with it (as HTML the paragraphs of the footnote
are paragraphs, and what stands behind it in its line goes on in one of
its own). The frame of a footnote that goes on at
the foot of the next page is on both, the frame of the paragraph that
calls one is its lines and the footnote by itself, and a place between the
paragraphs of a footnote is among its lines. A footnote comes in from the
catalogue with its paragraph, empty and the caret in it at the foot of the
page; one whose line goes to the next page goes with it, and with an
engine that keeps what it made a key in a footnote, in the line that calls
one or above it is set from the pages kept. `Geometry` says the flows
(`notes`, `note_of`, `line_on`, `call`), a line its footnote (`note`); for
a page without footnotes everything is as it was. Held in
`tests/web/notes.mjs`, by the keys of `tests/web/keys.mjs` typed once more
into the book with footnotes, and by `Check.test_paragraphs_in_a_line`;
with an engine that sets a footnote where it is called, the two tests
skip by name what is of the foot of the page. And looked at in a browser,
the application over the fixture's book and over a DocBook book set by
the stylesheets of this repository: the caret and what is typed, the
arrow keys into a footnote and out, what is selected and its frames, the
frame of a footnote over two pages, one from the catalogue and taken
back, the marks of misspelled words, a text found in a footnote and
brought into the window, and the window following a step from the text
to the foot of the page.
Up and down go by the flow: a line down from the last line of the text
of a page is the first line of the next page's text, not the footnotes
under it, and out of a footnote the keys go as the document goes on --
up from its first line to the line that calls it, down from its last to
the line under that (`Geometry.line_vertical`; among cells side by side
to the cell the column is in).
Not here: a command taken again leaves the
caret in the line that calls the footnote, not in the footnote the text
came back into; a footnote in text that is shown
more than once (a title, in the contents) is called at each showing
unless the stylesheet leaves it out there, and the editor takes its lines
for one footnote. (The stylesheets for DocBook of this repository set
footnotes so: "DocBook's stylesheets", below.)

**A document type says what its elements are for, and the editor reads
it** (`web/hints.mjs`; `hints`, `elements_declared` of the core). A
document type knows that `note` is a remark set apart, that `b` is what a
hand calls bold and `li` the item of `ul`; it says so in processing
instructions of its own, among its declarations --

    <?ed-version 1?>
    <?ed element="note" tip="A remark, set apart from the text"?>
    <?ed element="title" context="figure" tip="The caption of the figure"?>
    <?ed attlist="list" attr="type" value="ordered" tip="Numbered"?>
    <?ed element="b" role="bold"?>
    <?ed element="hi" attr="rend" value="sup" role="sup"?>
    <?ed element="title" context="section" role="heading" level="depth"?>

-- not in comments, which a parser hands to no one and which belong to a
declaration only by standing beside it. The target is `ed`, what follows
are pseudo-attributes as the XML declaration has them, and what a hint is
about is always named -- `element`, or `attlist` with `attr`, with
`value` for one value and `context` for the element it holds only in --,
never where it stands; several may speak of one element. The parser
reads them with the document type, wherever its declarations are, and
those written in a document are not among them. A TIP (`tip`) is one line
for who chooses: the application shows it where the pointer rests on a
button of the bar or a name of the path, beside a name in the list of the
field `element …`, under the names of a catalogue
for the one that is marked or pointed at -- a line that stays in sight
while a long list is moved under it --, under the name in the card of
an element, and beside an attribute and each value it is declared to
take (`tips` of `element_bar` and `path_bar`, `tips_of`). A ROLE (`role`)
is what a hand calls an element -- in a line `bold`, `italic`,
`underline`, `strike`, `sub`, `sup`, `code`, `link`, `break` for the
element that ends a line in a paragraph, `footnote`, and `reference` for
one that holds nothing and refers to another; of paragraphs and
around them `paragraph`, `heading`, `caption` (the title of what is no
section: of a figure, a table, a list, a remark), `list-ordered`,
`list-unordered`, `list-item`, `list-terms` with `term` and `definition`,
`quote`, `note` (a remark set apart), `codeblock`, `table` with
`table-head`, `table-foot`, `row`, `cell` and `column`, `image`,
`figure`, `meta` (said ABOUT the document, no part of its text) and
`title-page` --, by the element alone or by a value of one of its
attributes;
`level` is a heading's, a number or `depth` for the heading of what is
nested in itself, `src` the attribute of an image that names its file,
`columns` the attribute of a table that counts its columns and `around`
the element it comes in with, `width`, `name` and `align` the attributes
of a column that say how wide it is, what it is called and where its text
stands (`align` of a cell too),
`icon` an icon other than the role's own, and `preferred="yes"` says
which, where more than one is a role in one context. Out of the roles
come THE EDITOR'S HANDLES (`handles_of`): the marks by the names of their
roles -- so Ctrl+B lays what the document type calls bold, and what comes
in from the clipboard as bold is that element --, the paragraph, the
lists with their item (and whether it holds paragraphs: the document
type says), the list of terms with the entry around a term and what is
said of it (the element of the list that holds both), the table -- its
rows its children or those of an element between, the element it comes
in with, the attribute that counts its columns and the element that
describes one, as CALS has them --, the sections with their heading and what the
Enter key makes behind it, what keeps its lines, the element that ends a
line in a paragraph (no mark: the editor's `line_break`), what refers to
another element by the attribute its document type declares as one that
does, the headings
for who reads the page, and the attributes a link must have; a caption
and a term are paragraphs whatever the pages say, and the Enter key in a
caption makes a paragraph behind it. For a page that protects what comes
and goes as a whole they say `atomic` -- a reference, and what is said
about the document in a line of text -- and of the latter `unless_shown`:
a whole only while the pages show nothing of it (one that holds text of
its own and no element is shown where that text is set in its line: with
a stylesheet that shows it, it is clicked into and typed in -- it stayed
a whole). A footnote, a remark, the
head of a table and the title page need no handle: a footnote comes in
from the catalogue with the paragraph it must hold and is edited at the
foot of its page, and the stylesheet made from the document type (below)
sets each of them as what it is. The application
lays them UNDER the handles written beside a document, name by name.
Every hint is HELD AGAINST THE DOCUMENT TYPE: one that names an element,
an attribute or a value that is not declared, a context that does not
take the element, a role or a name the vocabulary has not, or another
version, is left out and said, a line each (`errors`) -- also a caption or
a term that holds no text, a column or a reference that holds something,
a reference without an attribute that refers, a width said of what is no
column; a list without an
item, a table without a row, a row without a cell, a head or a foot of a
table without a row and a list of terms without a term are said too; and
more than one for a role in one context, none preferred, is a warning,
the first taken. `catalogue_of` is all of it as one thing to write down
-- every element with what it holds, its attributes as they are
declared, its tips and roles --, for who wants it as JSON beside a
document type. Held in `tests/web/hints.mjs` -- the handles the hints of
the letter make are those written by hand for it, and an editor that has
nothing but them makes bold, a list and a table; DocBook's hints laid
under the book of the fixtures make the handles written by hand for
DocBook; every role has its icon -- and by
`Check.test_hints`. THE ROLES HAVE ICONS (`web/icons.mjs`, `icons` of
`element_bar`): a heavy B, a slanted I, an x with a small 2 under it or
over it, two angles for code, three lines behind three dots or behind
1 2 3 -- pictures of sixteen by sixteen in the colour of the text, one
for every role of the vocabulary. In the application's bar every role in
a line that the document type gives an element -- of bold, italic,
underline, strike, low, high, code and link those it has: DocBook's hints
give bold, italic, low, high and code -- has a button with its icon before
the elements by their names -- also one told by the value of an
attribute, which has no button by its name: bold, DocBook's `emphasis`
with a `role` --; it is the editor's mark of that name, pressed where the
caret is in it -- two of them where a text is bold and italic --, and
with nothing selected its element comes in empty and
the caret has its shape at once. An element that is such a mark by its
name alone has no second button, and the button of a list shows the
list's icon; the name and the tip are said where the pointer rests --
as every button and list of the application says what it does there.
DOCBOOK HAS HINTS OF ITS OWN (`app/handles/docbook.ed`): processing
instructions and nothing else, no declaration of DocBook in it and none
changed -- tips for some hundred of its elements and for the attributes a
hand sets, each saying when the element is taken and not the one beside
it, and the roles: `emphasis` italic and with its `role` bold,
`subscript`, `superscript`, `code`, `para`, the two lists and their item,
`procedure` and its `step`, the headings of `sect1` to `sect5` and of
`section`, `bridgehead`, what keeps its lines; `variablelist` with `term`
and the `listitem` of an entry; `tgroup` as the table -- it counts its
columns in `cols` and comes in with `informaltable` --, `colspec` with
`colwidth`, `colname` and `align`, `thead`, `tfoot`, `row` and `entry`,
and the tables written as HTML writes them (`table` and `informaltable`
with `tr`, `td`, `th`, `col`); `imagedata` the picture, by `fileref`;
`figure`; the titles of a figure, a table and an example, and `caption`;
`footnote`; `xref` the reference; the six admonitions and `sidebar`
remarks; `blockquote`; `info` the title page of a book, an article and a
set; `indexterm`, `titleabbrev`, `keywordset` and `subjectset` said about
the document. The application lays them under every DocBook document whose
document type says nothing itself (`under` of `hints_of`, `lines_of`), as
it lays DocBook's handles: read leniently there -- a hint about what a
version of DocBook has not is passed over, not said --, and held against
the document type all the same; a document type that wants them among
its declarations takes the file in as a parameter entity. Against
DocBook 5.2.1 as `docbook/dazy.dtd` declares it none of its hints is
passed over, and the table, the list of terms and the reference its roles
make are those of the handles written by hand (`tests/web/hints.mjs` holds
them against it strictly); against the DTD of 5.0 the nineteen about what
DocBook has since then are -- `danger`, `formalgroup`, `topic`, `meta`,
`result`, the names and synopses of enumerations, macros, unions and
second names of types. Not here: an icon in
the bar for a role that is no mark and no list (the heading, the table),
and in the bar out of the handles; a role that depends on where the caret is (of several
candidates the preferred is the role everywhere); a list told by the
value of an attribute, a table whose rows stand deeper than in an element
of it, and a list of terms whose terms are its children -- they are read
and checked,
and said to be left (`left`), as `quote`, `image` and `figure` are,
which the editor has no command for; a value of an attribute that is not
declared as a group of names is taken as it is written; a hint written
in SGML's own syntax is read, and none of the fixtures has one; a longer
help than a line; and the document type is read once more for them
before the application's editor is made, which has its handles from its
beginning.

For DocBook the application has handles of its own
(`app/handles/docbook.json`; a file `dazy.json` beside a document, or
`?handles=`, says others): they say what a key means, and what comes in
from the clipboard as bold. The paragraph is
`para`. A heading, `title`, a term and a cell are paragraphs whatever the
pages say, and the Enter key in a heading, of which the document takes no
second, makes of what stands behind the caret the paragraph under it -- at
the end of a heading under which an empty paragraph stands, the one that
came in with it, the key goes into that one and makes no second. The
lists are DocBook's, whose items hold paragraphs; the sections are
`sect1` to `sect5`, or `section` in `section`, whichever the caret is in;
the table is CALS'; `variablelist` is the list of terms; `programlisting`,
`screen`, `literallayout` and `synopsis` keep their lines. To the handles `emphasis` is
italic, and bold with the role `strong` or `bold` -- a mark told by the
value of an attribute, and a text that is both has one `emphasis` in the other, the one with the
role inside --; in a bar out of the
handles `code`, `literal` and
`replaceable` are buttons, and eighteen more of DocBook's inline elements a
list to choose from (the one the selection has is shown): a mark is laid
in a mark where the document takes it. A reference (`xref`) is chosen from
the IDs the document has, and comes in with the one chosen; a reference,
an equation and a picture come and go as a whole. AN INDEX TERM IS A WHOLE
ONLY WHILE THE PAGES SHOW NOTHING OF IT where it stands: a stylesheet
leaves it out there, and with a switch (`%show-indexterms%` of the
stylesheets for DocBook) shows it, every part with a place of its own --
then a click on a part puts the caret into it, and what is typed stands
there. The handles name such elements (`unless_shown`, names among
`atomic`), the pages decide: an element in one of them was processed
where it stands, or one without content has text of the stylesheet where
it begins (`Editor.shows`; text set only in a mode, as an index sets its
terms, is not shown where it stands). The application asks after every
setting and makes the rule another (`whole_unless_shown`,
`Core.protect_as`, which changes a rule or takes it away where `protect`
lays one behind the others); an editor that is not asked has the rules
it was given. Held in `tests/web/shown.mjs`. Under the bar the
elements the caret is in are named, each with its frame, its attributes and
what may come in beside it, and with them the catalogue of the caret: any
of DocBook's elements comes in where the document takes it. Beside the
pages stands the structure as a tree (the button "structure" shows and
hides it -- the buttons of the page's first row are icons, each with its
name in its tip), with the places between the elements in it. For the
spelling the handles say that `xml:lang` and `lang` name the language of a
part, that fifty elements hold what is no text of a language (`code`,
`literal`, `programlisting`, `filename`, the productions of a grammar, an
equation ...), and that abbreviations and names made of words are not
looked at. The document
type is the whole of DocBook and decides as ever; the handles say which of
its answers a key means. Held two ways. The commands of a hand drawn by chance over a
document of DocBook's shape (`tests/data/docbook.xml`, with a DTD of three
dozen of DocBook's elements): the document is valid after every one, and
written as its file it is read again as the same document. And every
command worked through the editor as a key or a button works it
(`tests/web/docbook.mjs`, with pages made as the stylesheets for DocBook
make theirs: a heading and the first paragraph of an item in a mode, the
cells of a table by the rule of its row): after each the document is
valid, it is written, a second core reads the file as the same document,
and the engine sets the file as the pages the editor shows. And a third:
the same commands once more with the document held against DocBook as it
is declared (`docbook/dazy.dtd`; see *DocBook's document type*). A paragraph
without content that has no paragraph of its own on the page, because the
rule of the element it is in set one and it had nothing to put there (the
paragraph of a note that came in, the first cell of a row of a table whose
cells the rule of the row makes), shows in that paragraph. Not here: a cell
without content behind the first of such a row has no place on the page
until something is typed into it (the Tab key goes there all the same);
a figure or an equation placed, or
changed; a title for a table, a note or a figure made; `colspec` widths
set; footnotes; what a book's own stylesheet over DocBook's sets (one of
the three books' own does not set in the engine as a page runs it).

A command the document may not take is not taken: the DTD decides after
every step, so the backspace key does not join a paragraph with bold text
to a heading that takes none, and the Enter key makes no second heading.
(A command that cannot go in steps each of which leaves a valid document --
a paragraph is no item before it is in a list -- says where it begins and
where it has arrived: the DTD decides there, over the whole document.)
What refers to an ID refers to one an element has: an element a reference
points to does not go while the reference stays -- not a section whose
heading becomes a paragraph, not a chapter that is selected and typed over.

The clipboard is said twice, as text and as HTML. As text, what is copied
has a line for every paragraph and every line break of the selection --
of elements selected as a whole too, whatever the stylesheet makes of the
element they stand in (a section whose rule makes a paragraph counts as
one, and what was selected in it between elements was copied as nothing;
as HTML it began with an empty paragraph); of
what is put in, every line goes on in a paragraph of its own, or behind a
space where the document takes no second paragraph. As HTML
(`clipboard.mjs`, which knows no document type and no browser) it carries
what a hand calls bold, italic and underline, bullets and numbers,
paragraphs and line breaks -- text that is bold and italic goes out as
both and comes in as both, also where the two are one element told apart
by an attribute --: what is copied is written with them, and what
is put in is read for them -- from the elements and the style attributes of
HTML, and from what a word processor makes of a list -- and comes into the
document as far as the editor was given elements for them and the document
takes them there; everything else of HTML is left out. The first paragraph
of what is put in goes on in the paragraph of the caret, as its text (a
list's first item is an item where that paragraph has nothing in it); an
item behind it is a list, also where the items of these documents HOLD
their paragraphs (DocBook's: an item behind an item is the next item, a
list of the other kind a list of its own, a plain paragraph put into an
item a paragraph of that item). With the Shift key
held (Ctrl+Shift+V) what is put in is the text.

It needs Scaly 0.2.38 or newer: the tests of the package call `print`, and
the session has a method named `unwrap`. And an engine built from a dazzle
of 2026-12-12 or newer (the one whose `Session` of `web/engine.mjs` has
`change`, answers `shift` to it, and sets a section again where its
title changed: the application and two of the tests keep the engine with
it; and which says with the mark of an element in a line how that element
sets its text: the caret in an element laid empty has its shape from
that, and `tests/web/exact.mjs` holds it), which says
with every line the paragraph it was made for (without it
the editor knows no paragraphs) -- also for a paragraph made in a mode, a
heading, and for one filled with what a descendant holds, a cell of
DocBook's tables --, whether the line is set again, and with every mark
where it is among the lines (without them text that is shown more than
once has no place the editor could tell). An engine older than 2026-12-24
works, and where it is kept by a page it sets nothing any more after some
fifty changes that are more than text: it read the document type again for
each and kept what it read; the newer one takes the document type it has,
and the setting that follows a run of changes gives their memory back. And
where a paragraph comes in behind another in the cell of a table, the
caret stands under that one with an engine that says an element which sets
nothing at the end of a cell as beginning under the cell's last line
(dazzle's README says so of its marks); with one that does not, at the top
of the cell. And what a key costs in a long book is the engine's first: one
built from a dazzle of 2026-12-25 or newer lays out the page sequence a key
is in and answers every change, setting the document whole by itself where
memory must be given back; an older one lays the document out for every
key, most of a second in a book of 550 pages.

The stylesheet beside the pages needs the language server of a dazzle that
builds it for a page (`web/build.sh dssslls`: 2026-12-24 or newer); without
it everything else is as it was.

With an engine that sets the whole document every time (dazzle's `Engine`:
the sample page, most of the tests) the page is set anew, all of it, for
every stroke of a key -- or for the last of a run of them, where they come
faster than a setting. `node tests/web/long.mjs <core-dir> <engine-dir>
tests/data` prints what that costs in letters of ten to a thousand
paragraphs, and where the time goes: about 4 ms a stroke for five small
pages, 25 ms for a thousand lines, two thirds of it the engine. An editor
given an engine that keeps what it made (one with `set` and `type`, as
dazzle's `Session` and the application's worker) asks it for the pages
that are other, for a key set from the pages kept, and -- if it has
`change` -- for a changed document set with what it kept.

```sh
tests/run.sh        # needs an installed Scaly, and dazzle's package opensp
tests/web.sh        # also node and a wasi-sdk, and a dazzle to build the engine from
tests/app.sh        # the same: the program of app/ started at a directory, and what its page does there; directories opened; the outfit for DocBook laid into one; the handbooks handed out
```

The package `opensp` is dazzle's: `packages/opensp` is a link to
`packages/opensp` of a dazzle checkout beside this repository.

### Building

```sh
git clone https://github.com/rschleitzer/dazzle.git && git clone https://github.com/rschleitzer/dazy.git
ln -s ../../dazzle/packages/opensp dazy/packages/opensp
cd dazy && app/build.sh <dir>          # then: <dir>/dazy <directory>
```

with an installed Scaly (<https://scaly.io>; a C compiler for the few lines
of C the program has: `packages/dazyhost`), a wasi-sdk (`WASI_SDK`, else
`~/opt/wasi-sdk-*`) and python3 (the outfit's script). `app/build.sh
--program <dir>` builds the program and its starter alone, `--page <dir>`
the page alone -- the page is WebAssembly and JavaScript, the same for
every system. The handbooks in the page are set by node with the engine
the build has (`NODE`, else the `node` on the `PATH`), or by the program
`DAZZLE` names; without either the application is built without them, and
`DAZY_HELP=no` leaves them out.

**A release** is `tools/release.sh [outdir]`, on the system it runs on: the
page built once, with the engine, the parser and the language server of
dazzle at the commit `tools/pins` names and the package pdf at its (another
commit, or a tree with changes, stops the script), and with the handbooks
in it, which lead to the PDFs of this release (a page without them stops
the script); the package's tests and
`tests/web.sh` run against it; the web archive in the form it always had,
with what came since beside it -- the same file wherever it is built from
the same files: its entries in the order of their names, each with the
time of the commit, and the script says the checksum of every file in it
--; the program for this system, the archive
`dazy-<day>-<commit>-<system>` unpacked again and `tests/app.sh` run
against what was unpacked (`DAZY_APP=<directory> tests/app.sh` does that
for any unpacked or built application, with nothing built); and, where
`DAZZLE` names the program, the three books of The dazy Book as a PDF
each (`book/tools/set.sh pdf`, after `book/tools/build.py --check`) -- set
in the fonts of the machine, which the script says -- and the same books
once more for every other language the tree has a set in
(`book/dazy-book.de.xml`: `dazy-<day>-<commit>-user.de.pdf` and its two
fellows; the books are named in the script one by one, the languages are
found, and a tree without a second set gives the release it gave before).
The words of such a language are parted at the ends of lines only where
`RELEASE_BOOK_PATTERNS` names a directory with its patterns
(`hyph-de.pat.txt`); without it a line says that they are set with every
word whole, as the English books always are. Every archive carries
`VERSION` -- the commits of dazy, dazzle and pdf, the Scaly and the
wasi-sdk it was built with -- and the licences of the four. The workflow
`release` (`.github/workflows/release.yml`, started by hand) runs that
script on six machines: one builds the page, the web archive and the
books -- on Linux, where they are set in the Liberation fonts --; five
build the program for their system (Linux in a container of
AlmaLinux 9, for its glibc); and five more, which have built nothing,
install what was built with `install.sh` or `install.ps1` and run
`tests/fresh.mjs` -- from the installed command to a sentence saved in a
book, under node, with the handbooks asked for on the way, in every
language the archive has them in: a page for every place the
application's page leads to, and PDFs that are this release's and that
language's. With `publish` it lays out as the release
`<day>-<commit>` what was built AND proved so, the German books beside
the English ones. The machine that sets the books has no patterns to part
words by: the German PDFs of a release have every word whole.
`tools/pins` is raised by hand, with the tests green at the new commits.

A machine for one system may not be to be had (macOS runs only where it
must: the program for macOS and its proofs). Such a leg fails alone
-- the other archives are built and proved --, and a release still comes
out: by *Re-run failed jobs* on the run when a machine is there again
(what was built is kept three days); with `-f without=darwin-arm64`, which
lays the release out without a system whose leg did not pass, and says so
in its text; and by handing that system in later, at the release's tag --
`gh workflow run release --ref <day>-<commit> -f only=darwin-arm64 -f
publish=true` builds that program alone, with the page taken out of an
archive of the release (`tools/release.sh --page-from <archive>`), so that
it has the page the others have.

**The pages to try it on** (<https://rschleitzer.github.io/dazy/>) are
`tools/site.sh <dir>`: a start page (`site/index.html`), the sample page as
`web/app/build.sh` builds it, and a small book in DocBook
(`site/book/book.xml`) with a copy of the outfit beside it, edited in the
application's page without the program (`site/book/book.mjs` in the place
of its module: no directory, nothing saved, the engine in a worker, the
PDF handed to the browser). Every address in them is relative -- they are
served under `/dazy/` --, and nothing answers but files. The books of a
release are laid beside the start page where `SITE_BOOKS` names the
directory they lie in (`dazy-user.pdf`), those in another language too
where the release has them (`dazy-user.de.pdf`: the languages are found
by the names of the files), and the start page says a line for each
language. The workflow `pages` builds and deploys them, by hand and
after a release, with the books of the newest release.

## The stylesheet beside its pages

The application shows the stylesheet that sets the open document beside the
pages it makes (the button "stylesheet"), and it is edited there. What an
editor of code knows of a stylesheet it has from dazzle's language server
for DSSSL, kept in the page in a worker (`dssslls.wasm`, which dazzle's
`web/build.sh dssslls` builds: `app/build.sh` takes it from `DAZZLE_WEB`,
or builds it from the dazzle beside; a page without it has no such button).
What no other editor of a stylesheet has is the document: what is typed
into a rule is what the pages are set with a moment later.

It is modules of their own in `web/`, and a host's editor has none of them:
`code.mjs` is the text surface, `sheets.mjs` the texts of a specification
and what the server says of them (without a screen), `sheet.mjs` those
texts with the document that is set with them (`Coupled`) and the panel
(`sheet_panel`), `sheet-server.mjs` and `sheet-worker.mjs` the server
beside the page.

- **The files of the specification, each a text in its colours**: the files
  the stylesheet is made of, as the server knows them -- the main file
  first, then what its entities take in and the specifications it uses --,
  to choose from. Forms, flow object classes, characteristics, the names of
  elements, what the stylesheet defines and what the engine has, arguments,
  strings, numbers, comments and the markup around the expressions each
  have their colour, and a name where it is defined is heavy.
- **The text is typed into the browser's own text area**, which lies over
  the coloured text, letter on letter: selecting, the clipboard, composed
  characters and the keys of the system are the browser's. Only the lines
  in sight are drawn. Taking back is the surface's, a text's by itself: a
  word typed is a step, a new line with its white space is; another name
  given to a name, a fix and a replacing in all files are one step in each
  file, also in one that is not shown; what was changed in a file is still
  to take back when the file is shown again.
- **What is wrong stands under its text and in a list**, as it is typed:
  the errors and warnings of every file that is open, the hints of the one
  shown. A row of the list goes to its place; the pointer resting on a
  place says what is wrong there and what the name there is. The traps of a
  stylesheet the server knows are among them, each at the words it is
  about: a definition that hides a flow object class and every `make` the
  engine then refuses, a characteristic asked for where there is none, the
  children of the root, markup in a string or behind a semicolon, a unit
  the engine has not, a keyword only the option `-2` reads without its
  question mark, an extension the engine binds under no backend.
- **What the server offers to put right is put right**: a line with a
  problem it has a fix for says so behind its end ("fix"), and so does the
  row of the list and what the pointer is told there. The command key with
  `.` lists the fixes for what is wrong at the caret, or in its line; the
  Enter key takes one, a click on the word behind the line or on the
  button of the row does the same -- the character that begins markup in a
  string written by its number, `pica` for `pi`, the question mark of a
  keyword, the element of the document asked for in the rule of the root,
  a name defined that nothing defines, a definition nothing uses taken
  away. A fix is one step to take back, and the pages are set again behind
  it as behind a key.
- **Lines are folded away**: a mark before the first line of a rule, a
  definition, a mode, any expression over several lines and a block of
  comment lines folds what follows that line and brings it back
  (Ctrl+Shift+[ and Ctrl+Shift+], on a Mac the Option and the command key
  with them, for what the caret is in); the line says how many lines are
  away, and in red or yellow that something in them is wrong. "fold rules"
  folds every rule of the file to its first line, and then brings all
  back. What is folded stays so while a hand types elsewhere, and with its
  file when another is shown; a jump into it -- from a list, from the page
  -- brings it back, and so does a line end typed or erased where it
  begins. What is selected over it is copied, cut and typed over with it.
  The text area holds only the lines that are shown: every place the
  surface is asked about, and tells, is one of the text as it is.
- **What can stand at the caret** is offered as a name is typed, and with
  Ctrl+Space; the arrows choose, the Enter or the Tab key takes. The call
  the caret is in stands in a line above the text, the argument being
  written heavy.
- **From a name to where it is defined** (F12, or a click with the command
  key) and back (Alt+←), in whatever file; every place a name stands at
  (Shift+F12), as a list; the other places of the name at the caret marked
  in the text; the outline of the file -- its definitions, its rules, the
  rules of a mode under their mode -- to go to.
- **Another name for a name** (F2), in every file of the specification;
  refused, with the reason, where it would change what a name means.
- **A line begun is indented** as the language is: the Enter key puts the
  caret where what follows will stand. The Tab key sets the white space of
  the lines selected.
- **A text is found and replaced, in the file and in all files**: the
  command key with F, the keys in the stylesheet, opens its own bar -- the
  document's finding is for the keys in the document; whoever has the keys
  decides. Every place of what is typed there is marked in the text and
  counted ("3 of 28"), the Enter key and the command key with G go to the
  next, with the Shift key to the one before; as a pattern (a regular
  expression) where that is switched on, capitals told from small letters
  where that is. "in all files" (the command key with Shift+F) lists every
  place in the files of the specification, file by file, to go from.
  "replace" puts the other text in the place selected and goes on, "all"
  in every place of the file as one step to take back, "all files" in
  every file -- one step in each, taken back there; what a pattern took in
  its parentheses may be named (`$1`).
- **The parenthesis at the caret is marked with its partner**; Alt+Up
  selects the expression around what is selected, as the server reads the
  text, and Alt+Down what was selected before; the command key with `/`
  makes the lines selected a comment, and code again.
- **Taking back, over the document and the stylesheet**: each has its own
  history -- the document one, every file of the stylesheet one --, and
  the keys take back where they are, never in the other: a key in the
  document does not take a change of the stylesheet back where nobody
  looks. What is typed over a selection in the stylesheet is one step
  with what went (it was two, and the first left a broken text). The
  buttons "undo" and "redo" are of whoever has the keys, and
  say whose they are. What was taken back is said: in the stylesheet the
  file and the line, in the document the page, which is brought into sight
  where it is not -- and, where the stylesheet was changed AFTER what the
  key took back in the document, that this change stands as it is and
  which keys take it back.
- **A stylesheet of the document's own over the one shown** ("my own …"):
  a file beside the document that uses the stylesheet the pages are set
  with and has nothing of its own yet -- as `docbook/README.md` lays a book
  out --, written into the directory (never over a file), named as the
  stylesheet the directory is set with, and the page opened anew with it:
  the same pages. In a file that stylesheet uses, "define in mine" writes
  the definition the caret is in -- a parameter of `param.dsl`, a
  procedure -- again into it, under a line that says where it comes from,
  and shows it there selected: what is typed over it is what the pages are
  set with, and a copy of an outfit stays as it was written.
- **The pages follow the stylesheet.** When the hand has rested for 0.7 s
  the document is set again with the stylesheet as it stands, and the line
  under the buttons says so with the time it took. While the server finds
  an error in a text the engine is not asked, and the line says which. A
  stylesheet the engine does not take -- a value only it can judge -- leaves
  the pages as they are: the engine's message stands at its place in the
  text and first in the list, the engine goes on with the stylesheet it last
  took, and the document is edited meanwhile as before.
- **From the page to the rule that set it**: "its rules" -- a button, and
  an entry of the menu of a word that is not spelled right -- says WHICH
  rule set the element the caret is in where it stands on its page, as the
  engine says it, and goes there: the file, at the line. First the rule
  that set its lines -- of a title in a section the rule of a mode, of the
  cell of a table that has no rule the rule of its row --, or of what
  stands in a line the rule that set that text; with its mode, and under
  it, line by line, the rules it was come to from: the rule of what the
  element is in, the rule that asked for it in a mode, up to the root.
  Where a rule of no mode was taken for the element besides and set
  nothing there -- DocBook's title of a chapter --, that one follows; "no
  rule" is said where none matched and what the element holds was
  processed, and the mode that had no rule where the rule is the initial
  mode's. Behind them, as before, the rules that CAN be for the element:
  those whose pattern it meets where it stands, the rules of no mode first
  and of them the one that names most of what the element is in. The list
  is asked again when the pages are others -- the stylesheet set again, the
  document changed --, and a line of it reads as its line of the stylesheet
  reads now, at the number it has now.
- **From a rule to what it set**: "on the pages" marks what the rule the
  caret is in -- of an element, a default rule, the root rule, the rule of
  an ID -- really set: the lines of the paragraphs it made, one mark a
  paragraph and page, and where it set text in a line of another rule's
  paragraph, that text; every showing of it, a title in its heading and in
  the contents. The first is brought into sight, the line says how many
  parts of how many pages, and the button again takes the marks away --
  wherever the caret is then, also in no rule. A
  rule that set no line itself -- the rule of a section, whose content is
  set by rules of its own -- is said so, with the number of elements it was
  taken for; a rule that can match and was never used set nothing. The
  marks follow the pages: after a key, a change, the stylesheet set again.
- **With an engine that does not say which rule set what** (built from a
  dazzle whose `--origins` does not name the rules yet) both are what they were: "its rules" lists the
  rules that can be for the element, and "on the pages" marks every element
  the rule of an element can be for, the first three hundred.
- **The stylesheet is saved by its own button** (and by the command key
  with S while the keys are in it): every changed file is written into the
  directory as the text it is, with the line ends it had. A file another
  hand wrote since it was read is NOT written over: it is said, the text
  stays as it is here, and one of two buttons decides: "take what lies
  there", or "write over it". A
  file another hand wrote that is not changed here is taken in, and the
  pages are set with it. A file that is not UTF-8, or whose lines end in
  more than one way, is shown and not changed. Leaving the page with a
  changed stylesheet asks, as with a changed document.

Measured in Chrome on an Apple M1 Pro, with the print stylesheet of the
DocBook DSSSL Stylesheets 1.79 (112 files) and a book of 154 pages: the panel with the main
file in its colours 0.14 s after the button; the largest file (218 KB,
6773 lines) shown in 0.37 s; a key in that file on the screen in the frame
it is typed in (3 ms), its colours and problems anew 33 ms later; the
pages of the book set again 0.65 s after the rest.

*Not here*: which rule set what a stylesheet WRITES beside the document's
text -- a number before a heading, a bullet, the line of a header: the
marks of a rule show the lines and the text it set, and a line no element
of the document has a place in is found from its rule, not from a click on
it. Which EXPRESSION in a rule made a part, and the procedures a rule
calls on its way: the rule is said, at its first line. The rule of a part
of a page while the stylesheet as it stands is not the one the pages are
set with (an error in it, or the engine refused it) is the rule of the
stylesheet the engine last took, looked for where that text is now.
Who calls a procedure; a name of the stylesheet looked for by what it is
(a text is found in all files); several carets; a new file but the
stylesheet of one's own; lines moved, a column selected, the pages of the
text in small beside it. One history over the document and the
stylesheet -- the last change taken back wherever it was -- was weighed
and not built: what a key takes back would then be decided by the order
of two hands' work, not by where the keys are. A change over several
files -- another name, a replacing -- is taken back file by file. Folded
lines are not written with the file, and a page opened anew has none
folded. A fix is offered for the text as the server last judged it: typed
on, it is asked for again when the hand rests. A file of the
specification that lies outside the directory is not shown. The PDF is
written with the stylesheet the pages were last set with. Taking back from
a menu of the browser is the surface's only where the browser asks first
(`beforeinput`); the keys always are. On a host's page there is none of
this: the view's `mark_elements(nodes)` is all the editor's own modules
got for it.

`tests/web/code.mjs` holds the surface without a browser -- what it tells
of a change, what it takes back, through 4000 changes drawn by chance,
lines folded away with what is typed, erased and selected around them, the
same 3000 commands given to a surface that folds and to one that does not,
and what it draws --, `tests/web/sheets.mjs` the texts with the server and the
engine as the page has them: a stylesheet of two files, its colours, a
problem typed in and out, what can stand at a place, definitions, the rules
for an element, another name, the document set with it, a stylesheet the
engine refuses, the traps of a stylesheet with the fixes the server offers
put in, what can be folded, a text and a pattern found and replaced, a
stylesheet of one's own over another, saving and a file another hand wrote.
The panel itself -- its bar, its lists, its keys -- is held by a Chrome
that is driven, not under node. It is skipped by name
where the engine's directory has no language server. `tests/web/rules.mjs`
holds which rule set what, with that stylesheet of two files: the title of
a chapter, a paragraph, what stands in a line, the first paragraph of a
list item and the cell of a table each said with its rule, its file and
line, its mode and the rules it was come to from; what a rule set, and that
one which could match set nothing; and all of it again with the stylesheet
typed into, set with a rule more, and the document changed -- an editor
whose engine keeps its pages saying what one whose engine sets everything
says.

## The index of a book

A book of DocBook is indexed in the application: the index terms shown
where they stand for a switch, a term made and changed in one card, the
index beside the pages as it will be filed -- with what is wrong with it
as an index --, and the same measures for a terminal. All of it is the
application's (`web/filing.mjs`, `web/terms.mjs`, `web/index.mjs`, a few
lines of its page): an editor that is not asked has none of it, and what
is there is there for a document type that declares `indexterm` with a
`primary` -- the names are DocBook's, the attribute that names a term is
the one its declaration says is an ID (`xml:id`, in an older DocBook
`id`).

**"terms" shows the index terms where they stand, and hides them again**
(Alt+Shift+I, on a Mac Option+Shift+I). The stylesheets for DocBook
leave an index term out of the text unless `%show-indexterms%` says
otherwise; the switch says it -- as a definition handed to the engine
BESIDE the stylesheet (`-V`, taken before what the stylesheet defines),
so the stylesheet of the book is not written, a stylesheet of the book's
own over the outfit's is set the same way, and THE PDF IS AS THE
STYLESHEET SAYS, not as the switch (the line under the bar says so, and
the PDF of a book with terms shown on the screen has the pages it has
without). It is kept for the directory in the browser, off at first.
Shown, a term is no whole (see above, `whole_unless_shown`): a click puts
the caret into its part, what is typed stands there, and the panel
follows. A stylesheet that knows no `%show-indexterms%` shows nothing,
and the page says that; one made from the document type shows with it
all that is said about the document (its `%show-meta%`).

**"index this" makes a term at the word, or opens the one that stands
there** (Alt+Shift+X, as a word processor marks an entry; on a Mac
Option+Shift+X). With text selected the primary is that text, without it
the word the caret is in; the card has primary, secondary and tertiary,
each with what it is sorted as, what the term refers to (see; see also,
several with a semicolon between them), whether this is the place that
defines the thing (`significance="preferred"`: its page stands out in the
index), and what the term stands for: this place, what is selected as a
RANGE (offered only where something is selected -- the word the caret is
in is not --, proposed where more than one paragraph is), or the whole
section the caret is in as a range. WHILE A PART IS TYPED THE CARD OFFERS
THE ENTRIES THE BOOK ALREADY HAS -- those that begin with it, then those
of which a word begins with it, then those that hold it, each with the
number of its places; for a secondary those under the primary that
stands in its field. The arrow down and the Enter key take one: the same
wording again, written as that entry writes it (what it is sorted as,
its markup), not a third spelling. The Enter key lays the term RIGHT
BEFORE the word, inside the paragraph; in an element that takes no index
term it stands before that element. A range is two terms -- the first named so that no element of
the document has its name (`ix.` and its wording), the second referring
to it -- and both come in one step. With nothing selected and the caret
in a term, right behind one, in the word one stands before, at the
beginning of a paragraph one stands before, or before one that ends its
paragraph -- where a line of the index and a click in the panel put the
caret, and where the card was a NEW term's and no line of the panel was
the caret's --, the card is THAT term's (the term at the end of a range
opens the range, and marks its line in the panel): changed part by part, taken away (a range with its
other end), or a second term laid at the same place. The other button on
a term the pages show, and F2 on one they leave out, open it too.
Every one of these is ONE step of the history, and what the document
type does not take -- a tertiary without a secondary -- is said in the
card and leaves nothing behind.

**A name is marked up in its term as the text marks it up, and set in a
typewriter face wherever the index is shown.** An identifier's part of a
term holds the element the text has around that thing --
`<primary><function>attribute-string</function></primary>`, a `code`, an
`option`, a `filename`, a key in `keycap` --, and what says which thing of
that name is meant stands behind it in parentheses, OUTSIDE the element:
`<primary><function>element</function> (flow object class)</primary>`. A
term is filed, merged, looked for and measured BY ITS TEXT ALONE; the
markup is how it is shown. So:
 - the panel sets such a line in a typewriter face where its term marks it
   up, a key as a key, and so does the card in what it offers;
 - "index this" with the caret in such an element of the text, or with all
   of it selected, takes THE WHOLE NAME with its element as the primary and
   lays the term before that element (a piece of the name selected: that
   piece, where it stands);
 - beside each part the card has the element its name is marked up with --
   the one taken along from the text, the one of an entry that was offered
   and taken or typed out, the one the term has --, to choose among those
   the document type takes in a part (twenty-six of DocBook's, `function`
   to `guimenuitem`), or "plain" for a notion; a part that is written
   otherwise (two keys with a plus sign between them, a name inside a
   phrase) says "as written" and stays so, and a wording typed over it is
   written in the same form where it has it -- each key in its `keycap`
   again;
 - "another wording everywhere" has the element beside the wording and
   writes EVERY term of the line in one form: the element chosen, else the
   other entry's where the wording is one the index has, else the line's
   own. "Made one with" writes the terms as the line that stays writes
   itself, at every level; under another entry a line keeps its markup as
   the secondary it becomes;
 - a ninth measure: A LINE WHOSE TERMS DO NOT WRITE IT ALIKE -- the same
   text with markup in one term and without in another, or in two
   different elements (the attributes of the markup are not compared) --
   is marked and said with the forms it has, shown as the marked-up one
   writes it, and mended by "another wording everywhere" with the wording
   as it is.

**"index" shows the index beside the pages**, in the place of the
structure (one of the two is seen): THE INDEX AS IT WILL BE FILED, made
of the terms without a page being set -- primaries, what stands under
them, what they refer to, each line with the number of its places, a
range marked. The order is the stylesheets' own (`filing-key` and
`arranged` of `docbook/dsssl`, said again in `web/filing.mjs`: by letters
and digits whatever signs stand before them, what a part says it is
sorted as, the plain letter before one with a mark, small before
capital, terms one line only where their text is the same).
 - The box over it: what is typed is looked for at once -- compared as the
   filing compares, capitals, marks and signs being none. The arrows mark
   a line, the Enter key goes to its place and again to the next, the
   Escape key empties the box and then gives the keys back to the text.
 - A click on a line puts the caret where its term stands and brings the
   page into sight, a click again goes to the next of its places; the
   line under the list says which place of how many and on which page,
   and of a range where it ends, with a button that goes there.
 - "⋯" at a line: its term opened in the card; ANOTHER WORDING
   EVERYWHERE -- every term filed under the line, and under the lines
   under it, says the new wording, and a wording the index has already
   makes the two entries one; MADE ONE WITH another line, chosen from
   those offered; its places made A SECONDARY OF ANOTHER ENTRY (what it
   had as secondaries become tertiaries; refused where a term of it has
   a tertiary); ALL ITS TERMS TAKEN AWAY. Each is one step of the
   history however many terms it changes: one undo takes it back.
 - WHAT IS WRONG WITH THE INDEX AS AN INDEX is counted over the list and
   marked at its line; the count is a button that shows those lines
   alone, each with what is said of it. Eight measures of the index (and
   the one of its markup, above): a line with more
   than six places; more than seven secondaries under a primary; a
   secondary alone; places of a primary's own beside its secondaries,
   other than the one that is `preferred`; a line that refers to another
   entry and has places; lines beside each other that differ only in
   capitals, signs, marks or a plural ending; a see or see also that
   leads to no entry; a range that never ends.
 - "WHERE ELSE IT STANDS", for any line: the places where the words of
   the entry stand in the text and no term of it stands in the same
   paragraph, LISTED in the place of the index in the order of the book
   -- one a paragraph (the first of it, with how often the words stand
   there beyond that), each with its sentence, what was found marked in
   it, under the heading of its section. A click on one, or the arrow
   down and up, goes there: its words selected on the page, the page in
   sight, the keys still in the list. The Enter key -- or "+" at a row --
   lays a term of the entry right before the words, written AS THE INDEX
   WRITES IT (its markup, what it is sorted as; a name's term before the
   element the name is in), one step, and goes on to the next place.
   Over the list stands which place of how many that are left it is, and
   how many were indexed. The list is read anew whenever the document is
   another: a term taken back, its place is there again. The Escape key
   ends it. What is looked for:
    - a NOTION (a part without markup) word by word -- whole words, one
      behind the other with white space or a hyphen between them, small
      or capital, with or without marks over the letters, and not where
      the text marks a name up -- each word in the forms a rule without
      a dictionary makes of it. In English: the plural (-s; -es behind
      s, x, z, ch, sh, o; -ies), of an entry in the plural the singular,
      -ed and -ing (a final e dropped, a final consonant behind one
      vowel doubled), and 's. In a document whose first element says it
      is German (`xml:lang`): the word and what it is without one of -e,
      -en, -er, -ern, -es, -em, -n, -s, each with any of those endings
      (a, o, u also with their marks), and a word the entry writes with
      a capital only with a capital. What stands behind a wording in
      parentheses is not looked for.
    - a NAME (a part its term marks up) exactly as it is written, not
      inside a longer name, and only where the text has it in an element
      of the same name: the function `element` is not the word element.
    - a line UNDER A PRIMARY where the primary stands and, in the same
      sentence, every word of the line's own wording that says something
      (not "of", "the", "in") in any order.
   Indexed already, and so not listed: a paragraph with a term of the
   entry or of a line under it, one that lies in a RANGE of the entry,
   one in an element a term of it names (`zone`). Not looked at: a
   heading, text that keeps its lines, what is said about the document
   (`info`), an index term.
The panel reads the terms a moment after the hand rests, and only while
it is seen; nothing of it is asked under a key. Measured in a book of
541 pages with 2363 index terms: the terms read and the index made in
16 ms, 6 ms where no term is another; the list made anew for a letter
typed into the box in 5 ms (three hundred rows at a time, more as it is
scrolled); a key in the text 1138 ms with the panel shown against 1131 ms
without -- the engine's second for a key in that book, which is not the
panel's. Another wording in every term of an entry with fourteen places there:
1.6 s, the whole document being set; the switch, 2.7 s. The places of an
entry (the same book later: 552 pages, 2098 terms): the document read as
its paragraphs and the list shown with its first place gone to in 35 to
60 ms (three hundred rows at a time), an arrow key 0.2 to 0.3 s, a place
indexed and the walk at the next 1.6 s -- the engine's setting of the
book.

**The same measures without the application**: `tools/index.py [--full]
<files or directories>` reads the index terms of the XML files with
regular expressions and says how many terms, lines and places the index
has and what is wrong with it, kind by kind and in the panel's words
-- the line whose terms do not write it alike among them, everything
else by the text of a term alone --; `--full` prints the index as it will
be filed, what a term marks up between backticks; `--wrong` and `--index`
only the lines a script reads, `--by-signs` files as
`%index-file-by-letters% #f` does; `--where <entry>` lists the places
where the words of an entry stand and no term of it does, as "where else
it stands" lists them -- the heading of the section, a tab, the sentence
with what was found between asterisks (an entry under a primary is named
with the primary and a comma before it). A file a document names as an entity
of its own is read where it is referred to, so the terms are in the
order of the document. Of a set of books each book is measured by itself,
as the stylesheets make an index of the terms of the book it stands in:
one after the other under a line that names the book, or the one
`--book <id>` names (the panel of the application does not: of a set it
files the terms of all books as ONE index, below under "Not here"). What it does not
know is said in its head: it is
no parser (a term in a marked section, an entity of the document's own
in a term), a term's `type` is not looked at, a place is a term, not
a page, and what takes text is not read from a document type: an element
takes text if it has some of its own anywhere in the files read.

Held in `tests/web/filing.mjs` (a book with every case of filing set by
the engine with the dazy stylesheets, by letters and with the signs
first: the lines of its index on the pages are the lines said here, one
for one, marked-up terms among them; a book with every case of what is
wrong: the nine kinds, and `tools/index.py` saying the same line for
line; what answers to something typed, an entry offered with its
markup; the forms of a word, a notion, a name and a line under a primary
found in a text, and a book with every case of where an entry stands --
ranges, a zone, a footnote, a listing, what is said about the book --:
the places said here, and `tools/index.py --where` saying the same line
for line), `tests/web/terms.mjs` (every command with the
fixture's document type and with `docbook/dazy.dtd`, an engine that sets
anew and one that keeps -- after each the document valid, written, read
again as the same, its pages those of the file; each taken back with one
step; a name taken along from the text, worded anew in its element, a
line written alike in all its terms, an entry made one with a marked-up
one and put under one; the places of an entry read without anything
selected or set, one indexed in one step, a place of the document as it
was refused; the switch), `tests/web/index.mjs` (the panel and
the card over elements that are no browser's: the typewriter face of a
line and of an offer, the element chosen and taken off in the card and
set for every term of a line, a range offered only where something is
selected, the places of an entry listed, gone to, indexed and read anew),
and worked in a browser on the dazy
book: the terms switched on and off, a word indexed with an entry taken
from those offered, a range over two paragraphs, a wording changed in
eight terms and taken back with one undo, the box, the places gone to,
and the files saved -- the difference of the directory was the three
terms, and the engine set the book from them; and, with its terms marked
up, a name of the text indexed with its `code` and with what says which
behind it, an offered entry laid plain, the line then said to be written
two ways and written alike again with one command and one undo; and the
places of an entry gone through with the keys and the pointer in both
books -- a notion in 92 paragraphs of the one, a key (`keycap`) whose
term was laid before its element with its markup and saved: one line of
one file. The path under the bar opens the INDEX's card for an index
term the caret is in, and the menu of a term's row in the structure has
"its index term": the card every element has is not what an index term
is changed in. Not
here: an index of a
`type` (every term is a line of the one index); an index for each book of
a set -- the panel files the terms of all books of a set as one index,
which is the index a `setindex` prints (held against the pages: its lines
are that index's, line for line) and the index of no book where each book
has an `index` of its own: a word of two books is one line with the places
of both, and the measures are the set's, so two words that stand in
different books are called alike and a line that has four places in each
of two books has too many, while a secondary alone in its book and a `see`
to an entry only another book has are not said (the terms of one book
filed by themselves are that book's printed index, and what
`tools/index.py --book` says, line for line -- the panel does not ask for
them yet); the `zone` of a term is
counted and kept, not made or changed in the card; the card chooses ONE
element around a name, without attributes -- markup in the middle of a
wording, an attribute of it (`<tag class="attribute">`) or one element
inside another is kept where a part has it and made in the file, and a
wording typed over a part of several pieces that has not their form is
plain; the terms a
book has already are not marked up by a command of their own (the line
says where they differ, and one command writes a line alike); the page a
place is on is the page of the document
as it is set now, counted from the first, not the number printed on it;
the places of an entry are found by its words -- no synonym, no
irregular plural (indices), no word parted from its compound, a document
of two languages by the language of its first element -- and one is
listed for a paragraph, the first; whether a word that stands somewhere
is a place a reader should be sent to is not judged; the panel and the
structure are not seen side by side.

## A stylesheet made from the document type

The editor edits the page a stylesheet makes, and a document type without
a stylesheet had no page. `web/plain.mjs` MAKES ONE: out of what the
document type declares -- its elements, what each holds, its attributes --
and what it says its elements are for (the hints, above), the text of a
stylesheet in DSSSL that dazzle sets its documents with, and the pages can
be edited. `plain_of(core)` makes it for the document type a core has
open (`under`: hints laid under one that says none itself, as `hints_of`
takes them), `plain_sheet({ elements, attributes, hints, doctype })` of
what was asked already; `text` is the stylesheet, one file, and `left`
says what nothing was made of, a line each.

EVERY ELEMENT HAS A RULE, by its role where the hints say one and by what
it holds where they say none. An element that holds TEXT is a paragraph
where it stands among paragraphs and a piece of the line where it stands
in one: where the document type leaves no choice the rule says which, and
where it leaves one -- an element that stands in a paragraph here and
under a section there -- the rule asks on the page what it stands in. One
that holds ELEMENTS is what they are, one under the other, and in a line
one beside the other with a space between. One that holds NOTHING shows
its name, small and grey -- a thing to see and to click on --, and where
an attribute of it refers to another element it shows what that one is
called, the text of its heading, as a link to it; an element in a line
with such an attribute leads there too. BY THE ROLES: a heading is set by
its level, in steps -- `depth` by how deep its context is nested, one
below the heading of what holds that context where one is said, and
where the heading of sections stands in what holds sections (the title
of a chapter) it is a step larger there, anywhere else the title of what
it is in --; a paragraph; a list whose items have a bullet -- a dash in a
list in a list -- or their number, the mark hanging before the first
line: an item that holds text makes that line itself, in one that holds
paragraphs its first paragraph does, in its own rule, and an item that
begins with a list has its mark on a line of its own; text that keeps its
lines; a quotation, set in from both sides; a figure; a table with its
rows and cells, each made by its own element, a row without content as
high as a line, the rows also where they stand in elements between the
table and them, what the table holds beside its rows before and behind
it; a picture from the file its attribute names, as large as it is and as
wide as the text at most, in a line as high as the line; and in a line
bold, italic, underline, strike, low, high, code, a link and a break. A
role told by the value of an attribute is a branch of the element's rule,
a role in a context a rule of the element there.

AND BY THE ROLES THAT ARE NO MARKS AND NO PARAGRAPHS. A FOOTNOTE has its
number where it stands, small and high, and what it holds at the foot of
the page it is called on (dazzle's `page-footnote`: a line over the first
of a page, what does not fit goes on at the foot of the next) -- the
number before its first paragraph as an item has its mark, every
characteristic of its text said anew, so that a footnote called in a
heading is no heading; the editor edits it there. A REFERENCE says what
its target is called -- its heading, with its number where it has one --
as a link. TERMS: a term heavy on a line of its own, what is said of it
standing in under it. A REMARK stands in with a line over it and under
it, and one that begins with no title has a word over it, the name of
its element as it is written (Note for `note`). A CAPTION is the title of
what it is in. A TABLE has its columns as the document describes them --
the width a share of what is left (`2*`, `30%`) or a length (`3cm`), the
text of a cell where the cell says, else where its column says --, the
rows of its head heavy and set again where the table goes on on the next
page, those of its foot at its end; an element that is a table and holds
another that is one (DocBook's `table` around `tgroup`) is what it
holds. WHAT IS SAID ABOUT THE DOCUMENT is left out (`%show-meta%` shows
it where it stands, each part with its place), and THE TITLE PAGE has its
lines in the middle, the title of the document large, and what follows
it begins on a new page.

THE DOCUMENT AS A WHOLE, where the roles say what its sections are. The
headings of sections have their NUMBERS before them -- 1, 1.1, 1.1.1:
which one a section is among those of its name in what holds it, behind
the number of that; the document itself has none. A document with three
sections or more has its CONTENTS before its first: a line for each down
to the second level, with its number, its heading and the page it begins
on, a link to it. The title of the document stands AT THE HEAD OF ITS
PAGES, the number of the page at the foot. And what holds sections in
something that holds such -- a chapter of a book whose title has no
level of its own -- begins on A PAGE OF ITS OWN, a sequence of pages with
its heading at their head beside the document's, none on the first.
Each is A PARAMETER AT THE HEAD OF THE FILE, beside the measures of the
page: `%heading-numbers%`, `%contents-depth%`, `%contents-from%`,
`%contents-title%`, `%chapters%` (the elements that begin on a page of
their own -- name the element of a chapter there where the document type
gave its title a level) and `%show-meta%`; `%numbered%` further down is
what is counted. A heading shown again -- in the contents, at the head of
a page, by a reference -- is taken as a string, without a footnote that
is called in it: nothing of the document is processed a second time.

THE STYLESHEET IS WRITTEN TO BE WRITTEN ON. Sizes, fonts and parameters stand first,
then what the rules share -- a procedure each for a heading, an item, a
table, with a comment that says what it does and why --, then the rules
by what they are, each a few lines, with the tip of the document type
beside a role; the elements no hint speaks of stand together, a line
each, with how one of them is given a rule of its own. Nothing is in it
that no rule needs: a document type without a list has nothing about
lists. And it is such that its pages can be edited, by the rules the
stylesheets for DocBook are held to: an element that holds text makes its
own paragraph or its own sequence in its own rule and has a place on the
page while it is empty; every element is processed where it stands; a
line the stylesheet writes by itself is made in a mode, so that an
element that holds paragraphs is none; the pages end with a place for
the last empty element; and nothing a valid document holds stops the
engine -- a reference to nothing shows its name. The text is ASCII, and
what it takes from the document type -- a name, a value, a tip -- is
written so that it is no markup to the parser that reads a stylesheet.

THE APPLICATION sets a document with it where its directory has no
stylesheet: none named when the program is started, none in the
directory's settings, no copy of the outfit for DocBook and no file
`.dsl` to choose from (where it has some, the list of them offers
"none of them: a stylesheet made from the document type"). The document
type is read, the stylesheet made -- for a DocBook document with
DocBook's hints laid under -- and laid before the engine and the language
server under the name of the document type beside the document
(`memo.dsl`; a name no file has), AS IF IT WERE A FILE: the document is
edited on its pages, and the panel of the stylesheet shows and changes it
like any other. It is no file: a line of the bar says that these pages
are set with a stylesheet made from the document type, how many elements
by their roles, and the button there, "keep the stylesheet", writes it
into the directory -- as it stands in the panel, where it was changed
there; never over a file -- and names it in the directory's settings.
From then on it is the directory's stylesheet. Until then the page makes
it again each time it is opened, from the document type as it is then --
and WHEN THE DOCUMENT TYPE CHANGES UNDER THE OPEN DOCUMENT: a file it is
read from (`.dtd`, `.ent`, `.mod`, `.ed`) written by another hand is
taken in, the document is read again with it, what was typed and not
saved carried along, and the stylesheet is made again from the document
type as it is now; the line that says what was taken in says so. One
that was written on in its panel, or kept, is not made again: of A
STYLESHEET THAT WAS MADE AND KEPT the page says which elements the
document type declares that it has no rule for (`unruled` of
`web/plain.mjs`) -- when it is opened, in the line of the bar, and when
the document type changes under it. No server of the stylesheet's
language can know that; the document type says it.
And AN XML DOCUMENT NEEDS NO DECLARATION NAMED: where none is, a file
`xml.dcl` beside the document or at the top of the directory is taken,
and without one the page's own -- a directory with a document type and a
document is all the application needs. WHAT HOLDS NOTHING COMES AND GOES
AS A WHOLE there: where no handles are written for a document (no
`dazy.json` beside it, and not DocBook's), the elements its document type
declares EMPTY -- but for the one the hints call a break -- are what the
handles call `atomic`: a click on the name one of them shows selects it,
and one key takes it away.

Held in `tests/web/plain.mjs`, for six document types: the letter of the
fixtures, which says nothing, and the same with hints; the memo of the
book's examples with its hints; a report written there that uses every
role of a paragraph and of a line, with its hints and without; a manual
written there that is a document as a whole -- title page, what is said
about it, chapters and sections, footnotes, a reference, terms, remarks,
a table of forty rows with columns, head and foot --, of which the pages
are asked: the title page by itself, the contents with numbers and links
before the first chapter, a chapter on a page of its own, the titles at
the head of the pages and no footnote in them, the footnotes at the foot
with their numbers, the head of the table on both of its pages, and each
parameter switched; and DocBook as `docbook/dazy.dtd`
declares it, with DocBook's hints laid under. Of each: the stylesheet is
ASCII and no markup, has a rule for every element and for nothing else,
and is the same text when it is made again; the engine sets the document
without a message; dazzle's language server for DSSSL finds no problem
in it, not a definition that is not used; every element that takes text
has a place on the pages, without content and with a text in it; and an
editor types, splits and joins on those pages, lays marks, makes a list,
a table and a section, takes a footnote from the catalogue and types at
the foot of the page, makes a list of terms of a paragraph, a table whose
rows stand in its body, a reference -- and the contents follow a heading
that is typed on and a section that comes in, the head of a table on the
next page what is typed into it -- with an engine that sets the whole
document and
with one that keeps what it made --, each command valid, its caret on a
page, the pages shown those of the file as it is written. With python3 a
document for each of DocBook's 412 elements (`docbook/tests/every-element.py`)
is set without a message, and each of its 196 elements that take text is
asked for its place. `tests/app.mjs` holds the keeping: the stylesheet
sets the letter while it is no file, is written into the directory, never
over a file, and named in its settings. In Chrome, at copies of a memo, a
report and the fixtures: a directory of a document type and a document
opened, set and typed into; the stylesheet shown in its panel without a
problem, changed there, and kept as it stood; the page opened anew with
it as the directory's; "none of them" in a directory that has
stylesheets; and a click on the name of an element that holds nothing,
which selects it, the Backspace key, which takes it away, and "undo";
and at a copy of the manual: a heading typed on and its line of the
contents, a footnote from the catalogue typed at the foot of its page and
a click into one that was there, a paragraph made the term of a list of
terms, a table from its button with the Tab key from cell to cell, the
head of a table typed into on both of its pages; the document type
written anew under the open document -- the stylesheet made again, with
the rule of the element that came, what was typed still there --, the
stylesheet kept, the document type written once more, and the line that
says which element the stylesheet has no rule for.

Not here: a label before a number ("Chapter 1", "Table 2") and numbers
of figures and tables, with lists of them; an appendix counted with
letters, a preface that is not counted -- each element is counted among
those of its name (take a name out of `%numbered%` and it has no number
and no line in the contents); a heading by itself, one that begins no
section, in the contents; a text shown again with the marks it has in
the document; pages that differ left and right, and other numbers for
the pages before the text; cells that span, and what stands among the
rows of a table and is neither row nor column (not shown); a picture
whose file is not there (nothing is shown, and no message), and an image
by anything but a role with `src`; a link to an address (the editor
follows those itself); the last line of a remark is not kept with it
where a page ends; and whatever the roles have no word for -- such
elements are set by what they hold. A chapter whose title the document
type gives a level is no chapter to the stylesheet until `%chapters%`
names it: a section of the first level that holds sections looks the
same in an article. For DOCBOOK the stylesheet made is close to the
stylesheets of this repository where the hints reach -- title page,
contents, chapters on their own pages, tables in both forms, pictures,
footnotes, lists of terms, remarks, procedures --, and DocBook has those
stylesheets: the title of a chapter that stands in its `info` is set as
a title of what it is in, and what `info` holds anywhere but on the
title page is set where it stands. The heading of what holds sections is
one size for a book, a part and a chapter. The stylesheet is made for the
document at hand: another document of the type, whose document element
stands only in lines there (a document that is one `em`), is set as a
line that is no paragraph of its own. The names of elements beyond ASCII are written as
they are, and the file is then no ASCII. When the document type changes
under an open document, the bar and the handles -- made of the hints when
the page was opened -- follow only when the page is loaded again; and a
stylesheet that was kept gets no rule written into it: the page says
what it lacks. The page says of a hint that names a role the
editor has no command for only in the console.

## DocBook's document type

`docbook/dazy.dtd` is a DTD for DocBook 5.2.1 -- for which DocBook has none:
it is defined by a RELAX NG schema, and the last DTD was a convenience
beside 5.0. It is a variant by the name of *dazy*, not DocBook's own; it
takes every valid DocBook 5.2.1 document a DTD can take, and where a DTD
can say what the schema says it says it: the 390 elements of DocBook and 22
of MathML, the titles of a chapter, a section, a figure demanded and taken
once, an attribute required where the schema requires it. `docbook/README.md`
says how it stands to the schema element by element, what it takes more
and what it cannot take, and how that is checked (`docbook/against-schema.py`,
`docbook/tests/run.sh`; the schema itself is not in this repository).

The editor asks a document type what may stand where, so a more exact one
is a more exact editor. With this one, against the DTD of 5.0:

- **What must have a title comes in with it, and the caret is in the
  title**: a chapter, an appendix, a preface, a part, an article, a figure,
  an example, a task, a section laid around paragraphs. The Enter key there
  goes on to the paragraph under it. (With the DTD of 5.0 a chapter came in
  as a paragraph and nothing over it.)
- **A title that must be there does not go** -- not erased, not with its
  tags taken away --, and it is said what the element takes at that place;
  one that may be missing (a note's) goes. No second title is offered behind
  one, and none is taken: what the catalogue offers there is `titleabbrev`,
  `subtitle` and `info`.
- **An attribute that must be given is asked for before the element comes
  in**: the ID of an `anchor`, of a `co`, an `areaset`, a `production`; what
  a `footnoteref`, a `coref`, a `synopfragmentref` refers to; the columns of
  an `entrytbl`. The catalogue says them (`required`), the card of the path
  asks, and the element is laid with them in one step -- an ID another
  element has is refused, a reference to nothing likewise.
- **What came with DocBook 5.1 and 5.2 is in the catalogue**: 28 elements,
  and what changed in the old ones -- a section, a chapter, a glossary may
  be a title alone, so a glossary, an index and a table of contents are
  among what can be laid around a paragraph.
- **A counted list says how it counts**: `orderedlist` has its
  `continuation` and `inheritnum` from the DTD where a document says
  neither, and the stylesheets for DocBook, which stop at a list without
  the second, set it.

Held by `tests/web/docbook.mjs` given the DTD (in `tests/web.sh`): every
command of DocBook's handles over the fixture's document held against the
whole of DocBook, with both kinds of engine, valid after each and set as
the pages shown; and what only this document type has -- the titles, the
attributes that must be given. Three books (313, 154 and 31 pages, the last
with equations in MathML) were opened in the application with it and with
the DTD they were written against: they open and set the same pages in the
same time (the parser takes 30 ms longer over the larger document type,
of half a second to a second and a half), a key costs the same, and the
Enter key or a new section 10 to 40 ms more of 70 to 280 -- measured with
an engine that read the document type again for a change that is more than
text; one of 2026-12-24 or newer does not.

The stylesheets written for it are "DocBook's stylesheets", below. The
DocBook DSSSL Stylesheets 1.79 set it too, as far as DocBook 4 goes, for
which they were written: they know nothing of what came later (the 28 new
elements are set as their text, in red, as those stylesheets set whatever
they have no rule for) and stop at a `formalpara` whose title is empty, so
that under them one does not come in from the catalogue: it is taken back,
and the engine's message is said.

Not here: the application does not
lay this DTD under a document: a document names it itself, with a copy
beside it. The hints are still laid under by the name of the document
element, whatever document type it has. (What copies the DTD and the
stylesheets into the directory of a book, and says that a copy there is
older than this one: "The outfit for DocBook", below.) The Schematron rules
of DocBook are held nowhere.

## DocBook's stylesheets

`docbook/dsssl/` holds the dazy stylesheets for DocBook: DSSSL stylesheets
for DocBook 5.2.1 as `docbook/dazy.dtd` declares it, written new for dazzle
and for a page that is edited -- `dazy.dsl` with a file for each subject,
two small stylesheets over it as examples (`scaly.dsl`, `standard.dsl`),
and `html.dsl`, which makes pages of HTML of the same documents.
`docbook/xml.dcl` is the SGML declaration a document is read with.
`docbook/dsssl/README.md` says how the rules are made, what a stylesheet of
one's own says again, and lists the parameters.

- **A set of books is one document and a file for each book**:
  `%set-book%`, given for a run (`-V '(define %set-book% "guide")'`), sets
  the one book of a set that has that `xml:id` by itself -- the title of
  the set over its own on its title page, its contents, its pages, its
  index, numbered as in the set. A reference that leads into ANOTHER
  book of a set says the book, and behind a number the title ("Chapter
  2, "Tides" in *The Coast*", `%xref-other-book%`), on the printed pages
  and in HTML; in the file of one book it is text and no link. An ID no
  book has stops the engine.
- **A book, an article, any element by itself is set**: title pages, the
  contents with their pages -- the number of a line at its right edge
  also where a title fills its measure --, lists of figures, tables and
  examples, chapters, appendices and sections numbered, the parts of a
  book counted within it, figures, tables, examples
  and equations numbered in their chapter, cross references that say what
  they refer to -- or what their `xrefstyle` tells them to --, footnotes at
  the foot of their page, admonitions, the lists, CALS and HTML tables,
  listings with numbered lines and with the marks of callouts beside
  them, pictures, MathML, synopses, messages, a glossary, a bibliography,
  reference pages, and an index made of the index terms of the text --
  filed by their letters whatever signs stand before them, terms that
  differ in their capitals side by side, in two columns under its
  heading, a page said once in a line though two terms stand on it --,
  with page numbers that lead to their places; in the PDF the links and
  the outline; at the head of a page its chapter, at the foot its number
  -- i, ii before the text, then 1, 2, 3 through the chapters --, at the
  outer edge for a book printed on both sides. The words the stylesheets
  write are English or German by `xml:lang`.
- **What belongs together stays on a page**: a heading with what follows
  it, a figure with its title, the head of a table with its first row, a
  reference page shorter than a page, and a paragraph that ends with a
  colon with the listing, the list, the figure or the table it announces
  (`%lead-in-colon%`); a listing is divided with no fewer than three
  lines at the foot of a page and at the head of the next
  (`%verbatim-min-lines%`), so one of five lines is not divided at all.
  With two books of 535 and of 224 pages: as many pages and one fewer, a
  paragraph with a colon the last line of 8 pages and of none where it
  was of 63 and of 14. A row of a table that no page holds is divided, so
  a listing longer than a page has its line numbers and the marks of its
  callouts beside it too.
- **Columns, frames, shades and parted words are parameters**: the text
  of a page and a title page in columns (`%page-n-columns%`,
  `%titlepage-n-columns%`; a picture is as wide as its column), the
  index in as many as `%index-columns%` says, of one height on its last
  page; a shade behind a listing (`%shade-verbatim%`), a frame around a
  sidebar and around a note (`%sidebar-frame%`, `%admon-frame%`), drawn
  from page to page; words parted where a line ends (`%hyphenation%`) by
  the patterns of the language the document and each of its elements say
  in `xml:lang` -- pattern files are laid where `DAZZLE_HYPHENATION`
  names, none comes with dazy (`docbook/dsssl/README.md` says how).
- **A title page is two lists**, of what stands on its front and on its
  back, for a set, a book, a part, a reference and an article, under the
  names they have in 1.79: a stylesheet over these says a list again.
  What both name is said again on the back, and what neither names is set
  there too -- nothing written into an `info` is on no page.
- **Every element that takes text has its place on the page, empty too**
  -- 180 of the 196 that take text; the other 16 describe the document and
  are on no page (`titleabbrev`, `alt`, the signs of MathML and a few of
  `info`) or are on one only when asked for: the stylesheets have a switch
  each for remarks, for annotations and for index terms, and an
  `indexterm` that is shown stands where it is in the text, small and
  between angle marks, each of its parts a place of the page. A title is
  set by its own rule, the mark of an item by the item's first paragraph,
  a line the stylesheet writes itself in a mode: no element that holds
  paragraphs is one.
- **Nothing the document type takes is refused**, and each of its 412
  elements has a rule of its own: a document for each is set without a
  message, and through the editor 219 elements of the catalogue come in
  behind a paragraph and at the caret in one, each set, with the caret on
  its page; a footnote is typed into and clicked into at the foot of its
  page.
- **The end of a chapter costs no page**: what tells the engine where an
  element without content stands at the end of a sequence of pages is
  made only where such an element ends it -- behind the room the last
  paragraph asks for under itself it stood alone on a page of a head and a
  number, whenever that room did not fit.
- **A line of a listing that is longer than the text is wide is broken**,
  not run over the margin: a not sign stands at the end of the line that
  was broken, and what is left of it is two characters in
  (`%verbatim-wrap-char%`, `%verbatim-wrap-indent%`) -- a line that ends
  where the document ends it has neither. A listing with numbers or
  marks beside it is not broken.
- **A long name in a line of text is broken at its own places, and never
  runs over the edge**: what the typewriter face sets -- a file, an
  option, a function, a parameter --, a command and an address written
  out may end a line behind a hyphen, an underscore, a slash or a colon
  and before a point, between letters or digits, with nothing put in (a
  hyphen put into a name would be read as one of its characters, a point
  at the end of a line as the end of a sentence). Five letters or digits
  stand at least on either side of such a place, so `book.xml`,
  `dazy.dsl` and `-t` go to the next line whole. A name wider than its
  line without a place is parted where the line ends, with the not sign
  of a listing at the end of the line: a name that goes on is told from
  one that ends. The line of a long name in the index is broken the same
  way. `%name-wrap%`, `%name-wrap-after%`, `%name-wrap-before%`,
  `%name-wrap-min%`, `%name-wrap-char%`; it wants a dazzle of 2026-12-25
  or newer -- an older one sets a name as a word.
- **The parameters are those of 1.79**: 142 of the 157 of its print
  stylesheets are here under their names and with their meaning
  (`docbook/dsssl/param.dsl`, each with a comment that says what it does);
  the other 15 are named in `docbook/dsssl/README.md` with the reason --
  backends, floats, a writing mode and what else the engine does not do.
- **Against the DocBook DSSSL Stylesheets 1.79**, with three books: every
  character those show is shown; the stylesheets are 6,800 lines with two
  languages where those are 21,600 without their 38, and dazzle sets a
  book of 130 pages with them in 0.17 s where it takes 0.43 s with those.

- **The same documents become pages of HTML** (`html.dsl`, with
  `dazzle -t sgml-html`, which a dazzle of 2026-12-25 or newer has): HTML5
  with one style sheet, in one directory -- the books of a set each in
  a directory of its own under the set's, with the links between them
  going the way between --, read from a file system and under any path
  of a server. A book is a first page with its title
  matter and contents and a page for each part, chapter and appendix --
  sections too, down to a depth, or everything in one page --, each named
  by the `xml:id` of its element, or after the nearest element with one
  and its place under it, so a name stays while the text elsewhere
  changes. Every page says the pages it stands in and the way to those
  around it, and has the contents of its own sections. An element is the
  element of HTML that means it, with its DocBook name as the class;
  numbers, labels, references, title matter and the order of the index
  are what the printed pages have, because the files that work them out
  are the same files (`labels.dsl`, `numbers.dsl`, `structure.dsl`,
  `references.dsl`, `filing.dsl`, the words in two languages, and the
  parameters, which keep their names). Footnotes stand at the end of
  their page with links both ways, a listing has its line numbers and
  the marks of its callouts in a column beside it, a table scrolls in a
  box of its own, MathML is passed on. The style sheet follows the
  reader's system into light and dark, has rules for narrow screens and
  for paper, and fetches nothing. **A long name ends its line where the
  printed page ends it**: behind `-`, `_`, `/`, `:` and before a point,
  with five letters on either side, by the same parameters -- the page
  says the places (`wbr`) and holds a short name together, an option
  with its argument too (`-t pdf`), nothing is put into the name, and
  what is copied from a page is the name; one that no place serves is
  broken where its line ends, so no page is wider than a phone's screen
  for a name and no table wider than its page for the names in its
  cells. **The words of a listing are in colours** where it says its
  language (DSSSL, XML and its kin, the shell, Python, JavaScript, JSON,
  C and its kin, Scaly, SQL, CSS): comments, strings, keywords, numbers,
  tags and attributes, each a class the style sheet colours light and
  dark, the text character for character what the document has. **The
  directory holds all a reader needs**: the engine is started beside the
  document and told the directory of the pages (`-V '(define %html-dir%
  "site")'`), and the pictures, films and sounds the pages show are
  copied into it byte for byte under the paths the document names them
  by -- with a dazzle that has the flow object `file-copy`, which the
  stylesheets ask for; one that is not there is said and the pages are
  written; with an older engine nothing is copied and a page addresses
  a picture where the document has it. An `olink` leads into another
  book of the same set (`targetdoc` the book, `targetptr` the place), and
  a `nonterminal` to the production that defines it, on the printed pages
  too. Two books -- one book in two languages -- can share a directory,
  told apart by what stands before the ending of every name
  (`%html-name-suffix%`), each with its index and its search; the names
  of files can be in small letters, the first page can end otherwise than
  the others, the first section of a chapter can stay on the chapter's
  page; and three places are there for what is a book's own without a
  rule copied -- under the title of the first page, at the head of every
  page, and what a picture is in a page (an `object` for a drawing).
- **The index is a page, and a search on every page**: the index page is
  made of the index terms, filed exactly as the printed one, each place
  the title of the section it stands in and a link to the term itself.
  An identifier marked up in an index term (`<primary><function>...`) is
  in the typewriter face in the index, a key a key -- on the printed
  pages, on the index page and in what the search shows --, and terms are
  one line by their text alone, with markup or without. A command, heavy
  in the text, is a name in the typewriter face there too: heavy in an
  index is the page that defines.
  A box on every page searches it as one types: the entries that begin
  with what was typed first, then those in which a word does, then the
  rest, with the lines under them and their places; compared as the
  index is filed, so `show` finds `%show-indexterms%` and `-t` finds
  `-t`; `see` shows where it leads; the titles of chapters and sections
  under the entries; `/`, the arrows, Enter and Escape. The entries are a
  script the stylesheets write beside the pages, read when the box is
  first used -- it works from a file system --, and without scripts the
  box is a link to the index page. In a set of books the box shows what
  it found in the book that is read first, and what each other book has
  behind it under that book's title, a few of each. A document with
  index terms and no `index` element gets an index page where a
  parameter names it (`%html-generated-index%`), as the printed pages
  have none without the element.

*Not here:* in HTML, a search of the whole text, a sign where a name is
broken by force, colours by a language's grammar; on the printed page,
colours for the words of a listing (a stylesheet cannot colour a text
that stays the document's); what the engine does not do
yet -- floats, margins that
change sides, a table
taken from one column to the next (so the word of an entry of the index is
said again where its lines go on only in an index of one column,
`%index-repeat-primary%`), a matrix; `olink` into a document that is
no book of the same set; an index of
anything but the Latin alphabet in its order; MathML edited on the page;
pattern files to part words by. All of it wants a dazzle of 2026-12-24 or
newer: an older one sets the same documents without a word, and without
what is kept, framed, in columns, counted through, said once or parted
(`docbook/dsssl/README.md`, "With an older engine"; one before
`page-footnote` sets footnotes behind their chapter with `bop-footnotes`
`#f`). The application sets a document with these stylesheets where its
directory has a copy of them ("The outfit for DocBook", below) and lays
none under a document of a directory that has not.

## The outfit for DocBook

What a DocBook document is read, set and edited with is an OUTFIT, and a
book keeps a COPY of it in its own directory: the document type
(`docbook/dazy.dtd`), the SGML declaration for XML (`docbook/xml.dcl`), the
catalogue that names the document type (`docbook/catalog`), the stylesheets
(`docbook/dsssl/`: `dazy.dsl` and `html.dsl`, the files they are made of,
the two stylesheets over `dazy.dsl`, their README), the text of its licence (`docbook/LICENSE`) and the
hints for whoever edits (`app/handles/docbook.ed`) -- files that print with dazzle alone. Nothing
of the editor is among them, and the document type needs no character sets
beside it. A book is set with ITS copy, in a terminal and in
the application: the page that was edited stays the page that is printed,
whatever dazy has meanwhile.

- **A stamp says what a copy is** (`docbook/dazy.outfit`, copied with it):
  the version -- a number that counts up, one for every outfit that is
  committed and differs --, the day, and every file with the SHA-256 of its
  text, a line end of two characters counted as one, so that a checkout
  which converts line ends has changed nothing. By its stamp a copy is
  found in a directory, held against a newer outfit, and known to be
  UNCHANGED: every file it names lies there as it was written.
- **A script writes it**: `python3 docbook/outfit.py <directory>` (python3
  and nothing else) lays the outfit into a directory that has none, and in
  the place of an older copy that is unchanged -- saying what changed, what
  is new and what went, which it takes away --; where the copy is this
  outfit already it writes nothing. It says how a document is set with the
  copy (`dazzle -t pdf -o book.pdf -d <directory>/dsssl/dazy.dsl
  <directory>/xml.dcl book.xml`) and how a document names its document
  type there; a document that names it by the public identifier alone is
  set too, through the copy's catalogue. `--check <directory>` says what
  lies there. The repository of a book runs it again to take a newer
  outfit.
- **A changed copy is left as it is.** What a book wants otherwise it says
  in a stylesheet of its own over `dsssl/dazy.dsl`, not in the copy: a copy
  in which a file is not what its stamp says, or is gone, is named with
  those files, nothing is written, and the status is 1. Nothing is written
  either into a directory without a stamp that has other files of these
  names, over a copy that is newer, or from an outfit whose own stamp does
  not hold. A copy half written -- some files the newer ones, the stamp the
  old -- is taken on, not held for a changed one.
- **The stamp goes on with the files**: `outfit.py --stamp` writes it anew
  where a file of the outfit changed, with the next version -- once
  between two commits, however often it is stamped while the files are
  worked on --, and `docbook/tests/run.sh` fails where a file changed and
  the stamp did not.
- **The application sets a book with the copy in its directory**: where no
  stylesheet is named and the directory has none outside the copy, the
  copy's `dsssl/dazy.dsl` sets the document; where no declaration is named
  its `xml.dcl` is read before the document; and its hints are laid under
  a DocBook document -- by where the two lie: the copy beside the document
  or beside a directory the document is in, of several the nearest. The
  line under the bar says the version of every copy in the directory, and
  the files of one that were changed. The files a copy's stylesheet is
  made of are not among the stylesheets the page offers to choose from.
- **It says when dazy has a newer outfit, and writes it only when it is
  asked to**: `app/build.sh` lays the outfit into what it builds, and the
  page holds the copies of the directory against it (`app/page/outfit.mjs`).
  A newer one is said in a line of the bar, with two buttons: "take version
  2" writes it in the place of the copy and opens the document anew -- a
  document that is not saved is to be saved first --, "not now" puts the
  line away until the next outfit. Until then the pages are the copy's.
  Over a changed copy there is no such button: the line names the files
  that differ, and they stay. A copy newer than the application's outfit
  is said and not touched.
- **A directory without anything gets a book**: where a directory has no
  document, a button lays the outfit into `docbook/` and makes `book.xml`
  -- a book of one chapter of one paragraph with nothing in them, which
  names its document type in the copy --, and the page opens it, the caret
  in its title. Where a directory has documents and no stylesheet is
  known, a button lays the outfit alone: beside the stylesheets to choose
  from, and -- where the directory has none, and a DocBook document is
  set with a stylesheet made from its document type -- in the line of the
  bar that says so. Nothing is written where a file of such a
  name lies.

Held by `docbook/tests/outfit.sh` (in `docbook/tests/run.sh`: the stamp;
the script into a directory, again, over a changed copy, with a newer
outfit made outside the repository; a document set by dazzle with a copy
alone, the same PDF as with the outfit here) and by `tests/outfit.mjs` (in
`tests/app.sh`: the page's part against the program, with a second program
whose page has a newer outfit; the empty book opened by the core, set by
the engine with its copy, typed into and saved). In a browser, at
directories with a `git init` of their own: a book begun in an empty
directory, its title typed and saved; a newer outfit taken, after which
`git diff` shows the stamp and the one file that differed and the lines
are set in the newer size; a changed copy named and left. Two books kept
elsewhere -- 154 and 313 pages with the stylesheets they have today --
were set at copies of their directories with a copy of the outfit laid in,
unchanged and naming `dazy.dtd`: valid, without a message, 129 and 261
pages, 119 and 246 with a stylesheet of their own over it; the application
opens both with their copies.

*Not here:* a file taken away by the page -- one the newer outfit has no
longer stays in the directory when the application takes it, is named, and
is the copy's no longer (the script takes it away); a copy written over on
demand -- a changed copy is taken away by hand before the outfit is written
anew; the script in what `app/build.sh` builds -- whoever has the
application without this repository takes a newer outfit with its button;
an outfit for another document type (the stamp knows one name, DocBook);
the handles (`app/handles/docbook.json`), which are the application's and
not the copy's; a book begun under another name, in another language or
as an article. A document in a directory below the one that is open, which
names its document type by a path from where it lies, is not set by the
editor: it hands the engine the document at the top of the directory -- a
book the page begins lies there. Two copies written from a tree that was
not committed may have one version and differ. And the books that are to
keep such copies -- this repository's own in `book/` among them -- are not
moved to one yet.

## The book

`book/` is The dazy Book: ONE DocBook document, a set of
three books (`dazy-book.xml`), read, set and edited with the outfit for
DocBook it describes -- and beside it the same set in German, Das
dazy-Buch (`dazy-book.de.xml`: Installation, Benutzerhandbuch,
Entwicklerhandbuch).

- **Installation** (`book-install`, chapters `install-*.xml`): what there
  is to install and where it hangs; the line that installs the
  application, the systems, what the script does, by hand and not signed
  -- with `install.sh` tried without the network on a stand-in for a
  release --; a first directory and a first book; what the program keeps
  and reads for its user, with the program itself asked; dictionaries,
  hyphenation patterns, fonts; what differs between the systems; a newer
  release, an older one, one that lacks a system, what a newer release
  leaves alone, taking dazy away; and the archive with the editor for a
  web page -- what it holds (read from the script that packs it), how it
  is checked, unpacked and served.
- **User's Guide** (`book-user`): the book as it was, in its four parts --
  for an author (starting the application, the caret, marks and elements
  in a line, the path with its cards and the catalogue, the structure,
  paragraphs, lists, sections and tables, footnotes, links, finding and
  spelling, files and the PDF, indexing a book, and what is not there);
  setting DocBook (the outfit, how a page is made, the parameters taken
  from `docbook/dsssl/param.dsl` and its README when the chapter is made,
  a stylesheet of one's own, the same book in HTML); setting up a document
  type (what the editor does with a document type alone, hints, handles,
  the stylesheet made from a document type); the editor in a page of your
  own (the pieces, the editor without a screen, the view, a host) -- and
  its appendices: the keys, the hints, the local program (arguments and
  options, the files, the address, what it answers), what is not here.
- **Developer's Guide** (`book-developer`, chapters `dev-*.xml`): how dazy
  is made, for whoever changes it -- the package, the editor in a page,
  the application, DocBook, releases and these books. Every chapter says
  what its piece is for, how its parts work together and what must hold in
  it, each rule a section with an ID of its own and the test that holds
  it.

Every chapter is a file under `book/chapters/`, named as an entity in the
set's document; an ID is one in the whole set, and the pages of HTML are
named after the IDs, so a page keeps its address
(<https://scaly.io/dazy/book/>). Each book has its index, made of its own
index terms.

**Setting them.** One command, for a release, a site and the
application's own help alike:

    DAZZLE=<the program dazzle> book/tools/set.sh pdf <out-dir>
    DAZZLE=<the program dazzle> book/tools/set.sh html <out-dir>

`pdf` writes `dazy-install.pdf`, `dazy-user.pdf` and `dazy-developer.pdf`:
the one document set three times, each time one book of the set by itself
(`%set-book%` of the stylesheets, with the book's own stylesheet over
them, `book/style/dazy-book.dsl`), a reference into another book said
with its title and its book and no link. `html` writes the pages of all
three into one directory (`book/style/dazy-book-html.dsl`): `index.html`
names the three with their contents, and the search of every page is
over all three; `SET_PDFS` says where the PDFs lie (a directory or an
address, never a file), and the first page of each book then leads to
its PDF -- `dazy-user.pdf` there, or what `SET_PDF_PREFIX` says a name
begins with in the place of `dazy-`, as a release's files are named
after it. The script works at a copy -- the
document, the chapters, the stylesheets, and the outfit laid beside them
as a book's copy of it lies -- and writes nothing into the tree; an error
of the engine fails it.

**In German too.** The German set is a second document at the top of
`book/`, `dazy-book.de.xml`, with its chapters under `chapters/de/` and
its templates under `src/de/`: the same three books, the same chapters,
the same IDs. A third argument names the language --
`book/tools/set.sh html <out-dir> de` writes the German pages into
`<out-dir>/de/`, `pdf` the three German books into the same directory,
all under the names the English files have --, and asked for a language
there is no set in the script says so. EVERY PAGE LEADS TO THE SAME PAGE
IN THE OTHER LANGUAGE: the names of the pages are the same, since the IDs
are, and at the head of a page stands a link by the name the other
language has in itself, only where that language has the page
(`SET_ALTERNATES=no` sets pages without, byte for byte those of a tree
with one language). Where the pages lead to PDFs, those of the German
pages say the language before their ending (`SET_PDF_SUFFIX`:
`dazy-user.de.pdf`), which is how a release names them. The words the
stylesheets write -- "Kapitel", "Inhaltsverzeichnis", the quotation marks
-- are the outfit's, by the language the set says; the listings and what a
command printed are the English set's, taken from the same examples; and
what a chapter takes from the stylesheets' own comments and README it
takes in German from a file of translations beside the templates
(`src/de/parameters.txt`, `src/de/readme.txt`), a text without one
failing the check. `book/tools/languages.py` holds the two sets in step
(below). What it cannot hold is the prose: a change to an English chapter
is made in the German chapter of the same name in the same commit.

The copy of the outfit the document names lies in `book/docbook/` and is
not in the repository, since the outfit itself is:

    python3 docbook/outfit.py book/docbook

lays it, for whoever opens `book/` in the application, and
`book/tools/build.py` and `book/examples/run.sh` do the same where it is
not there.

**Chapters from templates.** A chapter that shows a file or what a
command gave is made from a template in `book/src/` by
`book/tools/build.py`, which takes every listing from the files of the
examples and the outputs from what was recorded; a chapter without a
template is written by hand. `book/tools/build.py --check` writes nothing
and holds three things: every such chapter is what its template gives (one
that takes from the stylesheets is another when they changed, and is made
again); `book/tools/names.py` -- what a chapter of the Developer's Guide
marks up as a file of the repository is there, what it marks up as a
function, a method, a field, a class, a constant or an environment
variable is a word of the sources, every listing says a language the
stylesheets know, and every section has an ID that begins with its
chapter's --; and `book/tools/languages.py` -- a set in another language
(`dazy-book.<language>.xml`, its chapters under `chapters/<language>/`) is
the English one chapter by chapter: the same entities, the same elements
with IDs in the same order, the same listings, the same directives in its
templates. A release runs `--check` before it sets the books.

**Examples that are run again.** The examples lie under `book/examples/`,
a directory for a chapter, in the order of their numbers (a chapter that
came in later has its directory between two that were there): the files
the chapter shows -- the memo with its document type, hints, handles and
stylesheets, the notice of a host, the two pages, a harbour guide in
DocBook with two stylesheets over the dazy stylesheets --, the checks of
what it says, and what each gave (`expected/`). `book/examples/run.sh`
runs them all again and compares, with the pieces built from this tree as
`tests/web.sh` builds them (`DAZZLE_WEB` for an engine already built) and
with a copy of the outfit for DocBook that `docbook/outfit.py` of this
tree writes for them (`OUTFIT` for another one; where the outfit's stamp
does not hold its files are laid by hand); what needs the document type
of DocBook 5.0 and the 1.79 stylesheets beside the book, an outfit with a
stamp that holds, the language server beside the engine, a browser for
the pages, or the application (`DAZY_APP` for one already built by
`app/build.sh`; without it the runner builds one when the first command
needs it), or the installation script with a shell and tar, or curl, is
skipped by name where that is not there (two commands are held against
DocBook 5.0 and 1.79: what also works). Among them: the set itself
opened by the editor's core and set by the engine, its three books, their
title pages and an index for each, and the German set opened, set and
counted the same way; every hint read against a document
type; the handles and the commands through an editor under node; two
pages in a browser; a stylesheet for DocBook with the language server and
the document it sets; a first book made in the application itself by
clicks and keys; the installation script without the network; the
application started with settings of its user, and asked what it has for
the page.

**The index of each book** is held by `tools/index.py`, which measures
the books of a set one by one (`--book book-user` for one): an example
asks it about the User's Guide whenever the examples are run, and what it
may say is lines that differ only in a sign or an ending.

Not here: an author and a licence on the title pages; words parted at
the ends of lines in the German books of a release (no patterns are in a
repository, and the machine of a release has none); the index of a German
book measured whenever the examples are run (by hand: `python3
tools/index.py --wrong --book book-user book/dazy-book.de.xml`), and
what the examples ask about the text of the books -- a title page, a
footnote, entries of an index -- asked of the German set; the pages to
try dazy on in German (their start page is English and leads to the
German books); the stylesheet's panel, the line about a made stylesheet
with its button and the application's part of the outfit driven in a
browser as examples that are run again (they were looked at by hand).

## License

MIT, see [LICENSE](LICENSE).
