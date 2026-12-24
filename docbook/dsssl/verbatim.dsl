;; verbatim.dsl -- text that keeps its lines: program listings, screens,
;; synopses, addresses.

;; A display whose lines are the document's: `family` is the font, `size`
;; the size of its text.
(define (lines-kept family factor)
  (let* ((nd (current-node))
         (in-item? (and (member (gi (parent nd)) %marked-items%)
                        (node-list=? nd (first-block (parent nd))))))
    (make paragraph
      font-family-name: family
      font-size: (* (inherited-font-size) factor)
      line-spacing: (leading (* (inherited-font-size) factor))
      font-weight: 'medium
      font-posture: 'upright
      lines: 'asis
      input-whitespace-treatment: 'preserve
      quadding: 'start
      hyphenate?: #f
      keep: (if (short-listing? nd) 'page #f)
      space-before: (if in-item? 0pt %block-sep%)
      space-after: %block-sep%
      (process-children))))

;; Has this listing no more lines than are kept on one page
;; (%verbatim-keep-lines%)? Counted in its text, line end by line end.
(define (short-listing? nd)
  (and %verbatim-keep-lines%
       (let* ((text (data nd))
              (n (string-length text)))
         (let loop ((i 0) (lines 1))
           (cond ((> lines %verbatim-keep-lines%) #f)
                 ((= i n) #t)
                 (else (loop (+ i 1)
                             (if (equal? (string-ref text i) #\U-000A) (+ lines 1) lines))))))))

(define (mono-size)
  (* (inherited-font-size) %verbatim-size-factor%))

(element programlisting (lines-kept %mono-font-family% %verbatim-size-factor%))
(element screen (lines-kept %mono-font-family% %verbatim-size-factor%))
(element synopsis (lines-kept %mono-font-family% %verbatim-size-factor%))
(element classsynopsisinfo (lines-kept %mono-font-family% %verbatim-size-factor%))
(element funcsynopsisinfo (lines-kept %mono-font-family% %verbatim-size-factor%))
(element synopsisinfo (lines-kept %mono-font-family% %verbatim-size-factor%))

(element literallayout
  (if (equal? (attr "class") "monospaced")
      (lines-kept %mono-font-family% %verbatim-size-factor%)
      (lines-kept %body-font-family% 1)))

;; An address is lines in a column of a title page or of the text, and a
;; piece of a line inside an author's.
(element address
  (if (set-in-line? (current-node))
      (make sequence (process-children))
      (lines-kept %body-font-family% 1)))

;; A listing with marks beside its lines, and the list that explains them.
(element programlistingco (informal))
(element screenco (informal))
(element areaspec (empty-sosofo))

;; A mark in a listing, and one that points back at it.
(element co
  (make sequence
    font-family-name: %title-font-family%
    font-weight: 'bold
    (literal "(" (number->string (element-number (current-node))) ")")))

(element coref
  (let ((to (target-of (attr "linkend"))))
    (make sequence
      font-family-name: %title-font-family%
      font-weight: 'bold
      (literal "("
               (if (node-list-empty? to)
                   (gentext "xref-missing")
                   (number->string (element-number to)))
               ")"))))

;; A line break an author asks for, in a synopsis and in a production.
(element sbr (make paragraph-break))

;; A remark of the author's on a line of a listing: in the text face.
(element lineannotation
  (make sequence
    font-family-name: %body-font-family%
    font-posture: 'italic
    (process-children)))
