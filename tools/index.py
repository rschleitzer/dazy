#!/usr/bin/env python3
"""What the index of a DocBook text is like, read from its files.

    tools/index.py [--full] [--by-signs] <file or directory> ...
    tools/index.py --wrong | --index     <file or directory> ...
    tools/index.py --where <entry>       <file or directory> ...
    tools/index.py --book <id> ...       <the document of a set>

Reads every index term of the XML files named (of a directory: all below
it) and says how many terms, lines and places the index made of them has,
and what is wrong with it as an index -- the measures the editor's panel
shows at the lines (web/filing.mjs), kind by kind and word for word:

    many      a line with more than six places
    crowded   a primary with more than seven secondaries
    alone     one secondary alone under its primary
    beside    a primary with places of its own beside its secondaries,
              other than the one place that says it is the one to read
              (significance="preferred")
    both      a line that refers to another entry (see) and has places
    alike     lines beside each other that differ only in capitals, signs,
              marks or a plural ending
    nowhere   a see or see also that leads to no entry
    range     a range that never ends, or an end without a beginning
    marked    a line whose terms do not write it alike: the same text
              once with markup and once without, or in another element

A term is filed, counted and measured by its TEXT; an identifier that is
marked up in its term (`<primary><function>element</function> (flow
object class)</primary>`) is one line with the same text without markup,
and `marked` says so.

--full      the whole index after that, as the stylesheets file it
            (docbook/dsssl): each line with the number of its
            places and what it refers to; what a term marks up stands
            between backticks
--by-signs  filed with the signs first, as %index-file-by-letters% #f
--wrong     nothing but what is wrong, a line each: the kind, a tab, the
            line of the index it is said of
--index     nothing but the index, a line each
--book      of a set of books, the one book that has this xml:id (below)
--where     the places where the words of an entry stand in the text and
            no term of it stands in the same paragraph -- what the panel
            lists under "where else it stands" (web/terms.mjs), in the
            order of the files, one a paragraph: the heading of its
            section, a tab, its sentence with what was found between
            asterisks, and behind another tab how often it stands in the
            paragraph beyond that. The entry is named as a line of the
            index is: "tides", or "tides, spring" for a line under a
            primary. A NOTION is looked for word by word, as whole words,
            small or capital, not where the text marks a name up, each in
            the forms a rule without a dictionary makes of it: in English the plural (and of a
            plural the singular), -ed, -ing and 's; in a text whose first
            element says it is German (xml:lang) the word with and
            without the endings -e, -en, -er, -ern, -es, -em, -n, -s, a
            capital kept. A NAME -- a part its term marks up -- exactly,
            and only where the text has it in an element of the same
            name. A line under a primary: where the primary stands and
            the words of the line that say something stand in the same
            sentence. A paragraph in a range of the entry, or in an
            element a term of it names (zone), is indexed; a heading,
            text that keeps its lines and what is in <info> are not
            looked at.

A SET OF BOOKS has an index for each book, as the stylesheets make one
of the terms of the book an index stands in: where a file read is a set
(its document, with the chapters it names as entities in their places),
every book of it is measured by itself, one after the other under a line
that names it -- `== <title> (<xml:id>)` --, and --book <id> says one of
them alone, as a book that is a document of its own is said. Without
--book, a line of --wrong has the book's ID behind a second tab, --index
has the line that names the book before the book's lines, and --where
looks in every book that has the entry. The chapters named by themselves,
or by their directory, are no set: their terms are one index.

WHAT IT DOES NOT KNOW. The files are read with regular expressions, not
by a parser: a term in a comment is left out, one in a marked section or
in CDATA is not told from one in the text; of the entities only the five
of XML, the numbered ones, and a file a document names as an entity of
its own (`<!ENTITY chapter SYSTEM "chapter.xml">`, read where `&chapter;`
stands, so the terms are in the order of the document) are resolved --
any other stands in a term as it is written. What takes text is not read
from a document type: an element takes text here if it has some of its
own anywhere in the files read. An index of a `type` and a
term's `type` are not looked at: every term is a line. A zone is as many
places as it names IDs, whether the document has them or not. The number
of a page is not known here: a "place" is a term, and two terms on one
page are two. Only the standard library.
"""
import os
import re
import sys
import unicodedata

MOST_PLACES, MOST_SECONDARIES = 6, 7

# ---- the order of the alphabet, as the stylesheets and web/filing.mjs have it

ALPHABET = [
    [' '],
    ['0'], ['1'], ['2'], ['3'], ['4'], ['5'], ['6'], ['7'], ['8'], ['9'],
    ['aA', '\u00E0\u00C0', '\u00E1\u00C1', '\u00E2\u00C2', '\u00E3\u00C3', '\u00E4\u00C4', '\u00E5\u00C5', '\u0101\u0100'],
    ['bB'],
    ['cC', '\u00E7\u00C7', '\u0107\u0106', '\u010D\u010C'],
    ['dD', '\u010F\u010E'],
    ['eE', '\u00E8\u00C8', '\u00E9\u00C9', '\u00EA\u00CA', '\u00EB\u00CB', '\u0113\u0112', '\u0119\u0118'],
    ['fF'],
    ['gG'],
    ['hH'],
    ['iI', '\u00EC\u00CC', '\u00ED\u00CD', '\u00EE\u00CE', '\u00EF\u00CF'],
    ['jJ'],
    ['kK'],
    ['lL', '\u0142\u0141'],
    ['mM'],
    ['nN', '\u00F1\u00D1', '\u0144\u0143'],
    ['oO', '\u00F2\u00D2', '\u00F3\u00D3', '\u00F4\u00D4', '\u00F5\u00D5', '\u00F6\u00D6', '\u00F8\u00D8', '\u014D\u014C'],
    ['pP'],
    ['qQ'],
    ['rR', '\u0159\u0158'],
    ['sS', '\u015B\u015A', '\u0161\u0160', '\u00DF'],
    ['tT', '\u0165\u0164'],
    ['uU', '\u00F9\u00D9', '\u00FA\u00DA', '\u00FB\u00DB', '\u00FC\u00DC', '\u016B\u016A'],
    ['vV'],
    ['wW'],
    ['xX'],
    ['yY', '\u00FD\u00DD', '\u00FF\u0178'],
    ['zZ', '\u017A\u0179', '\u017C\u017B', '\u017E\u017D'],
]
# for every character of the alphabet: its place, its place among those
# that share it, its small form, its capital, the plain letter of its place
CHARACTERS = {}
for _place, _group in enumerate(ALPHABET):
    for _among, _pair in enumerate(_group):
        for _c in {_pair[0], _pair[-1]}:
            CHARACTERS[_c] = (_place, _among, _pair[0], _pair[-1], _group[0][0])
# the letters that are filed as their plain letter TWICE: the German sharp
# s is 'ss', as a German dictionary files it (the stylesheet's
# %index-doubled%)
DOUBLED = '\u00DF'
SIGNS = '!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~'


def squeezed(text):
    """A text with every run of white space one space, and none at its ends."""
    return re.sub(r'[ \t\n\r]+', ' ', text).strip(' ')


def filing_key(text, by_letters=True):
    """What a text is filed by: (places, marks, capitals, signs), and its head."""
    places, among, cases, signs, head = [], [], [], [], None
    for c in text:
        known = CHARACTERS.get(c)
        sign = 0 if known else SIGNS.find(c) + 1
        if known and c == ' ':
            if by_letters and not places:
                continue
            places.append(known[0]); among.append(0); cases.append(0)
        elif known and c in DOUBLED:
            places += [known[0], known[0]]; among += [known[1], 0]; cases += [0, 0]
            if head is None:
                head = CHARACTERS[known[4]][3]
        elif known:
            places.append(known[0]); among.append(known[1])
            cases.append(1 if c == known[3] and c != known[2] else 0)
            if head is None:
                head = '0' if known[2] == known[3] else CHARACTERS[ALPHABET[known[0]][0][0]][3]
        elif sign > 0 and by_letters:
            signs.append(sign)
        elif sign > 0:
            places.append(sign - 1000); among.append(0); cases.append(0)
            if head is None:
                head = ''
        else:
            places.append(9999); among.append(0); cases.append(0)
            if head is None:
                head = c
    return (places, among, cases, signs), head or ''


def part_key(part, by_letters):
    """(key, head, text) of a part of a term: None, or (text, sortas, shape)."""
    if part is None:
        key, head = filing_key('', by_letters)
        return key, head, ''
    text = squeezed(part[0])
    sortas = squeezed(part[1]) if part[1] else ''
    key, head = filing_key(sortas or text, by_letters)
    if part[1] and filing_key(text, by_letters)[1] == '':
        head = ''
    return key, head, text


def arranged(entries, part):
    """The entries in the order of the index (the stylesheets' `arranged`)."""
    if part > 2 or len(entries) < 2:
        return entries
    ordered = sorted(entries, key=lambda entry: entry['keys'][part][0])
    out, start = [], 0
    while start < len(ordered):
        end = start + 1
        while end < len(ordered) and ordered[end]['keys'][part][0] == ordered[start]['keys'][part][0]:
            end += 1
        by_text = {}
        for entry in ordered[start:end]:
            by_text.setdefault(entry['keys'][part][2], []).append(entry)
        for group in by_text.values():
            out += arranged(group, part + 1)
        start = end
    return out


def places_of(term):
    if term['kind'] == 'endofrange' or term['see']:
        return 0
    return len(term['zone']) if term['zone'] else 1


def folded(text):
    """What tells two texts apart only by capitals, signs, marks or a plural ending, taken away."""
    out = ''
    for c in squeezed(text):
        known = CHARACTERS.get(c)
        if known:
            out += known[4]
        elif c in SIGNS:
            continue
        else:
            out += c.lower()
    out = squeezed(out)
    cut = re.sub(r'[es]+$', '', re.sub(r'ies$', 'y', out))
    return cut or out or squeezed(text)


def unique(texts):
    out = []
    for text in texts:
        if text and text not in out:
            out.append(text)
    return out


def index_of(terms, by_letters=True):
    """The lines of the index and what is wrong with it (web/filing.mjs, `index_of`)."""
    entries = []
    for term in terms:
        if term['kind'] == 'endofrange':
            continue
        keys = [part_key(term[name], by_letters) for name in ('primary', 'secondary', 'tertiary')]
        if keys[0][2] == '':
            continue
        entries.append({'term': term, 'keys': keys})
    # how the terms write what a line is filed under: the shapes, in the order of the document
    forms = {}
    for entry in entries:
        texts = []
        for name in ('primary', 'secondary', 'tertiary'):
            part = entry['term'][name]
            text = squeezed(part[0]) if part else ''
            if text == '':
                break
            texts.append(text)
            form = forms.setdefault(tuple(texts), {'shapes': [], 'part': part})
            if part[2] not in form['shapes']:
                form['shapes'].append(part[2])
            # (shown, and looked for, as a marked-up term of it writes it)
            if part[2] != text and form['part'][2] == text:
                form['part'] = part
    groups = []
    for entry in arranged(entries, 0):
        if groups and all(groups[-1][0]['keys'][k][2] == entry['keys'][k][2] for k in range(3)):
            groups[-1].append(entry)
        else:
            groups.append([entry])
    lines = []

    def line(level, texts, group, of):
        own = [entry['term'] for entry in group]
        lines.append({
            'level': level, 'texts': texts, 'head': None, 'terms': own, 'of': of, 'under': 0, 'wrong': [],
            'shapes': forms[tuple(texts)]['shapes'] if tuple(texts) in forms else [],
            'part': forms[tuple(texts)]['part'] if tuple(texts) in forms else None,
            'places': sum(places_of(term) for term in own),
            'ranges': sum(1 for term in own if term['kind'] == 'startofrange'),
            'preferred': sum(1 for term in own if term['preferred'] and places_of(term) > 0),
            'sees': unique(squeezed(term['see']) if term['see'] else '' for term in own),
            'seealsos': unique(squeezed(text) for term in own if not term['see'] for text in term['seealso']),
        })
        up = of
        while up >= 0:
            lines[up]['under'] += 1
            up = lines[up]['of']
        return len(lines) - 1

    letter, start = None, 0
    while start < len(groups):
        end = start + 1
        while end < len(groups) and groups[end][0]['keys'][0][2] == groups[start][0]['keys'][0][2]:
            end += 1
        first = groups[start][0]
        alone = first['keys'][1][2] == ''
        head = line(0, [first['keys'][0][2]], groups[start] if alone else [], -1)
        said = {'': 'Symbols', '0': 'Numbers'}.get(first['keys'][0][1], first['keys'][0][1])
        if said != letter:
            lines[head]['head'] = letter = said
        before, second = None, -1
        for group in groups[start + 1 if alone else start:end]:
            e = group[0]
            third = e['keys'][2][2] != ''
            if before is None or e['keys'][1][2] != before['keys'][1][2]:
                second = line(1, [e['keys'][0][2], e['keys'][1][2]], [] if third else group, head)
            if third:
                line(2, [e['keys'][0][2], e['keys'][1][2], e['keys'][2][2]], group, second)
            before = e
        start = end

    # ---- what is wrong with it
    wrong = []

    def say(kind, at, what=''):
        said = (', '.join(lines[at]['texts']) if at >= 0 else '') + ((': ' if at >= 0 else '') + what if what else '')
        wrong.append((kind, at, said))
        if at >= 0 and kind not in lines[at]['wrong']:
            lines[at]['wrong'].append(kind)

    known = set()
    for l in lines:
        known.add(', '.join(l['texts']))
        if l['level'] == 0:
            known.add(l['texts'][0])

    def alike(some):
        by = {}
        for at in some:
            by.setdefault(folded(lines[at]['texts'][lines[at]['level']]), []).append(at)
        for same in by.values():
            if len(same) > 1:
                for at in same:
                    say('alike', at, ' | '.join(lines[other]['texts'][lines[other]['level']] for other in same if other != at))

    primaries = []
    for at, l in enumerate(lines):
        if len(l['shapes']) > 1:
            say('marked', at, ' and '.join(l['shapes']))
        if l['places'] > MOST_PLACES:
            say('many', at, '%d places' % l['places'])
        if l['sees'] and l['places'] > 0:
            say('both', at, 'see ' + '; '.join(l['sees']))
        for word, targets in (('see', l['sees']), ('see also', l['seealsos'])):
            for target in targets:
                if target not in known and squeezed(target.split(',')[0]) not in known:
                    say('nowhere', at, '%s %s' % (word, target))
        if l['level'] != 0:
            continue
        primaries.append(at)
        seconds = []
        k = at + 1
        while k < len(lines) and lines[k]['level'] > 0:
            if lines[k]['level'] == 1:
                seconds.append(k)
            k += 1
        if len(seconds) > MOST_SECONDARIES:
            say('crowded', at, '%d secondaries' % len(seconds))
        if len(seconds) == 1:
            say('alone', seconds[0])
        if seconds and l['places'] > 0 and not (l['places'] == 1 and l['preferred'] == 1):
            say('beside', at, '%d of its own, %d %s' % (l['places'], len(seconds), 'secondary' if len(seconds) == 1 else 'secondaries'))
        alike(seconds)
    alike(primaries)
    begun, ended = {}, set()
    for term in terms:
        if term['kind'] == 'endofrange':
            ended.add(term['startref'] or '')
        elif term['kind'] == 'startofrange' and term['id']:
            begun[term['id']] = term
    line_of = {}
    for at, l in enumerate(lines):
        for term in l['terms']:
            line_of[id(term)] = at
    for term in terms:
        if term['kind'] == 'startofrange' and not (term['id'] and term['id'] in ended):
            say('range', line_of.get(id(term), -1), 'the range %s never ends' % term['id'] if term['id'] else 'a range without a name never ends')
        if term['kind'] == 'endofrange' and (term['startref'] or '') not in begun:
            say('range', -1, 'the end of a range %s that never begins' % (term['startref'] or 'without a name'))
    wrong.sort(key=lambda w: len(lines) if w[1] < 0 else w[1])
    return lines, wrong


def index_lines(lines):
    """The index as it reads, a line each (web/filing.mjs, `index_lines`)."""
    out = []
    for l in lines:
        more = [str(l['places'])] if l['places'] > 0 else []
        more += ['see ' + text for text in l['sees']] + ['see also ' + text for text in l['seealsos']]
        out.append('    ' * l['level'] + l['texts'][l['level']] + ('  [%s]' % '; '.join(more) if more else ''))
    return out


# ---- where the words of an entry stand in a text (web/filing.mjs)

VARIANTS, CAPITALS = {}, {}
for _group in ALPHABET:
    VARIANTS[_group[0][0]] = ''.join(_group)
    CAPITALS[_group[0][0]] = ''.join(_pair[-1] for _pair in _group)
GERMAN_ENDINGS = ['ern', 'en', 'er', 'em', 'es', 'e', 'n', 's']
STOPS = set(('a an and are as at be by for from in into is it its no not of on or over than that the these this those to under with '
             'als am an auf aus bei das dem den der des die ein eine einem einen einer eines fuer fur im in ist mit nach nicht oder sind und unter vom von zu zum zur uber').split(' '))
EDGE, OWNED, APART = r'[^\W_]', "(?:['\u2019]s?)?", r'[\s\u00A0\-\u2010\u2011/]+'


def searched(text):
    """What a text is compared by: its letters and digits, small and without marks, a space for every sign."""
    out = ''
    for c in squeezed(text):
        known = CHARACTERS.get(c)
        out += known[4] if known else ' ' if c in SIGNS else c.lower()
    return squeezed(out)


def like(form, capital=False):
    """A pattern for a word written in plain small letters: small or capital, with or without a mark."""
    out = ''
    for i, c in enumerate(form):
        every = (CAPITALS if capital and i == 0 else VARIANTS).get(c)
        if every:
            out += '[%s]' % every
        elif c.upper() != c and len(c.upper()) == 1:
            out += '[%s%s]' % ('' if capital and i == 0 else re.escape(c), re.escape(c.upper()))
        else:
            out += re.escape(c)
    return out


def forms_of(word, german=False):
    """The forms of a word as far as a rule without a dictionary goes (web/filing.mjs, `forms_of`)."""
    w = searched(word).replace(' ', '')
    out = [w]

    def add(form):
        if form not in out:
            out.append(form)
    if len(w) < 3 or re.search(r'\d', w):
        return out
    bases = [w]
    if german:
        for end in GERMAN_ENDINGS:
            if w.endswith(end) and len(w) - len(end) >= 3 and w[:-len(end)] not in bases:
                bases.append(w[:-len(end)])
        for base in bases:
            add(base)
            for end in GERMAN_ENDINGS:
                add(base + end)
        return out
    if len(w) > 4 and w.endswith('ies'):
        bases.append(w[:-3] + 'y')
    elif len(w) > 4 and re.search(r'(?:s|x|z|ch|sh)es$', w):
        bases.append(w[:-2])
    elif len(w) > 3 and w.endswith('s') and not re.search(r'(?:ss|us|is)$', w):
        bases.append(w[:-1])
    for base in bases:
        add(base)
        add(base + 's')
        if re.search(r'(?:s|x|z|ch|sh|o)$', base):
            add(base + 'es')
        if re.search(r'[^aeiou]y$', base):
            add(base[:-1] + 'ies')
            add(base[:-1] + 'ied')
        if base.endswith('e'):
            add(base + 'd')
            add(base[:-1] + 'ing')
        else:
            add(base + 'ed')
            add(base + 'ing')
        if re.search(r'[^aeiou][aeiou][^aeiouwxy]$', base):
            add(base + base[-1] + 'ed')
            add(base + base[-1] + 'ing')
    return out


def whole(words, german):
    """The pattern of words one behind the other, each in its forms."""
    def word_like(word):
        capital = german and unicodedata.category(word[0]) == 'Lu'
        forms = sorted(forms_of(word, german), key=lambda form: (-len(form), form))
        return '(?:%s)' % '|'.join(like(form, capital) for form in forms)
    return re.compile('(?<!%s)%s(?!%s)' % (EDGE, (OWNED + APART).join(word_like(word) for word in words), EDGE))


def looked_for(part, text, german):
    """What a part of a term is looked for by: (kind, said, mark, whole, words)."""
    runs = part[3] if part else []
    marked = [k for k, run in enumerate(runs) if run[1]]
    if marked:
        name = ''.join(run[0] for run in runs[marked[0]:marked[-1] + 1]).strip()
        if name:
            return ('name', name, runs[marked[0]][1][-1], re.compile(r'(?<![\w\-])%s(?![\w\-])' % re.escape(name)), [])
    every = squeezed(text)
    said = re.sub(r"['\u2019]s(?![^\W_])", '', re.sub(r'\s*\([^()]*\)$', '', every) or every)
    words = re.findall(r'[^\W_]+', said)
    telling = [word for word in words if searched(word) not in STOPS]
    return ('words', said, '', whole(words, german) if words else None,
            [whole([word], german) for word in telling] if telling else [whole(words, german)] if words else [])


def sought(lines, at, german=False):
    """What a line of the index is looked for by in the text: its parts, the primary first; None for nothing."""
    levels = []
    while at >= 0:
        levels.insert(0, lines[at])
        at = lines[at]['of']
    parts = [looked_for(l['part'], l['texts'][l['level']], german) for l in levels]
    return parts if all(part[3] for part in parts) else None


SENTENCE_END = re.compile('[.!?\u2026]["\'\u201D\u2019)\\]]*\\s+(?=["\'\u201C\u2018(\\[]*(.))', re.S)


def sentence_at(text, at):
    """The sentence around an offset of a text: where it begins and ends."""
    start, end = 0, len(text)
    for m in SENTENCE_END.finditer(text):
        category = unicodedata.category(m.group(1))
        if category != 'Lu' and not category.startswith('N'):
            continue
        if m.end() <= at:
            start = m.end()
        elif m.start() >= at:
            end = m.end()
            break
    return start, end


def stands(parts, text, marked):
    """Where what is sought stands in the text of a paragraph: [(from, to, also)] (web/filing.mjs, `stands`)."""
    first, out, done = parts[0], [], -1

    def there(part, at):
        # (a name where the text marks it up so; a notion where it marks no name up)
        return marked(at, part[2]) if part[2] else not marked(at, '')
    for m in first[3].finditer(text):
        if m.start() < done or not there(first, m.start()):
            continue
        also = []
        if len(parts) > 1:
            start, end = sentence_at(text, m.start())
            said, every = text[start:end], True
            for part in parts[1:]:
                for pattern in ([part[3]] if part[0] == 'name' else part[4]):
                    found = next((x for x in pattern.finditer(said) if there(part, start + x.start())), None)
                    if not found:
                        every = False
                        break
                    also.append((start + found.start(), start + found.end()))
                if not every:
                    break
            if not every:
                continue
            done = end
        out.append((m.start(), m.end(), also))
    return out


def sentence_of(text, hit, before=90, behind=130):
    """The sentence a place stands in, as a line: what was found between two asterisks (`sentence_of`, `place_line`)."""
    start, end = sentence_at(text, hit[0])
    marks = sorted(((a, b) for a, b in [(hit[0], hit[1])] + list(hit[2]) if a >= start and b <= end), key=lambda mark: mark[0])
    out, at = [], start
    for a, b in marks:
        if a < at:
            continue
        if a > at:
            out.append([text[at:a], False])
        out.append([text[a:b], True])
        at = b
    if at < end:
        out.append([text[at:end], False])
    for piece in out:
        piece[0] = re.sub(r'\s+', ' ', piece[0].replace('\uFFFC', ''))
    head, tail = out[0], out[-1]
    if not head[1]:
        head[0] = head[0][1:] if head[0].startswith(' ') else head[0]
        if len(head[0]) > before:
            cut = head[0][len(head[0]) - before:]
            head[0] = '\u2026' + cut[cut.find(' ') + 1:]
    if not tail[1]:
        tail[0] = tail[0][:-1] if tail[0].endswith(' ') else tail[0]
        if len(tail[0]) > behind:
            cut = tail[0][:behind]
            tail[0] = cut[:cut.rfind(' ') if cut.rfind(' ') > 0 else behind] + '\u2026'
    return ''.join('*%s*' % piece[0] if piece[1] else piece[0] for piece in out if piece[0])


TITLES = {'title', 'subtitle', 'titleabbrev', 'info'}
# the elements a name is marked up with in a text and in its index
NAMES = {'function', 'parameter', 'option', 'literal', 'code', 'tag', 'envar', 'filename', 'command', 'keycap', 'varname', 'constant', 'classname', 'methodname',
         'type', 'property', 'symbol', 'token', 'markup', 'systemitem', 'package', 'application', 'guilabel', 'guibutton', 'guimenu', 'guimenuitem'}
VERBATIM = {'programlisting', 'screen', 'literallayout', 'synopsis'}
TOKEN = re.compile(r'<!\[CDATA\[.*?\]\]>|<\?.*?\?>|<!DOCTYPE[^\[>]*(?:\[.*?\])?\s*>'
                   r'|<(/?)([^\s<>/=]+)((?:\s+[^\s=<>/]+\s*=\s*(?:"[^"]*"|\'[^\']*\'))*)\s*(/?)>|[^<]+|<', re.S)


def paragraphs_in(text, term='indexterm'):
    """The paragraphs of a text and where its index terms stand (web/terms.mjs, `paragraphs_in`).

    A paragraph is an element that takes text in one that takes none; what
    takes text is what has some of its own somewhere in the text.
    (paragraphs, terms, language): a paragraph is a dict with `text`, its
    `pieces` [(start, names)] -- the elements a piece of it is in --,
    `order`, `skip`, `heading` and `ids` (those of the elements it is
    in); a term (paragraph or None, order); the language its first
    element says.
    """
    tokens = [m for m in TOKEN.finditer(text)]
    takes, stack = set(), []
    for m in tokens:
        if m.group(2) is None:
            if stack and not m.group(0).startswith('<') and m.group(0).strip():
                takes.add(stack[-1])
        elif m.group(1):
            if stack:
                stack.pop()
        elif not m.group(4):
            stack.append(m.group(2))
    paragraphs, terms, waiting, stack, order, language = [], [], [], [], 0, None

    def close():
        frame = stack.pop()
        paragraph = frame['paragraph']
        if paragraph is None or paragraph['frame'] is not frame:
            return
        paragraph['text'] = ''.join(paragraph['said'])
        if frame['name'] in TITLES:
            of = frame['parent']
            while of and of['name'] in TITLES:
                of = of['parent']
            if of and of['heading'] == '':
                of['heading'] = squeezed(paragraph['text'].replace('\uFFFC', ' '))

    def add(paragraph, said, frame):
        paragraph['pieces'].append((paragraph['length'], frame))
        paragraph['said'].append(said)
        paragraph['length'] += len(said)

    for m in tokens:
        top = stack[-1] if stack else None
        if m.group(2) is None:
            raw = m.group(0)
            if raw.startswith('<![CDATA['):
                raw = raw[9:-3]
            elif raw.startswith('<'):
                continue
            else:
                raw = resolved(raw)
            if top and top['paragraph'] is not None and not top['dead'] and (not top['paragraph']['skip'] or top['paragraph']['name'] in TITLES):
                add(top['paragraph'], raw, top)
            continue
        if m.group(1):
            if stack:
                close()
            continue
        name, parent, text_in = m.group(2), top, m.group(2) in takes
        frame = {'name': name, 'parent': parent, 'id': '', 'heading': '', 'paragraph': None, 'text': text_in,
                 'dead': bool(parent and parent['dead']), 'unsaid': bool(parent and parent['unsaid']) or (not text_in and name in TITLES)}
        if 'id=' in m.group(3):
            frame['id'] = attribute('xml:id', m.group(3)) or attribute('id', m.group(3)) or ''
        if parent is None and language is None:
            language = attribute('xml:lang', m.group(3)) or attribute('lang', m.group(3)) or ''
        if name == term:
            terms.append([parent['paragraph'] if parent else None, order])
            order += 1
            if terms[-1][0] is None and parent:
                waiting.append((len(terms) - 1, parent))
            frame['paragraph'] = parent['paragraph'] if parent else None
            frame['dead'] = True
        elif frame['dead']:
            pass
        elif text_in and parent and parent['text'] and parent['paragraph'] is not None:
            frame['paragraph'] = parent['paragraph']
            if name in VERBATIM and not frame['paragraph']['skip']:
                frame['dead'] = True
                add(frame['paragraph'], '\uFFFC', parent)
        elif text_in:
            frame['paragraph'] = {'name': name, 'frame': frame, 'text': '', 'said': [], 'pieces': [], 'length': 0, 'order': order,
                                  'skip': name in TITLES or name in VERBATIM or frame['unsaid']}
            order += 1
            paragraphs.append(frame['paragraph'])
            frame['dead'] = name in VERBATIM
            for k, of in waiting:
                up = parent
                while up:
                    if up is of:
                        terms[k][0] = frame['paragraph']
                        break
                    up = up['parent']
            del waiting[:]
        elif parent and parent['paragraph'] is not None:
            add(parent['paragraph'], '\uFFFC', parent)
        stack.append(frame)
        if m.group(4):
            close()
    return paragraphs, terms, language or ''


def unindexed(terms, lines, at, text):
    """The places where the words of a line of the index stand and no term of it does (web/terms.mjs, `unindexed`).

    A line each: the heading of the section, a tab, the sentence with what
    was found between asterisks, and where it stands more than once in
    the paragraph a tab and "+n".
    """
    paragraphs, where, language = paragraphs_in(text)
    if len(where) != len(terms):
        raise ValueError('the index terms were not all found again in the text')
    parts = sought(lines, at, re.match(r'de(?:[-_]|$)', language, re.I) is not None)
    if parts is None:
        return []
    own = list(lines[at]['terms'])
    for k in range(at + 1, len(lines)):
        if lines[k]['level'] <= lines[at]['level']:
            break
        own += lines[k]['terms']
    number = {id(term): k for k, term in enumerate(terms)}
    inside, ranges, zones = set(), [], set()
    for term in own:
        k = number[id(term)]
        if where[k][0] is not None:
            inside.add(id(where[k][0]))
        if term['kind'] == 'startofrange' and term['id']:
            end = next((n for n, other in enumerate(terms) if other['kind'] == 'endofrange' and other['startref'] == term['id']), -1)
            if end >= 0:
                ranges.append((where[k][1], where[end][1]))
        zones.update(term['zone'])
    out = []
    for paragraph in paragraphs:
        if paragraph['skip'] or not paragraph['text']:
            continue
        starts = [start for start, _ in paragraph['pieces']]

        def marked(offset, name, paragraph=paragraph, starts=starts):
            low, high = 0, len(starts) - 1
            while low < high:
                mid = (low + high + 1) // 2
                if starts[mid] <= offset:
                    low = mid
                else:
                    high = mid - 1
            frame = paragraph['pieces'][low][1]
            while frame is not None and frame is not paragraph['frame']['parent']:
                if frame['name'] in NAMES if name == '' else frame['name'] == name:
                    return True
                frame = frame['parent']
            return False
        hits = stands(parts, paragraph['text'], marked)
        if not hits:
            continue
        zoned, frame = False, paragraph['frame']
        while frame and zones and not zoned:
            zoned = frame['id'] != '' and frame['id'] in zones
            frame = frame['parent']
        if id(paragraph) in inside or zoned or any(a < paragraph['order'] < b for a, b in ranges):
            continue
        heading, frame = '', paragraph['frame']['parent']
        while frame and heading == '':
            heading, frame = frame['heading'], frame['parent']
        out.append('%s\t%s%s' % (heading, sentence_of(paragraph['text'], hits[0]), '\t+%d' % (len(hits) - 1) if len(hits) > 1 else ''))
    return out


# ---- the files

COMMENT = re.compile(r'<!--.*?-->', re.S)
ENTITY = re.compile(r'<!ENTITY\s+([^\s%]+)\s+SYSTEM\s+(?:"([^"]*)"|\'([^\']*)\')\s*>')
TERM = re.compile(r'<indexterm\b([^>]*?)(?:/>|>(.*?)</indexterm\s*>)', re.S)
BOOK = re.compile(r'<book\b([^>]*)>(.*?)</book\s*>', re.S)
NAMED = {'amp': '&', 'lt': '<', 'gt': '>', 'quot': '"', 'apos': "'"}


def resolved(text):
    """A text with its references resolved: the five of XML and the numbered ones."""
    def one(m):
        name = m.group(1)
        if name.startswith('#x') or name.startswith('#X'):
            return chr(int(name[2:], 16))
        if name.startswith('#'):
            return chr(int(name[1:]))
        return NAMED.get(name, m.group(0))
    return re.sub(r'&(#[xX][0-9a-fA-F]+|#[0-9]+|[A-Za-z][\w.-]*);', one, text)


def plain(text):
    """The text of a piece of markup: without its tags, its references resolved."""
    return resolved(re.sub(r'<[^>]*>', '', text))


def shape(inner):
    """A part as it is written, without the attributes of its markup: its text where it has none."""
    return squeezed(resolved(re.sub(r'<([^\s<>/]+)(?:\s[^<>]*?)?(/?)>', r'<\1\2>', inner)))


def attribute(name, attributes):
    m = re.search(r'(?:^|\s)%s\s*=\s*(?:"([^"]*)"|\'([^\']*)\')' % re.escape(name), attributes)
    return None if not m else plain(m.group(1) if m.group(1) is not None else m.group(2))


def runs_in(inner):
    """The text of a part piece by piece, each with the names of the elements around it from the outermost in."""
    runs, stack = [], []
    for m in re.finditer(r'<(/?)([^\s<>/]+)((?:\s[^<>]*?)?)(/?)>|[^<]+', inner):
        if m.group(2) is None:
            text = re.sub(r'[ \t\n\r]+', ' ', resolved(m.group(0)))
            if runs and runs[-1][1] == stack:
                runs[-1][0] += text
            else:
                runs.append([text, list(stack)])
        elif m.group(1):
            if stack:
                stack.pop()
        elif not m.group(4):
            stack.append(m.group(2))
    for k in range(1, len(runs)):
        if runs[k - 1][0].endswith(' ') and runs[k][0].startswith(' '):
            runs[k][0] = runs[k][0][1:]
    if runs:
        runs[0][0] = runs[0][0][1:] if runs[0][0].startswith(' ') else runs[0][0]
        runs[-1][0] = runs[-1][0][:-1] if runs[-1][0].endswith(' ') else runs[-1][0]
    return [run for run in runs if run[0] != '']


def parts(name, body):
    """The elements of a name in a term: [(text, sortas, shape, runs)]."""
    out = []
    for m in re.finditer(r'<%s\b([^>]*?)(?:/>|>(.*?)</%s\s*>)' % (name, name), body, re.S):
        out.append((plain(m.group(2) or ''), attribute('sortas', m.group(1)), shape(m.group(2) or ''), runs_in(m.group(2) or '')))
    return out


def read(path, seen, read_files):
    """The text of a file without its comments, the files it names as entities in their places."""
    real = os.path.realpath(path)
    if real in seen:
        return ''
    try:
        with open(path, encoding='utf-8') as f:
            text = f.read()
    except (OSError, UnicodeDecodeError) as error:
        sys.stderr.write('index.py: %s is not read: %s\n' % (path, error))
        return ''
    read_files.add(real)
    text = COMMENT.sub('', text)
    named = {m.group(1): m.group(2) if m.group(2) is not None else m.group(3) for m in ENTITY.finditer(text)}
    if not named:
        return text
    here = os.path.dirname(path)

    def included(m):
        if m.group(1) not in named:
            return m.group(0)
        return read(os.path.join(here, named[m.group(1)]), seen | {real}, read_files)
    return re.sub(r'&([A-Za-z_][\w.-]*);', included, text)


def terms_of(text, where):
    out = []
    for m in TERM.finditer(text):
        attributes, body = m.group(1), m.group(2) or ''
        first = lambda name: (parts(name, body) or [None])[0]
        see = first('see')
        zone = attribute('zone', attributes)
        out.append({
            'primary': first('primary'), 'secondary': first('secondary'), 'tertiary': first('tertiary'),
            'see': see[0] if see and squeezed(see[0]) else None,
            'seealso': [part[0] for part in parts('seealso', body) if squeezed(part[0])],
            'kind': attribute('class', attributes) if attribute('class', attributes) in ('startofrange', 'endofrange') else '',
            'id': attribute('xml:id', attributes) or attribute('id', attributes),
            'startref': attribute('startref', attributes),
            'preferred': attribute('significance', attributes) == 'preferred',
            'zone': zone.split() if zone else [],
            'where': where,
        })
    return out


def books_of(text):
    """The books of a set: [(xml:id or its place, title, text)]; none where
    the text is no set of books."""
    if not re.search(r'<set\b', text):
        return []
    out = []
    for n, m in enumerate(BOOK.finditer(text)):
        title = re.search(r'<title\b[^>]*>(.*?)</title\s*>', m.group(2), re.S)
        out.append((attribute('xml:id', m.group(1)) or attribute('id', m.group(1)) or 'book-%d' % (n + 1),
                    squeezed(plain(title.group(1))) if title else '', m.group(2)))
    return out


def summary(through, terms, lines, wrong, full):
    primaries = [l for l in lines if l['level'] == 0]
    print('files %d, index terms %d, lines %d (primaries %d), places %d, see and see also %d' % (
        through, len(terms), sum(1 for l in lines if l['terms']), len(primaries),
        sum(l['places'] for l in lines), sum(len(l['sees']) + len(l['seealsos']) for l in lines)))
    one = 0
    for at, l in enumerate(lines):
        if l['level'] == 0 and l['places'] + sum(lines[k]['places'] for k in range(at + 1, at + 1 + l['under'])) <= 1:
            one += 1
    print('primaries with one place in all: %d of %d' % (one, len(primaries)))
    said = {
        'many': 'lines with more than %d places (a reader gives up: secondaries that say which, a range, or only the places that matter)' % MOST_PLACES,
        'crowded': 'primaries with more than %d secondaries' % MOST_SECONDARIES,
        'alone': 'a secondary alone under its primary',
        'beside': 'a primary with places of its own beside its secondaries (other than the one preferred)',
        'both': 'a line that refers to another entry and has places of its own',
        'alike': 'lines that differ only in capitals, signs or an ending',
        'nowhere': 'see and see also that lead to no entry',
        'range': 'ranges that do not end, or end without a beginning',
        'marked': 'lines whose terms do not write them alike (with markup and without, or in another element)',
    }
    for kind, title in said.items():
        rows = [text for k, _, text in wrong if k == kind]
        print('\n%s: %d' % (title, len(rows)))
        for row in rows[:40]:
            print('  ' + row)
        if len(rows) > 40:
            print('  ... %d more' % (len(rows) - 40))
    if full:
        print('\nthe index')
        for l, text in zip(lines, index_lines(lines)):
            if l['head'] is not None:
                print('\n' + l['head'])
            # (what a term of the line marks up, between backticks)
            own = l['texts'][l['level']]
            written = next((s for s in l['shapes'] if s != own), own)
            if written != own:
                text = text.replace(own, re.sub(r'(?:</?[^<>]+>)+', '`', written), 1)
            print(text + ('   <-- ' + ', '.join(l['wrong']) if l['wrong'] else ''))


def main():
    asked = sys.argv[1:]
    # (the entry looked for stands behind --where, and may begin with a
    # sign; the ID of a book behind --book)
    entry = book = None
    if '--where' in asked and asked.index('--where') + 1 < len(asked):
        entry = asked.pop(asked.index('--where') + 1)
    if '--book' in asked and asked.index('--book') + 1 < len(asked):
        book = asked.pop(asked.index('--book') + 1)
    flags = {a for a in asked if a.startswith('--')}
    given = [a for a in asked if not a.startswith('--')]
    if (not given or flags - {'--full', '--by-signs', '--wrong', '--index', '--where', '--book'}
            or ('--where' in flags and entry is None) or ('--book' in flags and book is None)):
        sys.stderr.write(__doc__)
        return 2
    files = []
    for a in given:
        if os.path.isdir(a):
            for directory, _, names in sorted(os.walk(a)):
                files += [os.path.join(directory, name) for name in sorted(names) if name.endswith('.xml')]
        else:
            files.append(a)
    # (a file another one names as its entity is read there, once: those
    # that name files first)
    texts, through, heads = [], set(), []
    for path in files:
        try:
            with open(path, encoding='utf-8') as f:
                heads.append((0 if ENTITY.search(COMMENT.sub('', f.read())) else 1, path))
        except (OSError, UnicodeDecodeError):
            heads.append((1, path))
    for _, path in sorted(heads, key=lambda pair: pair[0]):
        if os.path.realpath(path) in through:
            continue
        reached = set()
        text = read(path, frozenset(), reached)
        through |= reached
        texts.append((path, text))
    texts.sort(key=lambda pair: files.index(pair[0]))
    # what is one index: the books of a set each, where a file read is one;
    # else all that was read
    scopes = []
    for path, text in texts:
        for name, title, inner in books_of(text):
            scopes.append({'id': name, 'title': title, 'terms': terms_of(inner, path), 'text': inner})
    if scopes:
        if book is not None:
            scopes = [scope for scope in scopes if scope['id'] == book]
            if not scopes:
                sys.stderr.write('index.py: no book of the set has the ID "%s"\n' % book)
                return 1
    else:
        if book is not None:
            sys.stderr.write('index.py: --book %s, and what was read is no set of books (name the document of the set)\n' % book)
            return 1
        terms = []
        for path, text in texts:
            terms += terms_of(text, path)
        scopes = [{'id': None, 'title': '', 'terms': terms, 'text': '\n'.join(text for _, text in texts)}]
    # (one index is said as it always was; several each under its line)
    several = len(scopes) > 1
    for scope in scopes:
        scope['lines'], scope['wrong'] = index_of(scope['terms'], '--by-signs' not in flags)
        scope['head'] = '== %s (%s)' % (scope['title'], scope['id'])

    if '--where' in flags:
        found = []
        for scope in scopes:
            at = next((k for k, l in enumerate(scope['lines']) if ', '.join(l['texts']) == squeezed(entry)), -1)
            if at >= 0:
                found.append((scope, at))
        if not found:
            sys.stderr.write('index.py: the index has no line "%s" (a line is named as --index says it, one under a primary with the primary and a comma before it)\n' % entry)
            return 1
        for scope, at in found:
            places = unindexed(scope['terms'], scope['lines'], at, scope['text'])
            if several:
                print(scope['head'])
            if places:
                print('\n'.join(places))
        return 0

    if '--wrong' in flags or '--index' in flags:
        for scope in scopes:
            if '--wrong' in flags:
                for kind, _, said in scope['wrong']:
                    print('%s\t%s' % (kind, said) + ('\t' + scope['id'] if several else ''))
            if '--index' in flags:
                if several:
                    print(scope['head'])
                print('\n'.join(index_lines(scope['lines'])))
        return 0

    for n, scope in enumerate(scopes):
        if several:
            print(('\n' if n else '') + scope['head'])
        summary(len(through), scope['terms'], scope['lines'], scope['wrong'], '--full' in flags)
    return 0


if __name__ == '__main__':
    sys.exit(main())
