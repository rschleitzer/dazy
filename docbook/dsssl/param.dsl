;; param.dsl -- what a document or a house may want otherwise.
;;
;; Every name here is defined once, and a stylesheet that uses this one
;; defines it again to change it (see scaly.dsl); on the command line,
;;   dazzle -V "(define %paper-type% \"A5\")" ...
;; does the same for one run. The names are those of the DocBook DSSSL
;; stylesheets 1.79 wherever a parameter does what one of theirs did, so
;; that who knows those finds his way; README.md of this directory has the
;; table of what is here, what is not yet, and what has another name.

;; ------------------------------------------------------------------ paper

;; The paper by its name -- "A4", "A5", "B5", "USletter", "USlegal" --, or
;; by its lengths where %page-width% and %page-height% are defined again.
(define %paper-type% "A4")

(define %page-width%
  (case %paper-type%
    (("A3") 297mm) (("A4") 210mm) (("A5") 148mm) (("A6") 105mm)
    (("B5") 176mm) (("USletter") 8.5in) (("USlegal") 8.5in)
    (("USlandscape") 11in) (("A4landscape") 297mm)
    (else 210mm)))

(define %page-height%
  (case %paper-type%
    (("A3") 420mm) (("A4") 297mm) (("A5") 210mm) (("A6") 148mm)
    (("B5") 250mm) (("USletter") 11in) (("USlegal") 14in)
    (("USlandscape") 8.5in) (("A4landscape") 210mm)
    (else 297mm)))

;; The text's distance from the four edges, and that of the running head
;; and foot from the top and the bottom edge.
(define %left-margin% 25mm)
(define %right-margin% 25mm)
(define %top-margin% 25mm)
(define %bottom-margin% 28mm)
(define %header-margin% 14mm)
(define %footer-margin% 14mm)

(define %text-width% (- %page-width% (+ %left-margin% %right-margin%)))

;; Printed on both sides: the running head and the page number change
;; sides with the page.
(define %two-side% #f)

;; A chapter, an appendix, a preface -- every component of a book -- begins
;; a page and has running heads of its own. With #f the body of a book is
;; one flow, a chapter beginning where the one before it ends.
(define %component-pages% #t)

;; The running head: the title of the component, with its number before
;; it. The running foot is the page number.
(define %chap-app-running-heads% #t)
(define %chap-app-running-head-autolabel% #t)

;; ------------------------------------------------------------------- type

(define %body-font-family% "Times New Roman")
(define %title-font-family% "Helvetica")
(define %mono-font-family% "Courier New")
(define %admon-font-family% %title-font-family%)
(define %guilabel-font-family% %title-font-family%)
(define %math-font-family% "Latin Modern Math")

;; The size of the text, and what its lines are apart in sizes.
(define %bf-size% 10.5pt)
(define %line-spacing-factor% 1.3)

;; A heading one level up is so much larger.
(define %hsize-bump-factor% 1.13)

(define %smaller-size-factor% 0.9)
(define %footnote-size-factor% 0.9)
(define %verbatim-size-factor% 0.9)

;; A listing of no more lines than this asks to stand on ONE page (keep:
;; 'page); a longer one is divided where a page ends. #f: none asks. (The
;; engine's backend for PDF does not keep yet: the stylesheets ask, and a
;; listing is divided all the same until it does.)
(define %verbatim-keep-lines% 30)

(define %ss-size-factor% 0.7)
(define %ss-shift-factor% 0.35)

;; 'start for a ragged right edge, 'justify for an even one.
(define %default-quadding% 'start)
(define %hyphenation% #f)

;; ---------------------------------------------------------------- spacing

(define %para-sep% (/ %bf-size% 2))
(define %block-sep% %bf-size%)
(define %para-indent% 0pt)
(define %para-indent-firstpara% 0pt)

;; The text of a book stands so far in from the left margin; headings of
;; chapters and of the first two levels of sections begin at the margin.
(define %body-start-indent% 0pt)
(define %blockquote-start-indent% 2em)
(define %blockquote-end-indent% 2em)

;; The space over a heading and under it, in sizes of the heading.
(define %head-before-factor% 0.9)
(define %head-after-factor% 0.45)

;; What a list's items and an admonition's text stand in.
(define %list-indent% 1.6em)
(define %term-indent% 2em)

;; ----------------------------------------------------------------- labels

;; Chapters and appendices are numbered; sections are ("1.2.3").
(define %chapter-autolabel% #t)
(define %section-autolabel% #t)
(define %label-preface-sections% #f)

;; "Chapter 1. Title" with #t, "1 Title" with #f.
(define %component-label-with-name% #t)

;; What stands between a label and its title, in a heading and in the
;; contents.
(define %label-title-sep% ". ")

;; Figures, tables, examples and equations are numbered through their
;; chapter ("Figure 2.3"); with #f through the book ("Figure 7").
(define %formal-number-by-component% #t)
(define %formal-number-sep% ".")
(define %equation-autolabel% #t)

;; Where a formal object has its title: #t for under it. A figure has it
;; under it, as a caption; a table and an example over them. (Over it is
;; where the document has it: under it, whoever edits finds the place
;; behind the picture above the title on the page.)
(define %figure-title-after% #t)
(define %table-title-after% #f)
(define %example-title-after% #f)

(define %footnote-number-restarts% #t)

;; ------------------------------------------------- title page and contents

(define %generate-book-titlepage% #t)
(define %generate-part-titlepage% #t)
(define %generate-article-titlepage% #t)
(define %generate-set-titlepage% #t)

(define %generate-set-toc% #f)
(define %generate-book-toc% #t)
(define %generate-part-toc% #f)
(define %generate-article-toc% #f)

;; How many levels of sections the contents show under a chapter.
(define %toc-section-depth% 2)

;; Lists of the figures, tables, examples and equations of a book that
;; have a title, behind the contents: the names of those wanted.
(define %generate-book-lot-list% '())

;; Headings become the bookmarks of the PDF.
(define %generate-heading-level% #t)

;; ------------------------------------------------------------------ links

;; A link is set in this colour; #f for the colour of the text.
(define %link-color-rgb% '(0 0.25 0.55))

;; The address of a link stands behind its text ("text (address)") where
;; the text is not the address itself. On paper a reader needs it; in the
;; PDF the text is the link either way.
(define %show-ulinks% #f)

;; --------------------------------------------------------------- language

;; The language of what the stylesheet writes itself -- "Chapter",
;; "Table of Contents", the quotation marks -- is that of the nearest
;; xml:lang; where a document says none, this one. A language the
;; stylesheet has no words for is set with this one's too.
(define %default-language% "en")

;; Not #f: this language whatever a document says.
(define %gentext-language% #f)

;; --------------------------------------------------------------- pictures

;; A file name without an extension gets this one ("png"); #f for none.
(define %graphic-default-extension% #f)

;; A picture is never wider than the text, and never higher than this.
(define %graphic-max-height% 180mm)

;; ----------------------------------------------------------------- tables

;; The lines of a table that says nothing of its own: the frame and the
;; lines between cells, and how thick.
(define %table-frame-default% "all")
(define %table-rule-thickness% 0.5pt)
(define %table-cell-margin% 3pt)

;; ------------------------------------------------------------- admonitions

;; A note, a tip, an important remark stand so far in; a caution, a
;; warning and a danger stand between two lines.
(define %admon-indent% 1.6em)

;; ------------------------------------------------------------------ others

;; What is in a document for whoever writes it, not for whoever reads the
;; book, each with its switch. What a page does not show cannot be edited
;; on it; a document that goes out sets all three #f.
;;
;; A remark -- an editor's comment on the text -- is set, in italics.
(define %show-comments% #t)

;; An annotation -- a note on something else in the document -- is set
;; where it stands, smaller and in italics.
(define %show-annotations% #t)

;; An index term is set where it stands, small and between angle marks:
;; what it is filed under, the range it begins or ends, the elements it
;; names. #f: an index term is nothing on the page.
(define %show-indexterms% #f)

;; The colour of an index term that is shown.
(define %indexterm-color-rgb% '(0.45 0.2 0.6))
