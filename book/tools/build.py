#!/usr/bin/env python3
"""build.py [--check] [name ...] -- chapters from their templates:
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
others give text for a listing. A programlisting says its language
(language="dsssl", "xml", "dtd", "json", "javascript", "css", "html",
"sh") where it has one: a listing a template writes says it there, by
what the file is, and the pages of HTML then have its words in colours;
a screen says none. A chapter without a template is written by
hand and left alone. --check writes nothing and says which chapters are not
what their templates give (exit 1 if any) -- a chapter that takes from the
stylesheets is other when they changed: build it again. Asked of all
chapters, --check then runs the two checks beside this script, which need
no engine either: names.py (what the Developer's Guide marks up as a name
of the sources is one) and languages.py (a set in another language is the
English one chapter by chapter); what they say is shown, and a failure of
theirs is one of this.

The book is set with a copy of the outfit for DocBook in its directory,
docbook/, which is not in the repository. Where it is not there, the
chapters made, this script lays it (docbook/outfit.py of the repository);
--check does not."""
import re, sys, os, glob, subprocess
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


def parameters(prefix, name='param.dsl', drop=''):
    """A file of parameters (param.dsl) as sections: a section for each of
    its groups (a comment line of equal signs or dashes with the group's
    name -- without `drop` where it begins with that), and in it a list:
    the names a comment stands over, what the comment says, and the
    definitions as they are written."""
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
                    out.append('    <para>' + wrapped(prose(text), '      ', 70) + '</para>')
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
            out.append('          <para>' + wrapped(prose(text), '            ', 64) + '</para>')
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
            out.append(f'    <title>{esc(title)}</title>')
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
                        out.append('    <para>' + wrapped(prose(text), '      ', 70) + '</para>')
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

def readme(heading):
    """A section of the stylesheets' README, by its heading, as DocBook."""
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
        out.append('  <para>' + wrapped(inline(text), '    ', 72) + '</para>')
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
            out.extend(f'          <entry>{inline(cell)}</entry>' for cell in rows[0])
            out.append('        </row>\n      </thead>\n      <tbody>')
            for row in rows[2:]:
                row = ['\u2013' if cell == '--' else cell for cell in row]
                if len(row) != cols:
                    raise SystemExit('README.md: a row of a table has not the cells of its head: ' + ' | '.join(row))
                out.append('        <row>')
                out.extend(f'          <entry>{inline(cell)}</entry>' for cell in row)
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
                out.append('    <listitem>\n      <para>' + wrapped(inline(' '.join(item)), '        ', 68) + '</para>\n    </listitem>')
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
    if kind == 'parameters':
        return parameters(*arg.split(' '))
    if kind == 'readme':
        return readme(arg)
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
check = '--check' in args
given = [a for a in args if a != '--check']
# (the templates of the English chapters, then those of each other language)
names = given or ([os.path.basename(p)[:-4] for p in sorted(glob.glob(S + '/src/*.xml'))]
                  + [os.path.relpath(p, S + '/src')[:-4].replace(os.sep, '/') for p in sorted(glob.glob(S + '/src/*/*.xml'))])
other = 0
for name in names:
    with open(f'{S}/src/{name}.xml', encoding='utf-8') as f:
        t = re.sub(r'^[ \t]*@@(parameters|readme) ([^@]+)@@', directive, f.read(), flags=re.M)
        t = re.sub(r'@@(\w+) ([^@]+)@@', directive, t)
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
    for script in ('names.py', 'languages.py'):
        held = subprocess.run([sys.executable, '-I', os.path.join(S, 'tools', script)], capture_output=True, text=True)
        print((held.stdout + held.stderr).rstrip('\n'))
        other += held.returncode != 0
if check and other:
    raise SystemExit(1)
if not check and not os.path.exists(os.path.join(S, 'docbook', 'dazy.outfit')):
    script = os.path.join(os.path.dirname(S), 'docbook', 'outfit.py')
    if os.path.exists(script):
        laid = subprocess.run([sys.executable, '-I', script, os.path.join(S, 'docbook')], capture_output=True, text=True)
        print((laid.stdout or laid.stderr).split('\n')[0])
