#!/usr/bin/env python3
"""build.py [--check] [name ...], build.py --units <language> ... --
chapters from their templates:
src/<name>.xml -> chapters/<name>.xml, with every @@directive@@ replaced by
what the example files and the recorded outputs hold. The chapters are
those of the three books of the set, dazy-book.xml; a chapter of the set
in another language is <language>/<name>, src/de/start.xml ->
chapters/de/start.xml, and takes from the same examples.

  @@file <dir>/<file>@@            a file of the examples, whole
  @@flines <dir>/<file> <a> <b>@@  its lines a to b
  @@exp <dir>/<file>@@             what a command gave (examples/<dir>/expected/<file>)
  @@lines <dir>/<file> <a> <b>@@   lines a to b of that
  @@wexp ...@@, @@wlines ...@@     the same two, a line longer than a page
                                   is wide continued on the next, four
                                   columns further in

  @@parameters <id>@@              the parameters of the dazy stylesheets for
                                   DocBook, as docbook/dsssl/param.dsl of this
                                   repository defines them: a section for each
                                   of its groups (its id begins with <id>),
                                   and in it a list -- the names a comment
                                   stands over, what the comment says, the
                                   definitions as a listing that says its
                                   language, DSSSL
  @@parameters <id> <file> [<word>]@@
                                   the same of another file of parameters
                                   there (html-param.dsl); a group whose name
                                   begins with <word> ("HTML:") is titled
                                   without it
  @@readme <heading>@@             a section of docbook/dsssl/README.md, by
                                   its heading: its paragraphs, lists and
                                   tables as DocBook

The last two stand on a line of their own and give whole elements; the
others give text for a listing. What the last two give is English prose,
and a chapter of another language gets it in its language, from two files
that lie with that language's templates:

  src/<language>/parameters.txt    what the comments of param.dsl and
                                   html-param.dsl say, and the titles of
                                   their groups
  src/<language>/readme.txt        the paragraphs, items and cells of the
                                   README

A file is units, each one element of prose twice: the English text as the
stylesheets have it, and its translation, both in the notation of the
source. A unit is found by its English text, so a comment that changed has
no translation: the chapter that needs it is not made, and it is said
which unit is missing -- no English text comes into such a chapter.
--units <language> writes the two files anew: the units the English
chapters need, in the order of the books, each with the translation it
had, a unit that is new marked "???" (with the translation of the text
it was, where a comment changed a little), and those whose English is
gone in a list at the end. Only the translations are written by hand. A programlisting says its language
(language="dsssl", "xml", "dtd", "json", "javascript", "css", "html",
"sh") where it has one: a listing a template writes says it there, by
what the file is, and the pages of HTML then have its words in colours;
a screen says none. A chapter without a template is written by
hand and left alone. --check writes nothing and says which chapters are not
what their templates give (exit 1 if any) -- a chapter that takes from the
stylesheets is other when they changed: build it again. Asked of all
chapters, --check holds the files of units of every language (they are
what --units writes, every unit has a translation, and a translation
names the code its English names), and then runs the two checks beside
this script, which need no engine either: names.py (what the Developer's Guide marks up as a name
of the sources is one) and languages.py (a set in another language is the
English one chapter by chapter); what they say is shown, and a failure of
theirs is one of this.

The book is set with a copy of the outfit for DocBook in its directory,
docbook/, which is not in the repository. Where it is not there, the
chapters made, this script lays it (docbook/outfit.py of the repository);
--check does not."""
import re, sys, os, glob, subprocess, difflib
S = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EX = os.path.join(S, 'examples')
OUT = os.path.join(S, 'chapters')
SHEETS = os.path.join(os.path.dirname(S), 'docbook', 'dsssl')

def esc(t):
    return t.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')

def read(*path):
    with open(os.path.join(EX, *path), encoding='utf-8') as f:
        return f.read()

def sheets(name):
    with open(os.path.join(SHEETS, name), encoding='utf-8') as f:
        return f.read()

def wrapped(text, indent, width=76):
    """A paragraph's text in lines of the book's files."""
    lines, line = [], ''
    for word in text.split(' '):
        if line and len(indent) + len(line) + 1 + len(word) > width:
            lines.append(line)
            line = word
        else:
            line = word if not line else line + ' ' + word
    if line:
        lines.append(line)
    return ('\n' + indent).join(lines)

CODE = r"%[A-Za-z*-]+%|#[tf]\b|\(define [^()]*\)|(?<![A-Za-z])'[a-z][a-z-]+"

def prose(text):
    """What a comment of a stylesheet says, as the text of a paragraph."""
    text = esc(' '.join(text.split())).replace(' --, ', ', ').replace(' -- ', ' \u2013 ')
    return re.sub(CODE, lambda m: '<code>' + m.group(0) + '</code>', text)

SMALL = {'and', 'of', 'the', 'a', 'an', 'in', 'on', 'for', 'to'}

def titled(text):
    words = text.split()
    return ' '.join(w if n and w in SMALL else w[:1].upper() + w[1:] for n, w in enumerate(words))

def filed(name):
    """The index term of a parameter: its name, marked up as the list
    marks it, so that an index sets it in the typewriter face."""
    return f'<indexterm><primary><code>{esc(name)}</code></primary></indexterm>'

def english(kind, text, place):
    """What the stylesheets' files say is English: an English chapter takes
    it as it stands."""
    return text

def parameters(prefix, name='param.dsl', drop='', say=english):
    """A file of parameters (param.dsl) as sections: a section for each of
    its groups (a comment line of equal signs or dashes with the group's
    name -- without `drop` where it begins with that), and in it a list:
    the names a comment stands over, what the comment says, and the
    definitions as they are written. What is prose -- a group's title, a
    paragraph of a comment -- is asked of `say`, with its kind and where
    it stands: the text itself in English, its translation in a chapter
    of another language."""
    out, title, said, defines, para = [], None, [], [], []
    def flush_para():
        if para:
            said.append(' '.join(para))
            para.clear()
    def flush_group():
        flush_para()
        if title is None or not defines:
            # (what a group says before its first definition is said of the group)
            if title is not None:
                for text in said:
                    out.append('    <para>' + wrapped(prose(say('text', text, name + ': ' + title)), '      ', 70) + '</para>')
            said.clear(); defines.clear()
            return
        names = [m.group(1) for line in defines for m in [re.match(r'\(define \(?([^\s()]+)', line)] if m]
        if not names:
            raise SystemExit(name + ': lines that define nothing: ' + defines[0])
        if not out[-1].startswith(('    <variablelist>', '      </varlistentry>')):
            out.append('    <variablelist>')
        out.append('      <varlistentry>')
        out.extend(f'        <term><code>{esc(name)}</code>{filed(name)}</term>' for name in names)
        out.append('        <listitem>')
        for text in said:
            out.append('          <para>' + wrapped(prose(say('text', text, name + ': ' + ' '.join(names))), '            ', 64) + '</para>')
        out.append('          <programlisting language="dsssl">' + esc('\n'.join(defines)) + '</programlisting>')
        out.append('        </listitem>')
        out.append('      </varlistentry>')
        said.clear(); defines.clear()
    def close_list():
        if out and out[-1].startswith('      </varlistentry>'):
            out.append('    </variablelist>')
    seen = set()
    for line in sheets(name).split('\n'):
        head = re.match(r';; (?:={4,}|-{5,}) *(.+?) *$', line)
        if head:
            flush_group()
            close_list()
            if title is not None:
                out.append('  </section>')
            group = head.group(1)
            if drop and group.startswith(drop):
                group = group[len(drop):].strip()
            title = titled(group)
            slug = re.sub(r'[^a-z]+', '-', group.lower()).strip('-')
            if slug in seen:
                raise SystemExit(name + ' has two groups called ' + head.group(1))
            seen.add(slug)
            out.append(f'  <section xml:id="{prefix}-{slug}">')
            out.append(f'    <title>{esc(say("title", title, name))}</title>')
        elif line.startswith(';;'):
            if defines:
                flush_group()
            text = line[2:].strip()
            if text:
                para.append(text)
            else:
                flush_para()
        elif line.strip() == '':
            if defines:
                flush_group()
            elif said or para:
                # (a comment with an empty line under it is said of the group, not of a definition)
                flush_para()
                if title is not None:
                    close_list()
                    for text in said:
                        out.append('    <para>' + wrapped(prose(say('text', text, name + ': ' + title)), '      ', 70) + '</para>')
                said.clear()
        else:
            flush_para()
            if title is None:
                raise SystemExit(name + ' defines before its first group: ' + line)
            defines.append(line.rstrip())
    flush_group()
    close_list()
    if title is None:
        raise SystemExit(name + ' has no group (a comment line of equal signs or dashes with its name)')
    out.append('  </section>')
    return '\n'.join(out)

def inline(text):
    """A line of the README as the text of a paragraph."""
    # (what is set heavy or slanted may hold code: its marks are taken
    # first, as characters no text has)
    text = ' '.join(text.split())
    text = re.sub(r'\*\*(.+?)\*\*', '\x01\\1\x02', text)
    text = re.sub(r'(?<![\w*])\*([^*`]+)\*(?![\w*])', '\x03\\1\x04', text)
    parts = re.split(r'(`[^`]*`)', text)
    for n, part in enumerate(parts):
        if n % 2:
            parts[n] = '<code>' + esc(part[1:-1]) + '</code>'
        else:
            parts[n] = esc(part).replace(' --, ', ', ').replace(' -- ', ' \u2013 ')
    return (''.join(parts).replace('\x01', '<emphasis role="strong">').replace('\x02', '</emphasis>')
            .replace('\x03', '<emphasis>').replace('\x04', '</emphasis>'))

def readme(heading, say=english):
    """A section of the stylesheets' README, by its heading, as DocBook. A
    paragraph, an item of a list and a cell of a table are asked of `say`,
    as the prose of `parameters` is; a listing is taken as it is."""
    place = 'README.md: ' + heading
    lines = sheets('README.md').split('\n')
    try:
        start = lines.index('## ' + heading)
    except ValueError:
        raise SystemExit('README.md of the stylesheets has no section "' + heading + '"')
    body = []
    for line in lines[start + 1:]:
        if line.startswith('## '):
            break
        body.append(line)
    out, n = [], 0
    def para(text):
        out.append('  <para>' + wrapped(inline(say('text', text, place)), '    ', 72) + '</para>')
    while n < len(body):
        line = body[n]
        if line.strip() == '':
            n += 1
        elif line.startswith('|'):
            rows = []
            while n < len(body) and body[n].startswith('|'):
                rows.append([cell.strip() for cell in body[n].strip().strip('|').split('|')])
                n += 1
            if len(rows) < 3 or not all(re.fullmatch(r':?-+:?', cell) for cell in rows[1]):
                raise SystemExit('README.md: a table without its line of dashes under "' + heading + '"')
            cols = len(rows[0])
            out.append(f'  <informaltable>\n    <tgroup cols="{cols}">\n      <thead>\n        <row>')
            out.extend(f'          <entry>{inline(say("cell", cell, place))}</entry>' for cell in rows[0])
            out.append('        </row>\n      </thead>\n      <tbody>')
            for row in rows[2:]:
                row = ['\u2013' if cell == '--' else cell for cell in row]
                if len(row) != cols:
                    raise SystemExit('README.md: a row of a table has not the cells of its head: ' + ' | '.join(row))
                out.append('        <row>')
                out.extend(f'          <entry>{inline(say("cell", cell, place))}</entry>' for cell in row)
                out.append('        </row>')
            out.append('      </tbody>\n    </tgroup>\n  </informaltable>')
        elif line.startswith('- '):
            out.append('  <itemizedlist>')
            while n < len(body) and body[n].startswith('- '):
                item = [body[n][2:]]
                n += 1
                while n < len(body) and body[n].startswith('  ') and body[n].strip():
                    item.append(body[n])
                    n += 1
                out.append('    <listitem>\n      <para>' + wrapped(inline(say('text', ' '.join(item), place)), '        ', 68) + '</para>\n    </listitem>')
                while n < len(body) and body[n].strip() == '' and n + 1 < len(body) and body[n + 1].startswith('- '):
                    n += 1
            out.append('  </itemizedlist>')
        elif line.startswith('    '):
            code = []
            while n < len(body) and (body[n].startswith('    ') or body[n].strip() == ''):
                code.append(body[n][4:])
                n += 1
            out.append('  <programlisting>' + esc('\n'.join(code).strip('\n')) + '</programlisting>')
        elif line.startswith('#'):
            raise SystemExit('README.md: a heading inside the section "' + heading + '" is not taken')
        else:
            text = []
            while n < len(body) and body[n].strip() and not body[n].startswith(('|', '- ', '    ', '#')):
                text.append(body[n])
                n += 1
            para(' '.join(text))
    return '\n'.join(out)

# What the two directives take from the stylesheets is English prose, and a
# chapter of another language has it in its language: from two files that
# lie with that language's templates, src/<language>/parameters.txt (the
# comments of param.dsl and html-param.dsl) and src/<language>/readme.txt
# (the README). A file is units; a unit is one element of prose -- a title,
# a paragraph, an item of a list, a cell of a table -- twice: the English
# text as the stylesheets have it, and the text in the language, written in
# the notation of the source, so that it goes the way the English goes.
# A unit is found by its English text: a comment that changed has no
# translation, and nothing English comes into a chapter of the language.
TEXTS = {'parameters': 'parameters.txt', 'readme': 'readme.txt'}
MARK = re.compile(r'----- ([a-z]+) -----(?: (.*))?')
UNUSED = '===== no longer used ====='
OPEN, SAME = '???', '='

def spaced(text):
    return ' '.join(text.split())

def codes(source, text):
    """What a text names as code, in the notation of its source."""
    return set(re.findall(r'`[^`]*`', text) if source == 'readme' else re.findall(CODE, text))

def worded(source, text):
    """Has a text words? A cell that holds a name alone, or a number, is
    the same in every language and is no unit."""
    bare = re.sub(r'`[^`]*`', ' ', text) if source == 'readme' else re.sub(CODE, ' ', text)
    return any(c.isalpha() for c in bare)

def shown(source, language):
    return f'book/src/{language}/{TEXTS[source]}'

def named(kind, text, place=''):
    """A unit in a message: its kind, how it begins, where it stands."""
    return f'{kind} "{text if len(text) < 100 else text[:90].rstrip() + " ..."}"' + (f' ({place})' if place else '')

def units_read(source, language):
    """A file of units as (units, unused): a unit is its kind, its English
    text, the lines of its translation as they were written, and where
    the English stands. None where the file is not there."""
    try:
        with open(f'{S}/src/{language}/{TEXTS[source]}', encoding='utf-8') as f:
            lines = f.read().split('\n')
    except OSError:
        return None
    units, unused = [], []
    into, unit, half = units, None, None
    for n, line in enumerate(lines):
        line = line.rstrip()
        mark = MARK.fullmatch(line)
        if line == UNUSED:
            into, unit = unused, None
        elif mark and mark.group(1) == 'en':
            kind, _, place = (mark.group(2) or 'text').partition(' ')
            unit = {'kind': kind, 'place': place.strip(), 'en': [], 'own': []}
            half = 'en'
            into.append(unit)
        elif mark:
            if mark.group(1) != language or unit is None or half != 'en':
                raise SystemExit(f'{shown(source, language)}:{n + 1}: "{line}" does not follow the English text of a unit')
            half = 'own'
        elif unit is not None:
            unit[half].append(line)
        # (what stands before the first unit is the file's head: the script writes it)
    for unit in units + unused:
        unit['en'] = spaced(' '.join(unit['en']))
        while unit['own'] and not unit['own'][-1]:
            unit['own'].pop()
        while unit['own'] and not unit['own'][0]:
            unit['own'].pop(0)
    return units, unused

def translation(unit):
    """What a unit says in the language; None while nobody wrote it."""
    text = spaced(' '.join(unit['own']))
    return None if text == '' or text.startswith(OPEN) else unit['en'] if text == SAME else text

HEAD = '''What book/tools/build.py takes from {files}
of docbook/dsssl/ for a chapter (the directive @@{source} ...@@), in the
language "{language}": the chapters of book/src/{language}/ get these texts
and no English ones.

A unit is one element of prose -- {kinds} --
and stands here twice: under "----- en -----" the English text as the
stylesheets have it, under "----- {language} -----" its translation. Both are in the
notation of the source, so that the translation goes the way the English
goes: {notation}.
Lines are broken as one likes. A unit's kind, and where the English stands
or what it is said of, follow the first mark.

"{open}" is a unit nobody translated yet: a chapter that needs it is not made.
Where the English text changed a little, the translation of the text it was
stands behind a line that begins with "{open}", to be made right: that line is
taken away then.
"{same}" alone says that the text is the same in this language. A translation
names the code its English names, no more and no less.

Only the translations are written by hand. The English texts, their order,
the units that are new and, at the end, the list of those no longer used
are written by

    python3 book/tools/build.py --units {language}

which keeps every translation. It is run after the stylesheets changed;
`python3 book/tools/build.py --check` says when that is owed, and which
units have no translation. This head is the script's too.
'''
HEADS = {
    'parameters': dict(files='param.dsl and html-param.dsl', kinds='a paragraph of a comment, the title of a group',
                       notation='%names%, #t, a \'symbol and (define ...) are code, " -- " is a dash'),
    'readme': dict(files='README.md', kinds='a paragraph, an item of a list, a cell of a table',
                   notation='Markdown, with `code`, **heavy** and *slanted*, and " -- " for a dash'),
}

def units_text(source, language, units, unused):
    out = [HEAD.format(source=source, language=language, open=OPEN, same=SAME, **HEADS[source])]
    def lay(unit):
        out.append(('----- en ----- ' + unit['kind'] + ' ' + unit['place']).rstrip())
        out.append(wrapped(unit['en'], '', 78))
        out.append(f'----- {language} -----')
        out.extend(unit['own'] or [OPEN])
        out.append('')
    for unit in units:
        lay(unit)
    if unused:
        out += [UNUSED, '']
        for unit in unused:
            lay(unit)
    return '\n'.join(out)

def units_needed():
    """What the English chapters take through the two directives, unit by
    unit: for each source the kinds, texts and places, in the order of the
    books, each once."""
    with open(os.path.join(S, 'dazy-book.xml'), encoding='utf-8') as f:
        order = re.findall(r'<!ENTITY\s+\S+\s+SYSTEM\s+"chapters/([^"/]+)\.xml"', f.read())
    templates = [os.path.basename(p)[:-4] for p in sorted(glob.glob(S + '/src/*.xml'))]
    templates.sort(key=lambda name: order.index(name) if name in order else len(order))
    needed = {source: [] for source in TEXTS}
    seen = set()
    for name in templates:
        with open(f'{S}/src/{name}.xml', encoding='utf-8') as f:
            for kind, arg in re.findall(r'^[ \t]*@@(parameters|readme) ([^@]+)@@', f.read(), flags=re.M):
                def say(unit, text, place, source=kind):
                    key = (source, unit, spaced(text))
                    if worded(source, key[2]) and key not in seen:
                        seen.add(key)
                        needed[source].append({'kind': unit, 'en': key[2], 'place': place, 'own': []})
                    return text
                parameters(*arg.strip().split(' '), say=say) if kind == 'parameters' else readme(arg.strip(), say=say)
    return needed

def units_write(language):
    """--units: the files of a language written anew -- what the English
    chapters need, in their order, with every translation there is."""
    needed = units_needed()
    for source in TEXTS:
        units, unused = units_read(source, language) or ([], [])
        known = {}
        for unit in units + unused:
            # (of two units for one text, the one somebody translated)
            key = (unit['kind'], unit['en'])
            if key not in known or translation(known[key]) is None:
                known[key] = unit
        wanted = {(unit['kind'], unit['en']) for unit in needed[source]}
        for unit in needed[source]:
            key = (unit['kind'], unit['en'])
            unit['own'] = known[key]['own'] if key in known else []
        gone, listed = [], set()
        for unit in units + unused:
            key = (unit['kind'], unit['en'])
            # (what nobody translated and nobody needs is not kept)
            if key not in wanted and key not in listed and translation(known[key]) is not None:
                listed.add(key)
                gone.append(known[key])
        for unit in needed[source]:
            # (a text that changed a little: what the one before it said is laid under the mark)
            if not unit['own']:
                for near in difflib.get_close_matches(unit['en'], [was['en'] for was in gone if was['kind'] == unit['kind']], 1, 0.6):
                    was = next(was for was in gone if was['en'] == near and was['kind'] == unit['kind'])
                    unit['own'] = [OPEN + ' so far, for the text at the end of this file that begins "'
                                   + ' '.join(near.split(' ')[:5]) + '":'] + was['own']
        text = units_text(source, language, needed[source], gone)
        os.makedirs(f'{S}/src/{language}', exist_ok=True)
        path = f'{S}/src/{language}/{TEXTS[source]}'
        try:
            with open(path, encoding='utf-8') as f:
                before = f.read()
        except OSError:
            before = None
        with open(path, 'w', encoding='utf-8') as f:
            f.write(text)
        # (a text that reads as a mark would be another file when read again)
        again = units_read(source, language)
        written = lambda part: [(unit['kind'], unit['en'], translation(unit)) for unit in part]
        if [written(part) for part in again] != [written(needed[source]), written(gone)]:
            raise SystemExit(f'{shown(source, language)}: is not read as it was written: a line of a text there reads as a mark')
        lacking = sum(translation(unit) is None for unit in needed[source])
        print(f'{shown(source, language)}: {len(needed[source])} units, {lacking} without a translation ("{OPEN}"), '
              f'{len(gone)} no longer used' + (' -- as it was' if before == text else ''))

def units_held(language):
    """--check: the files of a language are what --units writes, and every
    unit has its translation. What is not so, a line each."""
    needed = units_needed()
    said = []
    for source in TEXTS:
        if not needed[source]:
            continue
        file = shown(source, language)
        read = units_read(source, language)
        if read is None:
            said.append(f'{file}: is not there (python3 book/tools/build.py --units {language} writes it)')
            continue
        units = read[0]
        has, wants = [(u['kind'], u['en']) for u in units], [(u['kind'], u['en']) for u in needed[source]]
        for kind, text in wants:
            if (kind, text) not in has:
                said.append(f'{file}: no unit for what the stylesheets say now (--units {language} lays it in): ' + named(kind, text))
        for kind, text in has:
            if (kind, text) not in wants:
                said.append(f'{file}: a unit translates what the stylesheets say no more (--units {language} takes it out): ' + named(kind, text))
        if len(set(has)) != len(has):
            said.append(f'{file}: a unit is there twice: ' + named(*next(key for n, key in enumerate(has) if key in has[:n])))
        elif sorted(has) == sorted(wants) and has != wants:
            said.append(f'{file}: its units are not in the order of the chapters (--units {language} writes them so)')
        for unit in units:
            if (unit['kind'], unit['en']) in wants:
                wrong = faulty(source, unit)
                if wrong:
                    said.append(f'{file}: {wrong}')
    return said

def faulty(source, unit):
    """What is wrong with a unit's translation, if anything."""
    text = translation(unit)
    where = named(unit['kind'], unit['en'], unit['place'])
    if text is None:
        return 'no translation of: ' + where
    ours, theirs = codes(source, unit['en']), codes(source, text)
    if ours != theirs:
        return ('the translation names other code than the English, ' + '; '.join(
            [f'it lacks {" ".join(sorted(ours - theirs))}'] * bool(ours - theirs)
            + [f'it has {" ".join(sorted(theirs - ours))}, which the English has not'] * bool(theirs - ours)) + ': ' + where)
    return None

def spoken(language):
    """`say` for a chapter of a language, by source: the translation of a
    text. What has none is noted in `lacking` and stays as it is -- the
    chapter is then not made."""
    kept = {}
    def say(source, kind, text, place):
        text = spaced(text)
        if not worded(source, text):
            return text
        if source not in kept:
            read = units_read(source, language)
            kept[source] = None if read is None else {(unit['kind'], unit['en']): unit for unit in read[0]}
        file = shown(source, language)
        if kept[source] is None:
            wrong = f'{file} is not there (python3 book/tools/build.py --units {language} writes it)'
        elif (kind, text) not in kept[source]:
            wrong = f'{file}: no unit for what the stylesheets say now (--units {language} lays it in): ' + named(kind, text, place)
        else:
            wrong = faulty(source, kept[source][(kind, text)])
            if not wrong:
                return translation(kept[source][(kind, text)])
            wrong = f'{file}: {wrong}'
        if wrong not in lacking:
            lacking.append(wrong)
        return text
    return say

lacking = []
speak = None

WIDE = 78

def folded(text):
    """Lines no longer than a page is wide: a longer one is divided at a
    space and goes on four columns further in than it began."""
    out = []
    for line in text.split('\n'):
        indent = ' ' * (len(line) - len(line.lstrip(' ')) + 4)
        first = True
        while len(line) > WIDE:
            at = line.rfind(' ', len(indent) if not first else 0, WIDE + 1)
            if at <= (len(indent) if not first else len(line) - len(line.lstrip(' '))):
                at = WIDE
            out.append(line[:at].rstrip())
            line = indent + line[at:].lstrip(' ')
            first = False
        out.append(line)
    return '\n'.join(out)

def directive(m):
    kind, arg = m.group(1), m.group(2).strip()
    if kind in ('wexp', 'wlines'):
        d, f = arg.split(' ')[0].split('/', 1)
        lines = read(d, 'expected', f).rstrip('\n').split('\n')
        if kind == 'wlines':
            _, a, b = arg.split(' ')
            lines = lines[int(a) - 1:int(b)]
        return esc(folded('\n'.join(lines)))
    if kind in TEXTS:
        say = (lambda unit, text, place: speak(kind, unit, text, place)) if speak else english
        return parameters(*arg.split(' '), say=say) if kind == 'parameters' else readme(arg, say=say)
    if kind == 'file':
        return esc(read(arg).rstrip('\n'))
    if kind == 'flines':
        path, a, b = arg.split(' ')
        return esc('\n'.join(read(path).rstrip('\n').split('\n')[int(a) - 1:int(b)]))
    if kind == 'exp':
        d, f = arg.split('/', 1)
        return esc(read(d, 'expected', f).rstrip('\n'))
    if kind == 'lines':
        path, a, b = arg.split(' ')
        d, f = path.split('/', 1)
        return esc('\n'.join(read(d, 'expected', f).rstrip('\n').split('\n')[int(a) - 1:int(b)]))
    raise SystemExit('unknown directive ' + kind)

args = sys.argv[1:]
if '--units' in args:
    asked = [a for a in args if a != '--units']
    if not asked or any(not re.fullmatch('[a-z]+', a) for a in asked):
        raise SystemExit('build.py --units <language> ...: the files of units of a language, src/<language>/' + ' and '.join(TEXTS.values()))
    for language in asked:
        units_write(language)
    raise SystemExit(0)
check = '--check' in args
given = [a for a in args if a != '--check']
# (the templates of the English chapters, then those of each other language)
names = given or ([os.path.basename(p)[:-4] for p in sorted(glob.glob(S + '/src/*.xml'))]
                  + [os.path.relpath(p, S + '/src')[:-4].replace(os.sep, '/') for p in sorted(glob.glob(S + '/src/*/*.xml'))])
other = 0
for name in names:
    # (a chapter of another language says what the stylesheets say in that language)
    speak = spoken(name.rsplit('/', 1)[0]) if '/' in name else None
    del lacking[:]
    with open(f'{S}/src/{name}.xml', encoding='utf-8') as f:
        t = re.sub(r'^[ \t]*@@(parameters|readme) ([^@]+)@@', directive, f.read(), flags=re.M)
        t = re.sub(r'@@(\w+) ([^@]+)@@', directive, t)
    if lacking:
        print(name, 'LACKS a text of its language' if check else 'IS NOT MADE', '--',
              lacking[0] + (f' -- and {len(lacking) - 1} more' if len(lacking) > 1 else ''))
        other += 1
        continue
    if check:
        try:
            with open(f'{OUT}/{name}.xml', encoding='utf-8') as f:
                same = f.read() == t
        except OSError:
            same = False
        print(name, 'as its template gives it' if same else 'IS NOT what its template gives')
        other += not same
        continue
    os.makedirs(os.path.dirname(f'{OUT}/{name}.xml'), exist_ok=True)
    with open(f'{OUT}/{name}.xml', 'w', encoding='utf-8') as f:
        f.write(t)
    print(name, len(re.sub(r'<[^>]+>', ' ', t).split()), 'words')
if check and not given:
    # (the texts of each other language for what the stylesheets say)
    for language in sorted({os.path.basename(os.path.dirname(p)) for p in glob.glob(S + '/src/*/*.xml') + glob.glob(S + '/src/*/*.txt')}):
        said = units_held(language)
        print('\n'.join(said[:12] + [f'(and {len(said) - 12} more)'] * (len(said) > 12) + [f'units: FAIL -- {len(said)} in "{language}"']) if said else
              f'units: "{language}" says what the chapters take from the stylesheets, unit by unit, each found by its English text')
        other += bool(said)
    for script in ('names.py', 'languages.py'):
        held = subprocess.run([sys.executable, '-I', os.path.join(S, 'tools', script)], capture_output=True, text=True)
        print((held.stdout + held.stderr).rstrip('\n'))
        other += held.returncode != 0
if other:
    raise SystemExit(1)
if not check and not os.path.exists(os.path.join(S, 'docbook', 'dazy.outfit')):
    script = os.path.join(os.path.dirname(S), 'docbook', 'outfit.py')
    if os.path.exists(script):
        laid = subprocess.run([sys.executable, '-I', script, os.path.join(S, 'docbook')], capture_output=True, text=True)
        print((laid.stdout or laid.stderr).split('\n')[0])
