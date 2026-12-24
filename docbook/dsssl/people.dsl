;; people.dsl -- the names of persons and what stands with them: where
;; they work, where they live, what they contributed.

;; ------------------------------------------------------------------ names

(define %name-parts%
  '("honorific" "firstname" "givenname" "othername" "surname" "lineage"))

;; Has this element text of its own that is more than white space?
(define (own-text? nd)
  (let loop ((nl (children nd)))
    (cond ((node-list-empty? nl) #f)
          ((and (not (gi (node-list-first nl)))
                (not (blank-string? (data (node-list-first nl)))))
           #t)
          (else (loop (node-list-rest nl))))))

;; The name of a person. Written out in the document -- text with or
;; without parts in it -- it is set as it stands. Made of parts alone it
;; is put together: the honorific, the first names, the middle name
;; (%author-othername-in-middle%), the surname, the lineage, a space
;; between them.
(element personname
  (let ((nd (current-node)))
    (if (or (own-text? nd) (node-list-empty? (children-in nd %name-parts%)))
        (linked (make sequence (process-children)))
        (linked (make sequence (name-in-order nd))))))

(define (name-in-order nd)
  (let* ((first (children-in nd '("firstname" "givenname")))
         (other (children-in nd '("othername")))
         (order (node-list
                  (children-in nd '("honorific"))
                  first
                  (if %author-othername-in-middle% other (empty-node-list))
                  (children-in nd '("surname"))
                  (if %author-othername-in-middle% (empty-node-list) other)
                  (children-in nd '("lineage"))
                  (children-except nd %name-parts%))))
    (let loop ((nl order) (first? #t) (out (empty-sosofo)))
      (if (node-list-empty? nl)
          out
          (loop (node-list-rest nl)
                #f
                (sosofo-append out
                  (if first? (empty-sosofo) (literal " "))
                  (process-node-list (node-list-first nl))))))))

;; An honorific has its point behind it where the document gives it none.
(element honorific
  (let* ((text (string-trim (data (current-node))))
         (n (string-length text)))
    (make sequence
      (process-children)
      (if (and (> n 0)
               (> (string-length %honorific-punctuation%) 0)
               (not (ends-with? text %honorific-punctuation%)))
          (literal %honorific-punctuation%)
          (empty-sosofo)))))

(element firstname (plain))
(element givenname (plain))
(element surname (plain))
(element othername (plain))
(element lineage (plain))
(element authorinitials (plain))

;; What somebody contributed, and a few words about a person.
(element contrib (plain))
(element personblurb
  (make display-group
    space-before: %para-sep%
    space-after: %para-sep%
    font-size: (* %bf-size% %smaller-size-factor%)
    (process-children)))

;; ------------------------------------------------------------- affiliation

(element shortaffil (plain))
(element orgdiv (plain))

;; ---------------------------------------------------------------- address

;; The parts of an address are pieces of its lines; the lines are the
;; document's.
(element street (plain))
(element pob (plain))
(element postcode (plain))
(element city (plain))
(element state (plain))
(element country (plain))
(element phone (plain))
(element fax (plain))
(element otheraddr (plain))
