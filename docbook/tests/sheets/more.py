#!/usr/bin/env python3
"""What the stylesheets do beyond the core, and what their parameters change.

    python3 -I more.py <dazzle> <dsssl/dazy.dsl> <xml.dcl> <more.xml> <directory to write in>

more.xml is a book with a title page, a part, numbered listings, callouts,
a reference page, a bibliography, a glossary, index terms and an index
without entries.  It is set as it is and with one parameter after the
other defined otherwise, and the page description is asked what stands
where.  Three small documents are written into the directory besides: an
article (what stands at its head), a chapter whose last line ends close to
the foot of its page (the end of a sequence of pages must not cost a
page), and one that ends in elements without content (they must have
their place all the same).  Only the standard library.
"""
import json
import os
import shutil
import subprocess
import sys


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

    def pages(*defined, of=document):
        out = os.path.join(work, 'more.json')
        args = [dazzle, '-t', 'canvas', '--origins', '-o', out]
        if defined:
            args += ['-V', ' '.join(d if d.startswith('(') else '(define %s)' % d for d in defined)]
        done = subprocess.run(args + ['-d', sheet, declaration, os.path.basename(of)],
                              cwd=os.path.dirname(of), capture_output=True, text=True, env=env)
        check(done.returncode == 0 and not done.stderr, f'{defined}: status {done.returncode}: {done.stderr.strip()[:300]}')
        if done.returncode != 0:
            return []
        description = json.load(open(out))
        fonts.clear()
        fonts.extend(description.get('fonts', []))
        return description['pages']

    # the fonts of the description read last, and the name of an operation's
    fonts = []

    def font(op):
        return str(fonts[op[3]]) if op is not None and op[3] < len(fonts) else ''

    def texts(page):
        return [op for op in page['ops'] if op[0] == 'text']

    # the lines of a page as they read, without spaces: (text, operations), from the top
    def lines(page):
        by_top = {}
        for op in texts(page):
            by_top.setdefault(op[2], []).append(op)
        return [(''.join(op[6] for op in sorted(ops, key=lambda op: op[1])).replace(' ', '').replace('\u00a0', ''), sorted(ops, key=lambda op: op[1]))
                for top, ops in sorted(by_top.items())]

    def squeezed(text):
        return text.replace(' ', '').replace('\u00a0', '')

    # the number of the first page that says this (a text may go over two lines), 0 for none
    def page_of(all_pages, text):
        for n, page in enumerate(all_pages):
            if squeezed(text) in ''.join(line for line, ops in lines(page)):
                return n + 1
        return 0

    def says(all_pages, text):
        return page_of(all_pages, text) > 0

    # the operations of the first line that says this (of the first that is
    # no line of the contents)
    def line_of(all_pages, text):
        for page in all_pages:
            for line, ops in lines(page):
                if squeezed(text) in line and '..' not in line:
                    return ops
        return None

    # the number of the page a heading of a division or a component is on
    def heading_page(all_pages, text):
        for n, page in enumerate(all_pages):
            if any(squeezed(text) == line and ops[0][4] > 15000 for line, ops in lines(page)):
                return n + 1
        return 0

    def beside(a, b):
        return a is not None and b is not None and abs(a[2] - b[2]) < 2000

    def word(all_pages, text):
        for page in all_pages:
            for op in texts(page):
                if op[6] == text:
                    return op
        return None

    plain = pages()
    if not plain:
        print('FAIL  ' + '\nFAIL  '.join(failed))
        return 1
    # (the small documents written into the directory are read with the document type beside them)
    shutil.copy(os.path.join(os.path.dirname(document), '..', '..', 'dazy.dtd'), os.path.join(work, 'dazy.dtd'))

    # ---- title pages
    check(page_of(plain, "The Pilot's Book") == 1 and page_of(plain, 'Dr. Ada Mole Quay') == 1,
          'the title page: the title and the author, the honorific with its point and the middle name in the middle')
    check(page_of(plain, 'Second edition') == 2 and page_of(plain, 'Copyright \u00a9 2026 The Harbour Office') == 2 and page_of(plain, 'Free to copy.') == 2,
          'the back of the title page: the edition, the copyright, the legal notice')
    back = ''.join(line for line, ops in lines(plain[1]))
    check("ThePilot'sBook" in back and 'Dr.AdaMoleQuay' in back, 'the back of the title page says the title and the author again')
    check(page_of(plain, 'Draft seven') == 2, 'what no list of the title page names (releaseinfo) is on its back')
    check(not says(plain, 'pilotage'), 'a keyword of the info is on a page')
    part = heading_page(plain, 'Part I. The Approach')
    check(part > 0 and says(plain[part - 1:part], 'What a pilot reads first.'),
          'a part has its title page, and its introduction is on it')
    chosen = pages('(define (book-titlepage-recto-elements) (quote ("title" "author")))')
    check(page_of(chosen, 'Dr. Ada Mole Quay') == 1 and page_of(chosen, 'What the stylesheets do beyond the core') == 2,
          'the list of the front of a title page, defined again: a subtitle not in it is on the back')
    ordered = pages('%titlepage-in-info-order% #f', '(define (book-titlepage-verso-elements) (quote ("legalnotice" "copyright" "edition")))')
    back = [line for line, ops in lines(ordered[1])] if len(ordered) > 1 else []
    order = [i for want in ('Freetocopy.', 'Copyright', 'Secondedition') for i, line in enumerate(back) if want in line]
    check(len(order) == 3 and order == sorted(order), f'%titlepage-in-info-order% #f: the back is not in the order of its list ({back})')
    listed = pages('%titlepage-shows-rest% #f')
    check(not says(listed, 'Draft seven') and page_of(listed, 'Second edition') == 2, '%titlepage-shows-rest% #f: only what the lists name is on the title page')
    behind = pages('%generate-partintro-on-titlepage% #f')
    part = heading_page(behind, 'Part I. The Approach')
    check(part > 0 and page_of(behind, 'What a pilot reads first.') == part + 1, '%generate-partintro-on-titlepage% #f: the introduction of a part is on the page behind its title')
    bare = pages('%generate-book-titlepage% #f', '%generate-part-titlepage% #f', '%honorific-punctuation% ""', '%author-othername-in-middle% #f')
    check(not says(bare[:1], "The Pilot's Book") and heading_page(bare, 'Part I. The Approach') == 0, 'without title pages the book and the part have one')
    named = pages('%honorific-punctuation% ""', '%author-othername-in-middle% #f')
    check(says(named, 'Dr Ada Quay Mole'), 'no point behind the honorific and the middle name behind the surname, as the parameters say')

    # ---- listings: numbers, marks, long lines, sizes
    first = line_of(plain, '8alpha')
    check(first is not None and line_of(plain, '10charlie') is not None and line_of(plain, '9bravo') is None,
          'a numbered listing: the first line and every fifth have their number (8 alpha, 10 charlie)')
    check(first is not None and len(first) > 1 and first[-1][2] == first[0][2] and first[-1][1] > first[0][1],
          'a number stands in the line it counts, before it')
    every = pages('%linenumber-mod% 1', '%number-programlisting-lines% #t')
    check(line_of(every, '9bravo') is not None and line_of(every, '1echo') is not None and line_of(every, '1hotel') is None,
          '%linenumber-mod% 1 and %number-programlisting-lines%: every line of every program listing has its number, a screen has none')
    marks = [op for page in plain for op in texts(page) if op[6] in ('(1)', '(2)') and op[1] > 400000]
    check(len(marks) == 2 and beside(marks[0], word(plain, 'foxtrot')) and beside(marks[1], word(plain, 'golf')),
          'the areas of a listing are marked at their lines: (1) beside the second, (2) beside the third')
    check(line_of(plain, '(1)Thesecondline.') is not None and line_of(plain, '(2)Thethird.') is not None,
          'a callout has the marks of the areas it explains before it')
    fancy = pages('%callout-fancy-bug% #t')
    check(beside(word(fancy, '\u2776'), word(fancy, 'foxtrot')) and line_of(fancy, '\u2777Thethird.') is not None, '%callout-fancy-bug%: the marks are numbers in circles')
    right = 210 / 25.4 * 72000 - 25 / 25.4 * 72000
    long = [op for page in plain for op in texts(page) if op[6] in ('sierra', 'tango', 'zulu')]
    check(len(long) == 3 and all(op[1] + sum(op[7]) <= right + 500 for op in long) and long[1][2] > long[0][2],
          'a line of a listing that is longer than the text is wide is broken, and nothing of it is beyond the margin')
    over = pages('%verbatim-wrap% #f')
    long = [op for page in over for op in texts(page) if op[6] in ('sierra', 'tango', 'zulu')]
    check(len(long) == 3 and long[0][2] == long[2][2] and long[2][1] > right, '%verbatim-wrap% #f: the long line runs over the margin')
    usual, narrow = word(plain, 'alpha'), word(plain, 'narrow')
    check(usual is not None and narrow is not None and abs(usual[4] - 9450) < 2 and narrow[4] < usual[4] * 0.7,
          'a listing is nine tenths of the text, and one that says a width of 120 characters is as small as they need')
    wide = pages('%verbatim-size-factor% #f', '%verbatim-default-width% 100')
    fitted = word(wide, 'alpha')
    check(fitted is not None and abs(fitted[4] - (160 / 25.4 * 72000) / 60) < 30, '%verbatim-size-factor% #f: a listing is as large as %verbatim-default-width% characters allow')
    moved = pages('%indent-programlisting-lines% "    "')
    there, here = word(moved, 'narrow'), word(plain, 'narrow')
    check(there is not None and here is not None and abs((there[1] - here[1]) - 4 * 0.6 * here[4]) < 50, '%indent-programlisting-lines%: the lines are moved in by the width of the string')

    # ---- lists, synopses, questions
    term, meaning = word(plain, 'mole'), line_of(plain, 'Awallinthesea.')
    check(term is not None and meaning is not None and meaning[0][2] > term[2], 'a term stands over what it means')
    table = pages('%always-format-variablelist-as-table% #t')
    term, meaning = word(table, 'mole'), word(table, 'wall')
    check(beside(term, meaning) and meaning[1] > term[1] + 50000,
          '%always-format-variablelist-as-table%: a term and what it means stand side by side')
    columns = pages('%simplelist-column-width% 30mm')
    port, starboard = word(columns, 'port'), word(columns, 'starboard')
    check(port is not None and starboard is not None and abs((starboard[1] - port[1]) - 30 / 25.4 * 72000) < 100, '%simplelist-column-width%: the columns of a simple list are that wide')
    check(says(plain, 'int tide(int hour, char *port);'), 'the synopsis of a function, its parameters with their types between the parentheses')
    old = pages("%funcsynopsis-style% 'kr")
    check(line_of(old, 'inttide(hour,port)') is not None and line_of(old, 'inthour;') is not None and line_of(old, 'char*port;') is not None,
          "%funcsynopsis-style% 'kr: the names between the parentheses and a declaration a line")
    check('Bold' in font(word(plain, 'tide')), 'the name of a function is bold')
    check(line_of(plain, '1.Whenishighwater?') is not None, 'a question of a set that numbers has its number')
    inherited = pages('%qanda-inherit-numeration% #t')
    check(line_of(inherited, '1.1.1.Whenishighwater?') is not None, "%qanda-inherit-numeration%: the number of a question behind its section's")

    # ---- references
    two = page_of(plain, 'Chapter 2. Reference Neaps')
    two = two or next((n + 1 for n, page in enumerate(plain) if any(line == 'Chapter2.Reference' and ops[0][4] > 15000 for line, ops in lines(page))), 0)
    number = str(two)
    check(two > 0 and says(plain, f'By label: Chapter 2, Reference, page {number}.'), f'xrefstyle select: the label, the title and the page ({number}) of what is referred to')
    check(says(plain, f'By template: see Reference (2), p. {number}.'), 'xrefstyle template: its places filled with the title, the number and the page')
    check(says(plain, 'The page: tidectl(8).'), 'a reference to a reference page says its name and its section of the manual')
    check(says(plain, 'The book: [QUAY26].'), 'a reference to an entry of a bibliography says its abbreviation')
    other = pages('%refentry-xref-manvolnum% #f', 'biblio-xref-title #t', '%refentry-generate-name% #f')
    check(says(other, 'The page: tidectl. The book: On Moles.'), 'the references say the name alone and the title, as the parameters say')
    check(line_of(plain, 'Name') is not None and all(line != 'Name' for page in other for line, ops in lines(page)), '%refentry-generate-name% #f: no heading over the names of a reference page')

    # ---- a reference page, a bibliography, a glossary, messages, mathematics
    check(says(plain, 'tidectl \u2014 ask the gauge') and says(plain, 'tidectl [-v] {port}'), 'a reference page: its names and what it is for, its synopsis')
    contents = next((n for n, page in enumerate(plain) if any(line.startswith('TableofContents') for line, ops in lines(page))), -1)
    check(contents >= 0 and any(line.startswith('tidectl.') for line, ops in lines(plain[contents])), 'a reference page has its line in the contents, under its name')
    check(says(plain, '[QUAY26], On Moles, Ada Quay, 2026.') and says(plain, '[REEF01], On Reefs, 2001.'), 'the entries of a bibliography, their parts in a row')
    numbered = pages('biblio-number #t', 'biblio-filter-used #t')
    check(says(numbered, '[1] [QUAY26], On Moles') and not says(numbered, 'On Reefs'), 'biblio-number and biblio-filter-used: the entry has its number, the one nothing refers to is not set')
    check(says(plain, 'The channel a ship keeps to.') and says(plain, 'See Fairway'), 'a glossary: a term with what it means, one that refers to another')
    check(says(plain, 'Level: fatal') and says(plain, 'Origin: the sounder') and says(plain, 'The ship is aground.'), 'a message: its text, its level and origin behind their words, its explanation')
    degree, limits = word(plain, '3'), [word(plain, 'i'), word(plain, 'n')]
    check(degree is not None and degree[4] < 10000 and all(op is not None and op[4] < 10000 for op in limits),
          'mathematics: the degree of a root and the limits of a sum are set, small')

    # ---- the index made of the index terms
    index = next((n for n, page in enumerate(plain) if any(line == 'Index' and ops[0][4] > 15000 for line, ops in lines(page))), -1)
    check(index >= 0, 'the index has its heading')
    if index >= 0:
        made = [line for line, ops in lines(plain[index])]
        one = str(page_of(plain, 'Tides come and go.'))
        want = ['Numbers', '42fathoms,' + one, 'M', 'Moon;seetides', 'T', f'tides,{one}', f'neap,{number};seealsomoon', f'spring,{one}\u2013{number}', f'Tides,{number}']
        at = [made.index(line) if line in made else -1 for line in want]
        check(all(i >= 0 for i in at) and at == sorted(at), f'the index made of the index terms is not {want}: {made}')
        links = [op for op in plain[index]['ops'] if op[0] == 'link']
        check(len(links) >= 6, f'the page numbers of the index lead to their places ({len(links)} links)')
    typed = pages('%show-indexterms% #t')
    check(says(typed, 'spring, ') and says(typed, '\u2039tides\u203a'), 'with index terms shown the index is made all the same')

    # ---- footnotes
    asked = [n for n, page in enumerate(plain) if says([page], 'Asked often.')]
    check(len(asked) == 1 and asked[0] + 1 == heading_page(plain, '1.1. Questions') or
          (len(asked) == 1 and any(squeezed('1.1. Questions') in line and '..' not in line for line, ops in lines(plain[asked[0]]))),
          f'a footnote called in a heading is set once, at the foot of the page of the heading, and not with the line of the contents ({asked})')
    check(sum(len(page.get('notes', [])) for page in plain) == 1 and not says(plain, 'https://example.org/bar'), 'as it is the book has one footnote, and the address of a link is on no page')
    addresses = pages('%footnote-ulinks% #t')
    there = page_of(addresses, 'Mind the bar, and read the notice')
    check(there > 0 and line_of(addresses[there - 1:there], '1.https://example.org/bar') is not None and line_of(addresses, '2.Askedoften.') is not None,
          '%footnote-ulinks%: the address of a link is a footnote of its page, and the footnotes are counted with it')
    check(sum(len(page.get('notes', [])) for page in addresses) == 2, '%footnote-ulinks%: the pages say two footnotes')
    address = word(addresses, 'https://example.org/bar')
    rules = [op for op in addresses[there - 1]['ops'] if op[0] == 'line' and address is not None and 0 < address[2] - op[2] < 30000] if there else []
    check(address is not None and address[5] == '#000000' and len(rules) == 1 and rules[0][6] == '#000000',
          'a footnote called in a link, and the rule over it, are in the colour of the link')

    # ---- the index: how its terms are filed
    #      (terms that differ in their capitals or in their text alone are
    #      lines of their own, side by side; one that begins with a sign is
    #      filed by its first letter or digit; "Symbols" is what has neither,
    #      whatever it says it is sorted as)
    filed = os.path.join(work, 'more-index.xml')
    term = lambda text, more='': f'<indexterm><primary{more}>{text}</primary></indexterm>'
    with open(filed, 'w') as out:
        out.write('<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE book SYSTEM "dazy.dtd">\n'
                  '<book xmlns="http://docbook.org/ns/docbook" version="5.2"><title>Filed</title>\n'
                  '<chapter><title>One</title><para>Text' + term('-a') + term('-A') + term('Enter') + term('enter()') + term('color:')
                  + term('%bf-size%') + term('--option') + term('Tidenhub', ' sortas="tide"') + term('tide table', ' sortas="tide"')
                  + term('42 fathoms') + term('+') + term('*', ' sortas="042"') + '<indexterm><primary>apple</primary><secondary>red</secondary></indexterm></para></chapter>\n'
                  '<chapter><title>Two</title><para>More' + term('color:') + term('-A') + term('Enter') + term('color') + term('Tidenhub', ' sortas="tide"')
                  + '<indexterm><primary>Apple</primary><secondary>green</secondary></indexterm>'
                  '<indexterm><primary>apple</primary><secondary>green</secondary></indexterm></para></chapter>\n<index/>\n</book>\n')

    def index_lines(all_pages):
        at = next((n for n, page in enumerate(all_pages) if any(line == 'Index' and ops[0][4] > 15000 for line, ops in lines(page))), -1)
        return [line for line, ops in lines(all_pages[at]) if line != 'Index' and ops[0][2] < 780000] if at >= 0 else []

    by_letters = pages(of=filed)
    p_one, p_two = str(page_of(by_letters, 'Text')), str(page_of(by_letters, 'More'))
    both = f'{p_one},{p_two}'
    want = ['Symbols', '+,' + p_one, '*,' + p_one, 'Numbers', '42fathoms,' + p_one, 'A', '-a,' + p_one, '-A,' + both, 'apple', 'green,' + p_two, 'red,' + p_one, 'Apple', 'green,' + p_two,
            'B', '%bf-size%,' + p_one, 'C', 'color,' + p_two, 'color:,' + both, 'E', 'enter(),' + p_one, 'Enter,' + both, 'O', '--option,' + p_one,
            'T', 'Tidenhub,' + both, 'tidetable,' + p_one]
    check(index_lines(by_letters) == want, f'the index is not filed by letters: {index_lines(by_letters)}')
    by_signs = pages('%index-file-by-letters% #f', of=filed)
    want = ['Symbols', '%bf-size%,' + p_one, '+,' + p_one, '--option,' + p_one, '-a,' + p_one, '-A,' + both, '*,' + p_one, 'Numbers', '42fathoms,' + p_one,
            'A', 'apple', 'green,' + p_two, 'red,' + p_one, 'Apple', 'green,' + p_two, 'C', 'color,' + p_two, 'color:,' + both,
            'E', 'Enter,' + both, 'enter(),' + p_one, 'T', 'Tidenhub,' + both, 'tidetable,' + p_one]
    check(index_lines(by_signs) == want, f'%index-file-by-letters% #f: the index is not filed with the signs first: {index_lines(by_signs)}')

    # ---- a table that goes on: the line of its frame over the head set again
    long_table = os.path.join(work, 'more-table.xml')
    with open(long_table, 'w') as out:
        out.write('<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE article SYSTEM "dazy.dtd">\n'
                  '<article xmlns="http://docbook.org/ns/docbook" version="5.2"><title>Tables</title>\n'
                  '<informaltable><tgroup cols="2"><thead><row><entry>Head one</entry><entry>Head two</entry></row></thead><tbody>\n'
                  + ''.join(f'<row><entry>row {i}</entry><entry>value {i}</entry></row>\n' for i in range(1, 60))
                  + '</tbody></tgroup></informaltable>\n</article>\n')
    table = pages(of=long_table)
    check(len(table) == 2, f'the long table is on {len(table)} pages, not 2')
    for n, page in enumerate(table[:2]):
        head = next((op for op in texts(page) if op[6] == 'Head'), None)
        over = [op for op in page['ops'] if op[0] == 'line' and op[2] == op[4] and head is not None and 0 < head[2] - op[2] < 20000]
        check(head is not None and len(over) > 0 and sum(op[3] - op[1] for op in over) >= 160 / 25.4 * 72000 - 500,
              f'page {n + 1} of a table that goes on: its head has no line over it, as wide as the table')

    # ---- pages
    restart = pages('%page-number-restart% #t')
    foot = [line for line, ops in lines(restart[two - 1])] if two and len(restart) >= two else []
    check('1' in foot, f'%page-number-restart%: the pages of a chapter begin at 1 again ({foot[-2:]})')
    sides = pages('%two-side% #t')
    feet = [max(texts(page), key=lambda op: op[2])[1] for page in sides[:4]]
    check(len(feet) == 4 and feet[0] > 400000 and feet[1] < 100000 and feet[2] > 400000, f'%two-side%: the number of a page stands at its outer edge ({feet})')
    lot = pages('%generate-book-lot-list% (quote ("figure"))')
    check(says(lot, 'List of Figures') and any(line.startswith('1.1.Theplan.') for page in lot for line, ops in lines(page)), '%generate-book-lot-list%: a list of the figures behind the contents')
    large = pages('%visual-acuity% "presbyopic"')
    check(word(large, 'Tides') is not None and word(large, 'Tides')[4] == 12000 and word(plain, 'Tides')[4] == 10500, '%visual-acuity%: the size of the text follows from it')
    ruled = pages('%figure-rules% #t')
    figure = page_of(plain, 'Figure 1.1. The plan')
    count = lambda all_pages: len([op for op in all_pages[figure - 1]['ops'] if op[0] == 'line']) if figure else 0
    check(count(ruled) == count(plain) + 2, '%figure-rules%: a line over and a line under a figure')
    picture = pages('%admon-graphics% #t', '(define ($admon-graphic$ #!optional nd) "plan.svg")')
    note = page_of(plain, 'Mind the bar')
    images = lambda all_pages: len([op for op in all_pages[note - 1]['ops'] if op[0] not in ('text', 'link', 'line')]) if note else 0
    check(images(picture) > images(plain) and says(picture, 'Note'), '%admon-graphics%: an admonition has its picture, and its word')
    styled = pages("%section-title-quadding% 'center", '%default-title-end-punct% ":"', 'firstterm-bold #t', '%epigraph-start-indent% 20mm')
    heading = line_of(styled, '1.1.Questions')
    check(heading is not None and heading[0][1] > 150000, "%section-title-quadding% 'center: the heading of a section in the middle")
    check(says(styled, 'Soundings: are taken hourly.'), '%default-title-end-punct%: what stands behind a title that runs into its paragraph')
    bold = font(word(styled, 'fairway'))
    pages()
    check('Bold' in bold and 'Italic' in font(word(plain, 'fairway')), 'firstterm-bold: a first term is bold, else italic')
    check(word(styled, 'Slack') is not None and abs(word(styled, 'Slack')[1] - 45 / 25.4 * 72000) < 100 and word(plain, 'Slack')[1] > 250000, '%epigraph-start-indent%: how far an epigraph stands in')

    # ---- an article: what stands at its head
    article = os.path.join(work, 'more-article.xml')
    with open(article, 'w') as out:
        out.write('<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE article SYSTEM "dazy.dtd">\n'
                  '<article xmlns="http://docbook.org/ns/docbook" version="5.2"><info><title>On Bars</title>'
                  '<author><personname>Ada Quay</personname></author><abstract><para>Bars move.</para></abstract>'
                  '<edition>First</edition></info>\n<section><title>Sand</title><para>It drifts.</para></section>\n</article>\n')
    head = pages(of=article)
    check(len(head) == 1 and says(head, 'On Bars') and says(head, 'Ada Quay') and says(head, 'Bars move.') and says(head, 'First') and says(head, '1. Sand'),
          'an article: its title, its author and its abstract at its head, the text under them')
    apart = pages('%generate-article-titlepage-on-separate-page% #t', '%generate-article-toc% #t', of=article)
    check(len(apart) == 2 and page_of(apart, 'Bars move.') == 1 and page_of(apart, 'Table of Contents') == 1 and page_of(apart, 'It drifts.') == 2,
          '%generate-article-titlepage-on-separate-page% and %generate-article-toc%: the head of an article on a page of its own, the contents on it')

    # ---- the end of a sequence of pages costs no page
    #      (a chapter whose last line ends close to the foot: with the foot
    #      margin moved point by point through the height of a line, the last
    #      page always holds a line of the document)
    end = os.path.join(work, 'more-end.xml')
    with open(end, 'w') as out:
        out.write('<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE chapter SYSTEM "dazy.dtd">\n'
                  '<chapter xmlns="http://docbook.org/ns/docbook" version="5.2"><title>End</title>\n'
                  + ''.join(f'<para>Line {i} of the chapter.</para>\n' for i in range(1, 34)) + '</chapter>\n')
    empty_pages = []
    for step in range(16):
        margin = 98 + step
        got = pages(f'%bottom-margin% {margin}pt', of=end)
        if got and not any(line[6] >= 0 for line in got[-1]['lines']):
            empty_pages.append(margin)
    check(not empty_pages, f'a page of a head and a number alone ends the chapter with a foot margin of {empty_pages} pt')

    # ---- and elements without content at the end have their place all the same
    open_end = os.path.join(work, 'more-open.xml')
    with open(open_end, 'w') as out:
        out.write('<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE chapter SYSTEM "dazy.dtd">\n'
                  '<chapter xmlns="http://docbook.org/ns/docbook" version="5.2"><title>Open</title>\n'
                  '<para>Text.</para>\n<para></para>\n<para><indexterm><primary>hidden</primary></indexterm></para>\n</chapter>\n')
    got = pages(of=open_end)
    marked = {mark[0] for page in got for mark in page['marks']}
    check({0, 1, 2, 3, 4} <= marked, f'the paragraphs without content at the end of a chapter have no place ({sorted(marked)})')

    if failed:
        print('FAIL  ' + '\nFAIL  '.join(failed))
        return 1
    print(f'{checks} things the stylesheets do beyond the core and their parameters change, and they do them')
    return 0


if __name__ == '__main__':
    sys.exit(main())
