<!DOCTYPE style-sheet PUBLIC "-//James Clark//DTD DSSSL Style Sheet//EN">
<style-sheet>
<style-specification>
<style-specification-body>
;; Pages for tests/data/docbook.xml, made as the stylesheets for DocBook
;; make theirs: a heading is a paragraph of the rule of its section, with
;; the title in it processed in a mode -- as it is in the contents and
;; wherever an xref points to it; the first paragraph of an item is set in
;; a mode, behind its bullet or its number; the terms of an entry are in a
;; paragraph of the entry's rule; a cell is a paragraph around what it
;; holds, paragraphs too, and is made by the rule of its row; text that
;; keeps its lines is set line for line.
(define (titles nd) (select-elements (children nd) "title"))
(define (heading size)
  (if (node-list-empty? (titles (current-node)))
      (empty-sosofo)
      (make paragraph font-size: size line-spacing: (* size 1.3) font-weight: 'bold
        space-before: 6pt space-after: 3pt keep-with-next?: #t
        (with-mode title (process-node-list (titles (current-node)))))))
(define (columns n)
  (if (< n 1)
      (empty-sosofo)
      (sosofo-append (make table-column width: (table-unit 1)) (columns (- n 1)))))
(element book
  (make simple-page-sequence
    page-width: 130mm page-height: 100mm
    left-margin: 12mm right-margin: 12mm top-margin: 14mm bottom-margin: 12mm
    header-margin: 6mm footer-margin: 5mm
    font-family-name: "Helvetica" font-size: 9pt line-spacing: 12pt
    center-header: (make sequence font-size: 7pt
                     (with-mode title (process-node-list (titles (current-node)))))
    right-footer: (make sequence font-size: 7pt (page-number-sosofo))
    (make paragraph font-size: 16pt line-spacing: 20pt font-weight: 'bold space-after: 8pt
      (with-mode title (process-node-list (titles (current-node)))))
    (with-mode contents (process-node-list (select-elements (children (current-node)) "chapter")))
    (process-node-list (select-elements (children (current-node)) "chapter"))))
(mode title (element title (process-children)))
(mode contents
  (element chapter
    (make paragraph start-indent: 5mm
      (with-mode title (process-node-list (titles (current-node))))
      (literal " \U-2026; ")
      (current-node-page-number-sosofo))))
(element title (empty-sosofo))
(element chapter (make display-group break-before: 'page (heading 13pt) (process-children)))
(element sect1 (make display-group (heading 11pt) (process-children)))
(element sect2 (make display-group (heading 10pt) (process-children)))
(element sect3 (make display-group (heading 9pt) (process-children)))
(element note
  (make display-group start-indent: (+ (inherited-start-indent) 6mm) space-after: 4pt
    (heading 9pt) (process-children)))
(element figure (make display-group space-after: 4pt (heading 9pt) (process-children)))
(element imagedata
  (make paragraph font-posture: 'italic space-after: 3pt
    (literal (string-append "[" (attribute-string "fileref") "]"))))
(element para (make paragraph space-after: 4pt (process-children)))
(element emphasis
  (if (equal? (attribute-string "role") "strong")
      (make sequence font-weight: 'bold (process-children))
      (make sequence font-posture: 'italic (process-children))))
(element code (make sequence font-family-name: "Courier" (process-children)))
(element literal (make sequence font-family-name: "Courier" (process-children)))
(element filename (make sequence font-family-name: "Courier" (process-children)))
(element keycap (make sequence font-weight: 'bold (process-children)))
(element subscript (make sequence font-size: 6pt (process-children)))
(element replaceable (make sequence font-posture: 'italic (process-children)))
(element inlineequation (make sequence font-posture: 'italic (process-children)))
(element xref
  (make sequence font-posture: 'italic
    (with-mode title (process-node-list (titles (element-with-id (attribute-string "linkend")))))))
(element itemizedlist (make display-group space-after: 2pt (process-children)))
(element orderedlist (make display-group space-after: 2pt (process-children)))
(element listitem
  (make display-group start-indent: (+ (inherited-start-indent) 6mm)
    (with-mode first (process-node-list (node-list-first (children (current-node)))))
    (process-node-list (node-list-rest (children (current-node))))))
(mode first
  (element para
    (make paragraph space-after: 2pt first-line-start-indent: -4mm
      (literal (if (equal? (gi (parent (parent (current-node)))) "orderedlist")
                   (string-append (number->string (child-number (parent (current-node)))) ". ")
                   "\U-2022; "))
      (process-children))))
(element variablelist (make display-group space-after: 2pt (process-children)))
(element varlistentry
  (make sequence
    (make paragraph font-weight: 'bold keep-with-next?: #t
      (process-node-list (select-elements (children (current-node)) "term")))
    (process-node-list (select-elements (children (current-node)) "listitem"))))
(element term (process-children))
(element (varlistentry listitem)
  (make display-group start-indent: (+ (inherited-start-indent) 6mm) (process-children)))
(element programlisting
  (make paragraph font-family-name: "Courier" font-size: 8pt line-spacing: 10pt
    lines: 'asis input-whitespace-treatment: 'preserve space-after: 5pt
    (process-children)))
(element informaltable (process-children))
(element tgroup
  (make table space-after: 5pt
    (columns (string->number (attribute-string "cols")))
    (make table-part (process-children))))
(element colspec (empty-sosofo))
;; (the cells of a row are made by the rule of the row, which processes what
;; each entry holds: the entry is no current node, and its paragraph is the
;; row's until the engine sees whose content it takes)
(define (cell entry)
  (make table-cell
    cell-after-row-border: (make table-border line-thickness: 0.3pt)
    (make paragraph start-indent: 1mm end-indent: 1mm
      (process-node-list (children entry)))))
(define (cells entries)
  (if (node-list-empty? entries)
      (empty-sosofo)
      (sosofo-append (cell (node-list-first entries)) (cells (node-list-rest entries)))))
(element (thead row) (make table-row label: 'header font-weight: 'bold (cells (children (current-node)))))
(element row (make table-row (cells (children (current-node)))))
</style-specification-body>
</style-specification>
</style-sheet>
