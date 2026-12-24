<!DOCTYPE style-sheet PUBLIC "-//James Clark//DTD DSSSL Style Sheet//EN" [
<!ENTITY dazy.dsl SYSTEM "../docbook/dsssl/dazy.dsl" CDATA DSSSL>
]>
<!--
    dazy-book.dsl: the stylesheet The dazy Book is set with, a stylesheet
    over the dazy stylesheets for DocBook. It says again the few things
    this book wants otherwise, and nothing else.
-->
<style-sheet>
<style-specification use="dazy">
<style-specification-body>

;; The contents name chapters and their sections, not what is in those:
;; the book has some three hundred sections.
(define %toc-section-depth% 1)

;; The two columns of the index end at one height on its last page.
(define %page-balance-columns?% #t)

;; The front of the title page says what kind of book this is, the back
;; what it is about; both lists in the order they are written here.
(define %titlepage-in-info-order% #f)
(define (book-titlepage-recto-elements)
  '("title" "subtitle" "releaseinfo"))
(define (book-titlepage-verso-elements)
  '("title" "abstract"))

;; A key is set as keys are lettered: upright, heavy, in the face of the
;; headings, a little smaller than the text around it. The rule makes a
;; sequence of its own and processes its children, so the caret in a
;; keycap has its shape and its place like in any other element.
(element keycap
  (make sequence
    font-family-name: %title-font-family%
    font-weight: 'bold
    font-posture: 'upright
    font-size: (* (inherited-font-size) %smaller-size-factor%)
    (process-children)))

</style-specification-body>
</style-specification>
<external-specification id="dazy" document="dazy.dsl">
</style-sheet>
