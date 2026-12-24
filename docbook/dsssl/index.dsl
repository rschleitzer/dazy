;; index.dsl -- an index made of the index terms of the document.
;;
;; An index that holds entries is set as the document has it. One that
;; holds none is made here: every index term of the book it stands in (of
;; the whole document for a setindex; of its type where the index says
;; one) is a line under what it is filed under, in the order of the
;; alphabet, with the number of the page it stands on, and the number
;; leads there.
;;
;;   T
;;   tides, 12, 31
;;     neap, 14
;;     spring, 13-15              a range, from where it begins to its end
;;     see also moon
;;
;; The number of a page is something the engine sets, not something a
;; stylesheet can look at. So a term that stands twice on one page has
;; that number twice, and a range that begins and ends on one page says
;; it twice with the dash between.

;; Has this index no entries of its own?
(define (index-made? nd)
  (node-list-empty? (select-elements (descendants nd) "indexentry")))

;; The terms an index is made of are those of what it stands in.
(define (index-scope nd)
  (if (equal? (gi nd) "setindex")
      (document-element nd)
      (let ((home (ancestor-named nd '("book" "article"))))
        (if (node-list-empty? home) (document-element nd) home))))

;; ------------------------------------------------------------------ keys

;; A text with every run of white space one space, and none at its ends.
(define (squeezed s)
  (let loop ((cs (string->list (string-trim s))) (space? #f) (out '()))
    (cond ((null? cs) (list->string (reverse out)))
          ((member (car cs) '(#\space #\U-0009 #\U-000A #\U-000D))
           (loop (cdr cs) #t out))
          (else (loop (cdr cs) #f (if space? (cons (car cs) (cons #\space out)) (cons (car cs) out)))))))

;; The order of the alphabet. The engine compares two texts only by the
;; rules of a language a stylesheet has defined, so the order is written
;; here: a group for each place in the alphabet, in it the letters that
;; share the place -- small and capital together, the plain letter before
;; those with a mark. A character that is in no group is filed behind all
;; of them, in the order of the document.
(define %index-alphabet%
  '(
    (" ")
    ("0") ("1") ("2") ("3") ("4") ("5") ("6") ("7") ("8") ("9")
    ("aA" "\U-00E0;\U-00C0;" "\U-00E1;\U-00C1;" "\U-00E2;\U-00C2;" "\U-00E3;\U-00C3;" "\U-00E4;\U-00C4;" "\U-00E5;\U-00C5;" "\U-0101;\U-0100;")
    ("bB")
    ("cC" "\U-00E7;\U-00C7;" "\U-0107;\U-0106;" "\U-010D;\U-010C;")
    ("dD" "\U-010F;\U-010E;")
    ("eE" "\U-00E8;\U-00C8;" "\U-00E9;\U-00C9;" "\U-00EA;\U-00CA;" "\U-00EB;\U-00CB;" "\U-0113;\U-0112;" "\U-0119;\U-0118;")
    ("fF")
    ("gG")
    ("hH")
    ("iI" "\U-00EC;\U-00CC;" "\U-00ED;\U-00CD;" "\U-00EE;\U-00CE;" "\U-00EF;\U-00CF;")
    ("jJ")
    ("kK")
    ("lL" "\U-0142;\U-0141;")
    ("mM")
    ("nN" "\U-00F1;\U-00D1;" "\U-0144;\U-0143;")
    ("oO" "\U-00F2;\U-00D2;" "\U-00F3;\U-00D3;" "\U-00F4;\U-00D4;" "\U-00F5;\U-00D5;" "\U-00F6;\U-00D6;" "\U-00F8;\U-00D8;" "\U-014D;\U-014C;")
    ("pP")
    ("qQ")
    ("rR" "\U-0159;\U-0158;")
    ("sS" "\U-015B;\U-015A;" "\U-0161;\U-0160;" "\U-00DF;")
    ("tT" "\U-0165;\U-0164;")
    ("uU" "\U-00F9;\U-00D9;" "\U-00FA;\U-00DA;" "\U-00FB;\U-00DB;" "\U-00FC;\U-00DC;" "\U-016B;\U-016A;")
    ("vV")
    ("wW")
    ("xX")
    ("yY" "\U-00FD;\U-00DD;" "\U-00FF;\U-0178;")
    ("zZ" "\U-017A;\U-0179;" "\U-017C;\U-017B;" "\U-017E;\U-017D;")))

;; For every character of the alphabet: the character, its place, its
;; place among those that share it, its small form, its capital.
(define %index-characters%
  (let groups ((gs %index-alphabet%) (g 0) (out '()))
    (if (null? gs)
        out
        (groups (cdr gs)
                (+ g 1)
                (let pairs ((ps (car gs)) (p 0) (out out))
                  (if (null? ps)
                      out
                      (pairs (cdr ps)
                             (+ p 1)
                             (let* ((pair (car ps))
                                    (small (string-ref pair 0))
                                    (capital (string-ref pair (- (string-length pair) 1))))
                               (cons (list small g p small capital)
                                     (if (equal? small capital)
                                         out
                                         (cons (list capital g p small capital) out)))))))))))

;; What a text is filed by: the places of its characters, their places
;; among those that share a place, and the text in small letters.
(define (filing-key s)
  (let loop ((cs (string->list s)) (places '()) (among '()) (small '()))
    (if (null? cs)
        (list (reverse places) (reverse among) (list->string (reverse small)))
        (let ((known (assoc (car cs) %index-characters%)))
          (if known
              (loop (cdr cs)
                    (cons (cadr known) places)
                    (cons (caddr known) among)
                    (cons (cadddr known) small))
              (loop (cdr cs) (cons 9999 places) (cons 0 among) (cons (car cs) small)))))))

;; What a part of a term is filed by: what it says it is sorted as, else
;; its text; the key of "" where the term has no such part.
(define (term-key term name)
  (let ((part (first-child term name)))
    (if (node-list-empty? part)
        (filing-key "")
        (let ((as (attr-text "sortas" part)))
          (filing-key (squeezed (if as as (data part))))))))

(define (key-text key) (caddr key))

;; The entries: for every term that is filed (not the end of a range, not
;; one without a primary) a list of its three keys and the term.
(define (index-entries scope type)
  (let loop ((nl (select-elements (descendants scope) "indexterm")) (out '()))
    (if (node-list-empty? nl)
        (reverse out)
        (let* ((term (node-list-first nl))
               (first (term-key term "primary")))
          (loop (node-list-rest nl)
                (if (or (equal? (attr "class" term) "endofrange")
                        (equal? (key-text first) "")
                        (and type (not (equal? (attr "type" term) type))))
                    out
                    (cons (list first (term-key term "secondary") (term-key term "tertiary") term)
                          out)))))))

;; Two lists of numbers: -1 where the first is before the second, 1 where
;; it is behind it, 0 where they are the same.
(define (numbers-compared a b)
  (cond ((and (null? a) (null? b)) 0)
        ((null? a) -1)
        ((null? b) 1)
        ((= (car a) (car b)) (numbers-compared (cdr a) (cdr b)))
        ((> (car a) (car b)) 1)
        (else -1)))

(define (keys-compared a b)
  (let ((places (numbers-compared (car a) (car b))))
    (if (= places 0) (numbers-compared (cadr a) (cadr b)) places)))

(define (entry-before? a b)
  (let ((first (keys-compared (car a) (car b))))
    (if (= first 0)
        (let ((second (keys-compared (cadr a) (cadr b))))
          (if (= second 0)
              (= (keys-compared (caddr a) (caddr b)) -1)
              (= second -1)))
        (= first -1))))

(define (same-entry? a b)
  (and (equal? (key-text (car a)) (key-text (car b)))
       (equal? (key-text (cadr a)) (key-text (cadr b)))
       (equal? (key-text (caddr a)) (key-text (caddr b)))))

;; Sorted by merging: entries that are filed alike stay in the order of
;; the document.
(define (first-of l n)
  (let loop ((l l) (n n) (out '()))
    (if (= n 0) (reverse out) (loop (cdr l) (- n 1) (cons (car l) out)))))

(define (merged a b)
  (let loop ((a a) (b b) (out '()))
    (cond ((null? a) (append (reverse out) b))
          ((null? b) (append (reverse out) a))
          ((entry-before? (car b) (car a)) (loop a (cdr b) (cons (car b) out)))
          (else (loop (cdr a) b (cons (car a) out))))))

(define (sorted entries)
  (let ((n (length entries)))
    (if (< n 2)
        entries
        (let ((half (quotient n 2)))
          (merged (sorted (first-of entries half)) (sorted (list-tail entries half)))))))

;; The entries that are filed alike, together: a list of lists.
(define (grouped entries)
  (let loop ((rest entries) (group '()) (out '()))
    (cond ((null? rest) (reverse (if (null? group) out (cons (reverse group) out))))
          ((or (null? group) (same-entry? (car rest) (car group)))
           (loop (cdr rest) (cons (car rest) group) out))
          (else (loop (cdr rest) (list (car rest)) (cons (reverse group) out))))))

;; ----------------------------------------------------------------- lines

;; The letter a key is filed under; "" for what begins with no letter.
(define (key-letter key)
  (let ((text (key-text key)))
    (if (= (string-length text) 0)
        ""
        (let ((known (assoc (string-ref text 0) %index-characters%)))
          (if (and known (not (equal? (cadddr known) (list-ref known 4))))
              (string (list-ref (assoc (string-ref (car (list-ref %index-alphabet% (cadr known))) 0)
                                       %index-characters%)
                                4))
              "")))))

;; The index of this element, made. (Lines the stylesheet writes: made in
;; a mode, see lib.dsl.)
(mode index-made
  (default
    (let* ((nd (current-node))
           (groups (grouped (sorted (index-entries (index-scope nd) (attr-text "type" nd))))))
      (make display-group
        quadding: 'start
        (let loop ((rest groups) (before #f) (out (empty-sosofo)))
          (if (null? rest)
              out
              (loop (cdr rest)
                    (car (car rest))
                    (sosofo-append out (index-group (car rest) before nd)))))))))

;; The lines of one group of entries; `before` is the entry before it.
(define (index-group group before index)
  (let* ((e (car group))
         (term (cadddr e))
         (new1? (not (and before (equal? (key-text (car e)) (key-text (car before))))))
         (new2? (or new1? (not (equal? (key-text (cadr e)) (key-text (cadr before))))))
         (second? (not (equal? (key-text (cadr e)) "")))
         (third? (not (equal? (key-text (caddr e)) "")))
         (letter (key-letter (car e))))
    (sosofo-append
      (if (or (not before) (not (equal? letter (key-letter (car before)))))
          (make paragraph
            font-family-name: %title-font-family%
            font-weight: 'bold
            keep-with-next?: #t
            space-before: %block-sep%
            space-after: (/ %para-sep% 2)
            (literal (if (equal? letter "") (gentext "index-symbols" index) letter)))
          (empty-sosofo))
      (if new1?
          (made-line 0 term "primary" (if second? '() group) index)
          (empty-sosofo))
      (if (and second? new2?)
          (made-line 1 term "secondary" (if third? '() group) index)
          (empty-sosofo))
      (if third?
          (made-line 2 term "tertiary" group index)
          (empty-sosofo)))))

;; One line: the text of a part of the term, and behind it the pages of
;; the entries and what they refer to.
(define (made-line level term name entries index)
  (make paragraph
    space-before: 0pt
    space-after: 0pt
    start-indent: (+ (inherited-start-indent) (* level 1em) 2em)
    first-line-start-indent: -2em
    (with-mode again (process-node-list (children (first-child term name))))
    (let loop ((rest entries) (out (empty-sosofo)))
      (if (null? rest)
          out
          (loop (cdr rest)
                (sosofo-append out (entry-pages (cadddr (car rest)) index)))))
    (entry-references entries "see" "index-see" index)
    (entry-references entries "seealso" "index-seealso" index)))

;; The number of the page a node stands on, leading there; bold for a
;; term that says it is the one to read first.
(define (page-link to term)
  (make link
    destination: (node-list-address to)
    (make sequence
      font-weight: (if (equal? (attr "significance" term) "preferred") 'bold (inherited-font-weight))
      (page-of to))))

;; ", 12" for a term where it stands; ", 12-15" for one that begins a
;; range; the pages of the elements it names (zone); nothing for one that
;; only refers to another entry.
(define (entry-pages term index)
  (let ((zone (split-names (attr "zone" term)))
        (id (attr-text "xml:id" term)))
    (cond ((not (null? zone))
           (let loop ((ids zone) (out (empty-sosofo)))
             (if (null? ids)
                 out
                 (loop (cdr ids)
                       (let ((to (target-of (car ids))))
                         (if (node-list-empty? to)
                             out
                             (sosofo-append out (literal ", ") (page-link to term))))))))
          ((not (node-list-empty? (first-child term "see"))) (empty-sosofo))
          ((and (equal? (attr "class" term) "startofrange") id)
           (let ((end (range-end term id index)))
             (sosofo-append
               (literal ", ")
               (page-link term term)
               (if (node-list-empty? end)
                   (empty-sosofo)
                   (sosofo-append (literal "\U-2013;") (page-link end term))))))
          (else (sosofo-append (literal ", ") (page-link term term))))))

;; The term that ends the range this one begins.
(define (range-end term id index)
  (let loop ((nl (select-elements (descendants (index-scope index)) "indexterm")))
    (cond ((node-list-empty? nl) (empty-node-list))
          ((and (equal? (attr "class" (node-list-first nl)) "endofrange")
                (equal? (attr "startref" (node-list-first nl)) id))
           (node-list-first nl))
          (else (loop (node-list-rest nl))))))

;; "; see moon" -- what the entries refer to, each text once.
(define (entry-references entries name word index)
  (let loop ((rest entries) (said '()) (out (empty-sosofo)))
    (if (null? rest)
        out
        (let* ((part (first-child (cadddr (car rest)) name))
               (text (if (node-list-empty? part) "" (squeezed (data part)))))
          (if (or (equal? text "") (member text said))
              (loop (cdr rest) said out)
              (loop (cdr rest)
                    (cons text said)
                    (sosofo-append out
                      (literal "; ")
                      (make sequence font-posture: 'italic (literal (gentext word index) " "))
                      (with-mode again (process-node-list (children part))))))))))
