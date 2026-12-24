;; synopses.dsl -- how a command, a function, a class is called; grammars.

;; -------------------------------------------------------------- commands

;; One paragraph, the command's name bold, its arguments in the brackets
;; their choice asks for.
(element cmdsynopsis
  (make paragraph
    font-family-name: %mono-font-family%
    font-size: (mono-size)
    quadding: 'start
    space-before: %block-sep%
    space-after: %block-sep%
    start-indent: (+ (inherited-start-indent) 2em)
    first-line-start-indent: -2em
    (process-children)))

(element (cmdsynopsis command)
  (make sequence
    font-weight: 'bold
    (literal (if (node-list-empty? (previous-element (current-node))) "" " "))
    (process-children)))

;; What stands around an argument or a group by its choice, and behind it
;; where it may be repeated.
(define (choice-open nd)
  (let ((choice (attr "choice" nd)))
    (cond ((equal? choice "req") "{")
          ((equal? choice "plain") "")
          (else "["))))

(define (choice-close nd)
  (let ((choice (attr "choice" nd)))
    (string-append
      (cond ((equal? choice "req") "}")
            ((equal? choice "plain") "")
            (else "]"))
      (if (equal? (attr "rep" nd) "repeat") "..." ""))))

(element arg
  (let ((nd (current-node)))
    (make sequence
      (literal (if (equal? (gi (parent nd)) "group")
                   (if (node-list-empty? (previous-element nd)) "" " | ")
                   " "))
      (literal (if (equal? (gi (parent nd)) "group") "" (choice-open nd)))
      (process-children)
      (literal (if (equal? (gi (parent nd)) "group") "" (choice-close nd))))))

(element group
  (let ((nd (current-node)))
    (make sequence
      (literal (if (equal? (gi (parent nd)) "group")
                   (if (node-list-empty? (previous-element nd)) "" " | ")
                   " "))
      (literal (choice-open nd))
      (process-children)
      (literal (choice-close nd)))))

(element synopfragment
  (make paragraph
    font-family-name: %mono-font-family%
    font-size: (mono-size)
    (literal "(" (number->string (child-number (current-node))) ") ")
    (process-children)))

(element synopfragmentref
  (let ((to (target-of (attr "linkend"))))
    (make sequence
      (literal " (" (if (node-list-empty? to)
                        (gentext "xref-missing")
                        (number->string (child-number to)))
               ") ")
      (process-children))))

;; ------------------------------------------------------------- functions

(element funcsynopsis
  (make display-group
    space-before: %block-sep%
    space-after: %block-sep%
    (process-children)))

;; "int main(int argc, char **argv);"
(element funcprototype
  (make paragraph
    font-family-name: %mono-font-family%
    font-size: (mono-size)
    quadding: 'start
    start-indent: (+ (inherited-start-indent) 2em)
    first-line-start-indent: -2em
    (process-node-list (children-in (current-node) '("modifier" "funcdef")))
    (literal "(")
    (process-node-list (children-in (current-node) '("void" "varargs" "paramdef")))
    (literal ");")))

(element funcdef (make sequence (process-children)))
(element (funcdef function) (make sequence font-weight: 'bold (process-children)))
(element void (literal "void"))
(element varargs (literal "..."))
(element paramdef
  (make sequence
    (process-children)
    (literal (if (node-list-empty? (next-element (current-node))) "" ", "))))
(element (paramdef parameter) (make sequence font-posture: 'italic (process-children)))
(element funcparams (make sequence (literal "(") (process-children) (literal ")")))

;; ---------------------------------------------- classes, fields, methods

;; What is one line of a synopsis: its parts with a space between them.
(define (synopsis-line)
  (let ((content (spaced-children " ")))
    (if (set-in-line? (current-node))
        (make sequence content)
        (make paragraph
          font-family-name: %mono-font-family%
          font-size: (mono-size)
          quadding: 'start
          start-indent: (+ (inherited-start-indent) 2em)
          first-line-start-indent: -2em
          content))))

;; The element children of the current node, one after the other, with
;; this between them.
(define (spaced-children between)
  (let loop ((nl (element-children (current-node))) (first? #t) (out (empty-sosofo)))
    (if (node-list-empty? nl)
        out
        (loop (node-list-rest nl)
              #f
              (sosofo-append out
                (if first? (empty-sosofo) (literal between))
                (process-node-list (node-list-first nl)))))))

(element fieldsynopsis (synopsis-line))
(element methodsynopsis (synopsis-line))
(element constructorsynopsis (synopsis-line))
(element destructorsynopsis (synopsis-line))
(element typedefsynopsis (synopsis-line))
(element macroprototype (synopsis-line))
(element enumitem (synopsis-line))
(element ooclass (make sequence (spaced-children " ")))
(element ooexception (make sequence (spaced-children " ")))
(element oointerface (make sequence (spaced-children " ")))
(element methodparam
  (make sequence
    (literal (if (equal? (gi (previous-element (current-node))) "methodparam") ", " "("))
    (spaced-children " ")
    (literal (if (equal? (gi (next-element (current-node))) "methodparam") "" ")"))))
(element macrodef (make sequence (spaced-children " ")))

(define (synopsis-group)
  (make display-group
    space-before: %block-sep%
    space-after: %block-sep%
    (process-children)))

(element classsynopsis (synopsis-group))
(element enumsynopsis (synopsis-group))
(element macrosynopsis (synopsis-group))
(element unionsynopsis (synopsis-group))
(element packagesynopsis (synopsis-group))

;; ---------------------------------------------------------------- grammars

(element productionset (informal))

;; A production: what is defined, "::=", and what it is.
(element production
  (make paragraph
    space-before: (/ %para-sep% 2)
    space-after: (/ %para-sep% 2)
    quadding: 'start
    start-indent: (+ (inherited-start-indent) 2em)
    first-line-start-indent: -2em
    (literal "[" (label-of (current-node)) "] ")
    (process-children)))

(element lhs
  (make sequence
    font-family-name: %mono-font-family%
    font-size: (* (inherited-font-size) %verbatim-size-factor%)
    font-posture: 'italic
    (process-children)))

(element rhs
  (make sequence
    font-family-name: %mono-font-family%
    font-size: (* (inherited-font-size) %verbatim-size-factor%)
    (literal " ::= ")
    (process-children)))

(element (rhs nonterminal)
  (linked
    (make sequence
      font-posture: 'italic
      (process-children))))

(element constraint
  (let ((to (target-of (attr "linkend"))))
    (make sequence
      (literal " [ ")
      (if (node-list-empty? to)
          (literal (gentext "xref-missing"))
          (link-to-node to (title-again to)))
      (literal " ]"))))

(element productionrecap
  (let ((to (target-of (attr "linkend"))))
    (if (and (not (node-list-empty? to)) (equal? (gi to) "production"))
        (make paragraph
          quadding: 'start
          start-indent: (+ (inherited-start-indent) 2em)
          first-line-start-indent: -2em
          (with-mode recap (process-node-list to)))
        (make paragraph (literal (gentext "xref-missing"))))))

(mode recap
  (element production (process-children)))
