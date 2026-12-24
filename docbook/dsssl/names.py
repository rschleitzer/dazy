#!/usr/bin/env python3
"""names.py [dazy.dtd] -- writes names.dsl beside itself: which elements
the document type lets hold text, which hold nothing, and which stand in
a line of text.

The stylesheet has a rule for most elements of DocBook. For the others
its last rule decides by this list what an element is on the page -- a
paragraph where it holds text, a group where it holds elements, a piece
of its line where it stands in text. The list is made from the DTD, so
that an element the DTD gets is set without a rule written for it;
docbook/tests/run.sh holds the file against what this program writes.
"""
import os, re, sys

here = os.path.dirname(os.path.abspath(__file__))
dtd = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'dazy.dtd')
text = re.sub(r'<!--.*?-->', '', open(dtd, encoding='utf-8').read(), flags=re.S)
entities = dict(re.findall(r'<!ENTITY\s+%\s+(\S+)\s+"([^"]*)"\s*>', text))


def expanded(model):
    for _ in range(50):
        again = re.sub(r'%([\w.\-]+);', lambda m: entities.get(m.group(1), ''), model)
        if again == model:
            break
        model = again
    return model


holds_text, holds_nothing, in_a_line = [], [], []
for name, model in re.findall(r'<!ELEMENT\s+(\S+)\s+(.*?)>', text, flags=re.S):
    model = expanded(model)
    if model.strip() == 'EMPTY':
        holds_nothing.append(name)
    elif '#PCDATA' in model:
        holds_text.append(name)
    if name == 'emphasis':
        # what may stand in an emphasis is what stands in a line of text
        in_a_line = sorted(set(re.findall(r'[A-Za-z_][\w:.\-]*', model)) - {'PCDATA'})


def listed(names):
    lines, line = [], '   '
    for name in sorted(names):
        word = ' "%s"' % name
        if len(line) + len(word) > 76:
            lines.append(line)
            line = '   '
        line += word
    lines.append(line)
    return '\n'.join(lines)


out = ''';; names.dsl -- which elements the document type lets hold text, and which
;; hold nothing. WRITTEN BY names.py FROM dazy.dtd: change that, not this.

(define %%text-elements%%
  '(
%s))

(define %%empty-elements%%
  '(
%s))

;; What may stand in a line of text: what the document type takes in an
;; emphasis.
(define %%inline-elements%%
  '(
%s))
''' % (listed(holds_text), listed(holds_nothing), listed(in_a_line))

if len(sys.argv) > 2 and sys.argv[2] == '--print':
    sys.stdout.write(out)
else:
    open(os.path.join(here, 'names.dsl'), 'w', encoding='utf-8').write(out)
