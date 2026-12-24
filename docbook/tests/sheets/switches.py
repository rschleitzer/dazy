#!/usr/bin/env python3
"""The switches for what is in a document for whoever writes it.

    python3 -I switches.py <dazzle> <dsssl/dazy.dsl> <xml.dcl> <switches.xml> <directory to write in>

switches.xml holds index terms (plain, the beginning and the end of a
range, one that names elements, one between two paragraphs, one in a
title, one that is empty yet), an annotation and a remark.  It is set with
each switch of the stylesheets on and off (%show-indexterms%,
%show-annotations%, %show-comments%), and the page description is asked
what stands on the pages, and whether the parts of an index term that is
shown are the document's own text there.  Only the standard library.
"""
import json
import os
import subprocess
import sys
import xml.parsers.expat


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

    names = []
    parser = xml.parsers.expat.ParserCreate()
    parser.StartElementHandler = lambda name, attributes: names.append(name)
    parser.SetParamEntityParsing(xml.parsers.expat.XML_PARAM_ENTITY_PARSING_NEVER)
    parser.Parse(open(document).read(), True)

    def pages(*defined):
        out = os.path.join(work, 'switches.json')
        args = [dazzle, '-t', 'canvas', '--origins', '-o', out]
        if defined:
            args += ['-V', ' '.join(f'(define {name} {value})' for name, value in defined)]
        done = subprocess.run(args + ['-d', sheet, declaration, os.path.basename(document)],
                              cwd=os.path.dirname(document), capture_output=True, text=True, env=env)
        check(done.returncode == 0 and not done.stderr, f'{defined}: status {done.returncode}: {done.stderr.strip()[:300]}')
        if done.returncode != 0:
            return None
        return json.load(open(out))

    def lines(description):
        out = []
        for page in description['pages']:
            by_top = {}
            for op in page['ops']:
                if op[0] == 'text':
                    by_top.setdefault(op[2], []).append(op)
            out += [(''.join(op[6] for op in sorted(ops, key=lambda op: op[1])).replace(' ', ''), ops) for top, ops in sorted(by_top.items())]
        return out

    # (a text may be divided between two lines: it is looked for in all of them, one after the other)
    def says(description, text):
        return text.replace(' ', '') in ''.join(line for line, ops in lines(description))

    # as it is: an index term is nothing on the page, an annotation and a remark are set
    plain = pages()
    if plain is None:
        print('FAIL  ' + '\nFAIL  '.join(failed))
        return 1
    check(says(plain, 'The tide comes in, and check the hour goes out, with one that is empty yet.'), 'without a switch: the paragraph as it reads, the remark in it, no index term')
    check(not says(plain, 'spring') and not says(plain, 'between paragraphs') and not says(plain, '\u2039'), 'without a switch an index term is on a page')
    check(says(plain, 'An annotation of the paragraph.'), 'without a switch the annotation is not set')
    check(says(plain, '1. A section') and not says(plain, 'in a title'), 'without a switch: the heading without its index term')

    # index terms shown
    shown = pages(('%show-indexterms%', '#t'))
    for text in ['The tide\u2039tides, spring, high; see also moon\u203a comes\u2039harbour \u2026\u203a in',
                 'goes\u2039\u2026 harbour\u203a out\u2039water; see sea @ p1 s1\u203a',
                 'empty yet\u2039\u203a.', '1. A section\u2039in a title\u203a']:
        check(says(shown, text), f'index terms shown: no line says "{text}"')
    check(any(line == '\u2039betweenparagraphs\u203a' for line, ops in lines(shown)), 'an index term between two paragraphs is not a line of its own')
    for line, ops in lines(shown):
        if 'spring' in line:
            term = next(op for op in ops if op[6].startswith('spring'))
            text = next(op for op in ops if op[6] == 'tide')
            check(term[4] < text[4] and term[5] != text[5], f'an index term is not smaller and in another colour than the text: {term[4:6]}, {text[4:6]}')
    # its parts are the document's text where they stand, and each has a mark, the empty one too
    own = {}
    marked = set()
    for page in shown['pages']:
        marked |= {mark[0] for mark in page['marks']}
        for line in page['lines']:
            for run in line[5]:
                if run[5] >= 0:
                    own[run[5]] = own.get(run[5], 0) + run[4]
    parts = [i for i, name in enumerate(names) if name in ('primary', 'secondary', 'tertiary', 'see', 'seealso')]
    check(all(i in marked for i in parts), f'{sum(1 for i in parts if i not in marked)} of {len(parts)} parts of index terms have no mark')
    check(sum(1 for i in parts if own.get(i, 0) > 0) == len(parts) - 1, 'the parts of the index terms that have text are not all the document\'s text on the page')
    black = pages(('%show-indexterms%', '#t'), ('%indexterm-color-rgb%', '#f'))
    check(says(black, 'tides, spring') and {op[5] for line, ops in lines(black) for op in ops} == {'#000000'}, 'index terms shown without a colour of their own are not in the colour of the text')

    # the other two, each by itself
    without = pages(('%show-annotations%', '#f'))
    check(not says(without, 'An annotation') and says(without, 'check the hour'), '%show-annotations% #f: the annotation is gone and the remark stays')
    without = pages(('%show-comments%', '#f'))
    check(says(without, 'An annotation of the paragraph.') and not says(without, 'check the hour') and says(without, 'in, and goes out'), '%show-comments% #f: the remark is gone and the annotation stays')
    bare = pages(('%show-comments%', '#f'), ('%show-annotations%', '#f'), ('%show-indexterms%', '#f'))
    check(says(bare, 'SwitchesThe tide comes in, and goes out, with one that is empty yet.1. A sectionText.'), 'all three off: not the text alone')
    if failed:
        for text in failed:
            print('FAIL  ' + text)
        return 1
    print(f'{checks} things the switches for index terms, annotations and remarks must do, and they do them')
    return 0


if __name__ == '__main__':
    sys.exit(main())
