;; titlepage.dsl -- the title pages of a set, a book, a part, a reference,
;; and what stands at the head of an article.
;;
;; A title page shows the title, the subtitle and what the info holds: on
;; its front (recto) what the first list names, on its back (verso) what
;; the second names. What both name -- the title, the authors -- has its
;; place on the front and is shown again on the back; what neither names
;; is set on the back too (%titlepage-shows-rest%), so nothing an author
;; wrote into an info is on no page. Each element is set by its own rule;
;; within the front and the back they stand in the order of the document
;; (%titlepage-in-info-order%) or in that of the list.
;;
;; A stylesheet over this one defines a list again to say what a page
;; shows.

(define (set-titlepage-recto-elements)
  '("title" "subtitle" "mediaobject" "org" "orgname" "authorgroup" "author" "editor"))

(define (set-titlepage-verso-elements)
  '("title" "subtitle" "org" "orgname" "authorgroup" "author" "editor"
    "edition" "pubdate" "copyright" "legalnotice" "revhistory"))

(define (book-titlepage-recto-elements)
  '("title" "subtitle" "mediaobject" "org" "orgname" "authorgroup" "author" "editor"))

(define (book-titlepage-verso-elements)
  '("title" "subtitle" "org" "orgname" "authorgroup" "author" "editor"
    "edition" "pubdate" "copyright" "abstract" "legalnotice" "revhistory"))

(define (part-titlepage-recto-elements)
  '("title" "subtitle"))

(define (part-titlepage-verso-elements)
  '())

(define (reference-titlepage-recto-elements)
  '("title" "subtitle" "org" "orgname" "authorgroup" "author" "editor"))

(define (reference-titlepage-verso-elements)
  '())

(define (article-titlepage-recto-elements)
  '("title" "subtitle" "org" "orgname" "authorgroup" "author" "releaseinfo"
    "copyright" "pubdate" "revhistory" "abstract"))

(define (article-titlepage-verso-elements)
  '())

;; What of an info is for programs and for a library's catalogue: on no
;; page.
(define %titlepage-never%
  '("titleabbrev" "keywordset" "subjectset" "itermset" "cover" "extendedlink"
    "meta" "biblioid"))

;; ----------------------------------------------------------------- lists

(define (recto-names owner)
  (case (gi owner)
    (("set") (set-titlepage-recto-elements))
    (("book") (book-titlepage-recto-elements))
    (("part") (part-titlepage-recto-elements))
    (("reference") (reference-titlepage-recto-elements))
    (("article") (article-titlepage-recto-elements))
    (else '("title" "subtitle"))))

(define (verso-names owner)
  (case (gi owner)
    (("set") (set-titlepage-verso-elements))
    (("book") (book-titlepage-verso-elements))
    (("part") (part-titlepage-verso-elements))
    (("reference") (reference-titlepage-verso-elements))
    (("article") (article-titlepage-verso-elements))
    (else '())))

;; What a title page can show of an element: its title and subtitle, and
;; the children of its info, in the order of the document.
(define (titlepage-candidates owner)
  (let loop ((nl (children owner)) (out (empty-node-list)))
    (if (node-list-empty? nl)
        out
        (loop (node-list-rest nl)
              (let* ((nd (node-list-first nl))
                     (g (gi nd)))
                (cond ((member g '("title" "subtitle")) (node-list out nd))
                      ((equal? g "info") (node-list out (element-children nd)))
                      (else out)))))))

;; Those of the nodes whose names are among `names`: in the order they
;; have, or -- where a title page is not set in the order of the document
;; -- in that of the names.
(define (chosen nodes names)
  (if %titlepage-in-info-order%
      (let loop ((nl nodes) (out (empty-node-list)))
        (cond ((node-list-empty? nl) out)
              ((member (gi (node-list-first nl)) names)
               (loop (node-list-rest nl) (node-list out (node-list-first nl))))
              (else (loop (node-list-rest nl) out))))
      (let by-name ((rest names) (out (empty-node-list)))
        (if (null? rest)
            out
            (by-name (cdr rest)
                     (node-list out (select-elements nodes (car rest))))))))

;; Those whose names are not among `names`.
(define (not-chosen nodes names)
  (let loop ((nl nodes) (out (empty-node-list)))
    (cond ((node-list-empty? nl) out)
          ((member (gi (node-list-first nl)) names) (loop (node-list-rest nl) out))
          (else (loop (node-list-rest nl) (node-list out (node-list-first nl)))))))

;; The element a title or a child of an info is said of.
(define (titlepage-owner nd)
  (let ((up (parent nd)))
    (if (equal? (gi up) "info") (parent up) up)))

;; Is this element set on the front of a title page?
(define (on-recto? nd)
  (let ((owner (titlepage-owner nd)))
    (and (named? owner '("set" "book" "part" "reference" "article"))
         (member (gi nd) (recto-names owner))
         #t)))

;; ------------------------------------------------------------- the pages

;; The title page of this element: its front, and its back where there is
;; something for it.
(define (titlepage owner)
  (let* ((all (not-chosen (titlepage-candidates owner) %titlepage-never%))
         (recto (recto-names owner))
         (verso (verso-names owner))
         (front (chosen all recto))
         (behind (not-chosen all recto))
         (listed (chosen behind verso))
         (rest (if %titlepage-shows-rest% (not-chosen behind verso) (empty-node-list)))
         (again (chosen front verso)))
    (sosofo-append
      (process-node-list front)
      (if (and (node-list-empty? listed) (node-list-empty? rest))
          (empty-sosofo)
          (if (named? owner '("set" "book"))
              (make display-group
                break-before: 'page
                (with-mode verso-again (process-node-list again))
                (process-node-list listed)
                (process-node-list rest))
              (make display-group
                (process-node-list listed)
                (process-node-list rest)))))))

;; On the back of a title page the title and the authors are said again,
;; small: their place is the front. (Lines the stylesheet writes, of the
;; document's text shown again.)
(mode verso-again
  (element title
    (make paragraph
      font-family-name: %title-font-family%
      font-weight: 'bold
      font-size: (HSIZE 2)
      line-spacing: (leading (HSIZE 2))
      quadding: 'start
      space-after: %para-sep%
      (with-mode again (process-node-list (children (current-node))))))
  (element subtitle
    (make paragraph
      font-family-name: %title-font-family%
      font-size: (HSIZE 1)
      quadding: 'start
      space-after: %para-sep%
      (with-mode again (process-node-list (children (current-node))))))
  (element authorgroup (process-children))
  (element mediaobject (empty-sosofo))
  (default
    (make paragraph
      quadding: 'start
      (with-mode again (process-node-list (children (current-node)))))))
