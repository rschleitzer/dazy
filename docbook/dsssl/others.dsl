;; others.dsl -- every element no rule was written for.
;;
;; DocBook has some four hundred elements, and a rule of its own for each
;; is not needed to set them so that they can be read and edited: what an
;; element is on the page follows from what the document type lets it hold
;; and from where it stands. One that holds text is a paragraph, or a
;; piece of the line where it stands in text; one that holds elements is a
;; group of what they are; one that holds nothing is nothing. The names
;; come from the DTD (names.dsl).

;; Elements that hold elements and are set as ONE line of them: what
;; stands in them stands in a line.
(define %line-makers%
  '("author" "editor" "othercredit" "collab" "copyright" "production"
    "cmdsynopsis" "funcprototype" "funcdef" "paramdef" "fieldsynopsis"
    "methodsynopsis" "constructorsynopsis" "destructorsynopsis"
    "typedefsynopsis" "macroprototype" "macrodef" "enumitem" "methodparam"
    "ooclass" "ooexception" "oointerface" "biblioentry" "biblioset"
    "refnamediv" "keycombo" "menuchoice" "arg" "group" "citerefentry"
    "affiliation" "publisher" "confgroup" "person" "org" "synopfragment"))

;; Elements that hold text and may hold blocks as well.
(define %block-holders% '("para" "entry" "td" "th" "caption"))

;; Is this element set in a line of text -- because what it stands in is?
(define (set-in-line? nd)
  (let ((up (parent nd)))
    (cond ((or (node-list-empty? up) (not (gi up))) #f)
          ((member (gi up) %line-makers%) #t)
          ((member (gi up) '("footnote" "annotation")) #f)
          ((member (gi up) %text-elements%)
           (if (member (gi up) %block-holders%)
               (if (member (gi nd) %inline-elements%) #t #f)
               #t))
          (else (set-in-line? up)))))

;; Parts of a name, of an affiliation, of an address in a line have a
;; space between them where the document has none.
(element affiliation
  (if (set-in-line? (current-node))
      (make sequence (literal " ") (spaced-children ", "))
      (make paragraph (spaced-children ", "))))

(element publisher
  (if (set-in-line? (current-node))
      (make sequence (spaced-children ", "))
      (titlepage-line %bf-size% (spaced-children ", "))))

(element confgroup
  (if (set-in-line? (current-node))
      (make sequence (spaced-children ", "))
      (make paragraph (spaced-children ", "))))

(default
  (let* ((nd (current-node))
         (g (gi nd)))
    (cond ((starts-with? g "mml:") (process-children))
          ((member g %empty-elements%) (empty-sosofo))
          ((set-in-line? nd)
           (linked (make sequence (process-children))))
          ((member g %text-elements%)
           (make paragraph
             space-before: %para-sep%
             space-after: %para-sep%
             (process-children)))
          (else
           (make display-group
             (process-children))))))
