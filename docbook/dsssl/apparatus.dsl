;; apparatus.dsl -- bibliographies, indexes, reference pages.

;; ------------------------------------------------------------ bibliography

(element bibliolist (list-group))

;; An entry of a bibliography: its parts in a row, a comma between them, a
;; full stop behind.
(element biblioentry
  (make paragraph
    space-before: %para-sep%
    space-after: %para-sep%
    start-indent: (+ (inherited-start-indent) 2em)
    first-line-start-indent: -2em
    (spaced-children ", ")
    (literal ".")))

;; One written out by its author: as it stands.
(element bibliomixed
  (make paragraph
    space-before: %para-sep%
    space-after: %para-sep%
    start-indent: (+ (inherited-start-indent) 2em)
    first-line-start-indent: -2em
    (process-children)))

(element biblioset (make sequence (spaced-children ", ")))
(element bibliomset (make sequence (process-children)))
(element (biblioentry title) (make sequence font-posture: 'italic (process-children)))
(element (biblioset title) (make sequence font-posture: 'italic (process-children)))
(element (bibliomixed title) (make sequence font-posture: 'italic (process-children)))
(element (bibliomset title) (make sequence font-posture: 'italic (process-children)))
(element (biblioentry abbrev) (make sequence (literal "[") (process-children) (literal "]")))
(element (bibliomixed abbrev) (make sequence (literal "[") (process-children) (literal "]")))

;; ------------------------------------------------------------------- index

;; An index is set as the document has it; none is made of the index terms
;; of the text.
(element indexentry
  (make display-group (process-children)))

(define (index-line level)
  (make paragraph
    quadding: 'start
    space-before: 0pt
    space-after: 0pt
    start-indent: (+ (inherited-start-indent) (* level 1em) 2em)
    first-line-start-indent: -2em
    (process-children)))

(element primaryie (index-line 0))
(element secondaryie (index-line 1))
(element tertiaryie (index-line 2))

(element seeie
  (make paragraph
    quadding: 'start
    start-indent: (+ (inherited-start-indent) 2em)
    (make sequence font-posture: 'italic (literal (gentext "see") " "))
    (process-children)))

(element seealsoie
  (make paragraph
    quadding: 'start
    start-indent: (+ (inherited-start-indent) 2em)
    (make sequence font-posture: 'italic (literal (gentext "seealso") " "))
    (process-children)))

;; --------------------------------------------------------- reference pages

;; What a reference page is filed under is not of its text.
(element refmeta (empty-sosofo))

;; The heading of a reference page: its title out of refmeta, else its
;; first name.
(define (refentry-heading nd)
  (let* ((meta (first-child nd "refmeta"))
         (title (if (node-list-empty? meta) meta (first-child meta "refentrytitle")))
         (names (first-child nd "refnamediv"))
         (name (if (node-list-empty? names) names (first-child names "refname"))))
    (component-heading
      (cond ((not (node-list-empty? title))
             (with-mode again (process-node-list (children title))))
            ((not (node-list-empty? name))
             (with-mode again (process-node-list (children name))))
            (else (empty-sosofo))))))

;; "name, another -- what it is for"
(element refnamediv
  (make display-group
    (if (node-list-empty? (title-of (current-node)))
        (make paragraph
          use: heading-style
          keep-with-next?: #t
          font-size: (section-size 1)
          line-spacing: (leading (section-size 1))
          space-before: (* (section-size 1) %head-before-factor%)
          space-after: (* (section-size 1) %head-after-factor%)
          (literal (gentext "refnamediv")))
        (process-node-list (children-in (current-node) '("title" "info"))))
    (make paragraph
      (process-node-list (children-except (current-node) '("title" "titleabbrev" "info"))))))

(element refname
  (make sequence
    (literal (if (equal? (gi (previous-element (current-node))) "refname") ", " ""))
    (process-children)))

(element refpurpose
  (make sequence
    (literal " \U-2014; ")
    (process-children)))

;; What the page describes, where its names do not say it: before them.
(element refdescriptor
  (make sequence
    (process-children)
    (literal ": ")))
(element refclass
  (make sequence
    (literal " (")
    (process-children)
    (literal ")")))
