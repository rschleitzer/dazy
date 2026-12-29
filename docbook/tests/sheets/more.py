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

    def pages(*defined, of=document, patterns=None):
        out = os.path.join(work, 'more.json')
        args = [dazzle, '-t', 'canvas', '--origins', '-o', out]
        if defined:
            args += ['-V', ' '.join(d if d.startswith('(') else '(define %s)' % d for d in defined)]
        done = subprocess.run(args + ['-d', sheet, declaration, os.path.basename(of)],
                              cwd=os.path.dirname(of), capture_output=True, text=True,
                              env=env if patterns is None else dict(env, DAZZLE_HYPHENATION=patterns))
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

    # the number a page says at its foot (n counted from 1)
    def printed(all_pages, n):
        feet = [op for op in texts(all_pages[n - 1]) if op[2] > 780000] if 0 < n <= len(all_pages) else []
        return ''.join(op[6] for op in sorted(feet, key=lambda op: op[1])).strip()

    # the lines of a page that is set in columns, column by column: those
    # that begin left of the middle, then the others (without head and foot)
    def column_lines(page, columns=2):
        middle = 210 / 25.4 * 72000 / 2
        out = []
        for column in range(columns):
            by_top = {}
            for op in texts(page):
                if 60000 < op[2] < 780000 and (op[1] >= middle) == (column == 1):
                    by_top.setdefault(op[2], []).append(op)
            out += [squeezed(''.join(op[6] for op in sorted(ops, key=lambda op: op[1]))) for top, ops in sorted(by_top.items())]
        return out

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
    # where it is broken: a sign at the end of the line, what is left of it
    # two characters in; the line that ends where the document ends it has neither
    def broken(all_pages):
        words = [op for page in all_pages for op in texts(page) if op[6] in ('sierra', 'tango', 'zulu')]
        on = lambda y: sorted((op for page in all_pages for op in texts(page) if op[2] == y), key=lambda op: op[1])
        first, last = on(words[0][2]), on(words[-1][2])
        return first, last, words[0][4]

    first, last, size = broken(plain)
    check(first[-1][6] == '\u00ac' and first[-1][1] <= right and last[-1][6] != '\u00ac'
          and abs(last[0][1] - first[0][1] - 2 * 0.6 * size) < 200,
          f'a broken line of a listing has no sign at its end ({first[-1][6]!r}), or what is left of it does not stand in by two characters ({(last[0][1] - first[0][1]) / 1000:.1f} pt)')
    signs = lambda all_pages: len([op for page in all_pages for op in texts(page) if op[6] == '\u00ac'])
    first, last, size = broken(pages('%verbatim-wrap-char% #f', '%verbatim-wrap-indent% #f'))
    check(signs(pages('%verbatim-wrap-char% #f')) == 0 and last[0][1] == first[0][1],
          '%verbatim-wrap-char% #f, %verbatim-wrap-indent% #f: a broken line has a sign, or goes on further in')
    arrow = pages('%verbatim-wrap-char% #\\U-21A9')
    check(signs(arrow) == 0 and len([op for page in arrow for op in texts(page) if op[6] == '\u21a9']) == signs(plain) > 0,
          '%verbatim-wrap-char%: another sign is not set in place of the not sign')
    over = pages('%verbatim-wrap% #f')
    check(signs(over) == 0, '%verbatim-wrap% #f: a line that is not broken has the sign of a broken one')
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
    number = printed(plain, two)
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
        made = [line for line in column_lines(plain[index]) if line != 'Index']
        one = printed(plain, page_of(plain, 'Tides come and go.'))
        want = ['Numbers', '42fathoms,' + one, 'M', 'Moon;seetides', 'T', f'tides,{one}', f'neap,{number};seealsomoon', f'spring,{one}\u2013{number}', f'Tides,{number}']
        check(made == want, f'the index made of the index terms is not {want}: {made}')
        # in two columns under its heading, of one height, the second
        # beginning as high as the first (no room over the first heading)
        tops = lambda all_pages, column: sorted(op[2] for op in texts(all_pages[index]) if 60000 < op[2] < 780000 and op[4] < 15000 and (op[1] >= 297000) == column) if index < len(all_pages) else []
        left, right = tops(plain, False), tops(plain, True)
        check(len(left) > 0 and len(right) > 0 and abs(left[0] - right[0]) < 2000 and abs(len(set(left)) - len(set(right))) <= 3,
              f'the index is not in two columns of one height that begin at one height: {len(set(left))} and {len(set(right))} lines, from {left[:1]} and {right[:1]}')
        filled = pages('%index-balance-columns% #f')
        check(len(tops(filled, False)) > 0 and not tops(filled, True), '%index-balance-columns% #f: the few lines of the index do not all stand in its first column')
        single = pages('%index-columns% 1')
        check(index < len(single) and not any(op[1] >= 297000 for op in texts(single[index]) if 60000 < op[2] < 780000 and op[4] < 15000 and op[6] not in ('.',)),
              '%index-columns% 1: the index is not in one column')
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
    # (the address is a name, set in pieces: the first of them)
    address = next((op for op in (line_of(addresses[there - 1:there], '1.https://example.org/bar') or []) if op[6].startswith('https')), None)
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
        return [line for line in column_lines(all_pages[at]) if line != 'Index'] if at >= 0 else []

    by_letters = pages(of=filed)
    p_one, p_two = printed(by_letters, page_of(by_letters, 'Text')), printed(by_letters, page_of(by_letters, 'More'))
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
    feet = lambda all_pages: [printed(all_pages, n + 1) for n in range(len(all_pages))]
    counted = feet(plain)
    text_from = counted.index('1') if '1' in counted else -1
    check(text_from > 0 and all(set(foot) <= set('ivx') for foot in counted[:text_from])
          and counted[text_from:] == [str(n) for n in range(1, len(counted) - text_from + 1)],
          f'the pages before the text are not numbered i, ii and those of the text 1, 2, 3 through all chapters: {counted}')
    through = feet(pages('%page-numbers-begin-with-text% #f'))
    check(through[text_from:] == [str(n) for n in range(text_from + 1, len(through) + 1)],
          f'%page-numbers-begin-with-text% #f: a page of the text does not say its place in the book: {through}')
    beside_title = pages('%titlepage-n-columns% 2')
    # (the title is centred in its column: it ends left of the middle of the page, which it stands across in one column)
    ends = lambda all_pages: max((op[1] for op in texts(all_pages[0]) if op[2] < 780000 and op[4] > 15000), default=0)
    check(len(beside_title) > 0 and 0 < ends(beside_title) < 297000 < ends(plain),
          f'%titlepage-n-columns% 2: the title does not stand in the first of two columns (its last word begins at {ends(beside_title) / 1000:.0f} pt, in one column at {ends(plain) / 1000:.0f} pt)')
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

    # ---- what the engine holds together
    #      (a chapter with a listing of five lines, one of eight, a paragraph
    #      that leads to a list and a heading, the foot margin moved through
    #      more than a page's worth of lines)
    head = '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE %s SYSTEM "dazy.dtd">\n<%s xmlns="http://docbook.org/ns/docbook" version="5.2"%s><title>%s</title>\n'
    lined = lambda count, said: ''.join(f'<para>{said} {i} of the chapter.</para>\n' for i in range(1, count + 1))
    kept = os.path.join(work, 'more-kept.xml')
    with open(kept, 'w') as out:
        out.write(head % ('chapter', 'chapter', '', 'Kept') + lined(16, 'Line')
                  + '<programlisting>' + '\n'.join(f'five{i}' for i in range(1, 6)) + '</programlisting>\n'
                  + lined(3, 'Then') + '<para>Announced here:</para>\n'
                  + '<programlisting>' + '\n'.join(f'listed{i}' for i in range(1, 9)) + '</programlisting>\n'
                  + lined(3, 'Between') + '<para>Plainly led</para>\n<itemizedlist><listitem><para>Itemone</para></listitem><listitem><para>Itemtwo</para></listitem></itemizedlist>\n'
                  + '<section><title>Held heading</title><para>Under it.</para></section>\n</chapter>\n')

    def where(all_pages, said):
        return sorted({n for n, page in enumerate(all_pages) for op in texts(page) if op[6] in said})

    def parts(all_pages, said):
        return [len([op for op in texts(page) if op[6] in said]) for page in all_pages if any(op[6] in said for op in texts(page))]

    five, eight = [f'five{i}' for i in range(1, 6)], [f'listed{i}' for i in range(1, 9)]
    divided, few, parted, alone, led, as_one, single, loose_lead, short_led, short_loose = [], [], 0, [], [], [], 0, 0, [], 0
    for step in range(32):
        margin = 60 + step * 11
        got = pages(f'%bottom-margin% {margin}pt', of=kept)
        if len(parts(got, five)) != 1:
            divided.append(margin)
        if min(parts(got, eight)) < 3:
            few.append(margin)
        parted += len(parts(got, eight)) > 1
        if where(got, ['Held']) != where(got, ['Under']):
            alone.append(margin)
        if where(got, ['Announced']) != where(got, ['listed1']):
            led.append(margin)
        short_loose += where(got, ['Plainly']) != where(got, ['Itemone'])
        got = pages(f'%bottom-margin% {margin}pt', '%verbatim-keep-lines% 10', of=kept)
        if len(parts(got, eight)) != 1:
            as_one.append(margin)
        got = pages(f'%bottom-margin% {margin}pt', '%verbatim-min-lines% #f', '%lead-in-colon% #f', of=kept)
        single += min(parts(got, eight)) < 3 or min(parts(got, five)) < 3
        loose_lead += where(got, ['Announced']) != where(got, ['listed1'])
        got = pages(f'%bottom-margin% {margin}pt', '%lead-in-max-length% 40', of=kept)
        if where(got, ['Plainly']) != where(got, ['Itemone']):
            short_led.append(margin)
    check(not divided, f'a listing of five lines is divided between two pages with a foot margin of {divided} pt')
    check(not few and parted > 0, f'a listing of eight lines is divided {parted} times, with fewer than three lines on one of its pages at a foot margin of {few} pt')
    check(not as_one, f'%verbatim-keep-lines% 10: a listing of eight lines is divided with a foot margin of {as_one} pt')
    check(single > 0, '%verbatim-min-lines% #f: no listing has one or two lines alone at any foot margin tried -- nothing was held by the checks above')
    check(not alone, f'a heading is the last of its page, its paragraph on the next, with a foot margin of {alone} pt')
    check(not led, f'a paragraph that ends with a colon is the last of its page, its listing on the next, with a foot margin of {led} pt')
    check(loose_lead > 0, '%lead-in-colon% #f: the paragraph is with its listing at every foot margin tried -- nothing was held by the check above')
    check(short_loose > 0 and not short_led, f'%lead-in-max-length% 40: a short paragraph before a list is the last of its page with a foot margin of {short_led} pt (without it {short_loose} times)')

    # ---- a listing with numbers that is longer than a page: divided, its numbers beside its lines
    numbered_long = os.path.join(work, 'more-numbered.xml')
    with open(numbered_long, 'w') as out:
        out.write(head % ('chapter', 'chapter', '', 'Numbered') + '<programlisting linenumbering="numbered">'
                  + '\n'.join(f'code{i}' for i in range(1, 91)) + '</programlisting>\n</chapter>\n')
    long_pages = pages('%number-programlisting-lines% #t', of=numbered_long)
    last = next((op for page in long_pages for op in texts(page) if op[6] == 'code90'), None)
    its_number = [op for page in long_pages for op in texts(page) if op[6].strip() == '90' and last is not None and op[2] == last[2] and op[1] < last[1]]
    check(len(where(long_pages, ['code1'])) == 1 and where(long_pages, ['code90']) == [where(long_pages, ['code1'])[0] + 1]
          and last is not None and last[2] < 780000 and len(its_number) == 1,
          'a numbered listing of ninety lines is not divided between two pages with its numbers beside its lines')
    short_only = pages('%number-programlisting-lines% #t', '%linenumber-max-lines% 45', of=numbered_long)
    check(not any(op[6].strip() == '5' and op[1] < 90000 and op[2] < 780000 for page in short_only for op in texts(page)),
          '%linenumber-max-lines% 45: a listing of ninety lines is numbered')

    # ---- frames and shades
    boxed = os.path.join(work, 'more-boxed.xml')
    with open(boxed, 'w') as out:
        out.write(head % ('article', 'article', '', 'Boxed') + '<para>Before.</para>\n<programlisting>shaded one\nshaded two</programlisting>\n'
                  '<sidebar><title>Aside</title><para>Beside the text.</para></sidebar>\n<note><para>Framed note.</para></note>\n</article>\n')
    bare, dressed = pages(of=boxed), pages('%shade-verbatim% #t', '%sidebar-frame% #t', '%admon-frame% #t', of=boxed)
    upright = lambda all_pages: [op for page in all_pages for op in page['ops'] if op[0] == 'line' and op[1] == op[3]]
    level = lambda all_pages: [op for page in all_pages for op in page['ops'] if op[0] == 'line' and op[2] == op[4]]
    shades = lambda all_pages: [op for page in all_pages for op in page['ops'] if op[0] == 'rect']
    listed = word(dressed, 'shaded')
    check(not shades(bare) and len(shades(dressed)) > 0 and listed is not None
          and any(op[1] <= listed[1] and op[2] <= listed[2] - listed[4] * 0.7 and op[2] + op[4] >= listed[2] and op[5] == '#f0f0f0' for op in shades(dressed)),
          f'%shade-verbatim%: no shade behind the listing ({shades(dressed)[:2]})')
    counted = pages('%shade-verbatim% #t', '%number-programlisting-lines% #t', of=boxed)
    listed = word(counted, 'shaded')
    number = next((op for page in counted for op in texts(page) if op[6].strip() == '1' and listed is not None and op[2] == listed[2]), None)
    check(listed is not None and number is not None and number[1] < listed[1]
          and any(op[1] <= number[1] and op[2] <= listed[2] - listed[4] * 0.7 and op[2] + op[4] >= listed[2] for op in shades(counted)),
          f'%shade-verbatim%: no shade behind a listing with numbers ({shades(counted)[:2]})')
    check(not upright(bare) and len(level(bare)) == 2, f'as it is a sidebar stands between two lines and nothing has a frame ({len(upright(bare))}, {len(level(bare))})')
    aside, note = word(dressed, 'Beside'), word(dressed, 'Framed')

    def in_frame(all_pages, op):
        left = [line for line in upright(all_pages) if line[1] < op[1] and min(line[2], line[4]) < op[2] < max(line[2], line[4])]
        right = [line for line in upright(all_pages) if line[1] > op[1] and min(line[2], line[4]) < op[2] < max(line[2], line[4])]
        over = [line for line in level(all_pages) if line[2] < op[2] and min(line[1], line[3]) <= op[1] <= max(line[1], line[3])]
        under = [line for line in level(all_pages) if line[2] > op[2] and min(line[1], line[3]) <= op[1] <= max(line[1], line[3])]
        return bool(left and right and over and under)

    check(aside is not None and in_frame(dressed, aside), '%sidebar-frame%: the sidebar has no frame around it')
    check(note is not None and in_frame(dressed, note), '%admon-frame%: the note has no frame around it')

    # ---- the text of a page in columns
    flowing = os.path.join(work, 'more-columns.xml')
    with open(flowing, 'w') as out:
        out.write(head % ('chapter', 'chapter', '', 'Columns') + lined(50, 'Line') + '</chapter>\n')
    one_column, two_columns = pages(of=flowing), pages('%page-n-columns% 2', '%page-column-sep% 10mm', of=flowing)
    right = [op for op in texts(two_columns[0]) if op[6] == 'Line' and op[1] > 297000] if two_columns else []
    check(len(one_column) == 2 and len(two_columns) == 1 and len(right) > 15
          and abs(right[0][1] - (25 + 75 + 10) / 25.4 * 72000) < 200,
          f'%page-n-columns% 2: the text is not in two columns 10 mm apart ({len(one_column)} and {len(two_columns)} pages, {len(right)} lines at the right)')

    # ---- a picture in columns is no wider than its column
    core = os.path.join(os.path.dirname(document), 'core.xml')
    drawn = lambda all_pages: [x for page in all_pages for op in page['ops'] if op[0] == 'path' for x in op[7][1::3] if isinstance(x, (int, float))]
    wide, narrow = drawn(pages(of=core)), drawn(pages('%page-n-columns% 2', of=core))
    column = (453543 - 36000) / 2
    check(len(wide) > 1 and len(narrow) > 1 and max(wide) - min(wide) > column and max(narrow) - min(narrow) < column
          and (max(narrow) < 70866 + column + 1000 or min(narrow) > 70866 + column + 35000),
          f'a picture in two columns is wider than its column or lies over both: from {min(narrow, default=0) / 1000:.0f} to {max(narrow, default=0) / 1000:.0f} pt')

    # ---- every chapter numbered from 1: the preface goes on behind the pages before it
    restarted = pages('%page-number-restart% #t', of=core)
    by_chapter = [printed(restarted, n + 1) for n in range(len(restarted))]
    roman = [foot for foot in by_chapter if foot and set(foot) <= set('ivx')]
    check(len(roman) > 3 and len(set(roman)) == len(roman) and by_chapter.count('1') > 1,
          f'%page-number-restart%: a page before the text has the number of another, or the chapters do not begin at 1: {by_chapter}')

    # ---- a page said once in the index
    once = os.path.join(work, 'more-once.xml')
    with open(once, 'w') as out:
        out.write(head % ('book', 'book', '', 'Once') + '<chapter><title>One</title><para>Text' + term('again') + ' and ' + term('again')
                  + '<indexterm xml:id="from" class="startofrange"><primary>range</primary></indexterm> to here'
                  '<indexterm class="endofrange" startref="from"/>.</para></chapter>\n<index/>\n</book>\n')
    said_once = pages(of=once)
    here = printed(said_once, page_of(said_once, 'Text and to here.'))
    check(index_lines(said_once) == ['A', 'again,' + here, 'R', 'range,' + here],
          f'a term that stands twice on a page, and a range on one page, do not say the page once: {index_lines(said_once)}')

    # ---- what marks a term up is set in the index as it is in the text: an identifier in the typewriter face
    #      (and terms of one text are one line, with and without markup: set with the markup of the first that has any)
    marked = os.path.join(work, 'more-marked.xml')
    with open(marked, 'w') as out:
        out.write(head % ('book', 'book', '', 'Marked') + '<chapter><title>One</title><para>Text with <function>plumb</function>'
                  '<indexterm><primary>sound-of (procedure)</primary></indexterm>'
                  '<indexterm><primary><function>depth-string</function></primary></indexterm>'
                  '<indexterm><primary>soundings</primary><secondary>asked with <function>sound-of</function></secondary></indexterm>'
                  '<indexterm><primary>notion</primary><see><function>sound-of</function> (procedure)</see></indexterm>.</para></chapter>\n'
                  '<chapter><title>Two</title><para>More<indexterm><primary><function>sound-of</function> (procedure)</primary></indexterm>'
                  '<indexterm><primary>soundings</primary><secondary>asked with sound-of</secondary></indexterm>'
                  '<indexterm><primary>lead</primary></indexterm>.</para></chapter>\n<index/>\n</book>\n')
    in_face = pages(of=marked)
    m_one, m_two = printed(in_face, page_of(in_face, 'Text with plumb')), printed(in_face, page_of(in_face, 'More.'))
    want = ['D', 'depth-string,' + m_one, 'L', 'lead,' + m_two, 'N', 'notion;seesound-of(procedure)', 'S', 'soundings', f'askedwithsound-of,{m_one},{m_two}', f'sound-of(procedure),{m_one},{m_two}']
    check(index_lines(in_face) == want, f'terms of one text, with and without markup, are not one line of the index: {index_lines(in_face)}')
    at = next((n for n, page in enumerate(in_face) if any(line == 'Index' and ops[0][4] > 15000 for line, ops in lines(page))), -1)
    typewriter = font(word(in_face, 'plumb'))
    faces = {}
    for line, ops in (lines(in_face[at]) if at >= 0 else []):
        for op in ops:
            faces.setdefault(op[6].strip(' ,'), set()).add(font(op))
    check(typewriter and typewriter != font(word(in_face, 'Text')) and faces.get('depth-') == {typewriter} and faces.get('string') == {typewriter}
          and faces.get('sound-') == {typewriter} and len(faces.get('(procedure)', set()) | faces.get('lead', set()) | faces.get('soundings', set()) | faces.get('asked', set())) == 1
          and typewriter not in faces.get('lead', set()),
          f'an identifier marked up in an index term is not in the typewriter face in the index, in every line that says it, or a notion is: {sorted((k, sorted(v)) for k, v in faces.items())[:12]}')

    # ---- the word of an entry said again where its lines go on
    long_entry = os.path.join(work, 'more-entry.xml')
    with open(long_entry, 'w') as out:
        out.write(head % ('book', 'book', '', 'Entry') + '<chapter><title>One</title><para>Text'
                  + ''.join(f'<indexterm><primary>many</primary><secondary>under{i:02}</secondary></indexterm>' for i in range(1, 71))
                  + '</para></chapter>\n<index/>\n</book>\n')
    #      (in an index of one column, where it is asked for; in two columns
    #      the entry goes on in the second, its word said once)
    def many(all_pages):
        return len([op for page in all_pages for op in texts(page) if op[6] == 'many'])

    in_columns = pages(of=long_entry)
    second = [op for page in in_columns for op in texts(page) if op[6].startswith('under') and op[1] > 297000]
    check(many(in_columns) == 1 and len(second) > 10, f'in two columns a long entry says its word {many(in_columns)} times and has {len(second)} lines in the second column')
    check(many(pages('%index-columns% 1', '%index-repeat-primary% #t', of=long_entry)) == 2 and many(pages('%index-columns% 1', of=long_entry)) == 1,
          '%index-repeat-primary% in one column: the word of an entry that goes on is not said again on the next page, or is said again without it')

    # ---- a word of the index is not the last line of its column with its lines under it in the next
    #      (the lines before it one more each time, so that it comes to the foot of both columns;
    #      behind it enough for a second page, so that the columns of the first are full)
    def columns_of_index(all_pages):
        at = next((n for n, page in enumerate(all_pages) if any(line == 'Index' and ops[0][4] > 15000 for line, ops in lines(page))), -1)
        middle = 210 / 25.4 * 72000 / 2
        out = []
        for column in (False, True):
            by_top = {}
            for op in (texts(all_pages[at]) if at >= 0 else []):
                if 60000 < op[2] < 780000 and (op[1] >= middle) == column and not (op[6] == 'Index' and op[4] > 15000):
                    by_top.setdefault(op[2], []).append(op)
            out.append([squeezed(''.join(op[6] for op in sorted(ops, key=lambda op: op[1]))) for top, ops in sorted(by_top.items())])
        return out

    orphaned, moved, lengths = [], 0, set()
    for before_it in range(40, 56):
        with_under = os.path.join(work, 'more-under.xml')
        with open(with_under, 'w') as out:
            out.write(head % ('book', 'book', '', 'Under') + '<chapter><title>One</title><para>Text'
                      + ''.join(term(f'line{i:03}') for i in range(before_it))
                      + ''.join(f'<indexterm><primary>linf</primary><secondary>under{i}</secondary></indexterm>' for i in range(1, 4))
                      + ''.join(term(f'linz{i:03}') for i in range(150))
                      + '</para></chapter>\n<index/>\n</book>\n')
        left, right = columns_of_index(pages(of=with_under))
        lengths.add(len(left))
        if (left and left[-1] == 'linf') or (right and right[-1] == 'linf'):
            orphaned.append(before_it)
        if (right and right[0] == 'linf') or (left and left[-1] != 'linf' and right and right[0] == 'under1'):
            moved += 1
    check(not orphaned and moved > 0 and len(lengths) > 1,
          f'a word of the index stands last in its column with its lines under it in the next (with {orphaned} lines before it), or it never came to the foot of a column ({moved}, {sorted(lengths)})')

    # ---- the first page number of a line is not parted from its term, nor "see" from what it names
    #      (names of every length around the width of a column: the line is broken inside the name)
    numbered = os.path.join(work, 'more-numbered.xml')
    names = ['%' + '-'.join(['tide'] * 6) + '-' + 'x' * k + '%' for k in range(1, 16)]
    with open(numbered, 'w') as out:
        out.write(head % ('book', 'book', '', 'Numbered') + '<chapter><title>One</title><para>Text'
                  + ''.join(f'<indexterm><primary><literal>{name}</literal></primary></indexterm>' for name in names)
                  + ''.join(f'<indexterm><primary>{"harbour " * 5}{"y" * k}</primary><see>moles</see></indexterm>' for k in range(1, 12))
                  + '</para></chapter>\n<index/>\n</book>\n')
    left, right = columns_of_index(pages('%index-balance-columns% #f', of=numbered))
    alone = [line for line in left + right if line.isdigit() or line == 'moles']
    whole = [line for line in left + right if line.startswith('%tide') and line.endswith('%,1')]
    broken = [line for line in left + right if line.endswith('%,1') and not line.startswith('%')]
    check(not alone and whole and broken and not any(line.endswith(';see') for line in left + right),
          f'a page number or what an entry refers to stands alone on the line turned over ({alone[:3]}), or no name was long enough to be broken ({len(whole)} whole, {len(broken)} broken)')

    # ---- words parted by the patterns of a language
    #      (a pattern written here for a language that is none: "navigation"
    #      is parted before "gation" where an element says that language)
    with open(os.path.join(work, 'hyph-zz.pat.txt'), 'w') as out:
        out.write('% a pattern for this test\n1gation\n')
    parted = os.path.join(work, 'more-parted.xml')
    many = ' '.join(['navigation'] * 40)
    with open(parted, 'w') as out:
        out.write(head % ('article', 'article', ' xml:lang="en"', 'Parted') + f'<para xml:lang="zz">First {many}</para>\n<para>Second {many}</para>\n'
                  f'<para>Third <phrase xml:lang="zz">{many}</phrase></para>\n</article>\n')

    def hyphens(all_pages):
        marks = {name: word(all_pages, name)[2] for name in ('First', 'Second', 'Third')}
        ends = [op[2] for page in all_pages for op in texts(page) if op[6] == '-']
        return [len([y for y in ends if marks[a] <= y < b]) for a, b in (('First', marks['Second']), ('Second', marks['Third']), ('Third', 780000))]

    check(hyphens(pages(of=parted, patterns=work)) == [0, 0, 0], 'without %hyphenation% a word is parted')
    with_patterns = hyphens(pages('%hyphenation% #t', of=parted, patterns=work))
    check(with_patterns[0] > 0 and with_patterns[1] == 0 and with_patterns[2] > 0,
          f'%hyphenation%: words are not parted in the paragraph and the phrase that say the language of the patterns, and there alone: {with_patterns}')
    check(hyphens(pages('%hyphenation% #t', of=parted)) == [0, 0, 0], '%hyphenation% without patterns for the language: a word is parted')

    # ---- a long name in a line of text: broken at its own places with nothing put in, never over the edge
    #      (paragraphs of names behind words of every length, so that a line
    #      ends at every place of a name: one with many places, short ones,
    #      one without a place, an address written out; and an index of them)
    long_name = 'tools/release/harbour_master/build-archive.configuration.xml'
    no_place = 'x' * 130
    address = 'https://harbour.example.org/pilots/tide-tables/soundings/of-the-outer-roads/and-the-inner-basin/index.html'
    command = 'harbour-master/soundings_of_the_roads'
    short_names = ['book.xml', 'dazy.dsl', '-t', 'e.g.', 'ab-cd', 'line-height']
    # (words before a name, a character more each time: a line ends everywhere in it)
    lead = lambda k: 'ebb' + 'b' * (k % 13) + ' '
    named = os.path.join(work, 'more-names.xml')
    with open(named, 'w') as out:
        out.write(head % ('book', 'book', ' xmlns:xlink="http://www.w3.org/1999/xlink"', 'Names') + '<chapter><title>One</title>\n<para>Places '
                  + ' '.join(f'{lead(k)}the file <filename>{long_name}</filename>' for k in range(36)) + '</para>\n<para>Short '
                  + ' '.join(f'{lead(k)}in <filename>book.xml</filename> and <filename>dazy.dsl</filename> with <option>-t</option> as <code>e.g.</code> or <code>ab-cd</code> and <code>line-height</code>'
                             for k in range(36)) + '</para>\n<para>Forced '
                  + ' '.join(f'{lead(k)}is <code>{no_place}</code>' for k in range(4)) + '</para>\n<para>Address '
                  + ' '.join(f'{lead(k)}at <link xlink:href="{address}"/>' for k in range(9)) + '</para>\n<para>Command '
                  + ' '.join(f'{lead(k)}run <command>{command}</command>' for k in range(26)) + '</para>\n'
                  '<programlisting>' + 'tools/release/harbour_master/' * 5 + 'end</programlisting>\n<para>Terms'
                  + ''.join(f'<indexterm><primary><code>%always-format-the-{word}-of-soundings-as-a-table%</code></primary></indexterm>'
                            for word in ('ebb', 'flood', 'neap', 'spring', 'slack', 'surge', 'swell', 'tide'))
                  + '<indexterm><primary><command>sound</command></primary></indexterm>'
                  '<indexterm><primary><code>plumb</code></primary></indexterm>'
                  '<indexterm><primary><literal>fathom</literal></primary></indexterm>'
                  '<indexterm><primary>depth</primary><secondary>with <command>lead</command></secondary><see><command>sound</command></see></indexterm>'
                  ' and <command>sound</command> in the text.</para></chapter>\n<index/>\n</book>\n')

    # what the lines of the body say of the names in them: (how a line that
    # ends in a word ends -- the piece before, the piece behind, is its
    # last run the sign --, the lines over the edge, the signs)
    right_edge = 210 / 25.4 * 72000 - 25 / 25.4 * 72000

    def name_lines(all_pages, between, names):
        ends, over, signs = [], [], 0
        first, last = word(all_pages, between[0]), word(all_pages, between[1])
        for page in all_pages:
            ops = page['ops']
            if first is None or last is None or not any(op is first or op is last for op in ops):
                continue
            said = lambda r: ops[r[2]][6][r[3]:r[3] + r[4]] if r[2] >= 0 else ' '
            body = [line for line in page['lines']
                    if (first not in ops or line[4] >= first[2] - 1000) and (last not in ops or line[4] < last[2] - 1000) and 60000 < line[4] < 780000]
            for i, line in enumerate(body):
                if line[0] + line[2] > right_edge + 100:
                    over.append(''.join(said(r) for r in line[5])[-30:])
                # (the words of a line: what stands between its white space)
                runs = [r for r in line[5] if r[2] >= 0 or r[1] > 0]
                sign = bool(runs) and runs[-1][2] >= 0 and runs[-1][5] < 0 and said(runs[-1]) == '\u00ac'
                signs += sign
                if sign:
                    runs = runs[:-1]
                after = [r for r in body[i + 1][5] if r[2] >= 0 or r[1] > 0] if i + 1 < len(body) and body[i + 1][6] == line[6] else []
                before, k = '', len(runs) - 1
                while k >= 0 and runs[k][2] >= 0:
                    before, k = said(runs[k]) + before, k - 1
                behind, k = '', 0
                while k < len(after) and after[k][2] >= 0:
                    behind, k = behind + said(after[k]), k + 1
                # (it ends in a name where the two pieces are one piece of it)
                if before and behind and any((before + behind).strip('()') in name for name in names):
                    ends.append((before, behind, sign))
        return ends, over, signs

    letters = lambda text: sum(1 for c in text if c.isalnum())
    with_names = pages(of=named)
    ends, over, signs = name_lines(with_names, ('Places', 'Short'), [long_name])
    behind_a_sign = sorted({before[-1] for before, behind, sign in ends if before[-1] in '-_/'})
    before_a_point = [behind for before, behind, sign in ends if behind.startswith('.')]
    check(len(ends) >= 12 and not over and signs == 0
          and all((before[-1] in '-_/' and behind[0].isalnum()) or (behind[0] == '.' and before[-1].isalnum()) for before, behind, sign in ends)
          and behind_a_sign == ['-', '/', '_'] and before_a_point and all(behind.startswith('.configuration') for behind in before_a_point)
          and all(letters(before) >= 5 and letters(behind) >= 5 for before, behind, sign in ends),
          f'a long name in a line: {len(ends)} lines end in it -- behind {behind_a_sign} and before a point ({len(before_a_point)}) --, {len(over)} run over the edge, {signs} have a sign; '
          f'or a line ends elsewhere, or with fewer than five letters on a side: {[(b[-12:], a[:12]) for b, a, s in ends if not (b[-1] in "-_/" or a[0] == ".") or letters(b) < 5 or letters(a) < 5][:4]}')
    short, over, signs = name_lines(with_names, ('Short', 'Forced'), short_names)
    check(not short and not over and signs == 0 and says(with_names, 'book.xml') and says(with_names, 'line-height'),
          f'a short name is parted, where it goes to the next line whole (an engine before the places of last resort parts one behind its hyphen): {[(b[-10:], a[:10]) for b, a, s in short][:5]}')
    forced, over, signs = name_lines(with_names, ('Forced', 'Address'), [no_place])
    sign_ops = [op for page in with_names for op in texts(page) if op[6] == '\u00ac']
    check(len(forced) >= 4 and all(sign for before, behind, sign in forced) and signs == len(forced) and not over
          and sign_ops and all('Courier' in font(op) for op in sign_ops[:len(forced)]),
          f'a name without a place, wider than its line: {len(forced)} lines end in it, {signs} with the sign at their end, {len(over)} over the edge')
    addressed, over, signs = name_lines(with_names, ('Address', 'Command'), [address])
    check(len(addressed) >= 3 and not over and signs == 0 and all(before[-1] in '-/:' or behind[0] == '.' for before, behind, sign in addressed),
          f'an address written out: {len(addressed)} lines end in it, at {sorted({b[-1] for b, a, s in addressed})}, {len(over)} over the edge')
    commanded, over, signs = name_lines(with_names, ('Command', 'Terms'), [command])
    in_text = word(with_names, 'sound')
    check(len([1 for before, behind, sign in commanded if before[-1] in '-_/']) >= 3 and not over
          and all(before[-1] in '-_/' for before, behind, sign in commanded),
          f'a command in a line is a name too: {[(b[-10:], a[:10]) for b, a, s in commanded][:5]}')
    # (a listing keeps its lines: it is broken where the line ends, with its own sign)
    listed = [line for page in with_names for line, ops in lines(page) if line.startswith('tools/release/harbour_master/tools/') and 'Courier' in font(ops[0])]
    check(listed and listed[0].endswith('\u00ac') and listed[0][-2] not in '/_-',
          f'a listing is broken at the places of a name, not where its line ends: {[line[-12:] for line in listed][:2]}')

    # ... in the index: a long name is broken behind its hyphens, no line over its column
    at = next((n for n, page in enumerate(with_names) if any(line == 'Index' and ops[0][4] > 15000 for line, ops in lines(page))), -1)
    index_page = with_names[at] if at >= 0 else {'lines': [], 'ops': []}
    middle = 210 / 25.4 * 72000 / 2
    entry_lines = [line for line in index_page['lines'] if 60000 < line[1] < 780000]
    wide = [line for line in entry_lines if (line[0] < middle and line[0] + line[2] > middle) or line[0] + line[2] > right_edge + 100]
    broken = [text for text in column_lines(index_page) if text.startswith('%always-') and not text.rstrip(',0123456789').endswith('%')]
    check(at >= 0 and len(broken) >= 4 and not wide and all(text.endswith('-') for text in broken)
          and not any(op[6] == '\u00ac' for op in texts(index_page)),
          f'the line of a long name in the index: {len(broken)} are broken ({[text[-14:] for text in broken][:3]}), {len(wide)} lines run over their column')
    # ... a command there is a name like the others -- the typewriter face, not heavy --, and heavy in the text;
    #     a name marked up as code and one marked up as a literal are set alike
    of_index = {}
    for line, ops in (lines(index_page) if at >= 0 else []):
        for op in ops:
            of_index.setdefault(op[6].strip(' ,;'), []).append(op)
    look = lambda op: (font(op), op[4], op[5])
    plumb, fathom, sound, lead_op = (of_index.get(text, [None])[0] for text in ('plumb', 'fathom', 'sound', 'lead'))
    check(plumb is not None and fathom is not None and look(plumb) == look(fathom) and 'Courier' in font(plumb),
          f'a name marked up as code and one marked up as a literal are not set alike in the index: {look(plumb) if plumb else None} {look(fathom) if fathom else None}')
    check(sound is not None and lead_op is not None and all(look(op) == look(plumb) for op in of_index.get('sound', []) + [lead_op])
          and in_text is not None and 'Bold' in font(in_text) and 'Courier' not in font(in_text) and 'Bold' not in font(sound),
          f'a command is not a name in the typewriter face in a line of the index ({[font(op) for op in of_index.get("sound", [])]}, {font(lead_op)}), or it is not heavy in the text ({font(in_text)})')

    # ... and the parameters: none of it; other characters; fewer letters; no sign
    without = pages('%name-wrap% #f', of=named)
    ends, over, signs = name_lines(without, ('Places', 'Short'), [long_name])
    forced, forced_over, forced_signs = name_lines(without, ('Forced', 'Address'), [no_place])
    check(not any(before[-1] in '_/' or behind[0] == '.' for before, behind, sign in ends) and signs == 0
          and len(forced) >= 4 and forced_signs == 0 and not forced_over,
          f'%name-wrap% #f: a line ends behind a sign of a name or before its point all the same, or has the sign: {[(b[-8:], a[:8]) for b, a, s in ends][:4]} {signs} {forced_signs}')
    only_slash = name_lines(pages('%name-wrap-after% "/"', '%name-wrap-before% ""', of=named), ('Places', 'Short'), [long_name])[0]
    check(only_slash and all(before[-1] == '/' for before, behind, sign in only_slash),
          f'%name-wrap-after% "/", %name-wrap-before% "": a line ends in a name elsewhere than behind a slash: {[(b[-8:], a[:8]) for b, a, s in only_slash if b[-1] != "/"][:4]}')
    fewer = name_lines(pages('%name-wrap-min% 2', of=named), ('Short', 'Forced'), short_names)[0]
    check(any(behind.startswith('.xml') or behind.startswith('.dsl') for before, behind, sign in fewer) and not any(before.endswith('e') and behind.startswith('.g') for before, behind, sign in fewer),
          f'%name-wrap-min% 2: a line never ends before the point of book.xml, or one ends in "e.g.": {[(b[-8:], a[:8]) for b, a, s in fewer][:5]}')
    no_sign = name_lines(pages('%name-wrap-char% #f', of=named), ('Forced', 'Address'), [no_place])
    check(len(no_sign[0]) >= 4 and no_sign[2] == 0 and not no_sign[1], f'%name-wrap-char% #f: a line that ends in a name by force has a sign, or runs over the edge: {no_sign[2]}, {len(no_sign[1])}')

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

    # ---- an olink into a book of the same set leads there, as a reference does
    olinked = os.path.join(work, 'more-olink.xml')
    with open(olinked, 'w') as out:
        out.write('<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE set SYSTEM "dazy.dtd">\n'
                  '<set xmlns="http://docbook.org/ns/docbook" version="5.2"><title>Two</title>\n'
                  '<book xml:id="north"><title>North</title><chapter><title>Ice</title>\n'
                  '<para>See <olink targetdoc="south" targetptr="floes"/>, <olink targetdoc="south">the other book</olink>, '
                  '<olink targetdoc="north" targetptr="floes"/> and <olink targetdoc="elsewhere" targetptr="floes"/>.</para></chapter></book>\n'
                  '<book xml:id="south"><title>South</title><chapter xml:id="floes"><title>Floes</title><para>Text.</para></chapter></book>\n</set>\n')
    got = pages(of=olinked)
    said = [squeezed(line[0]) for page in got for line in lines(page)]
    line = next((text for text in said if text.startswith('See')), '')
    linked = sum(1 for page in got if any(squeezed(text[0]).startswith('See') for text in lines(page)) for op in page['ops'] if op[0] == 'link')
    check(line == squeezed('See Chapter 1, \u201cFloes\u201d in South, the other book, north: floes and elsewhere: floes.') and linked == 2,
          f'an olink into a book of the same set is what a reference to its place says -- the number, the title and the book -- and leads there; one to a place that is not in the book it names, or to another document, is what it names: {line!r}, {linked} links')

    # ---- a set of books: a reference into another book says the book, and
    # one book of the set is set by itself
    coast = os.path.join(work, 'more-set.xml')
    with open(coast, 'w') as out:
        out.write('<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE set SYSTEM "dazy.dtd">\n'
                  '<set xmlns="http://docbook.org/ns/docbook" version="5.2"><title>The Coast</title>\n'
                  '<book xml:id="north"><title>North</title><chapter xml:id="ice"><title>Ice</title>\n'
                  '<para>See <xref linkend="tides"/>, <xref linkend="ebb"/>, <xref linkend="floes"/>, <xref linkend="south"/>, '
                  '<link linkend="tides">the tides</link>, <link linkend="tides"/>, <xref linkend="tides" xrefstyle="select: label page"/> '
                  'and <xref linkend="tides" xreflabel="unused"/>.<indexterm><primary>northern ice</primary></indexterm></para>\n'
                  '<section xml:id="floes"><title>Floes</title><para>Text.</para></section></chapter><index/></book>\n'
                  '<book xml:id="south"><title>South</title><chapter><title>Sand</title><para>Text.</para></chapter>\n'
                  '<chapter xml:id="tides"><title>Tides</title><para xml:id="ebb">See <xref linkend="ice"/>.'
                  '<indexterm><primary>southern tides</primary></indexterm></para></chapter><index/></book>\n</set>\n')
    across = ('See Chapter 2, \u201cTides\u201d in South, paragraph in South, Section 1.1, \u201cSouth\u201d, the tides, '
              'Chapter 2, \u201cTides\u201d in South, %s in South and Chapter 2, \u201cTides\u201d in South.')
    def see(got):
        said = [squeezed(text[0]) for page in got for text in lines(page)]
        at = next((n for n, text in enumerate(said) if text.startswith('See')), None)
        line = '' if at is None else said[at] + ('' if said[at].endswith('.') else said[at + 1])
        # (the places the links of that page lead to: a link that goes
        # over two lines is two operations to one place)
        linked = len({op[5] for page in got if any(squeezed(text[0]).startswith('SeeChapter2') for text in lines(page)) for op in page['ops'] if op[0] == 'link'})
        return said, line, linked
    got = pages(of=coast)
    said, line, linked = see(got)
    check(line == squeezed(across % 'Chapter 2, page 2') and linked == 4,
          f'a reference into another book of a set says the number, the title and the book; one in its own book, one to the other book itself and a link with text say what they said; each is a link, to four places: {line!r}, {linked}')
    check(squeezed('See Chapter 1, \u201cIce\u201d in North.') in said and squeezed('The Coast') in said and len(got) == 10,
          f'the set as it is: its title page and book behind book ({len(got)} pages)')
    got = pages('%xref-other-book% #f', of=coast)
    said, line, linked = see(got)
    check(line == squeezed('See Chapter 2, paragraph, Section 1.1, \u201cSouth\u201d, the tides, Chapter 2, Chapter 2, page 2 and Chapter 2.') and linked == 4,
          f'%xref-other-book% #f: a reference says in every book what it says in its own: {line!r}')
    got = pages('%set-book% "north"', of=coast)
    said, line, linked = see(got)
    check(len(got) == 4 and said[:2] == [squeezed('The Coast'), 'North'] and not any('Sand' in text or 'southerntides' in text for text in said)
          and any(text.startswith('northernice,1') for text in said) and printed(got, 3) == '1',
          f'%set-book%: one book of the set by itself -- the title of the set over its own, its contents, its pages from 1, its own index, and nothing of the other book: {len(got)} pages, {said[:2]}')
    check(line == squeezed(across % 'Chapter 2') and linked == 1,
          f'... and a reference into the other book is what it says there, without the page, and no link ({linked} place linked: the one in its own book): {line!r}')
    got = pages('%set-book% "south"', of=coast)
    said, line, linked = see(got)
    check(len(got) == 5 and said[:2] == [squeezed('The Coast'), 'South'] and squeezed('Chapter 2. Tides') in said
          and squeezed('See Chapter 1, \u201cIce\u201d in North.') in said and any(text.startswith('southerntides,2') for text in said),
          f'%set-book%: the second book has the numbers it has in the set ({len(got)} pages)')
    done = subprocess.run([dazzle, '-t', 'canvas', '-o', os.path.join(work, 'more.json'), '-V', '(define %set-book% "tides")', '-d', sheet, declaration, os.path.basename(coast)],
                          cwd=work, capture_output=True, text=True, env=env)
    check(done.returncode != 0 and '%set-book%' in done.stderr and 'tides' in done.stderr,
          f'%set-book% with an ID that is no book of the document stops the engine and says so: status {done.returncode}, {done.stderr.strip()[-120:]!r}')

    # ---- a part counts within its book, and a reference says the same
    parted = os.path.join(work, 'more-parts.xml')
    with open(parted, 'w') as out:
        out.write('<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE set SYSTEM "dazy.dtd">\n'
                  '<set xmlns="http://docbook.org/ns/docbook" version="5.2"><title>Three</title>\n'
                  + ''.join(f'<book><title>Book {b}</title>\n'
                            + ''.join(f'<part xml:id="p{b}{n}"><title>Part {b}{n}</title><chapter><title>Chapter {b}{n}</title>'
                                      f'<para>See <xref linkend="p31"/> and <xref linkend="p12"/>.</para></chapter></part>\n' for n in (1, 2))
                            + '</book>\n' for b in (1, 2, 3))
                  + '</set>\n')
    # (the references as they are said in their own book: what is asked
    # here is the number)
    got = pages('%xref-other-book% #f', of=parted)
    said = [squeezed(line[0]) for page in got for line in lines(page)]
    labels = [text.split('.')[0] for text in said if text.startswith('Part') and text[-2:].isdigit() and '.Part' in text]
    check(labels == ['PartI', 'PartII'] * 3,
          f'a part counts within its book -- in a set of three books of two parts each every book has its Part I and Part II: {labels}')
    check(said.count(squeezed('See Part I and Part II.')) == 6,
          f'a reference to a part says the number its heading has: {[text for text in said if text.startswith("See")][:1]}')
    check(any(text.startswith(squeezed('Part I. Part 31.')) for text in said) and not any(text.startswith(squeezed('Part V. Part 31')) for text in said),
          'the contents say a part by the number it has in its book')

    # ---- a line of the contents whose title fills its measure: the page
    # number stays with the dots, at the right edge
    long_titles = os.path.join(work, 'more-long.xml')
    with open(long_titles, 'w') as out:
        out.write('<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE book SYSTEM "dazy.dtd">\n'
                  '<book xmlns="http://docbook.org/ns/docbook" version="5.2"><title>Long Titles</title>\n')
        for n in range(60, 110):
            words = []
            while len(' '.join(words)) < n:
                words.append(['tide', 'harbour', 'of', 'the', 'water', 'light', 'at'][len(words) % 7])
            title = ' '.join(words)[:n].rstrip()
            out.write(f'<chapter><title>T{n} {title}</title><para>Text.</para><figure><title>F{n} {title}</title><para>x</para></figure></chapter>\n')
        out.write('</book>\n')
    got = pages('(define %generate-book-lot-list% (list "figure"))', of=long_titles)
    alone, second, lines_seen = [], 0, 0
    for n, page in enumerate(got):
        on_page = lines(page)
        if not any('.....' in text for text, ops in on_page):
            continue
        left = min(ops[0][1] for text, ops in on_page)
        for text, ops in on_page:
            if '.....' in text or text.isdigit():
                lines_seen += 1
            # (the folio stands in the middle or at the outer edge; a number of the contents at the left of the text)
            if text.isdigit() and ops[0][1] <= left + 30000 and len(got) > 3 and 60000 < ops[0][2] < 760000:
                alone.append((n + 1, text))
            if '.....' in text and not text.startswith(('Chapter', 'T', 'F')) and not text[0].isdigit():
                second += 1
    check(lines_seen >= 80 and not alone,
          f'a line of the contents or of a list of figures whose title fills the measure does not put its page number alone at the left of the next line: {alone[:6]} of {lines_seen} lines')
    check(second >= 4, f'where the dots and the number have no room behind a title, its last word goes to the next line with them: {second} such lines')

    # ---- the index of a book set as one flow begins a page: its heading
    # is not alone at the foot of one, the columns on the next
    def index_alone(*defined):
        """How often the heading of the index has no line of the index under it on its page, over margins at the foot."""
        seen, alone = 0, []
        for step in range(0, 24):
            margin = 21 + step * 0.75
            got = pages('(define %component-pages% #f)', f'(define %bottom-margin% {margin}mm)', *defined)
            foot = 841889 - margin / 25.4 * 72000
            for n, page in enumerate(got):
                by_top = {}
                for op in texts(page):
                    by_top.setdefault(op[2], []).append(op)
                tops = sorted(by_top)
                for i, top in enumerate(tops):
                    if ''.join(op[6] for op in by_top[top]).strip() == 'Index' and max(op[4] for op in by_top[top]) > 15000:
                        seen += 1
                        if not [t for t in tops[i + 1:] if t < foot]:
                            alone.append((margin, n + 1))
        return seen, alone

    seen, alone = index_alone()
    check(seen == 24 and not alone, f'%component-pages% #f: the heading of the index is never alone at the foot of a page ({len(alone)} of {seen} margins: {alone[:4]})')
    seen, alone_without = index_alone('(define %index-new-page% #f)')
    check(seen == 24, f'%index-new-page% #f: the index begins where the text ends ({seen} headings)')

    # ---- a nonterminal leads to the production that defines it
    grammar = os.path.join(work, 'more-grammar.xml')
    with open(grammar, 'w') as out:
        out.write('<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE article SYSTEM "dazy.dtd">\n'
                  '<article xmlns="http://docbook.org/ns/docbook" version="5.2"><title>Grammar</title>\n'
                  '<productionset><title>Sums</title>\n'
                  '<production xml:id="sum"><lhs>Sum</lhs><rhs><nonterminal def="#term">Term</nonterminal> '
                  '<nonterminal def="term">Term</nonterminal> <nonterminal def="#nowhere">Lost</nonterminal></rhs></production>\n'
                  '<production xml:id="term"><lhs>Term</lhs><rhs>digit</rhs></production>\n</productionset>\n'
                  '<para>A sum is made of <nonterminal def="#term">terms</nonterminal>.</para>\n</article>\n')
    got = pages(of=grammar)
    links = [op for page in got for op in page['ops'] if op[0] == 'link']
    check(len(links) == 3 and len({op[5] for op in links}) == 1 and all(str(op[5]).endswith('term') for op in links),
          f'a nonterminal leads to the production its def names, with a number sign before the ID and without, in a production and in a paragraph; one that names none is its text: {[op[5] for op in links]}')

    if failed:
        print('FAIL  ' + '\nFAIL  '.join(failed))
        return 1
    print(f'{checks} things the stylesheets do beyond the core and their parameters change, and they do them')
    return 0


if __name__ == '__main__':
    sys.exit(main())
