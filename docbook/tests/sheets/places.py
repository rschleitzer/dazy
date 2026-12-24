#!/usr/bin/env python3
"""Has every element that takes text a place on the pages -- empty, and
with a text in it?

    python3 -I places.py <dazzle> <dsssl/dazy.dsl> <xml.dcl> <directory> [--define <definitions>] [--only <names>]

The directory holds the documents every-element.py writes, one for each
element, with the document type beside them.  For every element that takes
text (the list in names.dsl, made from the document type) its document is
set twice by the stylesheet, as it is and with a text in each element of
that name, and the page description (-t canvas --origins) is asked:

  empty   an element of that name has a mark -- where the caret stands in
          an element without content;
  filled  the characters written into it are on a page as its own.

What the stylesheets do not show ON PURPOSE is listed below with the reason;
anything else without a place is a failure.

--define: definitions for the stylesheet ("(define %show-indexterms% #t)"),
as the engine's -V takes them.  --only: these elements alone, separated by
commas, and none of them excused -- what a switch gives a place.
Only the standard library.
"""
import json
import os
import re
import subprocess
import sys
import xml.parsers.expat

# Not on the pages, and why.
HIDDEN = {
    'titleabbrev': 'the short form of a title is shown where the title is shown again, in a running head',
    'alt': 'a text for where the thing itself cannot be shown',
    'primary': 'part of an index term, which is on a page only with %show-indexterms%',
    'secondary': 'as primary', 'tertiary': 'as primary', 'see': 'as primary', 'seealso': 'as primary',
    'refmiscinfo': 'what a reference page is filed under',
    'subjectterm': 'a subject the document is filed under', 'keyword': 'a keyword the document is filed under',
    'biblioid': 'an identifier of the document',
    'meta': 'said of the document, not in it',
    'mml:mi': 'MathML is set sign by sign, each with the class it is spaced by; an equation goes as a whole',
    'mml:mn': 'MathML, as mml:mi', 'mml:mo': 'MathML, as mml:mi', 'mml:mtext': 'MathML, as mml:mi',
}


def names_of(path):
    text = open(path).read()
    part = text.split('%text-elements%')[1].split('(define')[0]
    return re.findall(r'"([^"]+)"', part)


def elements(text):
    names = []
    parser = xml.parsers.expat.ParserCreate()
    parser.StartElementHandler = lambda name, attributes: names.append(name)
    parser.SetParamEntityParsing(xml.parsers.expat.XML_PARAM_ENTITY_PARSING_NEVER)
    parser.Parse(text, True)
    return names


DEFINED = []


def pages(dazzle, sheet, declaration, directory, name, text):
    path = os.path.join(directory, name)
    with open(path, 'w') as out:
        out.write(text)
    done = subprocess.run([dazzle, '-t', 'canvas', '--origins', '-o', name + '.json', *DEFINED, '-d', sheet, declaration, name],
                          cwd=directory, capture_output=True, text=True, env=dict(os.environ, SP_ENCODING='utf-8'))
    if done.returncode != 0 or done.stderr:
        return None, done.stderr.strip().split('\n')[0][-160:]
    with open(path + '.json') as made:
        description = json.load(made)
    os.remove(path + '.json')
    os.remove(path)
    return description, ''


def main():
    dazzle, sheet, declaration, directory = [os.path.abspath(p) for p in sys.argv[1:5]]
    more = sys.argv[5:]
    only = None
    while more:
        if more[0] == '--define' and len(more) > 1:
            DEFINED.extend(['-V', more[1]])
        elif more[0] == '--only' and len(more) > 1:
            only = more[1].split(',')
        else:
            print(__doc__)
            return 2
        more = more[2:]
    listed = os.path.join(os.path.dirname(sheet), 'names.dsl')
    failed, hidden, held = [], [], 0
    for name in names_of(listed):
        if only is not None and name not in only:
            continue
        path = os.path.join(directory, name.replace(':', '_') + '.xml')
        if not os.path.exists(path):
            path = os.path.join(directory, name + '.xml')
        if not os.path.exists(path):
            failed.append(f'{name}: no document for it')
            continue
        text = open(path).read()
        # as it is: a mark for an element of that name
        description, said = pages(dazzle, sheet, declaration, directory, 'place-empty.xml', text)
        if description is None:
            failed.append(f'{name}: not set: {said}')
            continue
        order = elements(text)
        indexes = {i for i, n in enumerate(order) if n == name}
        marked = {mark[0] for page in description['pages'] for mark in page.get('marks', [])}
        empty = indexes <= marked
        # with a text in each
        pattern = re.compile(r'<' + re.escape(name) + r'((?:\s[^<>]*?)?)(/?)>')
        filled_text = pattern.sub(lambda m: f'<{name}{m.group(1)}>Xyz' + (f'</{name}>' if m.group(2) else ''), text)
        description, said = pages(dazzle, sheet, declaration, directory, 'place-filled.xml', filled_text)
        if description is None:
            failed.append(f'{name}: with a text in it not set: {said}')
            continue
        shown = {}
        for page in description['pages']:
            for line in page.get('lines', []):
                for run in line[5]:
                    if run[5] in indexes:
                        shown.setdefault(run[5], set()).update(range(run[6], run[6] + run[4]))
        filled = all({0, 1, 2} <= shown.get(i, set()) for i in indexes)
        if empty and filled:
            held += 1
        elif name in HIDDEN and only is None:
            hidden.append(name)
        else:
            failed.append(f'{name}: ' + ', '.join(w for w, ok in (('no mark where it is empty', empty), ('its text on no page', filled)) if not ok))
    print(f'{held} elements that take text have a place, empty and with a text in them')
    if hidden:
        print(f'{len(hidden)} are not on the pages on purpose: ' + ' '.join(hidden))
    for line in failed:
        print('FAIL  ' + line)
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
