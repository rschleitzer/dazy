;; text.dsl -- the words the stylesheet writes itself, by language.
;;
;; A language is a list of words by their keys (text-en.dsl, text-de.dsl),
;; and a new one is a file like those with its name added to
;; (words-of ...) below. A key a language has not is taken from English,
;; and a language the stylesheet has not is set with %default-language%:
;; no document is refused for its language.

;; The language of a node: the nearest xml:lang (or lang) above it, its
;; first two letters.
(define (language-of #!optional (nd (current-node)))
  (if %gentext-language%
      %gentext-language%
      (let* ((own (inherited-attribute-string "xml:lang" nd))
             (said (if own own (inherited-attribute-string "lang" nd))))
        (if (and said (>= (string-length said) 2))
            (known-language (substring said 0 2))
            %default-language%))))

(define (known-language two)
  (cond ((member two '("en" "EN" "En")) "en")
        ((member two '("de" "DE" "De")) "de")
        (else %default-language%)))

(define (words-of language)
  (cond ((equal? language "de") %words-de%)
        (else %words-en%)))

;; A word by its key, in the language of a node.
(define (gentext key #!optional (nd (current-node)))
  (let ((own (assoc key (words-of (language-of nd)))))
    (if own
        (cadr own)
        (let ((english (assoc key %words-en%)))
          (if english (cadr english) "")))))

;; The word for an element by its name ("Chapter"), "" where the language
;; has none.
(define (element-word nd)
  (gentext (gi nd) nd))
