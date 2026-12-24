<!DOCTYPE style-sheet PUBLIC "-//James Clark//DTD DSSSL Style Sheet//EN">
<style-sheet>
<style-specification>
<style-specification-body>
(element note
  (make simple-page-sequence
    page-width: 120mm page-height: 90mm
    left-margin: 12mm right-margin: 12mm top-margin: 12mm bottom-margin: 12mm
    font-family-name: "Helvetica" font-size: 10pt line-spacing: 13pt
    (process-children)))
(element p
  (make paragraph space-after: 5pt
    quadding: (let ((a (attribute-string "align")))
                (cond ((equal? a "center") 'center) ((equal? a "right") 'end) (else 'start)))
    start-indent: (let ((i (attribute-string "indent"))) (if i (* (string->number i) 8mm) 0mm))
    (process-children)))
(element b (make sequence font-weight: 'bold (process-children)))
(element span
  (make sequence
    font-size: (let ((s (attribute-string "size"))) (if s (* (string->number s) 1pt) (inherited-font-size)))
    (process-children)))
</style-specification-body>
</style-specification>
</style-sheet>
