;; inlines.dsl -- what stands in a line of text.
;;
;; The rule of such an element is one sequence with what distinguishes its
;; text -- the engine takes from it how the caret looks in the element
;; while it is empty --, and a link around it where the element refers to
;; something (linkend, xlink:href: any element may).

;; The text of an element as the text around it.
(define (plain)
  (linked (make sequence (process-children))))

(define (italic)
  (linked (make sequence font-posture: 'italic (process-children))))

(define (bold)
  (linked (make sequence font-weight: 'bold (process-children))))

;; In the typewriter face, as large as it looks beside the text face.
(define (mono)
  (linked
    (make sequence
      font-family-name: %mono-font-family%
      font-size: (mono-inline-size)
      (process-children))))

(define (mono-italic)
  (linked
    (make sequence
      font-family-name: %mono-font-family%
      font-size: (mono-inline-size)
      font-posture: 'italic
      (process-children))))

(define (mono-bold)
  (linked
    (make sequence
      font-family-name: %mono-font-family%
      font-size: (mono-inline-size)
      font-weight: 'bold
      (process-children))))

;; In a listing the size is the listing's.
(define (mono-inline-size)
  (if (inside? (current-node) '("programlisting" "screen" "synopsis" "literallayout"))
      (inherited-font-size)
      (* (inherited-font-size) (verbatim-factor))))

(define (gui)
  (linked
    (make sequence
      font-family-name: %guilabel-font-family%
      font-size: (* (inherited-font-size) %smaller-size-factor%)
      (process-children))))

;; ---------------------------------------------------------------- emphasis

(element emphasis
  (if (member (attr "role") '("strong" "bold"))
      (bold)
      (italic)))

(element foreignphrase (italic))
(element wordasword (italic))
(element citetitle (italic))
(element firstterm (if firstterm-bold (bold) (italic)))
(element phrase (plain))

;; A quotation in the line: the marks of the language, the inner ones where
;; it stands in another.
(element quote
  (let ((inner? (odd? (depth-in (current-node) '("quote")))))
    (linked
      (make sequence
        (literal (gentext (if inner? "quote-open-nested" "quote-open")))
        (process-children)
        (literal (gentext (if inner? "quote-close-nested" "quote-close")))))))

(element subscript
  (make sequence
    font-size: (* (inherited-font-size) %ss-size-factor%)
    position-point-shift: (- (* (inherited-font-size) %ss-shift-factor%))
    (process-children)))

(element superscript
  (make sequence
    font-size: (* (inherited-font-size) %ss-size-factor%)
    position-point-shift: (* (inherited-font-size) %ss-shift-factor%)
    (process-children)))

(element trademark
  (make sequence
    (process-children)
    (literal (let ((class (attr "class")))
               (cond ((equal? class "copyright") "\U-00A9;")
                     ((equal? class "registered") "\U-00AE;")
                     ((equal? class "service") "\U-2120;")
                     (else "\U-2122;"))))))

;; ----------------------------------------------------- programs and systems

(element code (mono))
(element literal (mono))
(element classname (mono))
(element constant (mono))
(element computeroutput (mono))
(element filename (mono))
(element function (mono))
(element methodname (mono))
(element option (mono))
(element prompt (mono))
(element varname (mono))
(element uri (mono))
(element envar (mono))
(element errorcode (mono))
(element errorname (mono))
(element errortype (plain))
(element errortext (plain))
(element exceptionname (mono))
(element interfacename (mono))
(element package (mono))
(element property (mono))
(element returnvalue (mono))
(element symbol (mono))
(element systemitem (mono))
(element token (mono))
(element type (mono))
(element markup (mono))
(element nonterminal (mono-italic))
(element parameter (mono-italic))
(element replaceable (italic))
(element (programlisting replaceable) (mono-italic))
(element (code replaceable) (mono-italic))
(element (literal replaceable) (mono-italic))
(element userinput (mono-bold))
(element command (bold))
(element application (plain))
(element database (plain))
(element hardware (plain))
(element productname (plain))
(element productnumber (plain))
(element enumname (mono))
(element enumidentifier (mono))
(element enumvalue (mono))
(element macroname (mono))
(element templatename (mono))
(element typedefname (mono))
(element unionname (mono))
(element buildtarget (mono))
(element initializer (mono))
(element modifier (mono))

(element email
  (linked
    (make sequence
      font-family-name: %mono-font-family%
      font-size: (mono-inline-size)
      (literal "<")
      (process-children)
      (literal ">"))))

;; The name of an element, an attribute, an entity, as markup writes it.
;; (The less-than sign and the ampersand are written by their numbers: this
;; file is read as SGML, and a less-than sign before an exclamation mark, a
;; question mark, a slash or a letter is markup there -- in a string too,
;; and without a message where what follows happens to end it.)
(define (tag-open class)
  (cond ((equal? class "starttag") "\U-003C;")
        ((equal? class "endtag") "\U-003C;/")
        ((equal? class "emptytag") "\U-003C;")
        ((equal? class "genentity") "\U-0026;")
        ((equal? class "paramentity") "%")
        ((equal? class "numcharref") "\U-0026;#")
        ((equal? class "pi") "\U-003C;?")
        ((equal? class "xmlpi") "\U-003C;?")
        ((equal? class "comment") "\U-003C;!--")
        (else "")))

(define (tag-close class)
  (cond ((equal? class "starttag") ">")
        ((equal? class "endtag") ">")
        ((equal? class "emptytag") "/>")
        ((equal? class "genentity") ";")
        ((equal? class "paramentity") ";")
        ((equal? class "numcharref") ";")
        ((equal? class "pi") ">")
        ((equal? class "xmlpi") "?>")
        ((equal? class "comment") "--\U-003E;")
        (else "")))

(element tag
  (let ((class (attr "class")))
    (make sequence
      font-family-name: %mono-font-family%
      font-size: (mono-inline-size)
      (literal (tag-open class))
      (process-children)
      (literal (tag-close class)))))

(element optional
  (make sequence
    (literal "[")
    (process-children)
    (literal "]")))

;; -------------------------------------------------------------- interfaces

(element guibutton (gui))
(element guiicon (gui))
(element guilabel (gui))
(element guimenu (gui))
(element guimenuitem (gui))
(element guisubmenu (gui))
(element keycap (bold))
(element keycode (mono))
(element keysym (mono))
(element mousebutton (plain))
(element shortcut (make sequence (literal " (") (process-children) (literal ")")))

(element accel
  (make score
    type: 'after
    (process-children)))

;; Keys pressed together or one after the other: "Ctrl+B", "Esc x".
(element keycombo
  (let ((joint (let ((action (attr "action")))
                 (cond ((equal? action "seq") " ")
                       ((member action '("press" "click" "double-click" "other")) "-")
                       (else "+")))))
    (make sequence
      (let loop ((nl (element-children (current-node))) (first? #t) (out (empty-sosofo)))
        (if (node-list-empty? nl)
            out
            (loop (node-list-rest nl)
                  #f
                  (sosofo-append out
                    (if first? (empty-sosofo) (literal joint))
                    (process-node-list (node-list-first nl)))))))))

;; The way through menus: "File > Save as", with an arrow between.
(element menuchoice
  (make sequence
    (let loop ((nl (element-children (current-node))) (first? #t) (out (empty-sosofo)))
      (if (node-list-empty? nl)
          out
          (let ((nd (node-list-first nl)))
            (loop (node-list-rest nl)
                  (if (equal? (gi nd) "shortcut") first? #f)
                  (sosofo-append out
                    (if (or first? (equal? (gi nd) "shortcut"))
                        (empty-sosofo)
                        (literal " \U-2192; "))
                    (process-node-list nd))))))))

;; ------------------------------------------------------------------ names

(element abbrev (plain))
(element acronym (plain))
(element citation
  (make sequence
    (literal "[")
    (process-children)
    (literal "]")))
(element citerefentry (plain))
(element refentrytitle (plain))
(element manvolnum
  (if (equal? (gi (parent (current-node))) "citerefentry")
      (make sequence (literal "(") (process-children) (literal ")"))
      (make sequence (process-children))))
(element termdef (plain))
(element person (plain))
(element org (plain))
(element orgname (plain))
(element jobtitle (plain))
(element date (plain))
(element revnumber (plain))
(element citebiblioid (plain))
(element biblioref
  (let ((to (target-of (attr "linkend"))))
    (make sequence
      (literal "[")
      (if (node-list-empty? to)
          (literal (gentext "xref-missing"))
          (make link
            destination: (node-list-address to)
            (literal (attr "linkend"))))
      (literal "]"))))

;; What a picture says to a reader who cannot see it is not set.
(element alt (empty-sosofo))
