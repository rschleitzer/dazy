#!/usr/bin/env python3
"""Does a rule of the stylesheets make a paragraph for an element that holds
paragraphs?

    python3 -I paragraphs.py <dazzle> <dsssl/dazy.dsl> <xml.dcl> <directory> [<document>...]

A paragraph made in the rule of an element is that element's paragraph:
the engine says so with the mark of the element (-t canvas --origins: the
fourth number of a mark is 1 where a paragraph was made for it).  An editor
then takes the element for a paragraph of the page, with everything in it
-- a note whose rule writes the word "Note" so is one block, in which the
caret steps over the note's own paragraphs.  So an element that holds
paragraphs makes none in its own rule: a line the stylesheet writes for it
is made in a mode, where it is a line of the page and nobody's paragraph.

The directory holds the documents every-element.py writes, one for each
element the document type declares, with the document type beside them;
each is set by the stylesheet, and so is every further document named.
Every element that takes no text (it is not in the list of names.dsl, made
from the document type) and has such a mark is looked at:

  a place   its paragraph has no line, or lines of no height: what ends a
            sequence of pages whose end is open (pages-end).  Nothing is
            set, and nothing is wrong.
  a line    its paragraph has a line, and the document shows no paragraph
            of an element in it: a line made of its own elements -- an
            author, a copyright, a synopsis.  That is its paragraph.
  FAIL      its paragraph has a line, and an element in it has a paragraph
            of its own: the line is to be made in a mode.  Unless the line
            is the element's own elements (the mark of one of them stands
            in it): a synopsis that also holds a block of information, an
            equation with a caption under its formula.
  FAIL      a line of a paragraph of an element in it stands BETWEEN two
            lines of its own paragraph: a block was set inside the line of
            what holds it -- the caption of an equation in the equation's
            line, and the number behind it.

What is found is said by the element's name, once, with a document that
shows it.  Only the standard library.
"""
import json
import os
import re
import subprocess
import sys
import xml.parsers.expat


def names_of(path):
    text = open(path).read()
    part = text.split('%text-elements%')[1].split('(define')[0]
    return set(re.findall(r'"([^"]+)"', part))


def elements(path):
    """The elements of a document in the order they begin: the name of each, and what it is in."""
    names, parents, open_now = [], [], []
    parser = xml.parsers.expat.ParserCreate()

    def start(name, attributes):
        names.append(name)
        parents.append(open_now[-1] if open_now else -1)
        open_now.append(len(names) - 1)

    parser.StartElementHandler = start
    parser.EndElementHandler = lambda name: open_now.pop()
    parser.SetParamEntityParsing(xml.parsers.expat.XML_PARAM_ENTITY_PARSING_NEVER)
    with open(path, 'rb') as text:
        parser.Parse(text.read(), True)
    return names, parents


def pages(dazzle, sheet, declaration, document, work):
    made = os.path.join(work, 'paragraphs.json')
    done = subprocess.run([dazzle, '-t', 'canvas', '--origins', '-o', made, '-d', sheet, declaration, os.path.basename(document)],
                          cwd=os.path.dirname(document), capture_output=True, text=True, env=dict(os.environ, SP_ENCODING='utf-8'))
    if done.returncode != 0 or done.stderr:
        return None, done.stderr.strip().split('\n')[0][-160:]
    with open(made) as read:
        description = json.load(read)
    os.remove(made)
    return description, ''


def main():
    if len(sys.argv) < 5:
        print(__doc__)
        return 2
    dazzle, sheet, declaration, directory = [os.path.abspath(p) for p in sys.argv[1:5]]
    more = [os.path.abspath(p) for p in sys.argv[5:]]
    text_elements = names_of(os.path.join(os.path.dirname(sheet), 'names.dsl'))
    documents = sorted(os.path.join(directory, name) for name in os.listdir(directory) if name.endswith('.xml')) + more
    failed, wrong, inside_line, marks, places, lines_alone, of_elements = [], {}, {}, 0, set(), set(), set()
    for document in documents:
        description, said = pages(dazzle, sheet, declaration, document, directory)
        if description is None:
            failed.append(f'{os.path.basename(document)}: not set: {said}')
            continue
        order, parents = elements(document)

        def within(element, holder):
            while element >= 0:
                element = parents[element]
                if element == holder:
                    return True
            return False

        # the elements a paragraph was made for, and of those that take no text the lines of that paragraph, page by page
        made = set()
        for page in description['pages']:
            for mark in page.get('marks', []):
                if 0 <= mark[0] < len(order):
                    marks += 1
                    if mark[3] == 1:
                        made.add(mark[0])
        for element in sorted(made):
            name = order[element]
            if name in text_elements:
                continue
            holds = [other for other in made if within(other, element)]
            inked, held_in_line, between = False, False, False
            for page in description['pages']:
                own = [i for i, line in enumerate(page.get('lines', [])) if line[6] == element and line[3] > 0]
                if not own:
                    continue
                inked = True
                # (the mark of one of its elements in a line of its own: the line is made of them)
                if any(0 <= mark[0] < len(order) and mark[5] == 1 and mark[4] in own and within(mark[0], element) for mark in page['marks']):
                    held_in_line = True
                if any(0 <= line[6] < len(order) and within(line[6], element) for line in page['lines'][own[0]:own[-1]]):
                    between = True
            if between:
                inside_line.setdefault(name, os.path.basename(document))
            if not inked:
                places.add(name)
            elif not holds:
                lines_alone.add(name)
            elif held_in_line:
                of_elements.add(name)
            else:
                wrong.setdefault(name, (os.path.basename(document), order[holds[0]]))
    for name in sorted(wrong):
        failed.append(f'{name}: a paragraph is made in its rule, and it holds paragraphs ({wrong[name][0]}: {wrong[name][1]} in it has one of its own) -- the line is to be made in a mode')
    for name in sorted(inside_line):
        failed.append(f'{name}: a paragraph of an element in it is set between the lines of its own paragraph ({inside_line[name]})')
    print(f'{len(documents)} documents set, {marks} marks looked at: of the elements that take no text and have a paragraph made for them, '
          f'{len(places)} have a place and no line (the end of a sequence of pages), {len(lines_alone)} a line and no paragraph in them, '
          f'{len(of_elements)} a line of their own elements beside a block ({" ".join(sorted(of_elements))}); '
          f'none of them is a line written into the rule of an element that holds paragraphs, and no paragraph stands inside the line of what holds it')
    for line in failed:
        print('FAIL  ' + line)
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
