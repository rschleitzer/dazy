;; apparatus.dsl -- bibliographies, indexes, reference pages.

;; ------------------------------------------------------------ bibliography

(element bibliolist (list-group))

;; An entry of a bibliography: its parts in a row, a comma between them, a
;; full stop behind. With biblio-number its number stands before it; with
;; biblio-filter-used one the document does not refer to is not set.
(element biblioentry
  (if (entry-wanted? (current-node))
      (make paragraph
        space-before: %para-sep%
        space-after: %para-sep%
        start-indent: (+ (inherited-start-indent) 2em)
        first-line-start-indent: -2em
        (literal (entry-number-prefix (current-node)))
        (spaced-children ", ")
        (literal "."))
      (empty-sosofo)))

;; One written out by its author: as it stands.
(element bibliomixed
  (if (entry-wanted? (current-node))
      (make paragraph
        space-before: %para-sep%
        space-after: %para-sep%
        start-indent: (+ (inherited-start-indent) 2em)
        first-line-start-indent: -2em
        (literal (entry-number-prefix (current-node)))
        (process-children))
      (empty-sosofo)))

;; The number of an entry among the entries of its bibliography.
(define (entry-number entry)
  (let ((all (let ((home (ancestor-named entry '("bibliography" "bibliolist"))))
               (if (node-list-empty? home)
                   (children (parent entry))
                   (descendants home)))))
    (let loop ((nl all) (n 1))
      (cond ((node-list-empty? nl) n)
            ((node-list=? (node-list-first nl) entry) n)
            ((member (gi (node-list-first nl)) '("biblioentry" "bibliomixed"))
             (loop (node-list-rest nl) (+ n 1)))
            (else (loop (node-list-rest nl) n))))))

(define (entry-number-prefix entry)
  (if biblio-number
      (string-append "[" (number->string (entry-number entry)) "] ")
      ""))

;; Is this entry set? Always -- or, with biblio-filter-used, where
;; something in the document refers to it: an element that names its ID,
;; or a citation that says its abbreviation.
(define (entry-wanted? entry)
  (or (not biblio-filter-used)
      (let ((id (attr-text "xml:id" entry))
            (abbrev (let ((own (first-child entry "abbrev")))
                      (if (node-list-empty? own) #f (string-trim (data own))))))
        (let loop ((nl (descendants (document-element entry))))
          (cond ((node-list-empty? nl) #f)
                ((let ((nd (node-list-first nl)))
                   (and (gi nd)
                        (or (and id (equal? (attribute-string "linkend" nd) id))
                            (and abbrev
                                 (equal? (gi nd) "citation")
                                 (equal? (string-trim (data nd)) abbrev)))))
                 #t)
                (else (loop (node-list-rest nl))))))))

;; The parts of an entry that are pieces of its line.
(element artpagenums (plain))
(element pagenums (plain))
(element issuenum (plain))
(element seriesvolnums (plain))
(element bibliosource (plain))
(element bibliorelation (plain))
(element bibliocoverage (plain))
(element confdates (plain))
(element conftitle (italic))
(element confnum (plain))
(element confsponsor (plain))
(element contractnum (plain))
(element contractsponsor (plain))
(element printhistory
  (make display-group
    space-before: %para-sep%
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

;; An index that has entries is set as the document has them (one that
;; has none is made of the index terms of the text: index.dsl).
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
(element refmiscinfo (plain))

;; The heading of a reference page: its title out of refmeta, else its
;; first name.
(define (refentry-heading nd)
  (component-heading (refentry-name-again nd)))

;; What a reference page is called, shown again: in its heading, in the
;; contents, at the head of its pages.
(define (refentry-name-again nd)
  (let* ((meta (first-child nd "refmeta"))
         (title (if (node-list-empty? meta) meta (first-child meta "refentrytitle")))
         (names (first-child nd "refnamediv"))
         (name (if (node-list-empty? names) names (first-child names "refname"))))
    (cond ((not (node-list-empty? title))
           (with-mode again (process-node-list (children title))))
          ((not (node-list-empty? name))
           (with-mode again (process-node-list (children name))))
          (else (empty-sosofo)))))

;; "name, another -- what it is for"
(element refnamediv
  (make display-group
    (if %refentry-generate-name%
        (with-mode heading (process-node-list (current-node)))
        (empty-sosofo))
    (make paragraph
      (process-node-list (children-except (current-node) '("title" "titleabbrev" "info"))))))

;; The heading over the names of a reference page: "Name".
(define (refnamediv-heading nd)
  (make paragraph
    use: heading-style
    keep-with-next?: #t
    font-size: (section-size 1)
    line-spacing: (leading (section-size 1))
    space-before: (* (section-size 1) %head-before-factor%)
    space-after: (* (section-size 1) %head-after-factor%)
    (literal (gentext "refnamediv" nd))))

(element refname
  (make sequence
    (literal (if (equal? (gi (previous-element (current-node))) "refname") ", " ""))
    (make sequence
      font-family-name: %refentry-name-font-family%
      (process-children))))

;; What a reference to a reference page says: its title, or its first
;; name, and the section of the manual behind it.
(define (refentry-reference to)
  (let* ((meta (first-child to "refmeta"))
         (title (if (node-list-empty? meta) meta (first-child meta "refentrytitle")))
         (volume (if (node-list-empty? meta) meta (first-child meta "manvolnum")))
         (names (first-child to "refnamediv"))
         (name (if (node-list-empty? names) names (first-child names "refname"))))
    (make sequence
      font-posture: (if %refentry-xref-italic% 'italic (inherited-font-posture))
      (with-mode again
        (process-node-list (children (if (node-list-empty? title) name title))))
      (if (and %refentry-xref-manvolnum% (not (node-list-empty? volume)))
          (sosofo-append
            (literal "(")
            (with-mode again (process-node-list (children volume)))
            (literal ")"))
          (empty-sosofo)))))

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
