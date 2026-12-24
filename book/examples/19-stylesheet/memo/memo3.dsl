<!DOCTYPE style-sheet PUBLIC "-//James Clark//DTD DSSSL Style Sheet//EN">
<style-sheet>
<style-specification>
<style-specification-body>
;; A page for memos: every element sets its text once.
(define (title-of nd) (select-elements (children nd) "title"))
(define (depth nd) (if (equal? (gi (parent nd)) "section") (+ 1 (depth (parent nd))) 1))

(element memo
  (make simple-page-sequence
    page-width: 120mm page-height: 150mm
    left-margin: 14mm right-margin: 14mm top-margin: 14mm bottom-margin: 14mm
    header-margin: 6mm footer-margin: 6mm
    font-family-name: "Helvetica" font-size: 10pt line-spacing: 13pt
    right-footer: (make sequence font-size: 8pt (page-number-sosofo))
    (process-children)))
(element subject
  (make paragraph font-size: 16pt line-spacing: 20pt font-weight: 'bold space-after: 8pt
    (process-children)))
(element section
  (make display-group space-before: 6pt
    (make paragraph font-weight: 'bold keep-with-next?: #t space-after: 3pt
      font-size: (if (> (depth (current-node)) 1) 10pt 12pt)
      (literal (number->string (child-number (current-node))) ". ")
      (with-mode heading (process-node-list (title-of (current-node)))))
    (process-children)))
(mode heading (element title (process-children)))
(element title (empty-sosofo))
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
