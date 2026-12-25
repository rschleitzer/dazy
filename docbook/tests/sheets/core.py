#!/usr/bin/env python3
"""What the pages of core.xml must say.

    python3 -I core.py <dazzle> <dsssl/dazy.dsl> <xml.dcl> <core.xml> <directory to write in>

core.xml is a book with what the three kinds of text these stylesheets
were first made for use: a title page, a preface, chapters, an appendix,
sections, tables of both kinds, lists, a listing, an equation, a figure,
admonitions, a footnote, references.  It is set to the page description
(-t canvas --origins) and to a PDF, and both are asked: the numbers, the
labels, the lines of the contents and the pages they name, the text of a
reference, what is emphasised, the links, the outline.  Only the standard
library.
"""
import json
import os
import re
import subprocess
import sys
import zlib


def main():
    dazzle, sheet, declaration, document, work = [os.path.abspath(p) for p in sys.argv[1:6]]
    env = dict(os.environ, SP_ENCODING='utf-8')
    failed = []
    checks = 0

    def check(held, text):
        nonlocal checks
        checks += 1
        if not held:
            failed.append(text)

    def run(kind, out, *more):
        done = subprocess.run([dazzle, '-t', kind, *more, '-o', out, '-d', sheet, declaration, os.path.basename(document)],
                              cwd=os.path.dirname(document), capture_output=True, text=True, env=env)
        check(done.returncode == 0 and not done.stderr, f'{kind}: status {done.returncode}: {done.stderr.strip()[:300]}')
        return done.returncode == 0

    pages_path, pdf_path = os.path.join(work, 'core.json'), os.path.join(work, 'core.pdf')
    if not run('canvas', pages_path, '--origins') or not run('pdf', pdf_path):
        print('FAIL  ' + '\nFAIL  '.join(failed))
        return 1
    description = json.load(open(pages_path))
    fonts = [font.get('standard') or os.path.basename(font.get('file', '')) for font in description['fonts']]
    pages = []                      # of each page its lines: [(text, [operations])]
    for page in description['pages']:
        by_top = {}
        for op in page['ops']:
            if op[0] == 'text':
                by_top.setdefault(op[2], []).append(op)
        pages.append([(' '.join(op[6] for op in sorted(ops, key=lambda op: op[1])), ops) for top, ops in sorted(by_top.items())])

    def lines(n=None):
        return [text for page in (pages if n is None else [pages[n - 1]]) for text, ops in page]

    def has(text, n=None):
        return any(text in line for line in lines(n))

    def page_of(text):
        for n, page in enumerate(pages):
            if any(line.startswith(text) for line, ops in page if '. .' not in line):
                return n + 1
        return 0

    def font_of(word, n=None):
        for page in (pages if n is None else [pages[n - 1]]):
            for line, ops in page:
                for op in ops:
                    if op[6] == word:
                        return fonts[op[3]], op[5]
        return '', ''

    check(len(pages) == 8, f'{len(pages)} pages, not 8')
    # the title page and its back
    check(has('The Harbour Book', 1) and has('A document for the stylesheets', 1) and has('Ada Quay', 1), 'the title page: title, subtitle, author')
    check(has('Copyright \u00a9 2026 The Harbour Office', 2) and has('Free to copy.', 2), 'its back: the copyright, the legal notice')
    check(has('What the harbour is and how it is kept.', 2), 'and the abstract')
    # the pages before the first chapter are numbered in small Roman numerals
    check([page[-1][0] for page in pages[:4]] == ['i', 'ii', 'iii', 'iv'], f'the pages before the first chapter: {[page[-1][0] for page in pages[:4]]}')
    # ... and the text begins at 1 and goes on from chapter to chapter
    check([page[-1][0] for page in pages[4:]] == ['1', '2', '3', '4'], f'the pages of the text: {[page[-1][0] for page in pages[4:]]}')
    # the contents: a line for each, and the page it names is the page it is on
    check(has('Table of Contents', 3), 'the contents have their heading')
    for entry in ['Before the First Tide', 'Chapter 1. The Water', '1.1. Tides', '1.1.1. Deep Water', '1.2. The Moles',
                  'Chapter 2. The Land', 'Appendix A. Tables of the Year', 'A.1. January']:
        line = next((text for text in lines(3) if text.startswith(entry + ' ')), None)
        check(line is not None, f'the contents have no line for "{entry}"')
        if line is None:
            continue
        named = line.split()[-1]
        there = page_of(entry)
        check(there > 0 and pages[there - 1][-1][0] == named, f'the contents name page {named} for "{entry}", which is on the page numbered {pages[there - 1][-1][0] if there else "?"}')
    links = [op for op in description['pages'][2]['ops'] if op[0] == 'link']
    check(len(links) == 8 and all(op[5].startswith('#') for op in links), f'the lines of the contents are links: {len(links)}')
    # labels and numbers
    for text in ['Table 1.1. High and low water', 'Example 1.1. An entry of the log', 'Equation 1.1. The level', '(1.1)',
                 'Figure 1.1. The plan of the harbour', 'Figure 2.1. Nothing to show', '1. Come in on the flood.', '2. Keep the light to port.',
                 '\u2022 The north mole.', '\u2013 its light.', '1. Make fast forward.', '2. Make fast aft.', "1. The note's text."]:
        check(has(text), f'no line says "{text}"')
    # A footnote stands at the foot of the page it is called on: its text is
    # the last line of the text of that page, under a rule, and the page
    # says which of its lines are a footnote's and where it is called.
    called = next((n for n, page in enumerate(pages) if any('and a note' in line for line, ops in page)), -1)
    check(called >= 0, 'no line calls the footnote')
    if called >= 0:
        page = description['pages'][called]
        note = next((ops for line, ops in pages[called] if line == "1. The note's text."), None)
        body = [ops[0][2] for line, ops in pages[called] if ops is not note and ops[0][2] < 780000]
        check(note is not None and all(note[0][2] > top for top in body) and note[0][2] > 600000,
              'the text of a footnote is not at the foot of the page that calls it')
        check(len(page.get('notes', [])) == 1 and len(page.get('calls', [])) == 1 and page['notes'][0][0] == page['calls'][0][0],
              f"the page does not say its footnote and where it is called: {page.get('notes')} {page.get('calls')}")
        rules = [op for op in page['ops'] if op[0] == 'line' and note is not None and 0 < note[0][2] - op[2] < 30000 and op[2] == op[4]]
        check(len(rules) == 1 and abs((rules[0][3] - rules[0][1]) - 0.3 * 160 / 25.4 * 72000) < 100, f'a rule of three tenths of the width stands over the footnotes of a page ({len(rules)})')
        check(sum(len(page.get('notes', [])) for page in description['pages']) == 1, 'a footnote is called on more than one page')
    # ... or behind its chapter, among the notes (bop-footnotes #f)
    behind_path = os.path.join(work, 'core-behind.json')
    if run('canvas', behind_path, '--origins', '-V', '(define bop-footnotes #f)'):
        behind = json.load(open(behind_path))['pages']
        last = [n for n, page in enumerate(behind) if any(op[0] == 'text' and op[6] == "note's" for op in page['ops'])]
        check(len(last) == 1 and not any(page.get('notes') for page in behind), 'bop-footnotes #f: the footnote is not set once, among the notes behind its chapter')
        if len(last) == 1:
            tops = sorted({op[2] for op in behind[last[0]]['ops'] if op[0] == 'text' and op[2] < 780000})
            note_top = next(op[2] for op in behind[last[0]]['ops'] if op[0] == 'text' and op[6] == "note's")
            check(note_top == tops[-1], 'bop-footnotes #f: the notes are not the last of their chapter')
    # references say what they refer to
    for text in ['a reference to Section 1.2 and to Figure 1.1', 'See Table 1.1 , Example 1.1 , Equation 1.1 and Section 1.1.1',
                 'refers to Chapter 1 and Appendix A']:
        check(has(text), f'no line says "{text}"')
    check(font_of('Section')[1] != '#000000', 'a reference is not in the colour of a link')
    # what is emphasised
    check('Italic' in font_of('stress')[0] or 'Oblique' in font_of('stress')[0], f'emphasis is set in {font_of("stress")[0]}')
    check('Bold' in font_of('weight')[0], f'strong emphasis is set in {font_of("weight")[0]}')
    # (a name may be set in pieces: a line may end before its point)
    file_face = font_of('file.txt')[0] or font_of('.txt')[0]
    check('Courier' in file_face, f'the name of a file is set in {file_face}')
    check('Bold' in font_of('Tides', 5)[0], f'the heading of a section is set in {font_of("Tides", 5)[0]}')
    # the head of a page: not on the first page of a chapter, the chapter on the next
    check(lines(5)[0].startswith('Chapter 1. The Water') and lines(6)[0] == 'Chapter 1. The Water', f'the head of the second page of a chapter: {lines(6)[0]}')
    # admonitions, a picture, the text that stands for one
    check('Note' in lines(6) and has('Rocks', 6) and has('A plan is to come.', 7), 'a note has its word, a warning its title, a picture that is not there its text')
    check(any(op[0] in ('image', 'path', 'circle') for op in description['pages'][5]['ops']), 'the picture is on its page')
    # every element of the document has a mark: nothing was passed over
    count = len(re.findall(r'<[A-Za-z][^<>!?]*?>', re.sub(r'<!--.*?-->', '', open(document).read(), flags=re.S)))
    marked = {mark[0] for page in description['pages'] for mark in page['marks']}
    check(len(marked) >= count - 12, f'{len(marked)} of {count} elements have a mark')
    # Nothing is drawn that the document did not ask for. What the
    # stylesheets put behind the last element of every sequence of pages
    # (pages-end) must leave no ink: a page of text alone -- the title
    # page, the preface, which is the last page of its sequence -- has
    # text and links and no other operation, and no page has a drawing
    # of no size.
    for n in (1, 2, 4, 8):
        kinds = sorted({op[0] for op in description['pages'][n - 1]['ops']} - {'text', 'link'})
        check(not kinds, f'page {n} holds text alone, and its description draws: {" ".join(kinds)}')
    specks = [(n + 1, op[:6]) for n, page in enumerate(description['pages']) for op in page['ops']
              if op[0] == 'line' and (op[1], op[2]) == (op[3], op[4])]
    check(not specks, f'a line from a point to the same point is drawn: {specks[:3]}')
    # the PDF: its pages, its outline, its links
    pdf = open(pdf_path, 'rb').read()
    strokes = 0
    for stream in re.finditer(rb'stream\r?\n(.*?)endstream', pdf, re.S):
        content = stream.group(1)
        try:
            content = zlib.decompress(content)
        except zlib.error:
            pass
        for at in re.finditer(rb'([-\d.]+) ([-\d.]+) m\s+([-\d.]+) ([-\d.]+) l\s+S', content):
            if (at.group(1), at.group(2)) == (at.group(3), at.group(4)):
                strokes += 1
    check(strokes == 0, f'the PDF strokes {strokes} lines from a point to the same point')
    check(len(re.findall(rb'/Type\s*/Page[^s]', pdf)) == 8, 'the PDF has 8 pages')
    check(b'/Outlines' in pdf, 'the PDF has an outline')
    check(pdf.count(b'/Link') >= 12, f'the PDF has {pdf.count(b"/Link")} links')
    check(b'/URI' in pdf, 'a link out of the document is one in the PDF')
    if failed:
        for text in failed:
            print('FAIL  ' + text)
        return 1
    print(f'{checks} things the pages of core.xml must say, and they say them')
    return 0


if __name__ == '__main__':
    sys.exit(main())
