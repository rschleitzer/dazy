<!DOCTYPE style-sheet PUBLIC "-//James Clark//DTD DSSSL Style Sheet//EN">
<style-sheet>
<style-specification>
<style-specification-body>
;; Pages for tests/data/book.xml, on which text of the document is shown
;; more than once, and text is set in a mode that is shown nowhere else:
;; the title of the book on its title page and at the head of every page;
;; the title of a chapter in the contents, in its heading and wherever a
;; ref points to the chapter -- each time in a mode; the first paragraph of
;; an item in a mode, behind its bullet; the head of a table again on the
;; page the table goes on to.
(define (titles nd) (select-elements (children nd) "title"))
(element book
  (make simple-page-sequence
    page-width: 110mm page-height: 80mm
    left-margin: 12mm right-margin: 12mm top-margin: 14mm bottom-margin: 12mm
    header-margin: 6mm footer-margin: 5mm
    font-family-name: "Helvetica" font-size: 10pt line-spacing: 13pt
    center-header: (make sequence font-size: 8pt
                     (with-mode again (process-node-list (titles (current-node)))))
    right-footer: (make sequence font-size: 8pt (page-number-sosofo))
    (make paragraph font-size: 18pt line-spacing: 22pt font-weight: 'bold space-after: 8pt
      (with-mode again (process-node-list (titles (current-node)))))
    (make paragraph font-weight: 'bold space-after: 3pt (literal "Contents"))
    (with-mode contents (process-node-list (select-elements (children (current-node)) "chapter")))
    (process-node-list (select-elements (children (current-node)) "chapter"))))
(mode again (element title (process-children)))
(mode contents
  (element chapter
    (make paragraph start-indent: 5mm
      (with-mode again (process-node-list (titles (current-node))))
      (literal " \U-2026; ")
      (current-node-page-number-sosofo))))
(element chapter
  (make display-group break-before: 'page
    (make paragraph font-size: 14pt line-spacing: 18pt font-weight: 'bold space-after: 6pt keep-with-next?: #t
      (literal (string-append (number->string (child-number)) " "))
      (with-mode again (process-node-list (titles (current-node)))))
    (process-children)))
(element title (empty-sosofo))
(element p (make paragraph space-after: 5pt quadding: 'justify (process-children)))
(element b (make sequence font-weight: 'bold (process-children)))
(element ref
  (make sequence font-posture: 'italic
    (with-mode again (process-node-list (titles (element-with-id (attribute-string "to")))))))
(element list (make display-group start-indent: 8mm (process-children)))
(element item
  (make sequence
    (with-mode first (process-node-list (node-list-first (children (current-node)))))
    (process-node-list (node-list-rest (children (current-node))))))
(mode first
  (element p (make paragraph space-after: 2pt (literal "\U-2022; ") (process-children))))
(element table
  (make table space-after: 5pt
    (make table-column width: 22mm)
    (make table-column width: (table-unit 1))
    (make table-part (process-children))))
(element head (make table-row label: 'header font-weight: 'bold (process-children)))
(element row (make table-row (process-children)))
(element cell
  (make table-cell
    cell-after-row-border: (make table-border line-thickness: 0.3pt)
    (make paragraph start-indent: 1mm end-indent: 1mm (process-children))))
</style-specification-body>
</style-specification>
</style-sheet>
