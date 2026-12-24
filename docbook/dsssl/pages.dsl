;; pages.dsl -- the page: its paper, its margins, its running head and foot,
;; and which elements begin pages of their own.
;;
;; A set or a book makes its pages piece by piece: the title page, the
;; contents, and then every component -- a chapter, an appendix, a
;; preface -- a sequence of pages of its own, which begins a page and has
;; the component's title at its head. Any other document, an article or a
;; chapter or a single section, is one sequence of pages.

;; Does this document make its pages piece by piece?
(define (paged-by-parts? nd)
  (named? (document-element nd) '("set" "book")))

;; Does this component make its own pages? Not inside another component (a
;; glossary in a chapter), and not where the body is one flow.
(define (own-pages? nd)
  (and %component-pages%
       (paged-by-parts? nd)
       (not (inside? nd %components%))))

;; What comes before the first chapter of a book has small Roman page
;; numbers.
(define (front-matter? nd)
  (or (named? nd '("toc" "dedication" "acknowledgements"))
      (and (equal? (gi nd) "preface")
           (node-list-empty? (select-elements (preced nd) "chapter")))))

;; The running head of an element: its number and its title, as short as
;; the document has it.
(define (running-head nd)
  (make sequence
    font-posture: 'italic
    font-weight: 'medium
    font-size: (* %bf-size% %smaller-size-factor%)
    (if (and %chap-app-running-head-autolabel%
             (named? nd '("chapter" "appendix")))
        (literal (heading-prefix nd))
        (empty-sosofo))
    (short-title-again nd)))

(define (running-foot)
  (make sequence
    font-posture: 'upright
    font-weight: 'medium
    font-size: (* %bf-size% %smaller-size-factor%)
    (page-number-sosofo)))

;; A sequence of pages for an element: `format` is how its pages are
;; numbered ("1", "i"), `head` what stands at their head from the second
;; page on -- (empty-sosofo) for nothing.
(define (page-sequence format head content)
  (make simple-page-sequence
    page-width: %page-width%
    page-height: %page-height%
    left-margin: %left-margin%
    right-margin: %right-margin%
    top-margin: %top-margin%
    bottom-margin: %bottom-margin%
    header-margin: %header-margin%
    footer-margin: %footer-margin%
    page-number-format: format
    font-family-name: %body-font-family%
    font-size: %bf-size%
    font-weight: 'medium
    font-posture: 'upright
    line-spacing: (leading %bf-size%)
    quadding: %default-quadding%
    hyphenate?: %hyphenation%
    start-indent: %body-start-indent%
    input-whitespace-treatment: 'collapse
    left-header: (if %two-side%
                     (if-first-page (empty-sosofo) (if-front-page (empty-sosofo) head))
                     (empty-sosofo))
    right-header: (if %two-side%
                      (if-first-page (empty-sosofo) (if-front-page head (empty-sosofo)))
                      (if-first-page (empty-sosofo) head))
    left-footer: (if %two-side%
                     (if-front-page (empty-sosofo) (running-foot))
                     (empty-sosofo))
    center-footer: (if %two-side% (empty-sosofo) (running-foot))
    right-footer: (if %two-side%
                      (if-front-page (running-foot) (empty-sosofo))
                      (empty-sosofo))
    content
    (pages-end)))

;; What every sequence of pages ends with: a paragraph of no height that
;; holds a rule of no size IN ITS LINE. The engine tells whoever edits
;; where an element without content stands when the next thing is put on
;; the page, and makes a page only for what has a place on one: without
;; this an empty paragraph at the end of a document had no place, and a
;; document of nothing but empty elements no page.
;;
;; It must leave no ink. A rule on a line of its own (orientation:
;; 'horizontal) of no length is still DRAWN by the engine -- a stroke from
;; a point to the same point, a speck on the last page of every chapter;
;; a rule in a line is a place in the line and nothing drawn. (An empty
;; paragraph, an empty sequence or line-field in one, an empty group make
;; no area at all and do not serve.) tests/sheets/core.py holds that no
;; page has a drawing of no size.
(define (pages-end)
  (make paragraph
    font-size: 0pt
    line-spacing: 0pt
    min-leading: 0pt
    space-before: 0pt
    space-after: 0pt
    keep-with-previous?: #t
    (make rule
      orientation: 'escapement
      length: 0pt
      line-thickness: 0pt)))

;; The pages of a component, or -- where it stands in pages already -- a
;; group in them.
(define (component-pages nd content)
  (if (own-pages? nd)
      (page-sequence (if (front-matter? nd) "i" "1")
                     (if %chap-app-running-heads% (running-head nd) (empty-sosofo))
                     content)
      (make display-group
        space-before: (* 2 %block-sep%)
        space-after: %block-sep%
        content)))

;; A document that is not a set or a book is one sequence of pages, whatever
;; its document element is -- also a single paragraph.
(root
  (let ((top (node-property 'document-element (current-node) default: (empty-node-list))))
    (if (and (not (node-list-empty? top)) (named? top '("set" "book")))
        (process-children)
        (page-sequence "1"
                       (if (and %chap-app-running-heads%
                                (not (node-list-empty? top))
                                (not (node-list-empty? (title-of top))))
                           (running-head top)
                           (empty-sosofo))
                       (process-children)))))
