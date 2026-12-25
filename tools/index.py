#!/usr/bin/env python3
"""What the index of a DocBook text is like, read from its files.

    tools/index.py [--full] [--by-signs] <file or directory> ...
    tools/index.py --wrong | --index     <file or directory> ...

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

WHAT IT DOES NOT KNOW. The files are read with regular expressions, not
by a parser: a term in a comment is left out, one in a marked section or
in CDATA is not told from one in the text; of the entities only the five
of XML, the numbered ones, and a file a document names as an entity of
its own (`<!ENTITY chapter SYSTEM "chapter.xml">`, read where `&chapter;`
stands, so the terms are in the order of the document) are resolved --
any other stands in a term as it is written. An index of a `type` and a
term's `type` are not looked at: every term is a line. A zone is as many
places as it names IDs, whether the document has them or not. The number
of a page is not known here: a "place" is a term, and two terms on one
page are two. Only the standard library.
"""
import os
import re
import sys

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
            shapes = forms.setdefault(tuple(texts), [])
            if part[2] not in shapes:
                shapes.append(part[2])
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
            'shapes': forms.get(tuple(texts), []),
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


# ---- the files

COMMENT = re.compile(r'<!--.*?-->', re.S)
ENTITY = re.compile(r'<!ENTITY\s+([^\s%]+)\s+SYSTEM\s+(?:"([^"]*)"|\'([^\']*)\')\s*>')
TERM = re.compile(r'<indexterm\b([^>]*?)(?:/>|>(.*?)</indexterm\s*>)', re.S)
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


def parts(name, body):
    """The elements of a name in a term: [(text, sortas, shape)]."""
    out = []
    for m in re.finditer(r'<%s\b([^>]*?)(?:/>|>(.*?)</%s\s*>)' % (name, name), body, re.S):
        out.append((plain(m.group(2) or ''), attribute('sortas', m.group(1)), shape(m.group(2) or '')))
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


def main():
    flags = {a for a in sys.argv[1:] if a.startswith('--')}
    given = [a for a in sys.argv[1:] if not a.startswith('--')]
    if not given or flags - {'--full', '--by-signs', '--wrong', '--index'}:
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
    terms = []
    for path, text in texts:
        terms += terms_of(text, path)
    lines, wrong = index_of(terms, '--by-signs' not in flags)

    if '--wrong' in flags or '--index' in flags:
        if '--wrong' in flags:
            for kind, _, said in wrong:
                print('%s\t%s' % (kind, said))
        if '--index' in flags:
            print('\n'.join(index_lines(lines)))
        return 0

    primaries = [l for l in lines if l['level'] == 0]
    print('files %d, index terms %d, lines %d (primaries %d), places %d, see and see also %d' % (
        len(through), len(terms), sum(1 for l in lines if l['terms']), len(primaries),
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
    if '--full' in flags:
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
    return 0


if __name__ == '__main__':
    sys.exit(main())
