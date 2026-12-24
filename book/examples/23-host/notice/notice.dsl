<!DOCTYPE style-sheet PUBLIC "-//James Clark//DTD DSSSL Style Sheet//EN">
<style-sheet>
<style-specification>
<style-specification-body>
(element notice
  (make simple-page-sequence
    page-width: 120mm page-height: 90mm
    left-margin: 12mm right-margin: 12mm top-margin: 12mm bottom-margin: 12mm
    font-family-name: "Helvetica" font-size: 10pt line-spacing: 13pt
    (process-children)))
(element head (make paragraph font-weight: 'bold space-after: 8pt (process-children)))
(element p (make paragraph space-after: 5pt (process-children)))
(element foot (make paragraph font-size: 8pt space-before: 8pt (process-children)))
(element field (make sequence font-posture: 'italic (process-children)))
(element br (make paragraph-break))
</style-specification-body>
</style-specification>
</style-sheet>
