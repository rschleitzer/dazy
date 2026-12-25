<!DOCTYPE style-sheet PUBLIC "-//James Clark//DTD DSSSL Style Sheet//EN" [
<!ENTITY html.dsl SYSTEM "docbook/dsssl/html.dsl" CDATA DSSSL>
]>
<style-sheet>
<style-specification use="html">
<style-specification-body>

;; The pages go into site/, and every section has a page of its own.
(define %html-dir% "site")
(define %html-section-page-depth% 1)

;; The harbour's colours over the look the pages come with, and a line
;; at the foot of every page.
(define %html-css-more% '("../harbour.css"))
(define %html-foot-text% "Printed by the harbour office.")

;; Sections without numbers, as in the printed tables.
(define %section-autolabel% #f)

;; The name of a command as code, not heavy.
(element command
  (el "code" (process-children)))

</style-specification-body>
</style-specification>
<external-specification id="html" document="html.dsl">
</style-sheet>
