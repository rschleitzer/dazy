;; links.dsl -- references and links.
;;
;; A reference to nothing is no error here: between two steps of an editor
;; an xref has no target yet, and a link no address. It is set as "???",
;; or as its own text.

(define (link-look content)
  (if %link-color%
      (make sequence color: %link-color% content)
      content))

;; A link to an address.
(define (link-to-address href content)
  (make link
    destination: (sgml-document-address href "")
    (link-look content)))

;; A link to an element of the document.
(define (link-to-node to content)
  (make link
    destination: (node-list-address to)
    content))

;; The content of an element with the link its attributes ask for around
;; it: xlink:href leads to an address, linkend to an element. Neither:
;; the content alone.
(define (linked content)
  (let ((nd (current-node)))
    (let ((href (attr-text "xlink:href" nd)))
      (if href
          (link-to-address href content)
          (let ((to (target-of (attr "linkend" nd))))
            (if (node-list-empty? to)
                content
                (link-to-node to content)))))))

;; ------------------------------------------------------------------- link

;; A link with text is its text; one without is the address it leads to,
;; or what a reference to its target says.
(element link
  (let* ((nd (current-node))
         (href (attr-text "xlink:href"))
         (to (target-of (attr "linkend")))
         (empty? (empty-element? nd)))
    (cond (href
           (link-to-address href
             (if empty?
                 (literal href)
                 (sosofo-append
                   (process-children)
                   (if (and %show-ulinks% (not (equal? (string-trim (data nd)) href)))
                       (literal " (" href ")")
                       (empty-sosofo))))))
          ((not (node-list-empty? to))
           (link-to-node to
             (link-look
               (if empty?
                   (let ((end (target-of (attr "endterm"))))
                     (if (node-list-empty? end)
                         (reference-text to)
                         (with-mode again (process-node-list (children end)))))
                   (process-children)))))
          (else (make sequence (process-children))))))

;; A link into another document: its own text, or the place it names.
(element olink
  (let ((href (attr-text "xlink:href")))
    (if (empty-element? (current-node))
        (make sequence
          font-posture: 'italic
          (literal (let ((doc (attr-text "targetdoc"))
                         (ptr (attr-text "targetptr")))
                     (cond ((and doc ptr) (string-append doc ": " ptr))
                           (doc doc)
                           (ptr ptr)
                           (href href)
                           (else (gentext "xref-missing"))))))
        (if href
            (link-to-address href (process-children))
            (make sequence (process-children))))))

;; ------------------------------------------------------------------- xref

(element xref
  (let ((to (target-of (attr "linkend"))))
    (if (node-list-empty? to)
        (make sequence (literal (gentext "xref-missing")))
        (link-to-node to (link-look (xref-text))))))

;; What an xref says, without the link: where it is shown again -- in a
;; title in the contents -- it is text.
(define (xref-text)
  (let ((to (target-of (attr "linkend")))
        (end (target-of (attr "endterm"))))
    (cond ((node-list-empty? to) (literal (gentext "xref-missing")))
          ((attr-text "xreflabel" to) (literal (attr-text "xreflabel" to)))
          ((not (node-list-empty? end))
           (with-mode again (process-node-list (children end))))
          (else (reference-text to)))))

;; The same where a text is shown AGAIN (a title in the contents, the text
;; of a term in a reference): the label alone, or the word for the
;; element, never the element's text again -- a reference in a text to
;; that text itself would be set without end.
(define (xref-text-short)
  (let ((to (target-of (attr "linkend"))))
    (cond ((node-list-empty? to) (literal (gentext "xref-missing")))
          ((attr-text "xreflabel" to) (literal (attr-text "xreflabel" to)))
          (else
           (let* ((g (gi to))
                  (label (label-of to))
                  (template (gentext (string-append "xref-" (reference-kind g)) to)))
             (cond ((and label (> (string-length template) 0))
                    (literal (fill-in template "%n" label)))
                   (label (literal label))
                   ((> (string-length (element-word to)) 0) (literal (element-word to)))
                   (else (literal (gentext "xref-missing")))))))))

(define (reference-kind g)
  (if (member g '("section" "sect1" "sect2" "sect3" "sect4" "sect5" "simplesect" "refsection" "refsect1" "refsect2" "refsect3"))
      "section"
      g))

;; What a reference to an element says: "Chapter 3", "Section 2.1",
;; "Figure 4.2" for what has a number; the title in quotation marks for
;; what has a title and no number; the element's own text for a term; and
;; the word for the element for anything else.
(define (reference-text to)
  (let* ((g (gi to))
         (label (label-of to))
         (kind (reference-kind g))
         (template (gentext (string-append "xref-" kind) to)))
    (cond ((and label (> (string-length template) 0))
           (literal (fill-in template "%n" label)))
          (label (literal label))
          ((not (node-list-empty? (title-of to)))
           (titled-reference to))
          ((member g '("term" "glossterm" "firstterm" "biblioentry" "bibliomixed" "phrase" "anchor" "seg" "member"))
           (if (member g '("anchor" "biblioentry" "bibliomixed"))
               (literal "[" (let ((id (attr-text "xml:id" to))) (if id id (gentext "xref-missing"))) "]")
               (with-mode again (process-node-list (children to)))))
          ((member g '("varlistentry" "glossentry"))
           (with-mode again
             (process-node-list
               (children (let ((term (first-child to (if (equal? g "varlistentry") "term" "glossterm"))))
                           (if (node-list-empty? term) to term))))))
          ((equal? g "footnote") (literal (footnote-number to)))
          ((equal? g "co") (literal "(" (number->string (element-number to)) ")"))
          ((> (string-length (element-word to)) 0) (literal (element-word to)))
          (else (literal (gentext "xref-missing"))))))

(define (titled-reference to)
  (let* ((template (gentext "xref-title" to))
         (at (let loop ((i 0))
               (cond ((> (+ i 2) (string-length template)) #f)
                     ((equal? (substring template i (+ i 2)) "%t") i)
                     (else (loop (+ i 1)))))))
    (if at
        (sosofo-append
          (literal (substring template 0 at))
          (title-again to)
          (literal (substring template (+ at 2) (string-length template))))
        (title-again to))))

;; A reference to another entry of a glossary: the element an attribute
;; names, as a link, or the element's own text.
(define (reference-or-content attribute)
  (let ((to (target-of (attr attribute))))
    (if (and (not (node-list-empty? to)) (empty-element? (current-node)))
        (link-to-node to (reference-text to))
        (process-children))))
