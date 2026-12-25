<!DOCTYPE style-sheet PUBLIC "-//James Clark//DTD DSSSL Style Sheet//EN" [
<!ENTITY html.dsl SYSTEM "docbook/dsssl/html.dsl" CDATA DSSSL>
]>
<style-sheet>
<style-specification use="html">
<style-specification-body>

(define %html-dir% "site")

;; Under the title of the first page: where the printed guide is.
(define ($html-under-title$ nd)
  (h "p" '(("class" "also"))
    (h "a" (list (list "href" (shared-address "guide.pdf" nd)))
      (literal "The guide as a PDF"))))

;; At the head of every page: the same, short.
(define ($html-page-top$ nd)
  (h "a" (list (list "class" "as-pdf")
               (list "href" (shared-address "guide.pdf" nd)))
    (literal "PDF")))

;; A drawing is an object, so that it may load what it needs itself.
(define ($html-picture$ nd address alt sizes)
  (h "object" (list (list "data" address)
                    (list "type" "image/svg+xml")
                    (list "style" sizes))
    (literal alt)))

</style-specification-body>
</style-specification>
<external-specification id="html" document="html.dsl">
</style-sheet>
