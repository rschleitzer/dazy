<!DOCTYPE style-sheet PUBLIC "-//James Clark//DTD DSSSL Style Sheet//EN" [
<!ENTITY dazy.dsl SYSTEM "docbook/dsssl/dazy.dsl" CDATA DSSSL>
]>
<style-sheet>
<style-specification use="dazy">
<style-specification-body>

;; A smaller book: A5, narrower margins, a smaller text.
(define %paper-type% "A5")
(define %left-margin% 18mm)
(define %right-margin% 18mm)
(define %bf-size% 9.5pt)

;; "1 Tides" for "Chapter 1. Tides"; sections without numbers.
(define %component-label-with-name% #f)
(define %label-title-sep% " ")
(define %section-autolabel% #f)

;; Links in the colour of the text.
(define %link-color-rgb% #f)

</style-specification-body>
</style-specification>
<external-specification id="dazy" document="dazy.dsl">
</style-sheet>
