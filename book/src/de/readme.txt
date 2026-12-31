What book/tools/build.py takes from README.md
of docbook/dsssl/ for a chapter (the directive @@readme ...@@), in the
language "de": the chapters of book/src/de/ get these texts
and no English ones.

A unit is one element of prose -- a paragraph, an item of a list, a cell of a table --
and stands here twice: under "----- en -----" the English text as the
stylesheets have it, under "----- de -----" its translation. Both are in the
notation of the source, so that the translation goes the way the English
goes: Markdown, with `code`, **heavy** and *slanted*, and " -- " for a dash.
Lines are broken as one likes. A unit's kind, and where the English stands
or what it is said of, follow the first mark.

"???" is a unit nobody translated yet: a chapter that needs it is not made.
Where the English text changed a little, the translation of the text it was
stands behind a line that begins with "???", to be made right: that line is
taken away then.
"=" alone says that the text is the same in this language. A translation
names the code its English names, no more and no less.

Only the translations are written by hand. The English texts, their order,
the units that are new and, at the end, the list of those no longer used
are written by

    python3 book/tools/build.py --units de

which keeps every translation. It is run after the stylesheets changed;
`python3 book/tools/build.py --check` says when that is owed, and which
units have no translation. This head is the script's too.

----- en ----- text README.md: Parameters
`param.dsl` holds every parameter with a comment over it that says what it
does. The names of the DocBook DSSSL Stylesheets 1.79 are kept where the
meaning is the same, so a customisation written for those reads mostly as it
did.
----- de -----
`param.dsl` enthält jeden Parameter mit einem Kommentar darüber, der sagt, was
der Parameter tut. Die Namen der DocBook DSSSL Stylesheets 1.79 sind
beibehalten, soweit die Bedeutung dieselbe ist; eine Anpassung, die für jene
geschrieben wurde, liest sich also weitgehend wie zuvor.

----- en ----- text README.md: Parameters
**Here, with the old name and meaning:**
----- de -----
**Hier, mit dem alten Namen und der alten Bedeutung:**

----- en ----- text README.md: Parameters
*pages:* `%paper-type%` `%page-width%` `%page-height%` `%left-margin%`
`%right-margin%` `%top-margin%` `%bottom-margin%` `%header-margin%`
`%footer-margin%` `%two-side%` `%page-number-restart%`
`%article-page-number-restart%` `%chap-app-running-heads%`
`%chap-app-running-head-autolabel%` `%page-n-columns%` `%titlepage-n-columns%`
`%page-column-sep%` `%page-balance-columns?%`
----- de -----
*Seiten:* `%paper-type%` `%page-width%` `%page-height%` `%left-margin%`
`%right-margin%` `%top-margin%` `%bottom-margin%` `%header-margin%`
`%footer-margin%` `%two-side%` `%page-number-restart%`
`%article-page-number-restart%` `%chap-app-running-heads%`
`%chap-app-running-head-autolabel%` `%page-n-columns%` `%titlepage-n-columns%`
`%page-column-sep%` `%page-balance-columns?%`

----- en ----- text README.md: Parameters
*type:* `%body-font-family%` `%title-font-family%` `%mono-font-family%`
`%admon-font-family%` `%guilabel-font-family%` `%refentry-name-font-family%`
`%visual-acuity%` `%bf-size%` `%line-spacing-factor%` `%min-leading%`
`%hsize-bump-factor%` `%smaller-size-factor%` `%footnote-size-factor%`
`%verbatim-size-factor%` `%ss-size-factor%` `%ss-shift-factor%`
`%default-quadding%` `%hyphenation%`
----- de -----
*Schrift:* `%body-font-family%` `%title-font-family%` `%mono-font-family%`
`%admon-font-family%` `%guilabel-font-family%` `%refentry-name-font-family%`
`%visual-acuity%` `%bf-size%` `%line-spacing-factor%` `%min-leading%`
`%hsize-bump-factor%` `%smaller-size-factor%` `%footnote-size-factor%`
`%verbatim-size-factor%` `%ss-size-factor%` `%ss-shift-factor%`
`%default-quadding%` `%hyphenation%`

----- en ----- text README.md: Parameters
*spacing and indents:* `%para-sep%` `%block-sep%` `%para-indent%`
`%para-indent-firstpara%` `%body-start-indent%` `%blockquote-start-indent%`
`%blockquote-end-indent%` `%epigraph-start-indent%` `%epigraph-end-indent%`
----- de -----
*Abstände und Einzüge:* `%para-sep%` `%block-sep%` `%para-indent%`
`%para-indent-firstpara%` `%body-start-indent%` `%blockquote-start-indent%`
`%blockquote-end-indent%` `%epigraph-start-indent%` `%epigraph-end-indent%`

----- en ----- text README.md: Parameters
*headings and titles:* `%head-before-factor%` `%head-after-factor%`
`%division-title-quadding%` `%division-subtitle-quadding%`
`%component-title-quadding%` `%component-subtitle-quadding%`
`%article-title-quadding%` `%article-subtitle-quadding%`
`%section-title-quadding%` `%section-subtitle-quadding%`
`%formal-object-title-font-weight%` `%table-title-font-weight%`
`%default-title-end-punct%` `%content-title-end-punct%`
----- de -----
*Überschriften und Titel:* `%head-before-factor%` `%head-after-factor%`
`%division-title-quadding%` `%division-subtitle-quadding%`
`%component-title-quadding%` `%component-subtitle-quadding%`
`%article-title-quadding%` `%article-subtitle-quadding%`
`%section-title-quadding%` `%section-subtitle-quadding%`
`%formal-object-title-font-weight%` `%table-title-font-weight%`
`%default-title-end-punct%` `%content-title-end-punct%`

----- en ----- text README.md: Parameters
*labels and numbers:* `%chapter-autolabel%` `%section-autolabel%`
`%label-preface-sections%` `%qanda-inherit-numeration%`
`%default-simplesect-level%`
----- de -----
*Beschriftungen und Nummern:* `%chapter-autolabel%` `%section-autolabel%`
`%label-preface-sections%` `%qanda-inherit-numeration%`
`%default-simplesect-level%`

----- en ----- text README.md: Parameters
*title pages:* `%generate-set-titlepage%` `%generate-book-titlepage%`
`%generate-part-titlepage%` `%generate-reference-titlepage%`
`%generate-article-titlepage%` `%generate-article-titlepage-on-separate-page%`
`%generate-partintro-on-titlepage%` `%titlepage-in-info-order%`
`%author-othername-in-middle%` `%honorific-punctuation%`, and the lists
`(set-titlepage-recto-elements)` `(set-titlepage-verso-elements)`
`(book-titlepage-recto-elements)` `(book-titlepage-verso-elements)`
`(part-titlepage-recto-elements)` `(part-titlepage-verso-elements)`
`(reference-titlepage-recto-elements)` `(reference-titlepage-verso-elements)`
`(article-titlepage-recto-elements)` `(article-titlepage-verso-elements)` in
`titlepage.dsl`
----- de -----
*Titelseiten:* `%generate-set-titlepage%` `%generate-book-titlepage%`
`%generate-part-titlepage%` `%generate-reference-titlepage%`
`%generate-article-titlepage%` `%generate-article-titlepage-on-separate-page%`
`%generate-partintro-on-titlepage%` `%titlepage-in-info-order%`
`%author-othername-in-middle%` `%honorific-punctuation%` und die Listen
`(set-titlepage-recto-elements)` `(set-titlepage-verso-elements)`
`(book-titlepage-recto-elements)` `(book-titlepage-verso-elements)`
`(part-titlepage-recto-elements)` `(part-titlepage-verso-elements)`
`(reference-titlepage-recto-elements)` `(reference-titlepage-verso-elements)`
`(article-titlepage-recto-elements)` `(article-titlepage-verso-elements)` in
`titlepage.dsl`

----- en ----- text README.md: Parameters
*contents:* `%generate-set-toc%` `%generate-book-toc%` `%generate-part-toc%`
`%generate-part-toc-on-titlepage%` `%generate-reference-toc%`
`%generate-reference-toc-on-titlepage%` `%generate-article-toc%`
`%generate-article-toc-on-titlepage%` `%generate-heading-level%`
----- de -----
*Inhaltsverzeichnis:* `%generate-set-toc%` `%generate-book-toc%`
`%generate-part-toc%` `%generate-part-toc-on-titlepage%`
`%generate-reference-toc%` `%generate-reference-toc-on-titlepage%`
`%generate-article-toc%` `%generate-article-toc-on-titlepage%`
`%generate-heading-level%`

----- en ----- text README.md: Parameters
*formal objects:* `%figure-rules%` `%table-rules%` `%example-rules%`
`%equation-rules%` `%informalfigure-rules%` `%informaltable-rules%`
`%informalexample-rules%` `%informalequation-rules%` `%object-rule-thickness%`
----- de -----
*formale Objekte:* `%figure-rules%` `%table-rules%` `%example-rules%`
`%equation-rules%` `%informalfigure-rules%` `%informaltable-rules%`
`%informalexample-rules%` `%informalequation-rules%` `%object-rule-thickness%`

----- en ----- text README.md: Parameters
*lists:* `%simplelist-column-width%` `%may-format-variablelist-as-table%`
`%always-format-variablelist-as-table%` `%default-variablelist-termlength%`
----- de -----
*Listen:* `%simplelist-column-width%` `%may-format-variablelist-as-table%`
`%always-format-variablelist-as-table%` `%default-variablelist-termlength%`

----- en ----- text README.md: Parameters
*listings:* `%verbatim-default-width%` `%number-programlisting-lines%`
`%number-screen-lines%` `%number-synopsis-lines%`
`%number-funcsynopsisinfo-lines%` `%number-literallayout-lines%`
`%number-address-lines%` `%linenumber-mod%` `%linenumber-length%`
`%linenumber-padchar%` `($linenumber-space$)` `%indent-programlisting-lines%`
`%indent-screen-lines%` `%indent-synopsis-lines%`
`%indent-funcsynopsisinfo-lines%` `%indent-literallayout-lines%`
`%indent-address-lines%` (the lines are moved in by the width of the string;
the string itself is not written before each) `%callout-fancy-bug%`
----- de -----
*Listings:* `%verbatim-default-width%` `%number-programlisting-lines%`
`%number-screen-lines%` `%number-synopsis-lines%`
`%number-funcsynopsisinfo-lines%` `%number-literallayout-lines%`
`%number-address-lines%` `%linenumber-mod%` `%linenumber-length%`
`%linenumber-padchar%` `($linenumber-space$)` `%indent-programlisting-lines%`
`%indent-screen-lines%` `%indent-synopsis-lines%`
`%indent-funcsynopsisinfo-lines%` `%indent-literallayout-lines%`
`%indent-address-lines%` (die Zeilen werden um die Breite der Zeichenkette
eingezogen; die Zeichenkette selbst wird nicht vor jede Zeile geschrieben)
`%callout-fancy-bug%`

----- en ----- text README.md: Parameters
*synopses and reference pages:* `%funcsynopsis-style%`
`%kr-funcsynopsis-indent%` `%funcsynopsis-decoration%`
`%refentry-generate-name%` `%refentry-new-page%` `%refentry-keep%`
`%refentry-xref-italic%` `%refentry-xref-manvolnum%`
----- de -----
*Synopsen und Referenzseiten:* `%funcsynopsis-style%`
`%kr-funcsynopsis-indent%` `%funcsynopsis-decoration%`
`%refentry-generate-name%` `%refentry-new-page%` `%refentry-keep%`
`%refentry-xref-italic%` `%refentry-xref-manvolnum%`

----- en ----- text README.md: Parameters
*bibliographies and glossaries:* `biblio-filter-used` `biblio-number`
`biblio-xref-title` `firstterm-bold`
----- de -----
*Literaturverzeichnisse und Glossare:* `biblio-filter-used` `biblio-number`
`biblio-xref-title` `firstterm-bold`

----- en ----- text README.md: Parameters
*footnotes, links, language, pictures:* `bop-footnotes` `%footnote-ulinks%`
`%show-ulinks%` `%default-language%` `%gentext-language%`
`%graphic-default-extension%` `%graphic-extensions%`
----- de -----
*Fußnoten, Links, Sprache, Bilder:* `bop-footnotes` `%footnote-ulinks%`
`%show-ulinks%` `%default-language%` `%gentext-language%`
`%graphic-default-extension%` `%graphic-extensions%`

----- en ----- text README.md: Parameters
*admonitions:* `%admon-graphics%` `%admon-graphics-path%`
`%admon-graphics-extension%` `($admon-graphic$)` `($admon-graphic-width$)` (no
pictures come with the stylesheets: the path names where one's own are, a file
for each kind of admonition by its name)
----- de -----
*Merkkästen:* `%admon-graphics%` `%admon-graphics-path%`
`%admon-graphics-extension%` `($admon-graphic$)` `($admon-graphic-width$)`
(die Stylesheets bringen keine Bilder mit: Der Pfad nennt, wo die eigenen
liegen, eine Datei für jede Art von Merkkasten, nach ihrem Namen benannt)

----- en ----- text README.md: Parameters
*what is for whoever writes:* `%show-comments%`
----- de -----
*für alle, die schreiben:* `%show-comments%`

----- en ----- text README.md: Parameters
**Other defaults than 1.79:** the paper is A4 (was US letter), the text 10.5pt
(10pt), the margins 25 mm and 28 mm at the foot, sections are numbered
(`%section-autolabel%` `#t`), the monospaced face is Courier New, the title of
a figure stands under it (1.79 as it was released has every title over its
object: the list of `($object-titles-after$)` is empty there), a footnote
stands at the foot of its page (`bop-footnotes` `#t`; 1.79 `#f`, and at the
foot only with its backend for TeX), a title page is in the order of the
document (`%titlepage-in-info-order%` `#t`), no least room between lines is
asked (`%min-leading%` `#f`; 2pt), the mark of a callout is a number in
parentheses (`%callout-fancy-bug%` `#f`: few fonts have the circles), an
admonition has no picture by default as there, a listing is not divided with
fewer than three lines on a page (`%verbatim-min-lines%`; 1.79 divides
anywhere), and a paragraph that ends with a colon stays with what it announces
(`%lead-in-colon%`).
----- de -----
**Andere Vorgaben als 1.79:** Das Papier ist A4 (in 1.79 US Letter), der Text
10.5pt (10pt), die Ränder sind 25 mm und am Fuß 28 mm; Abschnitte sind
nummeriert (`%section-autolabel%` `#t`); die Schreibmaschinenschrift ist
Courier New; der Titel einer Abbildung steht unter ihr (1.79, wie es
veröffentlicht wurde, hat jeden Titel über seinem Objekt: Die Liste von
`($object-titles-after$)` ist dort leer); eine Fußnote steht am Fuß ihrer
Seite (`bop-footnotes` `#t`; in 1.79 `#f`, und am Fuß steht sie dort nur mit
dem Backend für TeX); eine Titelseite steht in der Reihenfolge des Dokuments
(`%titlepage-in-info-order%` `#t`); zwischen Zeilen wird kein Mindestabstand
verlangt (`%min-leading%` `#f`; in 1.79 2pt); die Marke eines Callouts ist
eine Zahl in Klammern (`%callout-fancy-bug%` `#f`: nur wenige Schriften haben
die Kreise); ein Merkkasten hat wie dort als Vorgabe kein Bild; ein Listing
wird nicht so geteilt, dass weniger als drei Zeilen auf einer Seite stehen
(`%verbatim-min-lines%`; 1.79 teilt überall); und ein Absatz, der mit einem
Doppelpunkt endet, bleibt bei dem, was er ankündigt (`%lead-in-colon%`).

----- en ----- text README.md: Parameters
**New, or under another name:**
----- de -----
**Neu oder unter einem anderen Namen:**

----- en ----- cell README.md: Parameters
here
----- de -----
hier

----- en ----- cell README.md: Parameters
`%generate-book-lot-list%`, a list of names
----- de -----
`%generate-book-lot-list%`, eine Liste von Namen

----- en ----- cell README.md: Parameters
the templates of the localisation
----- de -----
die Vorlagen der Lokalisierung

----- en ----- cell README.md: Parameters
`%component-label-with-name%` (`#f` for "3" in place of "Chapter 3"),
`%label-title-sep%`, `%formal-number-sep%`, `%formal-number-by-component%`
----- de -----
`%component-label-with-name%` (`#f` für „3“ statt „Kapitel 3“),
`%label-title-sep%`, `%formal-number-sep%`, `%formal-number-by-component%`

----- en ----- cell README.md: Parameters
a rule of one's own
----- de -----
eine eigene Regel

----- en ----- cell README.md: Parameters
`%link-color-rgb%`, `%equation-autolabel%`, `%footnote-number-restarts%`,
`%component-pages%` (`#f` makes the body one flow, a chapter beginning where
the one before it ends)
----- de -----
`%link-color-rgb%`, `%equation-autolabel%`, `%footnote-number-restarts%`,
`%component-pages%` (`#f` macht den Hauptteil zu einem einzigen Fluss:
Ein Kapitel beginnt dort, wo das vorige endet)

----- en ----- cell README.md: Parameters
`%show-comments%` for `remark` alone
----- de -----
`%show-comments%` nur für `remark`

----- en ----- cell README.md: Parameters
`%show-annotations%`, `%show-indexterms%`, `%indexterm-color-rgb%` beside it
----- de -----
daneben `%show-annotations%`, `%show-indexterms%`, `%indexterm-color-rgb%`

----- en ----- cell README.md: Parameters
what is in `info` and on no list of a title page is set nowhere
----- de -----
was in `info` und auf keiner Liste einer Titelseite steht, wird nirgends
gesetzt

----- en ----- cell README.md: Parameters
`%titlepage-shows-rest%` (`#t`: on the back of the title page)
----- de -----
`%titlepage-shows-rest%` (`#t`: auf der Rückseite der Titelseite)

----- en ----- cell README.md: Parameters
a long line of a listing runs over the margin
----- de -----
eine lange Zeile eines Listings läuft über den Rand hinaus

----- en ----- cell README.md: Parameters
`%verbatim-wrap%` (`#t`: it is broken), `%verbatim-wrap-char%`,
`%verbatim-wrap-indent%`
----- de -----
`%verbatim-wrap%` (`#t`: sie wird umbrochen), `%verbatim-wrap-char%`,
`%verbatim-wrap-indent%`

----- en ----- cell README.md: Parameters
a long name is a word like another
----- de -----
ein langer Name ist ein Wort wie jedes andere

----- en ----- cell README.md: Parameters
`%name-wrap%` (`#t`: it is broken at its own places), `%name-wrap-after%`,
`%name-wrap-before%`, `%name-wrap-min%`, `%name-wrap-char%`;
`%name-keep-blanks%`
----- de -----
`%name-wrap%` (`#t`: er wird an seinen eigenen Stellen umbrochen),
`%name-wrap-after%`, `%name-wrap-before%`, `%name-wrap-min%`,
`%name-wrap-char%`; `%name-keep-blanks%`

----- en ----- cell README.md: Parameters
no index is made (a script makes one of the HTML)
----- de -----
es wird kein Stichwortverzeichnis erzeugt (ein Skript erzeugt eines aus dem
HTML)

----- en ----- cell README.md: Parameters
`%index-file-by-letters%`, for the index made of the index terms
----- de -----
`%index-file-by-letters%`, für das Stichwortverzeichnis, das aus den
Stichwörtern erzeugt wird

----- en ----- cell README.md: Parameters
the pages begin anew at the first chapter, always
----- de -----
die Seitenzahlen beginnen beim ersten Kapitel immer neu

----- en ----- cell README.md: Parameters
`%page-numbers-begin-with-text%` (`#t`: i, ii before the text, then 1, 2, 3
through the chapters)
----- de -----
`%page-numbers-begin-with-text%` (`#t`: i, ii vor dem Text, dann 1, 2, 3 durch
die Kapitel hindurch)

----- en ----- cell README.md: Parameters
the index in two columns, always
----- de -----
das Stichwortverzeichnis immer in zwei Spalten

----- en ----- cell README.md: Parameters
a paragraph kept with the formula behind it
----- de -----
ein Absatz, der mit der Formel hinter ihm zusammengehalten wird

----- en ----- cell README.md: Parameters
`%lead-in-colon%`, `%lead-in-max-length%`: with a listing, a list, a figure, a
table, an example too
----- de -----
`%lead-in-colon%`, `%lead-in-max-length%`: auch mit einem Listing, einer
Liste, einer Abbildung, einer Tabelle, einem Beispiel

----- en ----- cell README.md: Parameters
a listing divided wherever the page ends
----- de -----
ein Listing, das geteilt wird, wo immer die Seite endet

----- en ----- cell README.md: Parameters
`%shade-verbatim%` of the HTML stylesheets
----- de -----
`%shade-verbatim%` der Stylesheets für HTML

----- en ----- cell README.md: Parameters
`%shade-verbatim%` for pages, with `%shade-verbatim-color-rgb%`
----- de -----
`%shade-verbatim%` für Seiten, mit `%shade-verbatim-color-rgb%`

----- en ----- cell README.md: Parameters
a sidebar and an admonition between lines or bare
----- de -----
ein Kastentext und ein Merkkasten zwischen Linien oder ohne alles

----- en ----- cell README.md: Parameters
a set is one file, and a reference says in every book what it says in its own
----- de -----
eine Reihe ist eine Datei, und ein Verweis lautet in jedem Buch so
wie im eigenen

----- en ----- cell README.md: Parameters
`%set-book%` (one book of a set by itself), `%xref-other-book%`
----- de -----
`%set-book%` (ein Buch einer Reihe für sich allein), `%xref-other-book%`

----- en ----- text README.md: Parameters
**Not here, and why:**
----- de -----
**Nicht enthalten, und warum:**

----- en ----- cell README.md: Parameters
parameter of 1.79
----- de -----
Parameter von 1.79

----- en ----- cell README.md: Parameters
why not
----- de -----
warum nicht

----- en ----- cell README.md: Parameters
the stylesheets are written for one engine and branch for none
----- de -----
die Stylesheets sind für eine einzige Satzmaschine geschrieben und haben
für keine andere eine Verzweigung

----- en ----- cell README.md: Parameters
the engine sets from left to right
----- de -----
die Satzmaschine setzt von links nach rechts

----- en ----- cell README.md: Parameters
the engine has no floats
----- de -----
die Satzmaschine kennt keine Gleitobjekte

----- en ----- cell README.md: Parameters
the marks of the areas stand in a column of their own beside the listing, not
in its lines
----- de -----
die Marken der Bereiche stehen in einer eigenen Spalte neben dem Listing, nicht
in seinen Zeilen

----- en ----- cell README.md: Parameters
a table is made of what the document has, by the rules for its parts
----- de -----
eine Tabelle entsteht aus dem, was das Dokument hat, nach den Regeln für ihre
Bestandteile

----- en ----- cell README.md: Parameters
an `olink` leads into another book of the same set and nowhere else: there is
no database of other documents
----- de -----
ein `olink` führt in ein anderes Buch derselben Reihe und nirgendwohin sonst:
Es gibt keine Datenbank anderer Dokumente

----- en ----- cell README.md: Parameters
a stylesheet for a page that is edited does not complain of a citation without
an entry
----- de -----
ein Stylesheet für eine Seite, die bearbeitet wird, beanstandet einen
Literaturverweis ohne Eintrag nicht

----- en ----- cell README.md: Parameters
nothing in the print stylesheets of 1.79 uses them either
----- de -----
auch in den Stylesheets für den Druck von 1.79 werden sie nirgends verwendet

----- en ----- cell README.md: Parameters
one name for it: `%admon-graphics-extension%`
----- de -----
ein einziger Name dafür: `%admon-graphics-extension%`

----- en ----- cell README.md: Parameters
one name for it: `%verbatim-size-factor%`
----- de -----
ein einziger Name dafür: `%verbatim-size-factor%`

----- en ----- text README.md: Parameters
**Of HTML alone** (`html-param.dsl`):
----- de -----
**Nur für HTML** (`html-param.dsl`):

----- en ----- text README.md: Parameters
*pages:* `%html-one-page%` `%html-page-elements%` `%html-section-page-depth%`
`%html-first-section-stays%` `%html-book-dirs%` `%html-small-names%`
`%html-root-name%` `%html-ext%` `%html-root-ext%` `%html-name-suffix%`
`%html-dir%`
----- de -----
*Seiten:* `%html-one-page%` `%html-page-elements%` `%html-section-page-depth%`
`%html-first-section-stays%` `%html-book-dirs%` `%html-small-names%`
`%html-root-name%` `%html-ext%` `%html-root-ext%` `%html-name-suffix%`
`%html-dir%`

----- en ----- text README.md: Parameters
*pictures:* `%html-copy-media%` `%html-media-dir%` `%html-media-base%`
----- de -----
*Bilder:* `%html-copy-media%` `%html-media-dir%` `%html-media-base%`

----- en ----- text README.md: Parameters
*around the text:* `%html-page-toc-depth%` `%html-trail%` `%html-foot-steps%`
`%html-foot-text%`
----- de -----
*um den Text herum:* `%html-page-toc-depth%` `%html-trail%`
`%html-foot-steps%` `%html-foot-text%`

----- en ----- text README.md: Parameters
*the same pages in other languages:* `%html-alternates%` `%html-pages-list%`
----- de -----
*dieselben Seiten in anderen Sprachen:* `%html-alternates%` `%html-pages-list%`

----- en ----- text README.md: Parameters
*places for what is one's own:* `($html-under-title$)` `($html-page-top$)`
`($html-picture$)`
----- de -----
*Stellen für Eigenes:* `($html-under-title$)` `($html-page-top$)`
`($html-picture$)`

----- en ----- text README.md: Parameters
*the look:* `%html-css-file%` `%html-css-more%` `%html-script-more%`
`%html-code-colors%`
----- de -----
*das Aussehen:* `%html-css-file%` `%html-css-more%` `%html-script-more%`
`%html-code-colors%`

----- en ----- text README.md: Parameters
*the index and the search:* `%html-search%` `%html-search-titles%`
`%html-search-script%` `%html-search-data%` `%html-search-entries%`
`%html-search-titles-shown%` `%html-search-other-books%`
`%html-generated-index%` `%html-index-places%`
----- de -----
*das Stichwortverzeichnis und die Suche:* `%html-search%`
`%html-search-titles%` `%html-search-script%` `%html-search-data%`
`%html-search-entries%` `%html-search-titles-shown%`
`%html-search-other-books%` `%html-generated-index%` `%html-index-places%`

----- en ----- text README.md: Parameters
*mathematics:* `%html-mathml%`
----- de -----
*Mathematik:* `%html-mathml%`

----- en ----- text README.md: Parameters
HTML reads of `param.dsl` what means the same there: the numbering and the
labels, what a title page has and in which order (`%generate-book-titlepage%`
and the lists), the contents and the lists of titles (`%generate-book-toc%`,
`%toc-section-depth%`, `%generate-book-lot-list%`), where a title stands
(`%figure-title-after%` ...), the numbers of lines (`%linenumber-mod%`,
`%linenumber-length%`), how the index is filed (`%index-file-by-letters%`),
where a line may end in a long name (`%name-wrap%` and its parameters,
`%name-keep-blanks%`), the switches for what is in a document for whoever
writes it, `%default-language%`. A margin, a font, a size, a colour, what
stays on one page: those are the pages', and in HTML the style sheet says
them.
----- de -----
HTML liest aus `param.dsl`, was dort dasselbe bedeutet: die Nummerierung und
die Beschriftungen, was eine Titelseite hat und in welcher Reihenfolge
(`%generate-book-titlepage%` und die Listen), das Inhaltsverzeichnis und die
Verzeichnisse der Titel (`%generate-book-toc%`, `%toc-section-depth%`,
`%generate-book-lot-list%`), wo ein Titel steht (`%figure-title-after%` ...),
die Zeilennummern (`%linenumber-mod%`, `%linenumber-length%`), wie das
Stichwortverzeichnis eingeordnet wird (`%index-file-by-letters%`), wo eine
Zeile in einem langen Namen enden darf (`%name-wrap%` und seine Parameter,
`%name-keep-blanks%`), die Schalter für das, was in einem Dokument für alle
steht, die es schreiben, und `%default-language%`. Ein Rand, eine Schrift, eine
Schriftgröße, eine Farbe, was auf einer Seite zusammenbleibt: Das ist Sache der
gedruckten Seiten; in HTML steht es in der Stilvorlage.

----- en ----- text README.md: What is not here
**In HTML:** a search of the whole TEXT (the box searches the index and the
titles: the text of a book is a file ten times the size and another ranking);
the pages of a document OTHER than a set in more than one directory; a page
number in a reference; a sign at the end of a line that ends in a name by
force, and a place with fewer letters taken before that (a browser has
neither); colours for a listing in a language the stylesheets have no line
for, and a language read by its grammar (a string that goes over lines is one
only in a language of parentheses and in markup); a line of the contents for
the index page that is made; the pages of 1.79's HTML stylesheets by their
names (`chunk`, `html-manifest`, `%stylesheet%`: none of their parameters is
taken over).
----- de -----
**In HTML:** eine Suche im ganzen TEXT (das Feld durchsucht das
Stichwortverzeichnis und die Titel: Der Text eines Buchs ergäbe eine zehnmal so
große Datei und verlangte eine andere Rangfolge); die Seiten eines Dokuments,
das KEINE Reihe ist, in mehr als einem Verzeichnis; eine Seitenzahl in einem
Verweis; ein Zeichen am Ende einer Zeile, die zwangsweise in einem Namen endet,
und der Umbruch an einer Stelle mit weniger Buchstaben, bevor es dazu kommt
(ein Browser kennt beides nicht); Farben für ein Listing in einer Sprache, für
die die Stylesheets keine Zeile haben, und eine Sprache, die nach ihrer
Grammatik gelesen wird (eine Zeichenkette, die über mehrere Zeilen geht, wird
nur in einer Klammersprache und in Markup als solche gelesen); eine Zeile im
Inhaltsverzeichnis für die erzeugte Seite mit dem Stichwortverzeichnis;
die Seiten der Stylesheets für HTML von 1.79 unter ihren Namen (`chunk`,
`html-manifest`, `%stylesheet%`: Keiner ihrer Parameter wird übernommen).

----- en ----- text README.md: What is not here
**What the engine does not do yet**: colours for the words of a listing on the
printed page (a stylesheet cannot colour a text that stays the document's),
floats (a figure stands where it is written, and is not divided), margins that
change sides on a page printed on both, a table taken from one column to the
next (in columns a table that is divided goes on on the next page), a matrix
(`mml:mtable` is set in a row), the degree of a root in the hook of its sign.
----- de -----
**Was die Satzmaschine noch nicht kann**: Farben für die Wörter eines Listings
auf der gedruckten Seite (ein Stylesheet kann Text, der Text des
Dokuments bleibt, nicht färben), Gleitobjekte (eine Abbildung steht dort, wo
sie geschrieben ist, und wird nicht geteilt), Ränder, die bei beidseitigem
Druck zwischen links und rechts wechseln, eine Tabelle, die von einer
Spalte in die nächste weitergeführt wird (in Spalten geht eine geteilte
Tabelle auf der nächsten Seite weiter), eine Matrix (`mml:mtable` wird in
einer Zeile gesetzt), der Grad einer Wurzel im Haken ihres Zeichens.

----- en ----- text README.md: What is not here
**`olink` into another document** (it leads into a book of the same set; any
other is its content, or the document and the place it names), and the named
styles of `xrefstyle` (only `select:` and `template:`).
----- de -----
**`olink` in ein anderes Dokument** (es führt in ein Buch derselben Reihe;
jedes andere wird durch seinen Inhalt wiedergegeben oder durch das Dokument und
die Stelle, die es nennt)
und die benannten Stile von `xrefstyle` (nur `select:` und `template:`).

----- en ----- text README.md: What is not here
**An index of anything but the alphabet the stylesheet knows.** The letters of
the Latin alphabet with their marks are in their order; a term in another
script is filed behind them, under its first letter, in the order of the
document (the engine compares texts only by a language a stylesheet defines).
And the word of an entry is not said again where its lines go on in the next
COLUMN (in one column it is, with `%index-repeat-primary%`).
----- de -----
**Ein Stichwortverzeichnis nach einem anderen Alphabet als dem, welches das
Stylesheet kennt.** Die Buchstaben des lateinischen Alphabets mit ihren
diakritischen Zeichen stehen in ihrer Reihenfolge; ein Eintrag in einem
anderen Schriftsystem wird hinter ihnen eingeordnet, unter seinem ersten
Buchstaben, in der Reihenfolge des Dokuments (die Satzmaschine vergleicht Texte
nur nach einer Sprache, die ein Stylesheet definiert). Und das Wort eines
Eintrags wird nicht wiederholt, wenn seine Zeilen in der nächsten SPALTE
weitergehen (in einer einzigen Spalte schon, mit `%index-repeat-primary%`).

----- en ----- text README.md: What is not here
**Patterns to part words by.** They are laid beside the engine by whoever
sets, in a directory `DAZZLE_HYPHENATION` names.
----- de -----
**Trennmuster, nach denen Wörter getrennt werden.** Wer setzt, legt sie neben
die Satzmaschine, in ein Verzeichnis, das `DAZZLE_HYPHENATION` nennt.

----- en ----- text README.md: What is not here
**MathML edited on the page.** The signs of a formula are set one by one, each
spaced by its class; a formula comes and goes as a whole. What is set: `math
mrow mi mn mo mtext mspace mfrac msup msub msubsup msqrt mroot mover munder
munderover mstyle mpadded mtable mtr mtd` (`mphantom` is nothing).
----- de -----
**MathML, das auf der Seite bearbeitet wird.** Die Zeichen einer Formel werden
einzeln gesetzt, jedes mit dem Abstand seiner Klasse; eine Formel kommt und
geht als Ganzes. Was gesetzt wird: `math mrow mi mn mo mtext mspace mfrac msup
msub msubsup msqrt mroot mover munder munderover mstyle mpadded mtable mtr
mtd` (`mphantom` ergibt nichts).

----- en ----- text README.md: What is not here
**Places for what describes the document**: `titleabbrev`, `alt`, `keyword`,
`subjectterm`, `biblioid`, `refmiscinfo`, `meta` take text and are on no page;
the parts of an `indexterm` are on one only with `%show-indexterms%`, and an
index term in the `info` of a chapter or a section not then either.
----- de -----
**Stellen für das, was das Dokument beschreibt**: `titleabbrev`, `alt`,
`keyword`, `subjectterm`, `biblioid`, `refmiscinfo`, `meta` nehmen Text auf und
stehen auf keiner Seite; die Teile eines `indexterm` stehen nur mit
`%show-indexterms%` auf einer Seite, und ein Stichwort im `info` eines Kapitels
oder eines Abschnitts auch dann nicht.
