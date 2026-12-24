<!DOCTYPE style-sheet PUBLIC "-//James Clark//DTD DSSSL Style Sheet//EN" [
<!ENTITY dazy.dsl SYSTEM "docbook/dsssl/dazy.dsl" CDATA DSSSL>
]>
<style-sheet>
<style-specification use="dazy">
<style-specification-body>

;; ---- parameters

(define %paper-type% "A5")
(define %bf-size% 10pt)

;; ---- a procedure of the stylesheets, defined again

;; The word over a note: with a colon behind it.
(define (admonition-word nd)
  (make paragraph
    font-family-name: %admon-font-family%
    font-weight: 'bold
    font-size: (* %bf-size% %smaller-size-factor%)
    keep-with-next?: #t
    (literal (element-word nd) ":")))

;; ---- rules

;; A command in the typewriter face, bold.
(element command (mono-bold))

;; A sidebar that is an entry of the harbour's log (role="log"): stood
;; in, under a line that says so. Any other sidebar is set by the rule
;; under this one.
(element sidebar
  (if (equal? (attr "role") "log")
      (make display-group
        space-before: %block-sep%
        space-after: %block-sep%
        start-indent: (+ (inherited-start-indent) 2em)
        (with-mode log-line (process-node-list (current-node)))
        (process-children))
      (next-match)))

;; The line is one the stylesheet writes: made in a mode, so that the
;; sidebar, which holds paragraphs, is not a paragraph itself.
(mode log-line
  (default
    (make paragraph
      font-family-name: %title-font-family%
      font-size: (* %bf-size% 0.8)
      keep-with-next?: #t
      (literal "FROM THE LOG"))))

</style-specification-body>
</style-specification>
<external-specification id="dazy" document="dazy.dsl">
</style-sheet>
