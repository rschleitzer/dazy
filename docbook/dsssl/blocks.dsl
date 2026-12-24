;; blocks.dsl -- paragraphs, and what stands between them: admonitions,
;; figures and examples with their titles, quotations, sidebars, notes at
;; the foot.
;;
;; A paragraph is made by the rule of its element. Where it begins an item
;; of a list, a step, an answer, the mark of the item is made in that same
;; rule, before the text: the item's first paragraph is a paragraph like any
;; other, and has its place behind the mark while it is empty.

;; -------------------------------------------------------------- paragraphs

(element para (text-paragraph))
(element simpara (text-paragraph))

(define (text-paragraph)
  (let* ((nd (current-node))
         (up (parent nd)))
    (cond ((begins-item? nd)
           (item-paragraph up (process-children)))
          ((and (equal? (gi up) "formalpara")
                (not (empty-element? (title-of up))))
           (make paragraph
             space-before: %para-sep%
             space-after: %para-sep%
             (with-mode run-in (process-node-list (title-of up)))
             (process-children)))
          (else
           (make paragraph
             space-before: %para-sep%
             space-after: %para-sep%
             first-line-start-indent: (if (= %para-indent% %para-indent-firstpara%)
                                          %para-indent%
                                          (if (node-list-empty? (previous-element nd))
                                              %para-indent-firstpara%
                                              %para-indent%))
             keep-with-next?: (leads-to-display? nd)
             (process-children))))))

;; Is what follows this paragraph a formula it leads to? Then the two stay
;; on one page.
(define (leads-to-display? nd)
  (named? (next-element nd) '("informalequation" "equation")))

;; A paragraph with a title that runs into its first line.
(element formalpara
  (make display-group (process-children)))

;; The title where it is run in: bold, and closed with a full stop unless
;; it closes itself.
(mode run-in
  (element title
    (let* ((text (string-trim (data (current-node))))
           (last (if (> (string-length text) 0)
                     (string-ref text (- (string-length text) 1))
                     #\.)))
      (make sequence
        font-weight: 'bold
        (process-children)
        (literal (if (member last (list #\. #\! #\? #\:)) " " ". "))))))

;; Its own rule makes nothing then -- and while the title is empty, the
;; line it will be typed into.
(define (formalpara-title owner)
  (if (empty-element? (current-node))
      (make paragraph
        font-weight: 'bold
        keep-with-next?: #t
        space-before: %para-sep%
        (process-children))
      (empty-sosofo)))

;; ------------------------------------------------------------- admonitions

(element note (admonition))
(element tip (admonition))
(element important (admonition))
(element caution (peril))
(element warning (peril))
(element danger (peril))

(define (peril? nd) (named? nd '("caution" "warning" "danger")))

;; The word over an admonition the document gives no title: "Note",
;; "Warning".
(define (admonition-word nd)
  (make paragraph
    font-family-name: %admon-font-family%
    font-weight: 'bold
    font-size: (if (peril? nd) %bf-size% (* %bf-size% %smaller-size-factor%))
    quadding: (if (peril? nd) 'center 'start)
    keep-with-next?: #t
    space-after: 0pt
    (literal (element-word nd))))

(define (admonition-title owner)
  (make paragraph
    font-family-name: %admon-font-family%
    font-weight: 'bold
    font-size: (* %bf-size% %smaller-size-factor%)
    quadding: (if (peril? owner) 'center 'start)
    keep-with-next?: #t
    space-after: 0pt
    (process-children)))

;; A note, a tip, an important remark: indented, under its word.
(define (admonition)
  (let ((nd (current-node)))
    (make display-group
      space-before: %block-sep%
      space-after: %block-sep%
      start-indent: (+ (inherited-start-indent) %admon-indent%)
      (if (node-list-empty? (title-of nd))
          (with-mode word (process-node-list nd))
          (empty-sosofo))
      (process-children))))

;; The word over an admonition without a title is a line the stylesheet
;; writes: made in a mode, so that the paragraph is not the note's own (see
;; lib.dsl, "lines the stylesheet writes").
(mode word
  (default (admonition-word (current-node))))

;; A caution, a warning, a danger: between two lines, its word in the
;; middle.
(define (peril)
  (let ((nd (current-node)))
    (make display-group
      space-before: %block-sep%
      space-after: %block-sep%
      start-indent: (+ (inherited-start-indent) %admon-indent%)
      end-indent: (+ (inherited-end-indent) %admon-indent%)
      (make rule
        orientation: 'horizontal
        line-thickness: 1pt
        space-after: %para-sep%
        keep-with-next?: #t)
      (if (node-list-empty? (title-of nd))
          (with-mode word (process-node-list nd))
          (empty-sosofo))
      (process-children)
      (make rule
        orientation: 'horizontal
        line-thickness: 1pt
        space-before: %para-sep%
        keep-with-previous?: #t))))

;; ---------------------------------------------------------- formal objects

(element figure (formal %figure-title-after%))
(element example (formal %example-title-after%))
(element informalfigure (informal))
(element informalexample (informal))
(element task (informal))
(element screenshot (informal))

;; What stands before a formal object's title: "Figure 2.3. ".
(define (formal-prefix nd)
  (let ((label (label-of nd)))
    (if label
        (string-append (element-word nd) " " label %label-title-sep%)
        "")))

(define (formal-title owner)
  (make paragraph
    use: heading-style
    keep-with-next?: #t
    font-size: %bf-size%
    line-spacing: (leading %bf-size%)
    quadding: (if (named? owner '("figure")) 'center 'start)
    space-before: %para-sep%
    space-after: %para-sep%
    keep-with-next?: (if (title-after? owner) #f #t)
    (literal (formal-prefix owner))
    (process-children)))

(define (title-after? nd)
  (case (gi nd)
    (("figure") %figure-title-after%)
    (("table") %table-title-after%)
    (("example") %example-title-after%)
    (else #f)))

;; An object with a title: the title over it or under it, by its own
;; rule either way.
(define (formal after?)
  (let* ((nd (current-node))
         (heads (children-in nd '("title" "titleabbrev" "info")))
         (body (children-except nd '("title" "titleabbrev" "info"))))
    (make display-group
      space-before: %block-sep%
      space-after: %block-sep%
      (if after?
          (sosofo-append (process-node-list body) (process-node-list heads))
          (process-children)))))

(define (informal)
  (make display-group
    space-before: %block-sep%
    space-after: %block-sep%
    (process-children)))

;; ----------------------------------------------------- quotations, sidebars

;; A quotation set off: indented on both sides, who said it under it at the
;; right.
(element blockquote (quotation 'upright))
(element epigraph (quotation 'italic))

(define (quotation posture)
  (let ((nd (current-node)))
    (make display-group
      space-before: %block-sep%
      space-after: %block-sep%
      start-indent: (+ (inherited-start-indent) %blockquote-start-indent%)
      end-indent: (+ (inherited-end-indent) %blockquote-end-indent%)
      font-size: (* %bf-size% %smaller-size-factor%)
      line-spacing: (leading (* %bf-size% %smaller-size-factor%))
      font-posture: posture
      (process-node-list (children-except nd '("attribution")))
      (process-node-list (children-in nd '("attribution"))))))

(element attribution
  (if (set-in-line? (current-node))
      (make sequence (process-children))
      (make paragraph
        quadding: 'end
        font-posture: 'upright
        space-before: 0pt
        (literal "\U-2014; ")
        (process-children))))

;; A sidebar: beside the text in spirit, between two fine lines on the
;; page.
(element sidebar
  (make display-group
    space-before: %block-sep%
    space-after: %block-sep%
    (make rule
      orientation: 'horizontal
      line-thickness: 0.5pt
      color: %rule-color%
      space-after: %para-sep%
      keep-with-next?: #t)
    (make display-group
      start-indent: (+ (inherited-start-indent) 0.8em)
      end-indent: (+ (inherited-end-indent) 0.8em)
      font-size: (* %bf-size% %smaller-size-factor%)
      line-spacing: (leading (* %bf-size% %smaller-size-factor%))
      (process-children))
    (make rule
      orientation: 'horizontal
      line-thickness: 0.5pt
      color: %rule-color%
      space-before: %para-sep%
      keep-with-previous?: #t)))

;; --------------------------------------------------------------- footnotes

;; Where a footnote stands, its number; its text is set at the end of the
;; chapter, among the notes (the engine has no foot of the page to set it
;; at).
(define (footnote-number nd)
  (number->string (if %footnote-number-restarts%
                      (number-in-component nd)
                      (element-number nd))))

(define (note-mark text)
  (make sequence
    font-size: (* (inherited-font-size) %ss-size-factor%)
    position-point-shift: (* (inherited-font-size) %ss-shift-factor%)
    font-posture: 'upright
    font-weight: 'medium
    (literal text)))

(element footnote
  (make link
    destination: (node-list-address (current-node))
    (note-mark (footnote-number (current-node)))))

(element footnoteref
  (let ((to (target-of (attr "linkend"))))
    (if (and (not (node-list-empty? to)) (equal? (gi to) "footnote"))
        (make link
          destination: (node-list-address to)
          (note-mark (footnote-number to)))
        (note-mark (gentext "xref-missing")))))

;; The notes of a component, behind its text.
(define (notes-of nd)
  (if (inside? nd %components%)
      (empty-sosofo)
      (let ((notes (select-elements (descendants nd) "footnote")))
        (if (node-list-empty? notes)
            (empty-sosofo)
            (make display-group
              space-before: (* 2 %block-sep%)
              font-size: (* %bf-size% %footnote-size-factor%)
              line-spacing: (leading (* %bf-size% %footnote-size-factor%))
              (make rule
                orientation: 'horizontal
                length: (* 0.3 %text-width%)
                line-thickness: 0.5pt
                space-after: %para-sep%
                keep-with-next?: #t)
              (note-texts notes))))))

;; The texts of these footnotes. What a footnote holds is processed as any
;; paragraph is, not in a mode: it is the place of its text, and one that
;; is empty yet has its place too.
(define (note-texts notes)
  (let loop ((rest notes) (out (empty-sosofo)))
    (if (node-list-empty? rest)
        out
        (loop (node-list-rest rest)
              (sosofo-append out
                (make display-group
                  start-indent: (+ %body-start-indent% %list-indent%)
                  (process-node-list (children (node-list-first rest)))))))))

;; ------------------------------------------------------------------ remarks

;; An editor's remark: in a line where it stands in one, else a paragraph.
(element remark
  (if %show-comments%
      (if (set-in-line? (current-node))
          (make sequence
            font-posture: 'italic
            (process-children))
          (make paragraph
            font-posture: 'italic
            space-before: %para-sep%
            space-after: %para-sep%
            (process-children)))
      (empty-sosofo)))

;; ------------------------------------------------------------------ others

;; An annotation -- a note on something else in the document -- is set
;; where it stands (%show-annotations%): what a page does not show cannot
;; be edited on it.
(element annotation
  (if %show-annotations%
      (make display-group
        space-before: %para-sep%
        space-after: %para-sep%
        start-indent: (+ (inherited-start-indent) %admon-indent%)
        font-size: (* %bf-size% %smaller-size-factor%)
        font-posture: 'italic
        (process-children))
      (empty-sosofo)))
;; ------------------------------------------------------------- index terms

;; An index term is nothing on the page of a book. Shown
;; (%show-indexterms%) it stands where it is in the text, small, in a
;; colour of its own, between single angle marks (written here as
;; brackets: this file is read as SGML, and an angle before a letter is
;; markup in a comment too):
;;
;;   [tides, spring; see also moon]    what it is filed under
;;   [tides ...]   [... tides]         where a range begins, and where it
;;                                     ends: the term of its beginning
;;                                     shown again
;;   [tides @ c1 c2]                   the elements it names (zone)
;;
;; Its parts are pieces of that line, each by its own rule, so each has
;; its place also while it is empty. An index term that does not stand in
;; a line -- between two paragraphs -- is a line of its own; it holds no
;; paragraphs, so the paragraph is its own.
(define %indexterm-color%
  (if %indexterm-color-rgb%
      (rgb (car %indexterm-color-rgb%) (cadr %indexterm-color-rgb%) (caddr %indexterm-color-rgb%))
      #f))

(define (indexterm-shown nd)
  (let ((class (attr "class" nd))
        (zone (attr-text "zone" nd))
        (start (target-of (attr "startref" nd))))
    (make sequence
      font-family-name: %admon-font-family%
      font-size: (* (inherited-font-size) 0.75)
      font-weight: 'medium
      font-posture: 'upright
      color: (if %indexterm-color% %indexterm-color% (inherited-color))
      (literal "\U-2039;")
      (if (equal? class "endofrange")
          (sosofo-append
            (literal "\U-2026;")
            (if (node-list-empty? start)
                (empty-sosofo)
                (sosofo-append
                  (literal " ")
                  (with-mode again
                    (process-node-list (children (first-child start "primary")))))))
          (empty-sosofo))
      (process-children)
      (if (equal? class "startofrange") (literal " \U-2026;") (empty-sosofo))
      (if zone (literal " @ " zone) (empty-sosofo))
      (literal "\U-203A;"))))

(element indexterm
  (cond ((not %show-indexterms%) (empty-sosofo))
        ((set-in-line? (current-node)) (indexterm-shown (current-node)))
        (else
         (make paragraph
           quadding: 'start
           (indexterm-shown (current-node))))))

;; What stands between the parts: a comma before what is filed under
;; another, a semicolon before a reference to another entry.
(define (indexterm-part before)
  (make sequence
    (if (node-list-empty? (previous-element (current-node)))
        (empty-sosofo)
        (literal before))
    (process-children)))

(define (indexterm-reference word)
  (make sequence
    (if (node-list-empty? (previous-element (current-node)))
        (empty-sosofo)
        (literal "; "))
    (make sequence
      font-posture: 'italic
      (literal (gentext word) " "))
    (process-children)))

(element primary (indexterm-part ""))
(element secondary (indexterm-part ", "))
(element tertiary (indexterm-part ", "))
(element see (indexterm-reference "index-see"))
(element seealso (indexterm-reference "index-seealso"))
(element anchor (make sequence (empty-sosofo)))
