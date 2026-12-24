<!DOCTYPE style-sheet PUBLIC "-//James Clark//DTD DSSSL Style Sheet//EN">
<style-sheet>
<style-specification>
<style-specification-body>
;; Memos with a running head and a list of their sections.
(define (title-of nd) (select-elements (children nd) "title"))
(define (depth nd) (if (equal? (gi (parent nd)) "section") (+ 1 (depth (parent nd))) 1))

(element memo
  (make simple-page-sequence
    page-width: 120mm page-height: 150mm
    left-margin: 14mm right-margin: 14mm top-margin: 14mm bottom-margin: 14mm
    header-margin: 6mm footer-margin: 6mm
    font-family-name: "Helvetica" font-size: 10pt line-spacing: 13pt
    right-footer: (make sequence font-size: 8pt (page-number-sosofo))
    left-header: (make sequence font-size: 8pt
                   (with-mode again (process-node-list (select-elements (children (current-node)) "subject"))))
    (process-node-list (select-elements (children (current-node)) "subject"))
    (with-mode contents (process-node-list (select-elements (children (current-node)) "section")))
    (process-node-list (node-list-rest (children (current-node))))))
(mode again (element subject (process-children)) (element title (process-children)))
(mode contents
  (element section
    (make paragraph start-indent: 6mm
      (make link destination: (node-list-address (current-node))
        (with-mode again (process-node-list (title-of (current-node))))
        (literal " \U-2026; ")
        (current-node-page-number-sosofo)))))
(element subject
  (make paragraph font-size: 16pt line-spacing: 20pt font-weight: 'bold space-after: 8pt
    (process-children)))
(element section (make display-group space-before: 6pt (process-children)))
(element title
  (make paragraph font-weight: 'bold keep-with-next?: #t space-after: 3pt
    font-size: (if (> (depth (parent (current-node))) 1) 10pt 12pt)
    (process-children)))
(element p (make paragraph space-after: 4pt (process-children)))
(element em
  (if (equal? (attribute-string "kind") "strong")
      (make sequence font-weight: 'bold (process-children))
      (make sequence font-posture: 'italic (process-children))))
(element code (make sequence font-family-name: "Courier" (process-children)))
(element see
  (make link destination: (node-list-address (element-with-id (attribute-string "to")))
    (make sequence font-posture: 'italic
      (literal (data (title-of (element-with-id (attribute-string "to"))))))))
(element ul (make display-group space-after: 2pt (process-children)))
(element ol (make display-group space-after: 2pt (process-children)))
(element item
  (make display-group start-indent: (+ (inherited-start-indent) 6mm) (process-children)))
(element (item p)
  (make paragraph space-after: 2pt
    first-line-start-indent: (if (first-sibling? (current-node)) -4mm 0mm)
    (if (first-sibling? (current-node))
        (literal (if (equal? (gi (parent (parent (current-node)))) "ol")
                     (string-append (number->string (child-number (parent (current-node)))) ". ")
                     "\U-2022; "))
        (empty-sosofo))
    (process-children)))
(element pre
  (make paragraph font-family-name: "Courier" font-size: 9pt line-spacing: 11pt
    lines: 'asis input-whitespace-treatment: 'preserve space-after: 4pt
    (process-children)))
(element note
  (make display-group start-indent: (+ (inherited-start-indent) 6mm) space-after: 4pt
    (make paragraph font-weight: 'bold font-size: 8pt
      (literal (if (equal? (attribute-string "type") "warning") "WARNING" "REMARK")))
    (process-children)))
</style-specification-body>
</style-specification>
</style-sheet>
