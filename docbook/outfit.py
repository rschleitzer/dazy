#!/usr/bin/env python3
"""docbook/outfit.py -- the outfit for DocBook, written into a directory.

    python3 outfit.py <directory>         the outfit laid there: made new, or
                                          a newer one taken in the place of
                                          an older copy that is unchanged
    python3 outfit.py --check <directory> what lies there: its version, and
                                          whether it is as it was written
    python3 outfit.py --check             the outfit here against its stamp
    python3 outfit.py --stamp             the stamp here brought up to the
                                          files (in dazy, when one changed)
    python3 outfit.py --list              the files of the outfit

THE OUTFIT is what a DocBook document is read, set and edited with: the
document type (dazy.dtd), the SGML declaration for XML (xml.dcl), the
catalogue that names the document type (catalog), the stylesheets (dsssl/:
dazy.dsl for pages and html.dsl for HTML, their files -- with the style
sheet and the script html.dsl writes beside its pages --, two stylesheets
over dazy.dsl, their README), the hints a document type gives an editor
(docbook.ed) and the text of its licence (LICENSE). It prints with dazzle
alone; nothing of an editor is in it.

A book keeps a COPY of it in its own directory and is set with that copy:
the page that was edited stays the page that is printed, whatever dazy
has meanwhile. This script writes the copy, and is run again when the
book takes a newer outfit.

ITS STAMP is the file dazy.outfit, copied with it: the version -- a
number that counts up, one for every outfit that differs --, the day, and
every file with the SHA-256 of its text (a line end of two characters
counted as one, so a checkout that converts line ends is not a change).
By the stamp a copy is known, and known to be UNCHANGED: every file it
names lies there as it was written.

A CHANGED COPY IS LEFT AS IT IS. What a book wants otherwise it says in a
stylesheet of its own over dsssl/dazy.dsl (dsssl/README.md), not in the
copy; a copy that was changed all the same is named with the files that
differ, nothing is written, and the status is 1. To take the outfit as it
is, such a copy is taken away first.

Exit status: 0 the directory has this outfit; 1 nothing was written, or
the check found a difference; 2 what was asked makes no sense.

Needs python3 and nothing else.
"""
import hashlib
import os
import re
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
STAMP = "dazy.outfit"
NAME = "DocBook"
SOURCE = "https://github.com/rschleitzer/dazy (docbook/outfit.py)"
PUBLIC = re.compile(r'^PUBLIC\s+"([^"]+)"\s+"dazy\.dtd"', re.M)

NOTE = """\
# The dazy outfit for DocBook: what a DocBook document is read, set and
# edited with -- dazy.dtd (DocBook 5.2.1 as a DTD), xml.dcl, catalog, the
# stylesheets in dsssl/ (dsssl/README.md) and the hints for an editor
# (docbook.ed). MIT: the text is the file LICENSE.
#
# This directory is a COPY, written by docbook/outfit.py of dazy, which is
# run again to take a newer one. Its files are not changed here: what a
# book wants otherwise stands in a stylesheet of its own over
# dsssl/dazy.dsl. A copy that was changed is not written over.
#
# Below: every file with the SHA-256 of its text, a line end of two
# characters counted as one.
"""


def files_here():
    """The files of the outfit where this script lies: [(name in a copy, path)]."""
    out = []
    for name in ("LICENSE", "catalog", "dazy.dtd", "xml.dcl"):
        out.append((name, os.path.join(HERE, name)))
    # (the hints lie with the application that lays them under a document)
    hints = os.path.join(HERE, "docbook.ed")
    if not os.path.isfile(hints):
        hints = os.path.join(HERE, "..", "app", "handles", "docbook.ed")
    out.append(("docbook.ed", hints))
    sheets = os.path.join(HERE, "dsssl")
    names = sorted(os.listdir(sheets)) if os.path.isdir(sheets) else []
    for name in names:
        if name.endswith((".dsl", ".css", ".js")) or name == "README.md":
            out.append(("dsssl/" + name, os.path.join(sheets, name)))
    return sorted(out)


def digest(data):
    return hashlib.sha256(data.replace(b"\r\n", b"\n")).hexdigest()


def read(path):
    with open(path, "rb") as f:
        return f.read()


def stamp_of(text):
    """A stamp read: {'version', 'date', 'files': {name: digest}}; None for what is none."""
    if text is None:
        return None
    lines = text.replace("\r\n", "\n").split("\n")
    if not lines or lines[0].strip() != "dazy outfit: " + NAME:
        return None
    stamp = {"version": 0, "date": "", "files": {}}
    for line in lines[1:]:
        entry = re.match(r"^([0-9a-f]{64})  (\S.*)$", line)
        if entry:
            stamp["files"][entry.group(2)] = entry.group(1)
        elif re.match(r"^version: \d+$", line):
            stamp["version"] = int(line[9:])
        elif line.startswith("date: "):
            stamp["date"] = line[6:].strip()
    return stamp if stamp["version"] > 0 else None


def stamp_at(directory):
    path = os.path.join(directory, STAMP)
    if not os.path.isfile(path):
        return None
    return stamp_of(read(path).decode("utf-8", "replace"))


def stamp_text(version, date, digests):
    lines = ["dazy outfit: " + NAME, "version: %d" % version, "date: " + date, "from: " + SOURCE, "", NOTE.rstrip("\n"), ""]
    lines += ["%s  %s" % (digests[name], name) for name in sorted(digests)]
    return "\n".join(lines) + "\n"


def here():
    """The outfit here: its files read, their digests, and its stamp."""
    listed = files_here()
    missing = [name for name, path in listed if not os.path.isfile(path)]
    if missing:
        sys.exit("outfit.py: the outfit here lacks %s" % ", ".join(missing))
    data = {name: read(path) for name, path in listed}
    digests = {name: digest(data[name]) for name in data}
    return data, digests, stamp_at(HERE)


def differing(digests, stamp):
    """The names whose files are not what a stamp says: changed, missing there, not named there."""
    return sorted(name for name in set(digests) | set(stamp["files"]) if digests.get(name) != stamp["files"].get(name))


def committed():
    """The stamp of the commit this tree stands at (None: no git, or none there)."""
    try:
        said = subprocess.run(["git", "-C", HERE, "show", "HEAD:./" + STAMP], capture_output=True, timeout=20)
    except (OSError, subprocess.SubprocessError):
        return None
    return stamp_of(said.stdout.decode("utf-8", "replace")) if said.returncode == 0 else None


def check_here():
    _, digests, stamp = here()
    if stamp is None:
        print("the outfit here has no stamp: python3 %s --stamp" % os.path.relpath(__file__))
        return 1
    other = differing(digests, stamp)
    if other:
        print("the outfit changed and its stamp did not (%s): python3 %s --stamp" % (", ".join(other), os.path.relpath(__file__)))
        return 1
    last = committed()
    if last is not None and last["version"] == stamp["version"] and last["files"] != stamp["files"]:
        print("the stamp has the version of the one committed last (%d) and other files: python3 %s --stamp" % (stamp["version"], os.path.relpath(__file__)))
        return 1
    print("the outfit for %s, version %d of %s: %d files, as its stamp says" % (NAME, stamp["version"], stamp["date"], len(digests)))
    return 0


def stamp_here():
    _, digests, stamp = here()
    last = committed()
    if stamp is not None and not differing(digests, stamp) and not (last and last["version"] == stamp["version"] and last["files"] != stamp["files"]):
        print("the stamp holds: version %d of %s" % (stamp["version"], stamp["date"]))
        return 0
    # ONE NUMBER FOR EVERY OUTFIT THAT IS COMMITTED: the version goes on by
    # one from the stamp committed last; a stamp that has gone on already
    # since then keeps its number while the files are worked on. Without
    # git it goes on from the stamp that lies here.
    before = stamp["version"] if stamp else 0
    version = before + 1
    if last is not None and before > last["version"]:
        version = before
    elif last is None and stamp is not None and in_git():
        # (never committed: the number it has is its first)
        version = before
    with open(os.path.join(HERE, STAMP), "w", encoding="utf-8", newline="\n") as f:
        f.write(stamp_text(version, time.strftime("%Y-%m-%d"), digests))
    print("stamped: version %d (%d files)%s" % (version, len(digests), "" if version != before else " -- the number it had, not committed yet"))
    return 0


def in_git():
    try:
        return subprocess.run(["git", "-C", HERE, "rev-parse", "--is-inside-work-tree"], capture_output=True, timeout=20).returncode == 0
    except (OSError, subprocess.SubprocessError):
        return False


def state_of(directory, digests=None):
    """What lies in a directory: (its stamp, the files that are not what the
    stamp says -- nor, with `digests`, what the outfit here has: a copy
    half written is not a changed one)."""
    stamp = stamp_at(directory)
    if stamp is None:
        return None, []
    changed = []
    for name in sorted(stamp["files"]):
        path = os.path.join(directory, name)
        had = digest(read(path)) if os.path.isfile(path) else None
        if had != stamp["files"][name] and (had is None or digests is None or had != digests.get(name)):
            changed.append(name + ("" if had is not None else " (gone)"))
    return stamp, changed


def check(directory):
    stamp, changed = state_of(directory)
    if stamp is None:
        print("%s holds no copy of the outfit (no %s)" % (directory, STAMP))
        return 1
    print("%s: the outfit for %s, version %d of %s" % (directory, NAME, stamp["version"], stamp["date"]))
    mine = stamp_at(HERE)
    if mine is not None and mine["version"] != stamp["version"]:
        print("dazy has version %d of %s%s" % (mine["version"], mine["date"], "" if mine["version"] > stamp["version"] else " -- an older one"))
    if changed:
        print("CHANGED there: " + ", ".join(changed))
        return 1
    print("unchanged: %d files as they were written" % len(stamp["files"]))
    return 0


def how_set(directory):
    at = os.path.relpath(directory)
    data, _, _ = here()
    public = PUBLIC.search(data["catalog"].decode("utf-8", "replace"))
    print()
    print("A document is set with it by dazzle:")
    print("    SP_ENCODING=utf-8 dazzle -t pdf -o book.pdf -d %s/dsssl/dazy.dsl %s/xml.dcl book.xml" % (at, at))
    print("or made pages of HTML, in a directory of their own beside the document:")
    print("    SP_ENCODING=utf-8 dazzle -t sgml-html -V '(define %%html-dir%% \"site\")' -d %s/dsssl/html.dsl %s/xml.dcl book.xml" % (at, at))
    print("It names its document type so:")
    print('    <!DOCTYPE book PUBLIC "%s" "%s/dazy.dtd">' % (public.group(1) if public else "...", at))
    print("What a book wants otherwise: a stylesheet of its own over %s/dsssl/dazy.dsl (%s/dsssl/README.md)." % (at, at))
    print("It lies beside the document, is named with -d in place of dazy.dsl, and names the outfit's so:")
    print('    <!ENTITY dazy.dsl SYSTEM "%s/dsssl/dazy.dsl" CDATA DSSSL>' % at)
    print("Nothing is laid into %s itself. And a file named catalog beside a stylesheet must name no" % at)
    print("SGML declaration (SGMLDECL): it would be the stylesheet's too, which is no XML.")


def lay(directory):
    data, digests, mine = here()
    if mine is None or differing(digests, mine):
        print("NOT written: the outfit here is not what its stamp says%s -- python3 %s --stamp"
              % (" (%s)" % ", ".join(differing(digests, mine)) if mine else "", os.path.relpath(__file__)))
        return 1
    if os.path.exists(directory) and not os.path.isdir(directory):
        print("NOT written: %s is no directory" % directory)
        return 1
    stamp, changed = state_of(directory, digests)
    if stamp is None:
        # no copy there: nothing that lies there is written over
        there = [name for name in sorted(data) if os.path.exists(os.path.join(directory, name)) and
                 (not os.path.isfile(os.path.join(directory, name)) or digest(read(os.path.join(directory, name))) != digests[name])]
        if there:
            print("NOT written: %s has no stamp (%s) and files of these names that are others: %s" % (directory, STAMP, ", ".join(there)))
            return 1
    else:
        if changed:
            print("NOT written: the copy in %s (version %d) was CHANGED -- %s." % (directory, stamp["version"], ", ".join(changed)))
            print("It stays as it is. What a book wants otherwise stands in a stylesheet of its own over")
            print("dsssl/dazy.dsl; to take the outfit as it is, take the copy away and write it anew.")
            return 1
        if stamp["version"] > mine["version"]:
            print("NOT written: %s has version %d, newer than this outfit (%d)" % (directory, stamp["version"], mine["version"]))
            return 1
        if stamp["version"] == mine["version"] and not differing(digests, stamp):
            print("%s has the outfit for %s, version %d of %s: nothing to write" % (directory, NAME, mine["version"], mine["date"]))
            how_set(directory)
            return 0
    was = stamp["files"] if stamp else {}
    new = [name for name in sorted(data) if name not in was]
    other = [name for name in sorted(data) if name in was and was[name] != digests[name]]
    gone = [name for name in sorted(was) if name not in data]
    for name in sorted(data):
        path = os.path.join(directory, name)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        if os.path.isfile(path) and read(path) == data[name]:
            continue
        with open(path + ".new", "wb") as f:
            f.write(data[name])
        os.replace(path + ".new", path)
    # (what the outfit has no longer: it was the copy's, unchanged, and goes)
    for name in gone:
        os.remove(os.path.join(directory, name))
    # the stamp last: a copy half written is known by the old one
    with open(os.path.join(directory, STAMP + ".new"), "wb") as f:
        f.write(read(os.path.join(HERE, STAMP)))
    os.replace(os.path.join(directory, STAMP + ".new"), os.path.join(directory, STAMP))
    if stamp is None:
        print("written: the outfit for %s, version %d of %s, into %s (%d files and its stamp, %s)" % (NAME, mine["version"], mine["date"], directory, len(data), STAMP))
    else:
        print("taken: the outfit for %s in %s was version %d and is version %d of %s" % (NAME, directory, stamp["version"], mine["version"], mine["date"]))
        for label, names in (("changed", other), ("new", new), ("gone", gone)):
            if names:
                print("  %s: %s" % (label, ", ".join(names)))
    how_set(directory)
    return 0


def main(args):
    if args == ["--stamp"]:
        return stamp_here()
    if args == ["--check"]:
        return check_here()
    if args == ["--list"]:
        for name, _ in files_here():
            print(name)
        return 0
    if len(args) == 2 and args[0] == "--check":
        return check(args[1])
    if len(args) == 1 and not args[0].startswith("-"):
        return lay(args[0])
    print(__doc__.split("\n\n")[1])
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
