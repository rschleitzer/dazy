#!/usr/bin/env python3
"""Write, for every element a DTD declares, one small document that uses it.

    python3 -I every-element.py <dtd> <directory>

A parser that checks a content model only when a document uses the element
(libxml2 does) has then seen every model.  Each document is as small as the
DTD allows: the element, in the elements it must be in up to one that may be
the root, each with the shortest content its declaration takes and with the
attributes it demands.  The documents name the DTD as "dazy.dtd" beside them.

The DTD is read by against-schema.py, which must lie beside the DTD.
Only the standard library is used.
"""

import importlib.util
import os
import sys

ROOTS = ["book", "article", "set"]     # tried in this order


def load_reader(dtd_path):
    sys.dont_write_bytecode = True      # nothing is left beside the DTD
    path = os.path.join(os.path.dirname(os.path.abspath(dtd_path)), "against-schema.py")
    spec = importlib.util.spec_from_file_location("against_schema", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class Documents:
    def __init__(self, reader, dtd):
        self.r = reader
        self.dtd = dtd
        self.pattern = {name: declared.models[0][1] for name, declared in dtd.elements.items()}
        self.least = {}             # element -> a shortest content that can be written out
        self._close()
        self.ids = 0

    def shortest(self, pattern, alphabet, needed=None):
        """A shortest sequence of the symbols of `alphabet` that the pattern
        takes and that has `needed` in it, or None."""
        r = self.r
        start = (pattern, needed is None)
        came_by = {start: None}
        waiting = [start]
        while waiting:
            ahead = []
            for state in waiting:
                p, had = state
                if had and r.nullable(p):
                    sequence = []
                    while came_by[state] is not None:
                        state, name = came_by[state]
                        sequence.append(name)
                    return sequence[::-1]
                for name in alphabet:
                    p1 = r.after(p, name)
                    if p1 is r.NONE:
                        continue
                    following = (p1, had or name == needed)
                    if following not in came_by:
                        came_by[following] = (state, name)
                        ahead.append(following)
            waiting = ahead
        return None

    @staticmethod
    def ordered(names):
        """The order symbols are tried in: where a title or an info will do,
        the title (an info that stands for a title must hold one)."""
        return sorted(names, key=lambda name: (name != "title", name))

    def _close(self):
        """The shortest content of every element, found in rounds: first of
        those that may be empty, then of those that need only such, ..."""
        changed = True
        while changed:
            changed = False
            for name, pattern in self.pattern.items():
                if name in self.least:
                    continue
                alphabet = self.ordered(n for n in self.r.symbols(pattern) if n in self.least)
                sequence = self.shortest(pattern, alphabet)
                if sequence is not None:
                    self.least[name] = sequence
                    changed = True
        missing = sorted(set(self.pattern) - set(self.least))
        if missing:
            raise ValueError("no finite content for: " + ", ".join(missing))

    def chain(self, target):
        """The elements from a root down to the target: [(element, content)],
        the content of each a shortest one that has the next element in it."""
        parents = {}
        for name, pattern in self.pattern.items():
            for child in self.r.symbols(pattern):
                parents.setdefault(child, []).append(name)
        # the nearest root, going up
        came_from = {target: None}
        waiting = [target]
        found = target if target in ROOTS else None
        while waiting and found is None:
            ahead = []
            for name in waiting:
                for parent in sorted(parents.get(name, []), key=lambda p: (p not in ROOTS, ROOTS.index(p) if p in ROOTS else 0, p)):
                    if parent not in came_from:
                        came_from[parent] = name
                        ahead.append(parent)
                        if parent in ROOTS and found is None:
                            found = parent
            waiting = ahead
        if found is None:
            return [(target, self.least[target])]       # the element as the root itself
        chain = []
        name = found
        while name != target:
            child = came_from[name]
            alphabet = self.ordered(set(self.least) & self.r.symbols(self.pattern[name]))
            chain.append((name, self.shortest(self.pattern[name], alphabet, child)))
            name = child
        chain.append((target, self.least[target]))
        return chain

    def attributes(self, name, root_id):
        written = []
        for attribute, read in self.dtd.elements[name].attributes.items():
            if read.default != "#REQUIRED":
                continue
            type = read.type()
            if type == "ID":
                self.ids += 1
                value = "id%d" % self.ids
            elif type in ("IDREF", "IDREFS"):
                value = root_id
            elif type == "enumerated":
                value = sorted(read.values)[0]
            else:
                value = "1"
            written.append(' %s="%s"' % (attribute, value))
        return "".join(written)

    def written(self, name, content, root_id, below=None):
        """The element with its content; `below` is (child, its text) for the
        one child that is written out with content of its own."""
        parts = []
        used = False
        for child in content:
            if child == self.r.TEXT:
                parts.append("text")
            elif below is not None and child == below[0] and not used:
                parts.append(below[1])
                used = True
            else:
                parts.append(self.written(child, self.least[child], root_id))
        return "<%s%s>%s</%s>" % (name, self.attributes(name, root_id), "".join(parts), name) if parts \
            else "<%s%s/>" % (name, self.attributes(name, root_id))

    def document(self, target):
        self.ids = 0
        chain = self.chain(target)
        root = chain[0][0]
        text = None
        for name, content in reversed(chain):
            below = None if text is None else (below_name, text)
            text = self.written(name, content, "root", below)
            below_name = name
        # the namespaces, written out: a parser that reads no DTD needs them
        namespaces = ' xmlns="http://docbook.org/ns/docbook"' if ":" not in root else ""
        if "<mml:" in text:
            namespaces += ' xmlns:mml="http://www.w3.org/1998/Math/MathML"'
        open_tag = "<" + root
        rest = text[len(open_tag):]
        has_id = rest.startswith(' xml:id="')
        text = open_tag + namespaces + ("" if has_id else ' xml:id="root"') + rest
        if has_id:                      # the root demands an ID of its own: references go there
            own = rest.split('"')[1]
            text = text.replace('="root"', '="%s"' % own)
        return ('<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE %s SYSTEM "dazy.dtd">\n%s\n' % (root, text))


def main(arguments):
    if len(arguments) != 2:
        sys.exit(__doc__)
    dtd_path, directory = arguments
    reader = load_reader(dtd_path)
    sys.setrecursionlimit(20000)
    dtd = reader.DTD(dtd_path)
    dtd.finish()
    documents = Documents(reader, dtd)
    os.makedirs(directory, exist_ok=True)
    count = 0
    for name in dtd.order:
        if not dtd.elements[name].models:
            continue
        with open(os.path.join(directory, name.replace(":", "_") + ".xml"), "w", encoding="utf-8") as file:
            file.write(documents.document(name))
        count += 1
    print("%d documents written to %s" % (count, directory))


if __name__ == "__main__":
    main(sys.argv[1:])
