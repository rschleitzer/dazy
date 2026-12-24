#!/usr/bin/env python3
"""build.py [--check] [name ...] -- chapters from their templates:
src/<name>.xml -> chapters/<name>.xml, with every @@directive@@ replaced by
what the example files and the recorded outputs hold.

  @@file <dir>/<file>@@            a file of the examples, whole
  @@flines <dir>/<file> <a> <b>@@  its lines a to b
  @@exp <dir>/<file>@@             what a command gave (examples/<dir>/expected/<file>)
  @@lines <dir>/<file> <a> <b>@@   lines a to b of that

A chapter without a template is written by hand and left alone. --check
writes nothing and says which chapters are not what their templates give
(exit 1 if any)."""
import re, sys, os, glob
S = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EX = os.path.join(S, 'examples')
OUT = os.path.join(S, 'chapters')

def esc(t):
    return t.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')

def read(*path):
    with open(os.path.join(EX, *path), encoding='utf-8') as f:
        return f.read()

def directive(m):
    kind, arg = m.group(1), m.group(2).strip()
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
names = [a for a in args if a != '--check'] or [os.path.basename(p)[:-4] for p in sorted(glob.glob(S + '/src/*.xml'))]
other = 0
for name in names:
    with open(f'{S}/src/{name}.xml', encoding='utf-8') as f:
        t = re.sub(r'@@(\w+) ([^@]+)@@', directive, f.read())
    if check:
        with open(f'{OUT}/{name}.xml', encoding='utf-8') as f:
            same = f.read() == t
        print(name, 'as its template gives it' if same else 'IS NOT what its template gives')
        other += not same
        continue
    with open(f'{OUT}/{name}.xml', 'w', encoding='utf-8') as f:
        f.write(t)
    print(name, len(re.sub(r'<[^>]+>', ' ', t).split()), 'words')
if check and other:
    raise SystemExit(1)
