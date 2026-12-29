#!/usr/bin/env python3
"""htmlpages.py -- the HTML the stylesheets write, held.

    htmlpages.py read <directory>
        Every page of a directory and of the directories in it read:
        what is no well-formed HTML5 as the stylesheets write it, an id
        said twice on a page, a link that leads to no file of the
        directory, out of it, or to no id of that file, a picture that
        does not lie where its page says. A line for each fault; exit
        status 1 where there is one.

    htmlpages.py documents <engine> <html.dsl> <xml.dcl> <work> <document>...
        Each document set into a directory of its own, without a message,
        and read as above. (The engine is started beside the document,
        as the README says, and told the directory.)

    htmlpages.py copies <engine>
        Exit status 0 where the engine can lay a file beside the pages
        (the flow object file-copy): what needs it is skipped, by name,
        with one that cannot.

    htmlpages.py core <engine> <html.dsl> <xml.dcl> <core.xml> <more.xml> <work>
        What the pages of two documents must say: the pages a book is
        divided into and their names, the head of a page, the way to the
        pages around it, the contents, numbers and references as the
        printed pages have them, footnotes with links both ways,
        listings, tables, the parameters that divide a document
        otherwise, and the index filed as print files it.

    htmlpages.py alternates <engine> <html.dsl> <xml.dcl> <work>
        The switch from a page to the same page in another language
        (%html-alternates%): a book in two languages, the second without
        one chapter of the first, each set with the other named -- every
        page leads to the same page of the other language and to none
        that is not there, the list of the pages a document says of
        itself (%html-pages-list%) is the pages it has, and without the
        parameter a page is byte for byte the page with it less the two
        lines of the switch.

Needs python3 and nothing else."""
import os
import re
import subprocess
import sys
from html.parser import HTMLParser

VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link",
        "meta", "source", "track", "wbr"}
# what a p of HTML ends at: none of these may stand in one
BLOCKS = {"address", "article", "aside", "blockquote", "details", "div", "dl",
          "fieldset", "figcaption", "figure", "footer", "form", "h1", "h2",
          "h3", "h4", "h5", "h6", "header", "hr", "main", "nav", "ol", "p",
          "pre", "section", "table", "ul"}
# what may be the parent of an element that has a parent by rule
PARENTS = {
    "li": {"ul", "ol"},
    "dt": {"dl", "div"},
    "dd": {"dl", "div"},
    "tr": {"thead", "tbody", "tfoot", "table"},
    "td": {"tr"},
    "th": {"tr"},
    "thead": {"table"},
    "tbody": {"table"},
    "tfoot": {"table"},
    "caption": {"table"},
    "colgroup": {"table"},
    "col": {"colgroup", "table"},
    "figcaption": {"figure"},
    "summary": {"details"},
}
# what may be a child of an element that takes only some
CHILDREN = {
    "ul": {"li"},
    "ol": {"li"},
    "dl": {"dt", "dd", "div"},
    "table": {"caption", "colgroup", "col", "thead", "tbody", "tfoot", "tr"},
    "thead": {"tr"},
    "tbody": {"tr"},
    "tfoot": {"tr"},
    "tr": {"td", "th"},
    "colgroup": {"col"},
}
PHRASING_ONLY = {"p", "h1", "h2", "h3", "h4", "h5", "h6", "pre", "span", "em",
                 "strong", "code", "kbd", "samp", "var", "abbr", "cite", "i",
                 "b", "u", "sub", "sup", "a", "dt", "caption", "figcaption",
                 "summary", "q", "dfn", "label", "title"}
MATH = {"math", "mrow", "mi", "mn", "mo", "mtext", "mspace", "mfrac", "msup",
        "msub", "msubsup", "msqrt", "mroot", "mover", "munder", "munderover",
        "mstyle", "mpadded", "mphantom", "mtable", "mtr", "mtd"}
KNOWN = VOID | BLOCKS | set(PARENTS) | PHRASING_ONLY | MATH | {
    "html", "head", "body", "title", "script", "style", "video", "audio",
    "tbody", "table", "object"}
# what stands in a line and holds nothing but text: a wbr is the leave to
# end a line and stands in an element of a line
LINE = PHRASING_ONLY - {"title"} | {"td", "th", "li", "dd", "div", "mark"}


class Node:
    """An element of a page read: its name, its attributes, what is in it."""

    def __init__(self, tag, attributes, parent):
        self.tag = tag
        self.attributes = attributes
        self.parent = parent
        self.children = []       # Nodes and strings

    def text(self):
        return "".join(c if isinstance(c, str) else c.text() for c in self.children)

    def said(self):
        """Its text, every run of white space one space."""
        return " ".join(self.text().split())

    def classes(self):
        return (self.attributes.get("class") or "").split()

    def all(self, tag=None, cls=None, **attributes):
        """Every element in it of a name, a class, with these attributes."""
        out = []
        for child in self.children:
            if isinstance(child, str):
                continue
            if ((tag is None or child.tag == tag) and (cls is None or cls in child.classes())
                    and all(child.attributes.get(k.rstrip("_")) == v for k, v in attributes.items())):
                out.append(child)
            out.extend(child.all(tag, cls, **attributes))
        return out

    def first(self, tag=None, cls=None, **attributes):
        """The first of them; NOTHING -- an element without anything, and false -- where there is none."""
        found = self.all(tag, cls, **attributes)
        return found[0] if found else NOTHING

    def __bool__(self):
        return self is not NOTHING

    def elements(self):
        return [c for c in self.children if not isinstance(c, str)]

    def get(self, name):
        return self.attributes.get(name)


NOTHING = Node("", {}, None)


class Page(HTMLParser):
    """One page read: its faults, its ids, its links, its elements."""

    def __init__(self, name):
        super().__init__(convert_charrefs=True)
        self.name = name
        self.root = Node("", {}, None)
        self.at = self.root
        self.faults = []
        self.stack = []
        self.ids = {}
        self.links = []          # (address, line)
        self.doctype = None
        self.text = []           # (path of element names, text)
        self.elements = []       # (name, attributes, path)
        self.seen = set()

    def fault(self, said):
        line = self.getpos()[0]
        self.faults.append(f"{self.name}:{line}: {said}")

    def handle_decl(self, decl):
        self.doctype = decl

    def handle_starttag(self, tag, attrs):
        names = [n for n, _ in attrs]
        if len(names) != len(set(names)):
            self.fault(f"<{tag}> says an attribute twice: {' '.join(names)}")
        attributes = dict(attrs)
        if tag not in KNOWN:
            self.fault(f"<{tag}> is no element of HTML the stylesheets write")
        parent = self.stack[-1] if self.stack else None
        if tag in PARENTS and parent not in PARENTS[tag]:
            self.fault(f"<{tag}> in <{parent}>")
        if parent in CHILDREN and tag not in CHILDREN[parent]:
            self.fault(f"<{tag}> in <{parent}>")
        if tag in BLOCKS:
            for outer in self.stack:
                if outer in PHRASING_ONLY and not (outer == "dt" or outer in ("caption", "figcaption", "summary") and tag == "p"):
                    self.fault(f"<{tag}> in <{outer}>: a block in what takes none")
                    break
        if tag == "a" and "a" in self.stack:
            self.fault("<a> in <a>")
        if tag in MATH and tag != "math" and "math" not in self.stack:
            self.fault(f"<{tag}> outside <math>")
        if "id" in attributes:
            if attributes["id"] in self.ids:
                self.fault(f"the id {attributes['id']!r} a second time (first in line {self.ids[attributes['id']]})")
            elif not attributes["id"] or re.search(r"\s", attributes["id"]):
                self.fault(f"an id that is none: {attributes['id']!r}")
            else:
                self.ids[attributes["id"]] = self.getpos()[0]
        if tag == "img" and "alt" not in attributes:
            self.fault("<img> without alt")
        if tag == "wbr" and (parent not in LINE or "pre" in self.stack):
            self.fault(f"<wbr> in <{parent}>" + (" in a listing" if "pre" in self.stack else ""))
        for name in ("href", "src"):
            if name in attributes and tag in ("a", "link", "script", "img", "video", "audio"):
                self.links.append((tag, name, attributes[name], self.getpos()[0]))
        for name, value in attrs:
            if value is None and name not in ("defer",):
                self.fault(f"<{tag} {name}> without a value")
            if name in ("align", "valign", "border", "cellpadding", "cellspacing", "bgcolor", "width", "height") and tag not in MATH and not (tag in ("img", "video") and name in ("width", "height")):
                self.fault(f"<{tag} {name}>: an attribute of the look")
        self.elements.append((tag, attributes, tuple(self.stack)))
        self.seen.add(tag)
        node = Node(tag, attributes, self.at)
        self.at.children.append(node)
        if tag not in VOID:
            self.stack.append(tag)
            self.at = node

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in VOID:
            self.stack.pop()
            self.at = self.at.parent

    def handle_endtag(self, tag):
        if tag in VOID:
            self.fault(f"</{tag}>: an end tag of an element without content")
            return
        if not self.stack:
            self.fault(f"</{tag}> with nothing open")
            return
        if self.stack[-1] != tag:
            self.fault(f"</{tag}> where <{self.stack[-1]}> is open")
            if tag in self.stack:
                while self.stack and self.stack[-1] != tag:
                    self.stack.pop()
                    self.at = self.at.parent
            else:
                return
        self.stack.pop()
        self.at = self.at.parent

    def handle_data(self, data):
        if "\r" in data:
            self.fault("a carriage return in the text")
        # (a line end right behind the start of a pre is none of its text)
        if self.at.tag == "pre" and not self.at.children and data.startswith("\n"):
            data = data[1:]
            self.at.children.append("")
        self.text.append((tuple(self.stack), data))
        self.at.children.append(data)

    def finish(self):
        self.close()
        if self.stack:
            self.faults.append(f"{self.name}: left open: {' '.join(self.stack)}")
        if self.doctype is None or self.doctype.lower() != "doctype html":
            self.faults.append(f"{self.name}: no <!DOCTYPE html>")
        html = [e for e in self.elements if e[0] == "html"]
        if not html or not html[0][1].get("lang"):
            self.faults.append(f"{self.name}: no language said")
        if not any(e[0] == "meta" and e[1].get("charset") == "utf-8" for e in self.elements):
            self.faults.append(f"{self.name}: no <meta charset=utf-8>")
        if not self.said("title").strip():
            self.faults.append(f"{self.name}: no title")
        for tag in ("main",):
            if len([e for e in self.elements if e[0] == tag]) != 1:
                self.faults.append(f"{self.name}: not one <{tag}>")
        if len([e for e in self.elements if e[0] == "h1"]) > 1:
            self.faults.append(f"{self.name}: more than one <h1>")

    def said(self, tag):
        """The text in the elements of a name."""
        return "".join(t for path, t in self.text if tag in path)

    def all_text(self):
        return "".join(t for path, t in self.text if "body" in path)

    def all(self, tag=None, cls=None, **attributes):
        return self.root.all(tag, cls, **attributes)

    def first(self, tag=None, cls=None, **attributes):
        return self.root.first(tag, cls, **attributes)

    def by_id(self, name):
        return self.root.first(id=name)

    def said_all(self):
        return self.root.said()


def read_page(path):
    page = Page(os.path.basename(path))
    with open(path, "rb") as f:
        raw = f.read()
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError as e:
        page.faults.append(f"{page.name}: not UTF-8: {e}")
        text = raw.decode("utf-8", "replace")
    if "&#13;" in text:
        page.faults.append(f"{page.name}: a carriage return written as a character reference")
    page.feed(text)
    page.finish()
    return page


def read_directory(directory, pictures=False, endings=(".html",)):
    """Every page of a directory and of those in it: ({name: Page}, faults).
    A page in a directory of its own is named with it ("north/index.html").
    pictures: a picture, a film, a sound a page names must lie there.
    endings: what the name of a page's file ends in."""
    pages = {}
    faults = []
    files = set()
    for at, _, names in os.walk(directory):
        for name in sorted(names):
            path = os.path.relpath(os.path.join(at, name), directory).replace(os.sep, "/")
            files.add(path)
            if name.endswith(endings):
                pages[path] = read_page(os.path.join(at, name))
                pages[path].name = path
                faults.extend(f.replace(name + ":", path + ":", 1) if f.startswith(name + ":") and path != name else f for f in pages[path].faults)
    pages = dict(sorted(pages.items()))
    for name, page in pages.items():
        here = os.path.dirname(name)
        for tag, attribute, address, line in page.links:
            if re.match(r"^[a-zA-Z][a-zA-Z0-9+.-]*:", address) or address.startswith("//"):
                continue                       # another site, mail
            if address.startswith("/"):
                faults.append(f"{name}:{line}: an address from the top of a host: {address}")
                continue
            file, _, anchor = address.partition("#")
            to = os.path.normpath(os.path.join(here, file)).replace(os.sep, "/") if file else name
            if tag in ("img", "video", "audio") and not pictures:
                continue                       # a picture lies where the document has it
            if to.startswith("../") or to == "..":
                faults.append(f"{name}:{line}: {address} leads out of the directory of the pages")
                continue
            if file and to not in files:
                faults.append(f"{name}:{line}: {address} leads to no file")
                continue
            target = pages.get(to) if file else page
            if anchor and target is not None and anchor not in target.ids:
                faults.append(f"{name}:{line}: {address} leads to no id of that page")
    return pages, faults


COPIES = """<!DOCTYPE style-sheet PUBLIC "-//James Clark//DTD DSSSL Style Sheet//EN">
<style-sheet><style-specification><style-specification-body>
(declare-flow-object-class element "UNREGISTERED::James Clark//Flow Object Class::element")
(define known? (external-procedure "UNREGISTERED::Dazzle//Procedure::flow-object-class?"))
(root (make element gi: "p"
  (literal (if (if known? (apply known? (list "UNREGISTERED::Dazzle//Flow Object Class::file-copy")) #f) "yes" "no"))))
</style-specification-body></style-specification></style-sheet>
"""


def copies(engine, work):
    """Can this engine lay a file beside the pages it writes?"""
    os.makedirs(work, exist_ok=True)
    with open(os.path.join(work, "copies.dsl"), "w") as f:
        f.write(COPIES)
    with open(os.path.join(work, "copies.sgml"), "w") as f:
        f.write("<!DOCTYPE d [<!ELEMENT d (#PCDATA)>]><d>x</d>\n")
    done = subprocess.run([engine, "-t", "sgml-html", "-d", "copies.dsl", "copies.sgml"], cwd=work, capture_output=True)
    return done.stdout.decode("utf-8", "replace").strip() == "<p>yes</p>"


def set_html(engine, sheet, dcl, document, out, defines=()):
    """A document set as HTML into a directory: what the engine said. The
    engine is started beside the document and told the directory."""
    os.makedirs(out, exist_ok=True)
    command = [engine, "-t", "sgml-html"]
    if not any("%html-dir%" in define for define in defines):
        command += ["-V", f'(define %html-dir% "{os.path.realpath(out)}")']
    for define in defines:
        command += ["-V", define]
    command += ["-d", sheet, dcl, os.path.basename(document)]
    env = dict(os.environ, SP_ENCODING="utf-8")
    done = subprocess.run(command, cwd=os.path.dirname(os.path.abspath(document)), env=env, capture_output=True)
    said = (done.stdout + done.stderr).decode("utf-8", "replace").strip()
    lines = said.splitlines()
    # (a picture that is not there is said, once, and the pages are
    # written all the same: the caller looks at what is missing)
    missing = [m.group(1) for m in (re.search(r'cannot copy file "([^"]*)"', line) for line in lines) if m]
    if lines and len(missing) == len(lines):
        return "not there: " + " ".join(missing)
    if done.returncode != 0:
        return f"status {done.returncode}: {lines[0] if lines else ''}"
    return lines[0] if lines else ""


def do_read(directory, pictures=False):
    pages, faults = read_directory(directory, pictures)
    for fault in faults[:40]:
        print(fault)
    if len(faults) > 40:
        print(f"... and {len(faults) - 40} more")
    if not faults:
        ids = sum(len(p.ids) for p in pages.values())
        links = sum(len(p.links) for p in pages.values())
        print(f"ok {len(pages)} pages, {ids} ids, {links} links")
    return 1 if faults else 0


# the elements a name in a line becomes: a title shown again around the
# text (in the line of the pages a page stands in) brings them along
NAMES_IN_LINE = {"code", "samp", "kbd", "var", "em", "strong", "b", "i", "cite", "q", "abbr", "sub", "sup", "mark", "dfn"}


def classes_of(pages):
    """The classes of what stands AROUND the text of these pages (the head of a page with the way
    to the pages around it, its foot) -- without what a title shown there brings along -- and those
    of the text itself: ({class: tags}, {class: tags})."""
    around, text = {}, {}

    def walk(node, into, structure):
        if structure and node.tag in NAMES_IN_LINE:
            return
        for cls in node.classes():
            into.setdefault(cls, set()).add(node.tag)
        for child in node.elements():
            walk(child, into, structure)

    for page in pages.values():
        for node in page.all("header", "page-top") + page.all("footer"):
            walk(node, around, True)
        for node in page.all("main"):
            walk(node, text, False)
    return around, text


def do_documents(engine, sheet, dcl, work, documents):
    failed = 0
    pages_read = links = 0
    around, text = {}, {}
    pictures = copies(engine, work)
    missing = 0
    for k, document in enumerate(documents):
        out = os.path.join(work, f"html-{k}")
        said = set_html(engine, sheet, dcl, document, out)
        name = os.path.basename(document)
        there = pictures
        if said.startswith("not there: "):
            # (the documents of the tests name pictures nobody drew)
            lost = said.split(" ")[2:]
            beside = os.path.dirname(os.path.abspath(document))
            if any(os.path.exists(os.path.join(beside, file)) for file in lost):
                print(f"FAIL  {name}: a picture that IS there was not copied: {said}")
                failed += 1
                continue
            missing += len(lost)
            there = False
            said = ""
        if said:
            print(f"FAIL  {name} is not set as HTML: {said}")
            failed += 1
            continue
        pages, faults = read_directory(out, there)
        if not pages:
            print(f"FAIL  {name} set as HTML made no page")
            failed += 1
            continue
        if faults:
            print(f"FAIL  {name} as HTML: {faults[0]}" + (f" (and {len(faults) - 1} more)" if len(faults) > 1 else ""))
            failed += 1
        pages_read += len(pages)
        links += sum(len(p.links) for p in pages.values())
        for found, into in zip(classes_of(pages), (around, text)):
            for cls, tags in found.items():
                into.setdefault(cls, set()).update(tags)
    # a class the style sheet lays the navigation out by is no class an
    # element of the document gets: the steps of a procedure were a row
    # of buttons
    both = sorted(set(around) & set(text))
    if both:
        print("FAIL  a class of what stands around the text is a class of an element in it too: "
              + ", ".join(f"{cls} ({'/'.join(sorted(around[cls]))} around, {'/'.join(sorted(text[cls]))} in the text)" for cls in both))
        failed += 1
    if not failed:
        print(f"{len(documents)} documents set as HTML without a message: {pages_read} pages read, each well-formed, every id once on its page, {links} links that lead to a file and an id that are there, none of the {len(around)} classes around the text among the {len(text)} in it"
              + (f", every picture lying where its page says -- and {missing} that are not there said by the engine, the pages written all the same" if pictures else ""))
    return 1 if failed else 0



# ----------------------------------------------------------------- core

FILED = ('<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE book SYSTEM "dazy.dtd">\n'
         '<book xmlns="http://docbook.org/ns/docbook" version="5.2"><title>Filed</title>\n'
         '<chapter><title>One</title><para>Text{a}{A}{Enter}{enter}{colon}{bf}{option}{hub}{table}{fathoms}{plus}{star}'
         '<indexterm><primary>apple</primary><secondary>red</secondary></indexterm></para></chapter>\n'
         '<chapter><title>Two</title><para>More{colon}{A}{Enter}{color}{hub}'
         '<indexterm><primary>Apple</primary><secondary>green</secondary></indexterm>'
         '<indexterm><primary>apple</primary><secondary>green</secondary></indexterm></para></chapter>\n<index/>\n</book>\n')


def term(text, more=""):
    return f"<indexterm><primary{more}>{text}</primary></indexterm>"


def filed_document():
    """The document sheets/more.py files its index of: every case of filing."""
    return FILED.format(a=term("-a"), A=term("-A"), Enter=term("Enter"), enter=term("enter()"), colon=term("color:"),
                        bf=term("%bf-size%"), option=term("--option"), hub=term("Tidenhub", ' sortas="tide"'),
                        table=term("tide table", ' sortas="tide"'), fathoms=term("42 fathoms"), plus=term("+"),
                        star=term("*", ' sortas="042"'), color=term("color"))


SET = """<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE set SYSTEM "dazy.dtd">
<set xmlns="http://docbook.org/ns/docbook" version="5.2" xml:lang="en"><title>Two Books</title>
<book xml:id="north"><title>The North</title>
<chapter><title>Ice</title><para>Ice<indexterm><primary>ice</primary></indexterm> and
snow<indexterm><primary>snow</primary><secondary>wet</secondary></indexterm>. See <xref linkend="south-ice"/>,
<olink targetdoc="south" targetptr="south-ice"/>, <olink targetdoc="south">the other book</olink>,
<olink targetptr="floes">the floes</olink>, <olink targetdoc="north" targetptr="south-ice"/> and
<olink targetdoc="elsewhere" targetptr="floes"/>.</para>
<mediaobject><imageobject><imagedata fileref="fig/berg.svg"/></imageobject></mediaobject>
<section xml:id="floes"><title>Floes</title><para>Floes<indexterm><primary>ice</primary><secondary>floes</secondary></indexterm> drift.<indexterm><primary>pack ice</primary><see>ice</see></indexterm></para></section></chapter>
</book>
<book xml:id="south"><title>The South</title>
<chapter xml:id="south-ice"><title>Ice</title><para>Ice<indexterm significance="preferred"><primary>ice</primary></indexterm> again, and
<indexterm><primary>\u00c4quator</primary></indexterm><indexterm><primary>%show-ice%</primary></indexterm><indexterm><primary>-t</primary></indexterm><indexterm><primary>no ice</primary></indexterm>more.</para></chapter>
</book>
<setindex/>
</set>
"""

# A set whose books have indexes of their own: one made of the terms, one
# with a title and a name, and a book that has none. With {over} a
# setindex stands behind the books, and the first book has no index.
INDEXED_BOOKS = """<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE set SYSTEM "dazy.dtd">
<set xmlns="http://docbook.org/ns/docbook" version="5.2" xml:lang="en"><title>Three Books</title>
<book xml:id="north"><title>The North</title>
<chapter><title>Ice</title><para>Ice<indexterm><primary>ice</primary></indexterm> and
snow<indexterm><primary>snow</primary><secondary>wet</secondary></indexterm>.</para></chapter>
{north}</book>
<book xml:id="south"><title>The South</title>
<chapter xml:id="south-ice"><title>Ice</title><para>Ice<indexterm><primary>ice</primary></indexterm> again.</para></chapter>
<index xml:id="south-words"><title>Words</title></index>
</book>
<book xml:id="east"><title>The East</title>
<chapter xml:id="east-ice"><title>Ice</title><para>No terms.</para></chapter>
</book>
{over}</set>
"""

MARKED = """<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE book SYSTEM "dazy.dtd">
<book xmlns="http://docbook.org/ns/docbook" version="5.2" xml:lang="en"><title>Marked</title>
<chapter xml:id="one"><title>One, with <function>tide-of</function></title><para>Text<indexterm><primary>tide-of (procedure)</primary></indexterm>
<indexterm><primary><function>attribute-string</function></primary></indexterm>
<indexterm><primary>tides</primary><secondary>asked with <function>tide-of</function></secondary></indexterm>
<indexterm><primary><keycap>Enter</keycap></primary><secondary>in a   <tag>title</tag></secondary></indexterm>
<indexterm><primary>  <parameter>%show-tides%</parameter>  </primary></indexterm>
<indexterm><primary>moon</primary><see><function>tide-of</function> (procedure)</see></indexterm>.</para></chapter>
<chapter xml:id="two"><title>Two</title><para>More<indexterm><primary><function>tide-of</function> (procedure)</primary></indexterm>
<indexterm><primary>tides</primary><secondary>asked with tide-of</secondary></indexterm>
<indexterm><primary><option>-t</option></primary></indexterm><indexterm><primary>notion</primary></indexterm>.</para></chapter>
<index/>
</book>
"""

ARTICLE = """<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE article SYSTEM "dazy.dtd">
<article xmlns="http://docbook.org/ns/docbook" version="5.2" xml:lang="de"><title>Der Hafen</title>
<section xml:id="mole"><title>Die Mole</title><para>Text.</para>
<section><title>Das Feuer</title><para>Mehr.</para></section></section>
<section><title>Die Einfahrt</title><para>Text mit <quote>Rede</quote>, siehe <xref linkend="mole"/>.</para></section>
</article>
"""


# Long names wherever a page has text, a command in the text and in the
# index, a name marked up as code and one as a literal, and a picture that
# lies beside the document: what narrow.mjs opens in a narrow window.
LONG = "tools/release/harbour_master/build-archive.configuration.xml"
NAMED = """<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE book SYSTEM "dazy.dtd">
<book xmlns="http://docbook.org/ns/docbook" xmlns:xlink="http://www.w3.org/1999/xlink" version="5.2" xml:lang="en"><title>Names</title>
<chapter xml:id="names"><title>The file <filename>%(long)s</filename> and its parameter <code>%(parameter)s</code></title>
<para>Text with <filename>%(long)s</filename>, with <code>%(parameter)s</code>, with <code>%(unbroken)s</code>, with the command
<command>sound</command><indexterm><primary><command>sound</command></primary></indexterm> and at <link xlink:href="https://harbour.example.org/pilots/%(long)s"/>.
<indexterm><primary><code>%(parameter)s</code></primary></indexterm>
<indexterm><primary><code>plumb</code></primary></indexterm><indexterm><primary><literal>fathom</literal></primary></indexterm>
<indexterm><primary>depth</primary><secondary>with <command>lead</command></secondary><see><command>sound</command></see></indexterm></para>
<section xml:id="deep"><title>With <command>sound</command> and <filename>%(long)s</filename></title>
<variablelist><varlistentry><term><code>%(parameter)s</code></term><listitem><para>A term that is a long name.</para></listitem></varlistentry></variablelist>
<itemizedlist><listitem><para><filename>%(long)s</filename></para></listitem></itemizedlist>
<informaltable><tgroup cols="3"><thead><row><entry>Name</entry><entry>File</entry><entry>What it is</entry></row></thead>
<tbody><row><entry><code>%(parameter)s</code></entry><entry><filename>%(long)s</filename></entry><entry>A cell of words beside two cells of names.</entry></row>
<row><entry><code>%(unbroken)s</code></entry><entry><filename>book.xml</filename></entry><entry>And a name without a place.</entry></row></tbody></tgroup></informaltable>
<figure xml:id="fig-chart"><title>A chart</title><mediaobject><imageobject><imagedata fileref="chart.svg"/></imageobject></mediaobject></figure>
<para>Called<footnote><para>A note with <filename>%(long)s</filename>.</para></footnote>.</para>
<para xml:id="short">Short ones: <option>-t</option>, <option>--fonts</option>, <code>line-height</code>, <filename>book.xml</filename>,
<literal>0.2.38</literal>, <option>-t pdf</option>, <command>dazzle -t sgml-html</command>, <filename>docbook/<replaceable>name</replaceable>.dsl</filename>,
<filename>/usr/local/.config</filename>, <code>key:-default</code>, <uri>https://example.org/books/dazy</uri>.</para>
<programlisting xml:id="kept">cp %(long)s line-height -t pdf <filename>%(long)s</filename></programlisting>
</section></chapter>
<index/>
</book>
""" % {"long": LONG, "parameter": "%always-format-the-soundings-of-the-outer-roads-as-a-table%", "unbroken": "anIdentifierWithoutAnyPlace" * 3}


# Listings in the languages the stylesheets read, one without a language,
# one in a language they do not know, one with elements in it.
COLOURED = """<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE article SYSTEM "dazy.dtd">
<article xmlns="http://docbook.org/ns/docbook" version="5.2" xml:lang="en"><title>Listings</title>
<programlisting xml:id="l-dsssl" language="DSSSL">;; A rule; it's short.
(element para
  (make paragraph font-size: 12pt quadding: 'start
    (if #t (literal "a (b) ; c") (process-children))))
(define %x% -3) "two
lines"</programlisting>
<programlisting xml:id="l-xml" language="xml">&lt;?xml version="1.0"?>
&lt;!DOCTYPE book [ ]>&lt;!-- a > comment -->
&lt;book xml:id="b">&lt;title>A &amp;amp; B&lt;/title>
&lt;para role='x > y'/>&lt;/book></programlisting>
<programlisting xml:id="l-sh" language="sh"># set it
for f in *.xml; do
  $DAZZLE -t pdf "$f" a#b ${OUT}
done</programlisting>
<programlisting xml:id="l-python" language="python">def f(x):
    return None if x == 0x1f else 'it\\'s'  # done</programlisting>
<programlisting xml:id="l-js" language="javascript">// one
const a = `a ${b}`; /* two
   lines */ return null;</programlisting>
<programlisting xml:id="l-c" language="c">int main(void) { return 0; }</programlisting>
<programlisting xml:id="l-hints" language="xml">&lt;?ed-version 1?>
&lt;?ed element="note" tip="Beside the matter; a warning"?>
&lt;!DOCTYPE memo SYSTEM "memo.dtd" [
  &lt;!ENTITY % ed SYSTEM "docbook.ed"> %ed;
]></programlisting>
<programlisting xml:id="l-dtd" language="dtd">&lt;!ELEMENT memo (title, (p | note)+)>  &lt;!-- a memo -->
&lt;!ELEMENT p (#PCDATA | em)*>
&lt;!ATTLIST p align (left | right) "left" id ID #IMPLIED -- its name -- ></programlisting>
<programlisting xml:id="l-none">(define x 1) ; nothing</programlisting>
<programlisting xml:id="l-unknown" language="befunge">(define x 1) ; nothing</programlisting>
<programlisting xml:id="l-marked" language="dsssl">(define <replaceable>name</replaceable> 12pt) <co xml:id="co-1"/> ; the end</programlisting>
</article>
"""

# Pictures of a book that lies one directory under them: a bitmap and a
# drawing in directories, one named twice, one from outside the document's
# directory, one for print beside the one a browser shows, a film, one
# that is not there, one with an address of its own.
PICTURED = """<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE article SYSTEM "dazy.dtd">
<article xmlns="http://docbook.org/ns/docbook" version="5.2" xml:lang="en"><title>Pictures</title>
<mediaobject><imageobject><imagedata fileref="../fig/print.pdf"/></imageobject><imageobject><imagedata fileref="../fig/dots.png"/></imageobject></mediaobject>
<para>In a line: <inlinemediaobject><imageobject><imagedata fileref="../fig/deep/chart.svg"/></imageobject></inlinemediaobject>.</para>
<mediaobject><imageobject><imagedata fileref="./../fig/dots.png"/></imageobject></mediaobject>
<mediaobject><imageobject><imagedata fileref="../../html-shared/logo.png"/></imageobject></mediaobject>
<mediaobject><imageobject><imagedata fileref="../fig/nowhere.png"/></imageobject><textobject><phrase>Nowhere</phrase></textobject></mediaobject>
<mediaobject><imageobject><imagedata fileref="../fig/nowhere.png"/></imageobject></mediaobject>
<mediaobject><videoobject><videodata fileref="../fig/film.mp4"/></videoobject></mediaobject>
<mediaobject><imageobject><imagedata fileref="https://pictures.example.org/far.png"/></imageobject></mediaobject>
</article>
"""


# A set of three books of two parts each; chapters with sections, IDs in
# capitals.
def moved_document():
    books = []
    for b in (1, 2, 3):
        parts = "".join(
            f'<part xml:id="P{b}{n}"><title>Part {b}{n}</title>'
            f'<chapter xml:id="Ch{b}{n}"><title>Chapter {b}{n}</title><para>See <xref linkend="P31"/> and <xref linkend="P12"/>.</para>'
            f'<section xml:id="First{b}{n}"><title>First {b}{n}</title><para>One.</para></section>'
            f'<section xml:id="Second{b}{n}"><title>Second {b}{n}</title><para>Two.</para></section></chapter></part>\n'
            for n in (1, 2))
        books.append(f'<book xml:id="Book{b}"><title>Book {b}</title>\n{parts}</book>\n')
    return ('<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE set SYSTEM "dazy.dtd">\n'
            '<set xmlns="http://docbook.org/ns/docbook" version="5.2" xml:id="Coast"><title>Three</title>\n'
            + "".join(books) + '</set>\n')


# A book with a procedure, a picture and a grammar.
GRAMMAR = """<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE book SYSTEM "dazy.dtd">
<book xmlns="http://docbook.org/ns/docbook" version="5.2" xml:id="why"><title>Why</title>
<chapter xml:id="sums"><title>Sums</title>
<para>A sum is made of <nonterminal def="#term">terms</nonterminal><indexterm><primary>sum</primary></indexterm>.</para>
<procedure><step><para>Read <link linkend="grammar">the grammar</link>.</para></step><step><para>Add.</para></step></procedure>
<mediaobject><imageobject><imagedata fileref="fig/berg.svg" width="40mm"/></imageobject><textobject><phrase>A berg</phrase></textobject></mediaobject>
</chapter>
<chapter xml:id="grammar"><title>Grammar</title>
<productionset><title>Sums</title>
<production xml:id="sum"><lhs>Sum</lhs><rhs><nonterminal def="#term">Term</nonterminal> <nonterminal def="term">Term</nonterminal> <nonterminal def="#nowhere">Lost</nonterminal></rhs></production>
<production xml:id="term"><lhs>Term</lhs><rhs>digit</rhs></production>
</productionset></chapter>
<index/>
</book>
"""

# A stylesheet over html.dsl that fills the three places for what is
# one's own.
HOOKED = """<!DOCTYPE style-sheet PUBLIC "-//James Clark//DTD DSSSL Style Sheet//EN" [
<!ENTITY html.dsl SYSTEM "%s" CDATA DSSSL>
]>
<style-sheet>
<style-specification use="html">
<style-specification-body>
(define ($html-under-title$ nd)
  (h "p" '(("class" "also"))
    (h "a" (list (list "href" (shared-address "why.pdf" nd))) (literal "This book as a PDF"))))
(define ($html-page-top$ nd)
  (h "a" (list (list "class" "own-button") (list "href" (shared-address "why.pdf" nd))) (literal "PDF of " (page-name nd))))
(define ($html-picture$ nd address alt sizes)
  (h "object" (list (list "data" address) (list "type" "image/svg+xml") (list "style" sizes))
    (literal alt)))
</style-specification-body>
</style-specification>
<external-specification id="html" document="html.dsl">
</style-sheet>
"""


def css_of(out):
    with open(os.path.join(out, "dazy.css"), encoding="utf-8") as f:
        return f.read()


def do_core(engine, sheet, dcl, core, more, work):
    failed = []
    checks = 0

    def check(held, text):
        nonlocal checks
        checks += 1
        if not held:
            failed.append(text)

    def made(name, document, *defines):
        """A document set into a directory of the work: its pages (None where the engine said something)."""
        out = os.path.join(work, "html-" + name)
        said = set_html(engine, sheet, dcl, document, out, defines)
        check(not said, f"{name}: {said}")
        if said:
            return None, out
        pages, faults = read_directory(out, pictures)
        check(not faults, f"{name}: {faults[0] if faults else ''}")
        return pages, out

    def written(name, text):
        path = os.path.join(work, name)
        with open(path, "w", encoding="utf-8") as out:
            out.write(text)
        dtd = os.path.join(work, "dazy.dtd")
        if not os.path.exists(dtd):
            with open(os.path.join(os.path.dirname(dcl), "dazy.dtd"), "rb") as f, open(dtd, "wb") as g:
                g.write(f.read())
        return path

    def texts(nodes):
        return [n.said() for n in nodes]

    # can the engine lay a picture beside the pages? What needs that is
    # asked only of one that can.
    pictures = copies(engine, work)
    skipped = []

    # ---- the core document: a book in pages
    pages, out = made("core", core)
    if pages:
        names = sorted(pages)
        check(names == ["app.html", "index.html", "land.html", "pre.html", "water.html"],
              f"the pages of a book are its first page and one for each chapter, named by their IDs: {names}")
        for name in ("dazy.css", "dazy-search.js", "dazy-index.js"):
            check(os.path.isfile(os.path.join(out, name)) and os.path.getsize(os.path.join(out, name)) > 100, f"{name} is written beside the pages")
        css = open(os.path.join(out, "dazy.css"), encoding="utf-8").read()
        check("prefers-color-scheme: dark" in css and "@media print" in css and "<![CDATA[" not in css and "http" not in css.replace("a[href^=http]", ""),
              "the style sheet written has its rules for dark and for paper, no mark of the stylesheet left in it and nothing fetched")
        start, water = pages["index.html"], pages["water.html"]
        # the head
        check(water.first("html").get("lang") == "en", "a page says the language of the document")
        check(water.first("title").said() == "Chapter 1. The Water \u2013 The Harbour Book", f"the title of a page: {water.first('title').said()!r}")
        rel = {n.get("rel"): n.get("href") for n in water.all("link")}
        check(rel.get("stylesheet") == "dazy.css" and rel.get("home") == "index.html" and rel.get("up") == "index.html"
              and rel.get("prev") == "pre.html" and rel.get("next") == "land.html",
              f"the head names the style sheet and the pages around: {rel}")
        check(not any(n.get("style") for n in water.all() if n.tag not in ("td", "th", "col", "tr", "img", "ul", "ol", "li", "div")),
              "no element has a style of its own but a cell, a column, a picture, a list")
        # over the text
        trail = water.first("nav", "trail")
        check(trail and texts(trail.all("li")) == ["The Harbour Book", "Chapter 1. The Water"]
              and trail.first("a").get("href") == "index.html" and trail.first("span").get("aria-current") == "page",
              "the pages a page stands in, from the first down to itself")
        steps = water.first("nav", "page-steps")
        check(steps and [(a.get("rel"), a.get("href")) for a in steps.all("a")] == [("prev", "pre.html"), ("up", "index.html"), ("next", "land.html")],
              f"the way to the page before, the one above and the one behind: {[(a.get('rel'), a.get('href')) for a in steps.all('a')] if steps else None}")
        box = water.first("div", "search")
        check(box and box.get("data-source") == "dazy-index.js" and box.first("a") and box.first("a").get("href") == "index.html",
              "the box of the search is a link as the page is written -- to the first page, where the document has no index")
        check(len(start.first("nav", "page-steps").all("a")) == 1 and pages["app.html"].first("nav", "page-steps").all("a")[-1].get("rel") == "up",
              "the first page has no page before it, the last none behind it")
        # the first page: title matter and contents
        head = start.first("header", "titlepage")
        check(head and head.first("h1").said() == "The Harbour Book" and head.first("p", "subtitle")
              and "Ada Quay" in head.said(), "the title matter of a book stands at the head of its first page")
        more_matter = start.first("div", "titlepage-more")
        check(more_matter and "Copyright \u00a9 2026 The Harbour Office" in more_matter.said() and "Free to copy." in more_matter.said(),
              "what the back of a title page has stands under the title matter")
        toc = start.first("nav", "toc")
        lines = [(a.said(), a.get("href")) for a in toc.all("a")] if toc else []
        check(("Chapter 1. The Water", "water.html") in lines and ("1.1. Tides", "water.html#tides") in lines
              and ("1.1.1. Deep Water", "water.html#deep") in lines and ("Appendix A. Tables of the Year", "app.html") in lines
              and ("Before the First Tide", "pre.html") in lines,
              f"the contents of a book name its chapters and sections with their labels, as the printed pages do: {lines[:6]}")
        # a chapter: headings by their level, the contents of the page
        check(texts(water.all("h1")) == ["Chapter 1. The Water"] and texts(water.all("h2")) == ["1.1. Tides", "1.2. The Moles"]
              and texts(water.all("h3")) == ["1.1.1. Deep Water"],
              f"headings: the chapter's is the page's first, sections follow by their depth: {texts(water.all('h1') + water.all('h2') + water.all('h3'))}")
        check(water.by_id("tides") and water.by_id("tides").tag == "section" and "section" in water.by_id("tides").classes(),
              "a section is a section of HTML with the class of its element and its ID")
        local = water.first("nav", "page-toc")
        check(local and [a.get("href") for a in local.all("a")] == ["water.html#tides", "water.html#deep", "water.html#moles"],
              "a page has the contents of its own sections")
        january = pages["app.html"].first("section", "section")
        check(january and january.get("id") == "app-section-1",
              f"a section without an ID is named after the nearest element with one and its place under it: {january.get('id') if january else None}")
        # in a line
        para = water.first("p", "para")
        check(para.first("em", "emphasis").said() == "stress" and para.first("strong", "emphasis").said() == "weight"
              and para.first("code", "literal").said() == "literal" and para.first("code", "filename")
              and para.first("sub") and para.first("sup", "superscript"),
              "what stands in a line is the element of HTML for it, with the DocBook name as its class")
        check("\u201cquotation with \u2018another\u2019 in it\u201d" in para.said(), f"a quotation has the marks of its language: {para.said()[:160]!r}")
        link = para.first("a", "link")
        check(link and link.get("href") == "https://example.org/tides" and para.first("span", "link"),
              "a link leads to its address, and one without a target is its text")
        # a footnote
        call = para.first("sup", "footnote-call")
        notes = water.first("section", "footnotes")
        item = notes.first("li") if notes else None
        check(call and item and call.first("a").said() == "1" and item.get("value") == "1"
              and call.first("a").get("href") == "water.html#" + item.get("id")
              and item.first("a", "footnote-back").get("href") == "#" + call.first("a").get("id")
              and "The note's text." in item.said(),
              "a footnote is called by its number, stands at the end of its page, and each leads to the other")
        check(notes and water.first("main").elements()[-1] is notes, "the footnotes are the last thing of a page's text")
        # references say what the printed pages say
        refs = texts(water.by_id("tides").all("a", "xref"))
        check(refs[:4] == ["Table 1.1", "Example 1.1", "Equation 1.1", "Section 1.1.1"], f"references to a table, an example, an equation, a section: {refs}")
        there = [a.get("href") for a in water.by_id("tides").all("a", "xref")][:4]
        check(there == ["water.html#tab-tides", "water.html#ex-log", "water.html#eq-level", "water.html#deep"], f"and lead there: {there}")
        far = [(a.said(), a.get("href")) for a in pages["land.html"].all("a", "xref")]
        check(far == [("Chapter 1", "water.html"), ("Appendix A", "app.html")], f"a reference to a chapter leads to its page: {far}")
        # a table
        table = water.by_id("tab-tides")
        inner = table.first("table") if table else None
        check(inner and inner.first("caption").said() == "Table 1.1. High and low water" and inner.parent.get("class") == "table-box"
              and "frame-all" in inner.classes(), "a CALS table is a table of HTML in a box of its own, its title the caption")
        cols = [c.get("style") for c in inner.all("col")] if inner else []
        check(cols == ["width: 50%", "width: 25%", "width: 25%"], f"the columns have the widths the document says, as shares: {cols}")
        heads = inner.first("thead").all("th") if inner else []
        check(texts(heads) == ["Day", "High", "Low"] and all(h.get("scope") == "col" for h in heads), "the cells of the head are th")
        cells = inner.first("tbody").all("td") if inner else []
        check(cells and cells[1].get("style") == "text-align: right" and any(c.get("colspan") == "2" for c in cells)
              and any(len(c.all("p")) == 2 for c in cells), "a cell is aligned as it says, goes over the columns it names, and holds its paragraphs")
        plain = water.first("div", "informaltable")
        check(plain and "html-model" in plain.classes() and texts(plain.all("th")) == ["Berth", "Depth"] and texts(plain.all("td")) == ["1", "3.5"],
              "a table in the HTML model is passed on")
        # an example, a listing, an equation, a figure
        example = water.by_id("ex-log")
        check(example and example.tag == "figure" and example.first("figcaption").said() == "Example 1.1. An entry of the log"
              and example.first("pre", "programlisting") and example.first("code", "language-text")
              and example.first("pre").text().startswith("\n06:10  high water") is False and "06:10  high water  4.10 m\n12:25" in example.first("pre").text(),
              "an example is a figure with its caption, its listing a pre with code that keeps its lines")
        figure = water.by_id("fig-plan")
        check(figure and figure.elements()[-1].tag == "figcaption" and figure.first("img").get("src") == "plan.svg" and figure.first("img").get("alt") == "",
              "a figure has its title under it, and its picture by the address the document says")
        check(not pages["land.html"].by_id("fig-land").first("img") and "A plan is to come." in pages["land.html"].by_id("fig-land").said(),
              "a mediaobject without a picture is its text")
        equation = water.by_id("eq-level")
        check(equation and "(1.1)" in equation.said() and equation.first("figcaption").said() == "Equation 1.1. The level", "an equation has its title and its number")
        # lists
        moles = water.by_id("moles")
        check(len(moles.all("ul")) == 2 and moles.first("ul").first("li").first("p") and len(moles.first("ol").all("li")) == 2
              and texts(moles.all("dt")) == ["mole", "light"] and len(moles.all("dd")) == 2,
              "lists are ul, ol and dl, an item its paragraphs")
        check(texts(moles.first("ol", "steps").all("li")) == ["Make fast forward.", "Make fast aft."] and moles.first("div", "procedure").first("p", "title").said() == "Mooring" if moles.first("ol", "steps") else False,
              "a procedure has its title and its steps as a counted list")
        note, warning = moles.first("aside", "note"), moles.first("aside", "warning")
        check(note and note.first("p", "title").said() == "Note" and warning and warning.first("p", "title").said() == "Rocks"
              and warning.get("role") == "alert", "an admonition is an aside under its title, or under the word for it")
        run_in = moles.first("div", "formalpara")
        check(run_in and run_in.first("p").said() == "Run in. A paragraph whose title runs into it." and run_in.first("strong", "title"),
              "the title of a formalpara runs into its paragraph")
        quote = moles.first("blockquote")
        check(quote and quote.elements()[-1].said() == "\u2014 A pilot", "who said a quotation stands under it")

    # ---- the same book as ONE page, and with its sections as pages
    pages, out = made("one", core, "(define %html-one-page% #t)")
    if pages:
        one = pages.get("index.html")
        check(list(pages) == ["index.html"] and texts(one.all("h1")) == ["The Harbour Book"]
              and "Chapter 1. The Water" in texts(one.all("h2")) and "1.1. Tides" in texts(one.all("h3")) and "1.1.1. Deep Water" in texts(one.all("h4")),
              f"%html-one-page%: one page, the headings one level down for each element they stand in: {list(pages)}")
        check(all(a.get("href").startswith("index.html#") for a in one.first("nav", "toc").all("a")) and not one.first("nav", "page-steps"),
              "%html-one-page%: the contents lead into the page, and no page is around it")
        check(len(one.all("section", "footnotes")) == 1, "%html-one-page%: the footnotes of the whole document at its end")
    pages, out = made("deep", core, "(define %html-section-page-depth% 1)")
    if pages:
        check("tides.html" in pages and "moles.html" in pages and "app-section-1.html" in pages and "deep.html" not in pages,
              f"%html-section-page-depth% 1: the sections of a chapter are pages, theirs are not: {sorted(pages)}")
        check("tides.html" in pages and texts(pages["tides.html"].all("h1")) == ["1.1. Tides"] and texts(pages["tides.html"].all("h2")) == ["1.1.1. Deep Water"]
              and pages["tides.html"].first("link", rel="up").get("href") == "water.html"
              and [a.get("href") for a in pages["water.html"].first("nav", "page-toc").all("a")] == ["tides.html", "tides.html#deep", "moles.html"],
              "%html-section-page-depth% 1: a section's page has its heading first, and its chapter names it")
        check("water.html" in pages and pages["water.html"].first("sup", "footnote-call") and pages["water.html"].first("section", "footnotes")
              and not pages["tides.html"].first("section", "footnotes"), "a footnote stands at the end of the page it is called on")
    # ---- where the pages lie and what they are called
    pages, out = made("named", core, '(define %html-root-name% "start")', '(define %html-ext% ".htm")',
                      f'(define %html-dir% "{os.path.realpath(os.path.join(work, "html-named", "site", "book"))}")',
                      '(define %html-css-file% #f)', '(define %html-css-more% (list "../own.css" "more.css"))', '(define %html-search% #f)',
                      '(define %html-foot-text% "Set with dazzle.")')
    lying = os.path.join(out, "site", "book")
    check(not pages and os.path.isfile(os.path.join(lying, "start.htm")) and os.path.isfile(os.path.join(lying, "water.htm")),
          "%html-dir%, %html-root-name%, %html-ext%: the pages lie in the directory named, under the names asked for")
    if os.path.isfile(os.path.join(lying, "water.htm")):
        water = read_page(os.path.join(lying, "water.htm"))
        check([n.get("href") for n in water.all("link", rel="stylesheet")] == ["../own.css", "more.css"] and not os.path.exists(os.path.join(lying, "dazy.css")),
              "%html-css-file% #f, %html-css-more%: only the style sheets of one's own are named, and none is written")
        check(not water.first("div", "search") and not water.first("script") and not os.path.exists(os.path.join(lying, "dazy-index.js"))
              and not os.path.exists(os.path.join(lying, "dazy-search.js")), "%html-search% #f: no box, no script, no data")
        check(water.by_id("fig-plan").first("img").get("src") == "plan.svg" and (not pictures or os.path.isfile(os.path.join(lying, "plan.svg"))),
              "%html-dir%: a picture lies with the pages")
        check(water.first("p", "foot-text") and water.first("p", "foot-text").said() == "Set with dazzle.", "%html-foot-text%")
        check(water.first("link", rel="prev").get("href") == "pre.htm" and water.first("link", rel="home").get("href") == "start.htm", "and the pages name each other so")

    # ---- more: listings with numbers and marks, an index, a glossary, a bibliography, a reference page
    pages, out = made("more", more)
    if pages:
        c1, c2 = pages.get("c1.html"), pages.get("c2.html")
        check("p1.html" in pages and pages["p1.html"].first("div", "partintro")
              and [a.get("href") for a in pages["p1.html"].first("nav", "toc").all("a")][:1] == ["c1.html"],
              "a part has a page: its title, its introduction, its chapters")
        listings = c1.all("div", "listing")
        numbered = listings[0] if listings else NOTHING
        check(numbered and "numbered" in numbered.classes() and numbered.first("pre", "line-numbers").get("aria-hidden") == "true"
              and numbered.first("pre", "line-numbers").text().split("\n")[:4] == ["\u00a0\u00a08\u00a0", "", "\u00a010\u00a0", ""]
              and numbered.first("pre", "programlisting").text() == "alpha\nbravo\ncharlie\ndelta",
              f"a numbered listing has its numbers in a column beside it, a line for each of its lines: {numbered.first('pre', 'line-numbers').text()!r}" if numbered else "a numbered listing")
        marked = listings[1] if len(listings) > 1 else NOTHING
        marks = marked.first("pre", "line-marks")
        check(marks and marks.text().split("\n")[:3] == ["", "(1)", "(2)"], "the marks of callouts stand at their lines")
        first_mark = marks.first("a")
        callouts = c1.first("div", "calloutlist")
        check(first_mark and first_mark.get("id") == "a1" and callouts
              and first_mark.get("href") == "c1.html#" + callouts.first("div", "callout").get("id")
              and callouts.first("dt").first("a").get("href") == "c1.html#a1" and callouts.first("dt").said() == "(1)",
              "a mark leads to the callout that explains it, and the callout back to the mark")
        check(c1.first("ul", "simplelist").get("style") == "grid-template-columns: repeat(2, 1fr)", "a simple list has the columns it says")
        check(c1.first("p", "funcprototype").said() == "int tide(int hour, char *port);", f"a function's synopsis: {c1.first('p', 'funcprototype').said()!r}")
        check(c1.by_id("f1").first("img").get("style") == "width: 40mm", "a picture is as wide as the document says")
        heading = c1.by_id("s1").first("h2")
        check(heading and heading.first("sup", "footnote-call") and "Asked often." in c1.first("section", "footnotes").said()
              and all(not a.first("sup") for a in c1.first("nav", "page-toc").all("a")) and c1.first("nav", "page-toc").all("a")[0].said() == "1.1. Questions",
              "a footnote in a title is called at the heading and not where the title is shown again")
        question = c1.first("div", "question")
        check(question and question.first("span", "label").said() == "1." and not c1.first("div", "answer").first("span", "label"),
              "a question has the number its set asks for")
        refs = texts(c1.by_id("s1").all("a", "xref"))
        check(refs == ["Chapter 2, Reference", "see Reference (2), p.", "tidectl(8)", "[QUAY26]"],
              f"references by label, by template, to a reference page, to a bibliography -- as the printed pages say them, without the page: {refs}")
        check(len(c1.all("math")) == 2 and c1.first("math").first("mroot") and c1.first("math").first("mi").said() == "x",
              "MathML is passed on as MathML")
        check("Level: fatal" in c1.first("div", "msgentry").said(), "the facts of a message have their words")
        entry = c2.by_id("tidectl")
        check(entry and entry.first("h2").said() == "tidectl" and entry.first("section", "refnamediv").first("h3").said() == "Name"
              and "tidectl \u2014 ask the gauge" in entry.first("section", "refnamediv").said() and entry.first("p", "cmdsynopsis").said() == "tidectl [-v] {port}",
              "a reference page: its name as its heading, its names and purpose, its synopsis")
        biblio = pages.get("more-bibliography-1.html")
        check(biblio and biblio.first("h1").said() == "Bibliography" and biblio.by_id("b1").said() == "[QUAY26], On Moles, Ada Quay, 2026."
              and biblio.by_id("b1").first("cite"), f"a bibliography without a title has the word for it, its entries their parts: {biblio.by_id('b1').said() if biblio else None!r}")
        glossary = pages.get("more-glossary-1.html")
        check(glossary and texts(glossary.all("dt")) == ["Fairway", "Neap"] and "See Fairway" in glossary.first("dl").said() and glossary.first("dd", "glosssee").first("a").get("href") == "more-glossary-1.html#" + glossary.first("div", "glossentry").get("id"),
              "a glossary is a list of terms and what they mean")
        term_link = c1.first("a", "glossary-link")
        check(term_link and term_link.said() == "fairway" and term_link.get("href") == "more-glossary-1.html#" + glossary.first("div", "glossentry").get("id") if glossary else False,
              "a term in the text leads to its entry in the glossary")
        # the index made of the index terms
        index = pages.get("more-index-1.html")
        check(index and index.first("h1").said() == "Index" and texts(index.first("nav", "index-letters").all("a")) == ["Numbers", "M", "T"],
              "the index has its heading and the letters to jump by")
        entries = [li for letter in index.all("div", "index-letter") for li in letter.all("li")] if index else []
        said = [li.first("span").said() + " |" + "|".join(a.said() for a in (li.first("span", "places").all("a") if li.first("span", "places") in li.elements() else []))
                + "|" + "".join(r.said() for r in li.elements() if "refers" in r.classes()) for li in entries]
        check(said == ["42 fathoms |Listings|", "Moon ||; see tides", "tides |Listings|", "neap |Reference|; see also moon", "spring |Listings|", "Tides |Reference|"],
              f"the index made of the index terms says the place of each: {said}")
        moon = entries[1] if len(entries) > 1 else NOTHING
        tides = entries[2] if len(entries) > 2 else NOTHING
        check(moon and tides and moon.first("span", "refers").first("a").get("href") == "#" + tides.get("id"),
              "what an entry refers to leads to that entry")
        place = tides.first("span", "places").first("a") if tides else None
        check(place and place.get("href").startswith("c1.html#") and c1.by_id(place.get("href").split("#")[1])
              and "indexterm" in c1.by_id(place.get("href").split("#")[1]).classes() and c1.by_id(place.get("href").split("#")[1]).said() == "",
              "a place of the index leads to the index term itself, which is nothing on its page")
        check(pages["index.html"].first("div", "search").first("a").get("href") == "more-index-1.html" and pages["index.html"].first("link", rel="index").get("href") == "more-index-1.html",
              "the box of the search is a link to the index where a script does not make it a box")
    shown, out = made("shown", more, "(define %show-indexterms% #t)", "(define %show-comments% #f)")
    if shown:
        terms = texts(shown["c1.html"].all("span", "shown"))
        check(terms[:3] == ["\u2039tides\u203a", "\u2039Moon; see tides\u203a", "\u2039tides, spring \u2026\u203a"], f"%show-indexterms%: an index term is shown where it stands: {terms[:3]}")

    # ---- what is in a document for whoever writes it: the switches of the printed pages, by their names
    switches = os.path.join(os.path.dirname(more), "switches.xml")
    pages, out = made("switches", switches)
    if pages:
        page = pages["index.html"]
        check(page.first("span", "remark").said() == "check the hour" and page.first("aside", "annotation").said() == "An annotation of the paragraph."
              and not page.all("span", "shown") and len(page.all("span", "indexterm")) == 7 and all(t.said() == "" for t in page.all("span", "indexterm")),
              "as the printed pages: a remark and an annotation are shown, an index term is a place and nothing to read")
        data = open(os.path.join(out, "dazy-index.js"), encoding="utf-8").read()
        check('["water",[["Switches","index.html#p1"],["A section","index.html#s1"]],["sea"],[],[]]' in data and "index: null" in data,
              "an index term that names its zones leads to them; a document with index terms and no index has them for the search all the same")
    pages, out = made("switched", switches, "(define %show-comments% #f)", "(define %show-annotations% #f)", "(define %show-indexterms% #t)")
    if pages:
        page = pages["index.html"]
        check(not page.first("span", "remark") and not page.first("aside", "annotation"), "%show-comments% #f, %show-annotations% #f: neither is on the page")
        shown = texts(page.all("span", "shown"))
        check("\u2039tides, spring, high; see also moon\u203a" in shown and any(t.startswith("\u2039harbour") for t in shown) and "\u2039water; see sea @ p1 s1\u203a" in shown
              and page.first("p", "shown").said() == "\u2039between paragraphs\u203a",
              f"%show-indexterms%: every index term says what it files: {shown}")

    # ---- the index: how its terms are filed -- the lists are those sheets/more.py holds the printed index to
    filed = written("html-filed.xml", filed_document())

    def index_lines(pages):
        index = pages.get("index-1.html") if pages else None
        if not index:
            return []
        lines = []
        for letter in index.all("div", "index-letter"):
            lines.append(letter.elements()[0].said())
            for li in letter.all("li"):
                places = li.first("span", "places")
                where = ",".join(a.said() for a in places.all("a")) if places and places in li.elements() else ""
                lines.append(li.first("span").said().replace(" ", "") + ("," + where if where else ""))
        return lines

    by_letters, out = made("filed", filed)
    both = "One,Two"
    want = ["Symbols", "+,One", "*,One", "Numbers", "42fathoms,One", "A", "-a,One", "-A," + both, "apple", "green,Two", "red,One", "Apple", "green,Two",
            "B", "%bf-size%,One", "C", "color,Two", "color:," + both, "E", "enter(),One", "Enter," + both, "O", "--option,One",
            "T", "Tidenhub," + both, "tidetable,One"]
    check(index_lines(by_letters) == want, f"the index is not filed by letters as the printed one is: {index_lines(by_letters)}")
    by_signs, _ = made("filed-signs", filed, "(define %index-file-by-letters% #f)")
    want = ["Symbols", "%bf-size%,One", "+,One", "--option,One", "-a,One", "-A," + both, "*,One", "Numbers", "42fathoms,One",
            "A", "apple", "green,Two", "red,One", "Apple", "green,Two", "C", "color,Two", "color:," + both,
            "E", "Enter," + both, "enter(),One", "T", "Tidenhub," + both, "tidetable,One"]
    check(index_lines(by_signs) == want, f"%index-file-by-letters% #f: the index is not filed with the signs first as the printed one is: {index_lines(by_signs)}")

    # ---- a set of books: a first page with its books, one index over all, each place saying its book
    os.makedirs(os.path.join(work, "fig"), exist_ok=True)
    with open(os.path.join(work, "fig", "berg.svg"), "w", encoding="utf-8") as f:
        f.write('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>\n')
    pages, out = made("set", written("html-set.xml", SET))
    if pages:
        check(sorted(pages) == ["index.html", "north/index.html", "north/north-chapter-1.html", "setindex-1.html", "south/index.html", "south/south-ice.html"],
              f"a set: its own pages, and each book in a directory of its own with its first page and its chapters: {sorted(pages)}")
        start = pages["index.html"]
        check([(a.said(), a.get("href")) for a in start.first("nav", "toc").all("a")][:2] == [("The North", "north/index.html"), ("Chapter 1. Ice", "north/north-chapter-1.html")],
              f"the first page of a set names its books: {[(a.said(), a.get('href')) for a in start.first('nav', 'toc').all('a')][:3]}")
        index = next((p for name, p in pages.items() if p.first("nav", "index-letters")), None)
        ice = next((li for li in index.all("li") if li.first("span").said() == "ice"), None) if index else None
        places = ice.first("span", "places").all("a") if ice else []
        check(texts(places) == ["The South: Ice", "The North: Ice"] and places[0].parent.tag == "strong"
              and [a.get("href").split("#")[0] for a in places] == ["south/south-ice.html", "north/north-chapter-1.html"],
              f"the index of a set says the book of each place, the preferred one first and strong, and leads into the directories: {texts(places)}")
        # a page of a book: what all pages share lies above it
        ice = pages.get("north/north-chapter-1.html")
        if ice:
            rel = {n.get("rel"): n.get("href") for n in ice.all("link")}
            box = ice.first("div", "search")
            check(rel.get("stylesheet") == "../dazy.css" and ice.first("script").get("src") == "../dazy-search.js"
                  and box.get("data-source") == "../dazy-index.js" and box.get("data-book") == "0" and box.first("a").get("href") == "../setindex-1.html"
                  and pages["south/south-ice.html"].first("div", "search").get("data-book") == "1" and start.first("div", "search").get("data-book") is None
                  and start.first("div", "search").get("data-source") == "dazy-index.js",
                  f"a page of a book names the style sheet, the script and the file of the search above its directory, and says its book: {rel.get('stylesheet')} {box.attributes}")
            check(rel.get("home") == "../index.html" and rel.get("up") == "index.html" and rel.get("next") == "../south/index.html"
                  and [a.get("href") for a in ice.first("nav", "trail").all("a")] == ["../index.html", "index.html"]
                  and pages["south/index.html"].first("link", rel="prev").get("href") == "../north/north-chapter-1.html"
                  and pages["south/south-ice.html"].first("link", rel="next").get("href") == "../setindex-1.html",
                  f"the pages around a page are found from one directory into the other: {rel}")
            links = [(a.said(), a.get("href")) for a in ice.first("p", "para").all("a")]
            check(links[:4] == [("Chapter 1, \u201cIce\u201d in The South", "../south/south-ice.html"), ("Chapter 1, \u201cIce\u201d in The South", "../south/south-ice.html"), ("the other book", "../south/index.html"), ("the floes", "north-chapter-1.html#floes")]
                  and [c.said() for c in ice.first("p", "para").all("cite")] == ["The South", "The South"],
                  f"a reference and an olink lead from one book into the other -- targetdoc the book, targetptr the place --, an olink with its text or with what a reference says, which names the book: {links}")
            spans = [n.said() for n in ice.first("p", "para").all("span", "olink")]
            check(len(links) == 4 and spans == ["north: south-ice", "elsewhere: floes"],
                  f"an olink to a place that is not in the book it names, or to a document that is not here, is what it names and no link: {spans}")
            src = ice.first("img").get("src")
            check(src == "../fig/berg.svg" and (not pictures or os.path.isfile(os.path.join(out, "fig", "berg.svg"))),
                  f"a picture of a book in a directory lies above it, where the document has it: {src}")
        data = open(os.path.join(out, "dazy-index.js"), encoding="utf-8").read()
        check('bookPages: ["north/index.html","south/index.html"]' in data and '"south/south-ice.html#' in data and 'title: "Two Books"' in data and re.search(r"^most: \[12,8,3\],$", data, re.M) is not None,
              "the file of the search says every address from the directory of the pages, the first page of each book, and how much of another book is shown")
    flat, out = made("set-flat", written("html-set.xml", SET), "(define %html-book-dirs% #f)")
    if flat:
        check(sorted(flat) == ["index.html", "north-chapter-1.html", "north.html", "setindex-1.html", "south-ice.html", "south.html"]
              and flat["north-chapter-1.html"].first("link", rel="stylesheet").get("href") == "dazy.css"
              and [a.get("href") for a in flat["north-chapter-1.html"].first("p", "para").all("a")][:3] == ["south-ice.html", "south-ice.html", "south.html"],
              f"%html-book-dirs% #f: the pages of a set in one directory: {sorted(flat)}")
    one, out = made("set-one", written("html-set.xml", SET), "(define %html-one-page% #t)")
    if one:
        check(sorted(one) == ["index.html"] and one["index.html"].first("link", rel="stylesheet").get("href") == "dazy.css"
              and [a.get("href") for a in one["index.html"].first("p", "para").all("a")][:3] == ["index.html#south-ice", "index.html#south-ice", "index.html#south"],
              f"%html-one-page%: a set is one page, and no book has a directory: {sorted(one)}")
    # ---- a set whose books have their own indexes: a page leads to the index of ITS book
    def indexes(page):
        box = page.first("div", "search")
        return ([(n.get("href"), n.get("title")) for n in page.all("link") if n.get("rel") == "index"],
                box.first("a").get("href"), box.first("a").said(), box.get("data-index"))

    for name, define, at in (("set-indexes", None, lambda book, file: book + "/" + file),
                             ("set-indexes-flat", "(define %html-book-dirs% #f)", lambda book, file: file)):
        document = written("html-set-indexes.xml", INDEXED_BOOKS.format(north="<index/>\n", over=""))
        pages, out = made(name, document, *([define] if define else []))
        if not pages:
            continue
        flat = define is not None
        north, south, east = (pages[at(book, file)] for book, file in (("north", "north-chapter-1.html"), ("south", "south-ice.html"), ("east", "east-ice.html")))
        check(indexes(north) == ([("north-index-1.html", "Index")], "north-index-1.html", "Index", "north-index-1.html")
              and indexes(south) == ([("south-words.html", "Words")], "south-words.html", "Words", "south-words.html"),
              f"{name}: a page of a book that has an index names THAT index, in its head and in the place of the box: {indexes(north)} {indexes(south)}")
        check(indexes(pages[at("north", "north.html" if flat else "index.html")])[0] == [("north-index-1.html", "Index")]
              and indexes(pages[at("north", "north-index-1.html")])[0] == [] and indexes(pages[at("south", "south-words.html")])[0] == [],
              f"{name}: the first page of a book names the book's index, and an index does not name itself: {indexes(pages[at('north', 'north-index-1.html')])}")
        top = "index.html" if flat else "../index.html"
        check(indexes(east) == ([], top, "Table of Contents", None),
              f"{name}: a page of a book without an index names none -- another book's is not its own --, and leads to the first page: {indexes(east)}")
        check(indexes(pages["index.html"]) == ([(at("north", "north-index-1.html"), "The North: Index"), (at("south", "south-words.html"), "The South: Words")],
                                               "index.html", "Table of Contents", None),
              f"{name}: the first page of a set without an index over all names the index of each book, with the book's title: {indexes(pages['index.html'])}")
        both = tuple([li.first("span").said() for letter in pages[at(book, file)].all("div", "index-letter") for li in letter.all("li")]
                     for book, file in (("north", "north-index-1.html"), ("south", "south-words.html")))
        check(both == (["ice", "snow", "wet"], ["ice"]), f"{name}: the index of a book has the terms of that book alone: {both}")
    pages, out = made("set-indexes-over", written("html-set-indexes-over.xml", INDEXED_BOOKS.format(north="", over="<setindex/>\n")))
    if pages:
        check(indexes(pages["north/north-chapter-1.html"]) == ([("../setindex-1.html", "Index")], "../setindex-1.html", "Index", "../setindex-1.html")
              and indexes(pages["east/east-ice.html"])[0] == [("../setindex-1.html", "Index")]
              and indexes(pages["south/south-ice.html"])[0] == [("south-words.html", "Words")]
              and indexes(pages["index.html"]) == ([("setindex-1.html", "Index")], "setindex-1.html", "Index", "setindex-1.html")
              and indexes(pages["setindex-1.html"])[0] == [],
              "with an index over the set: a book that has its own leads to that, every other page to the set's: "
              f"{indexes(pages['north/north-chapter-1.html'])} {indexes(pages['south/south-ice.html'])} {indexes(pages['index.html'])}")
    # ---- what marks a term up: an identifier in the typewriter face, a key as a key, on the index page and for the search
    pages, out = made("marked", written("html-marked.xml", MARKED))
    if pages:
        index = pages.get("index-1.html")
        entries = {li.first("span").said(): li for letter in index.all("div", "index-letter") for li in letter.all("li")} if index else {}
        check(list(entries) == ["attribute-string", "Enter", "in a title", "moon", "notion", "%show-tides%", "-t", "tide-of (procedure)", "tides", "asked with tide-of"],
              f"terms of one text, with and without markup, are one line of the index: {list(entries)}")

        def face(text, tag, cls, of):
            entry = entries.get(text)
            found = entry.first("span").first(tag, cls) if entry else NOTHING
            return bool(found) and found.said() == of

        check(face("attribute-string", "code", "function", "attribute-string") and face("tide-of (procedure)", "code", "function", "tide-of")
              and face("asked with tide-of", "code", "function", "tide-of") and face("%show-tides%", "var", "parameter", "%show-tides%")
              and face("-t", "code", "option", "-t") and face("in a title", "code", "tag", "title"),
              "an identifier marked up in an index term is the element of HTML it is in the text, in the line of the index -- the line set with the first of its terms that has markup")
        check(face("Enter", "kbd", "keycap", "Enter") and not entries["notion"].first("span").elements() and not entries["tides"].first("span").elements(),
              "a key is a key there, and a notion is its text")
        refers = entries["moon"].first("span", "refers") if "moon" in entries else NOTHING
        check(refers.first("a").first("code", "function").said() == "tide-of" and refers.first("a").get("href") == "#" + (entries["tide-of (procedure)"].get("id") or ""),
              "what an entry refers to is set with its markup and leads to the entry of that text")
        data = open(os.path.join(out, "dazy-index.js"), encoding="utf-8").read()
        kinds = re.search(r'^kinds: "([^"]*)",$', data, re.M)
        kinds = kinds.group(1).split(" ") if kinds else []

        def marks(text):
            found = re.search(r'^\["' + re.escape(text) + r'",.*,\[([0-9,]+)\]\],?$', data, re.M)
            numbers = [int(n) for n in found.group(1).split(",")] if found else []
            return [(text[numbers[k]:numbers[k + 1]], kinds[numbers[k + 2]]) for k in range(0, len(numbers), 3)]

        check(marks("attribute-string") == [("attribute-string", "code.function")] and marks("tide-of (procedure)") == [("tide-of", "code.function")]
              and marks("%show-tides%") == [("%show-tides%", "var.parameter")] and marks("-t") == [("-t", "code.option")] and marks("notion") == []
              and '["in a title",[["One, with tide-of","one.html#one-indexterm-4"]],[],[],[],[5,10,' in data and marks("Enter")[-1:] == [("Enter", "kbd.keycap")],
              f"the file of the search says which stretch of an entry's text is marked up, and as what: {marks('tide-of (procedure)')} {marks('Enter')}")
        check(re.search(r'^\["Chapter 1\. ","One, with tide-of","one\.html",null,\[10,17,\d+\]\],$', data, re.M) is not None,
              "and of a title")

    # ---- names: a command in the index is a name like the others, code and literal are set alike;
    #      the style sheet lets a long name be broken; a picture is found from the pages
    with open(os.path.join(work, "chart.svg"), "w", encoding="utf-8") as f:
        f.write('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>\n')
    pages, out = made("names", written("html-names.xml", NAMED))
    index = None
    if pages:
        index = pages.get("index-1.html")
        entries = {li.first("span").said(): li for letter in index.all("div", "index-letter") for li in letter.all("li")} if index else {}
        sound = entries["sound"].first("span") if "sound" in entries else NOTHING
        chapter = pages.get("names.html")
        in_text = [n for n in chapter.all("b", "command")] if chapter else []
        check(sound.first("code", "command").said() == "sound" and not sound.first("b") and len(in_text) >= 2 and not (chapter.first("code", "command") if chapter else True)
              and entries["depth"].first("span", "refers").first("code", "command").said() == "sound"
              and any(li.first("span").first("code", "command").said() == "lead" for li in entries["depth"].all("li")),
              "a command is a name in the typewriter face in a line of the index -- the entry, a line under it, what it refers to -- and heavy in the text")
        plumb, fathom = (entries[name].first("span").first("code") if name in entries else NOTHING for name in ("plumb", "fathom"))
        check(plumb.said() == "plumb" and fathom.said() == "fathom" and plumb.classes() == ["code"] and fathom.classes() == ["literal"],
              "a name marked up as code and one marked up as a literal are the same element of HTML in a line of the index")
        data = open(os.path.join(out, "dazy-index.js"), encoding="utf-8").read()
        kinds = re.search(r'^kinds: "([^"]*)",$', data, re.M)
        kinds = kinds.group(1).split(" ") if kinds else []
        marked = re.search(r'^\["sound",.*,\[0,5,(\d+)\]\],?$', data, re.M)
        titled = re.search(r'^\["[^"]*","With sound and [^"]*","[^"]*",null,\[5,10,(\d+),', data, re.M)
        check(marked is not None and kinds[int(marked.group(1))] == "code.command" and titled is not None and kinds[int(titled.group(1))] == "b.command",
              f"the file of the search says a command as a name in an entry and as a command in a title: {marked.group(1) if marked else None} {titled.group(1) if titled else None}")
        css = open(os.path.join(out, "dazy.css"), encoding="utf-8").read()
        rule = re.search(r"^code, samp, kbd, var \{ overflow-wrap: anywhere; \}$", css, re.M)
        check(rule is not None and re.search(r"^pre code, pre samp, pre kbd, pre var \{ overflow-wrap: normal; \}$", css, re.M) is not None
              and "div.table-box { overflow-x: auto; }" in css,
              "the style sheet lets a long name in a line be broken anywhere where its line ends, keeps the lines of a listing, and lets a table scroll in its own box")

    # ---- where a line may end in a name: the places of the printed page, and nothing put into the name
    if pages and pages.get("names.html"):
        chapter = pages["names.html"]

        def laid(node):
            """A name as its page lays it: | where a line may end, [..] around what is held together."""
            out = ""
            for child in node.children:
                if isinstance(child, str):
                    out += child
                elif child.tag == "wbr":
                    out += "|"
                elif child.tag == "span" and "nb" in child.classes():
                    out += "[" + child.text() + "]"
                else:
                    out += laid(child)
            return out

        first = chapter.first("p", "para")
        check(laid(first.first("code", "filename")) == "tools/|release/|harbour_|master/|build-|archive|.configuration.xml"
              and first.first("code", "filename").said() == LONG,
              f"a long name has the places of the printed page -- behind a slash, an underscore and a hyphen, before a point, five letters on either side -- and is its text: {laid(first.first('code', 'filename'))}")
        short = chapter.by_id("short")
        names = [laid(n) for n in short.elements() if n.tag in ("code", "b")]
        check(names == ["[-t]", "[--f]onts", "line[-h]eight", "book.xml", "0.2.38", "[-t p]df", "dazzl[e -t s]gml[-h]tml", "docbook/|name.dsl",
                        "[/u]sr[/l]ocal/|.config", "key:[-d]efault", "https:[//]|example|.org/|books[/d]azy"],
              f"a short name has no place and is held together behind its hyphens and slashes, an option with its argument and a command at their blanks: {names}")
        check(laid(short.all("code", "filename")[1]) == "docbook/|name.dsl" and short.all("code", "filename")[1].first("var", "replaceable").said() == "name",
              "an element in a name is set by its own rule, and the name around it keeps its places")
        address = first.first("a", "link")
        check(laid(address).startswith("https:[//]|harbour|.example|.org/|pilots/|tools/|release/") and address.said() == "https://harbour.example.org/pilots/" + LONG,
              f"an address written out is a name: {laid(address)}")
        kept = chapter.by_id("kept")
        check(kept and not kept.all("wbr") and not kept.all("span", "nb") and kept.said().startswith("cp " + LONG + " line-height -t pdf"),
              "nothing is put into a listing")
        title = chapter.first("h1")
        check(laid(title.first("code", "filename")).count("|") == 6 and "|" in laid(index.first("ul", "index-entries").first("li").first("span")) if index else False,
              "a name in a heading and in a line of the index has its places too")
        css = open(os.path.join(out, "dazy.css"), encoding="utf-8").read()
        check(re.search(r"^\.nb \{ white-space: nowrap; \}$", css, re.M) is not None, "the style sheet holds together what the pages say is held")
    plain_names, _ = made("names-plain", written("html-names.xml", NAMED), "(define %name-wrap% #f)", "(define %name-keep-blanks% #f)")
    if plain_names:
        check(not plain_names["names.html"].all("wbr") and not plain_names["names.html"].all("span", "nb"),
              "%name-wrap% #f, %name-keep-blanks% #f: a name is a word like another, and nothing says where its line may end")
    other, _ = made("names-other", written("html-names.xml", NAMED), '(define %name-wrap-after% "/")', '(define %name-wrap-before% "")', "(define %name-wrap-min% 2)")
    if other:
        code = other["names.html"].first("p", "para").first("code", "filename")
        check("".join("|" if not isinstance(c, str) and c.tag == "wbr" else (c if isinstance(c, str) else c.text()) for c in code.children)
              == "tools/|release/|harbour_master/|build-archive.configuration.xml",
              "the parameters of the printed page say the places: %name-wrap-after%, %name-wrap-before%, %name-wrap-min%")

    # ---- the words of a listing in colours, by its language; the text is the document's
    listings, out = made("coloured", written("html-coloured.xml", COLOURED))
    plain_listings, _ = made("coloured-plain", written("html-coloured.xml", COLOURED), "(define %html-code-colors% #f)")
    if listings and plain_listings:
        page, bare = listings["index.html"], plain_listings["index.html"]

        def coloured(name):
            return [(n.classes()[0], n.text()) for n in page.by_id(name).first("code").all("span")]

        check(all(page.by_id(name).text() == bare.by_id(name).text() for name in ("l-dsssl", "l-xml", "l-hints", "l-dtd", "l-sh", "l-python", "l-js", "l-c", "l-none", "l-unknown", "l-marked"))
              and not bare.first("code").all("span"),
              "a listing in colours is the listing character for character; %html-code-colors% #f: no colours")
        check(coloured("l-dsssl") == [("c", ";; A rule; it's short."), ("k", "element"), ("k", "make"), ("a", "font-size:"), ("n", "12pt"), ("a", "quadding:"),
                                      ("k", "if"), ("n", "#t"), ("s", '"a (b) ; c"'), ("k", "define"), ("n", "-3"), ("s", '"two\nlines"')],
              f"DSSSL: comments, the forms of the language, keyword arguments, numbers and constants, strings -- over lines too: {coloured('l-dsssl')}")
        check(coloured("l-xml") == [("d", "<?xml"), ("a", "version"), ("s", '"1.0"'), ("d", "<!DOCTYPE"), ("c", "<!-- a > comment -->"), ("t", "book"), ("a", "xml:id"), ("s", '"b"'),
                                    ("t", "title"), ("e", "&amp;"), ("t", "title"), ("t", "para"), ("a", "role"), ("s", "'x > y'"), ("t", "book")],
              f"markup: what opens a declaration and a processing instruction, comments, tags, attributes with their values, references: {coloured('l-xml')}")
        check(coloured("l-hints") == [("d", "<?ed-version"), ("n", "1"), ("d", "<?ed"), ("a", "element"), ("s", '"note"'), ("a", "tip"), ("s", '"Beside the matter; a warning"'),
                                      ("d", "<!DOCTYPE"), ("s", '"memo.dtd"'), ("d", "<!ENTITY"), ("s", '"docbook.ed"'), ("e", "%ed;")],
              f"a processing instruction is read as a tag is -- its pseudo-attributes, their values, a number --, and a document type declaration up to where its own declarations begin: {coloured('l-hints')}")
        check(coloured("l-dtd") == [("d", "<!ELEMENT"), ("c", "<!-- a memo -->"), ("d", "<!ELEMENT"), ("k", "#PCDATA"), ("d", "<!ATTLIST"), ("s", '"left"'), ("k", "#IMPLIED"), ("c", "-- its name --")],
              f"a declaration: what opens it, its strings, the words behind a number sign, a comment between hyphens; the names stay plain: {coloured('l-dtd')}")
        check(coloured("l-sh") == [("c", "# set it"), ("k", "for"), ("k", "in"), ("k", "do"), ("e", "$DAZZLE"), ("s", '"$f"'), ("e", "${OUT}"), ("k", "done")],
              f"a shell: comments, keywords, variables, strings -- and a number sign in a word is none: {coloured('l-sh')}")
        check(coloured("l-python") == [("k", "def"), ("k", "return"), ("n", "None"), ("k", "if"), ("n", "0x1f"), ("k", "else"), ("s", "'it\\'s'"), ("c", "# done")],
              f"Python: {coloured('l-python')}")
        check(coloured("l-js") == [("c", "// one"), ("k", "const"), ("s", "`a ${b}`"), ("c", "/* two\n   lines */"), ("k", "return"), ("n", "null")],
              f"JavaScript: {coloured('l-js')}")
        check(coloured("l-c") == [("k", "int"), ("k", "void"), ("k", "return"), ("n", "0")] and coloured("l-none") == [] and coloured("l-unknown") == []
              and page.by_id("l-unknown").first("code").classes() == ["language-befunge"],
              f"C; a listing without a language and one in a language the stylesheets do not know have no colours: {coloured('l-c')}")
        marked = page.by_id("l-marked").first("code")
        check([(n.tag, n.classes()[0], n.text()) for n in marked.elements()] == [("span", "k", "define"), ("var", "replaceable", "name"), ("span", "n", "12pt"), ("a", "co", "(1)") if marked.first("a") else ("b", "co", "(1)"), ("span", "c", "; the end")],
              f"an element in a listing is set by its own rule, and the text is read anew behind it: {[(n.tag, n.classes(), n.text()) for n in marked.elements()]}")
        check(all(re.search(r"^pre code \." + c + r" \{ color: var\(--code-" + c + r"\);", css_of(out), re.M) for c in "csknta ed".replace(" ", ""))
              and css_of(out).count("--code-k:") == 3,
              "the style sheet says a colour for each class, light, dark and on paper")

    # ---- an index page that is made for a document that has index terms and no index
    without = filed_document().replace("<index/>\n", "")
    none_made, out = made("generated-none", written("html-generated.xml", without))
    if none_made:
        check(sorted(none_made) == ["chapter-1.html", "chapter-2.html", "index.html"] and '\nindex: null,' in open(os.path.join(out, "dazy-index.js"), encoding="utf-8").read()
              and not none_made["chapter-2.html"].first("link", rel="index"),
              f"a document with index terms and no index has no index page as it comes -- as the printed pages have none: {sorted(none_made)}")
    generated, out = made("generated", written("html-generated.xml", without), '(define %html-generated-index% "genindex")')
    if generated:
        page = generated.get("genindex.html")
        check(page is not None and index_lines({"index-1.html": page}) == index_lines(by_letters),
              "%html-generated-index%: the page that is made files the terms as the page of an index element does")
        if page:
            last = generated["chapter-2.html"]
            check(last.first("link", rel="next").get("href") == "genindex.html" and last.first("link", rel="index").get("href") == "genindex.html"
                  and last.first("nav", "page-steps").first("a", "next").get("href") == "genindex.html" and last.first("div", "search").first("a").get("href") == "genindex.html"
                  and page.first("link", rel="prev").get("href") == "chapter-2.html" and page.first("link", rel="home").get("href") == "index.html"
                  and texts(page.first("nav", "trail").all("li")) == ["Filed", "Index"] and page.first("h1").said() == "Index" and page.first("div", "search"),
                  "it is the last page: the page before it leads on to it, every page names it as the index, and it has what stands around the text of a page")
            data = open(os.path.join(out, "dazy-index.js"), encoding="utf-8").read()
            check('index: ["genindex.html","genindex.html#genindex-entry-"]' in data and page.by_id("genindex-entry-1") and page.by_id("genindex-A"),
                  "the file of the search names it and its entries")
    article = ARTICLE.replace("<para>Mehr.</para>", "<para>Mehr<indexterm><primary>Feuer</primary></indexterm><indexterm><primary>Mole</primary></indexterm>.</para>")
    single, out = made("generated-one", written("html-generated-one.xml", article), '(define %html-generated-index% "genindex")')
    if single:
        page = single["index.html"]
        section = page.by_id("genindex")
        check(sorted(single) == ["index.html"] and section and section.tag == "section" and section.first("h2").said() == "Stichwortverzeichnis"
              and texts(section.all("h3")) == ["F", "M"] and page.first("div", "search").first("a").get("href") == "index.html#genindex",
              f"in a document of one page the index that is made is its last section: {texts(section.all('h3')) if section else None}")

    # ---- the pictures beside the pages: what the pages show is copied, byte for byte, under the path the document says
    beside = os.path.join(work, "html-beside")
    for directory in ("started", "fig/deep", "book"):
        os.makedirs(os.path.join(beside, directory), exist_ok=True)
    os.makedirs(os.path.join(work, "html-shared"), exist_ok=True)
    for name in ("html-names.xml", "dazy.dtd"):
        with open(os.path.join(work, name), "rb") as f, open(os.path.join(beside, name), "wb") as g:
            g.write(f.read())
    with open(os.path.join(beside, "book", "dazy.dtd"), "wb") as g, open(os.path.join(work, "dazy.dtd"), "rb") as f:
        g.write(f.read())
    svg = b'<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>\r\n'
    every = bytes(range(256)) + b"\r\n\n\r"
    for path, data in (("chart.svg", svg), ("fig/deep/chart.svg", svg + b"<!-- another -->\n"), ("fig/dots.png", every), ("fig/film.mp4", every[::-1]),
                       ("../html-shared/logo.png", every * 3), ("fig/print.pdf", b"%PDF")):
        with open(os.path.join(beside, path), "wb") as f:
            f.write(data)
    with open(os.path.join(beside, "book", "pictured.xml"), "w", encoding="utf-8") as f:
        f.write(PICTURED)

    def pictured(start, document, into, *defines, page="names.html"):
        """Set from `start`; the picture's address on the chapter's page in `into`, and whether a file lies there."""
        command = [engine, "-t", "sgml-html"]
        for define in defines:
            command += ["-V", define]
        done = subprocess.run(command + ["-d", sheet, dcl, document], cwd=start, env=dict(os.environ, SP_ENCODING="utf-8"), capture_output=True)
        path = os.path.join(into, page)
        if done.returncode != 0 or done.stdout or done.stderr or not os.path.isfile(path):
            return (done.stdout + done.stderr).decode("utf-8", "replace").strip()[:200] or "no page", False
        src = read_page(path).by_id("fig-chart").first("img").get("src")
        return src, os.path.isfile(os.path.normpath(os.path.join(into, src or "none")))

    def same(a, b):
        return os.path.isfile(a) and os.path.isfile(b) and open(a, "rb").read() == open(b, "rb").read()

    if pictures:
        site = os.path.join(beside, "site")
        check(pictured(beside, "html-names.xml", site, '(define %html-dir% "site")') == ("chart.svg", True) and same(os.path.join(site, "chart.svg"), os.path.join(beside, "chart.svg")),
              "started beside the document with %html-dir%: the picture is not copied beside the pages")
        moved = os.path.join(work, "html-moved")
        os.rename(site, moved)
        _, faults = read_directory(moved, True)
        check(not faults, f"the directory of the pages moved elsewhere: {faults[:1]}")
        check(pictured(beside, "html-names.xml", os.path.join(beside, "out", "html"), '(define %html-dir% "out/html")') == ("chart.svg", True),
              "started beside the document with a %html-dir% of two directories: the picture is not copied")
        stamp = os.stat(os.path.join(beside, "chart.svg")).st_mtime_ns
        check(pictured(beside, "html-names.xml", beside) == ("chart.svg", True) and os.stat(os.path.join(beside, "chart.svg")).st_mtime_ns == stamp
              and open(os.path.join(beside, "chart.svg"), "rb").read() == svg,
              "started beside the document without %html-dir%: the pages lie beside the picture, which is left as it is")
        far = os.path.realpath(os.path.join(work, "html-far", "pages"))
        os.makedirs(os.path.dirname(far), exist_ok=True)
        check(pictured(beside, "html-names.xml", far, f'(define %html-dir% "{far}")') == ("chart.svg", True) and os.path.isfile(os.path.join(far, "dazy.css"))
              and not os.path.exists(os.path.join(beside, far.lstrip("/").split("/")[0])),
              "a %html-dir% from the top of the file system: the pages and the picture lie there")
        check(pictured(beside, "html-names.xml", os.path.join(beside, "kept"), '(define %html-dir% "kept")', "(define %html-copy-media% #f)") == ("../chart.svg", True)
              and not os.path.exists(os.path.join(beside, "kept", "chart.svg")),
              "%html-copy-media% #f: nothing is copied, and the picture is addressed where it lies")
        check(pictured(os.path.join(beside, "started"), "../html-names.xml", os.path.join(beside, "started"), '(define %html-media-base% "../")') == ("../chart.svg", True)
              and not os.path.exists(os.path.join(beside, "started", "chart.svg")),
              "%html-media-base% said: nothing is copied, and the picture is addressed by it")
        check(pictured(beside, "html-names.xml", os.path.join(beside, "med"), '(define %html-dir% "med")', '(define %html-media-dir% "media")') == ("media/chart.svg", True),
              "%html-media-dir%: the copies lie in a directory of their own")
        # bitmaps and drawings, in directories, one named twice, one from outside, a film; one that is not there
        into = os.path.join(beside, "book", "site")
        done = subprocess.run([engine, "-t", "sgml-html", "-V", '(define %html-dir% "site")', "-d", sheet, dcl, "pictured.xml"],
                              cwd=os.path.join(beside, "book"), env=dict(os.environ, SP_ENCODING="utf-8"), capture_output=True)
        said = (done.stdout + done.stderr).decode("utf-8", "replace").strip().splitlines()
        check(len(said) == 1 and 'cannot copy file "../fig/nowhere.png"' in said[0] and os.path.isfile(os.path.join(into, "index.html")),
              f"a picture that is not there is said once, by its name, and the pages are written: {said[:2]}")
        if os.path.isfile(os.path.join(into, "index.html")):
            page = read_page(os.path.join(into, "index.html"))
            srcs = [n.get("src") for n in page.all("img")] + [n.get("src") for n in page.all("video")]
            check(srcs == ["fig/dots.png", "fig/deep/chart.svg", "fig/dots.png", "html-shared/logo.png", "fig/nowhere.png", "fig/nowhere.png", "https://pictures.example.org/far.png", "fig/film.mp4"],
                  f"the pages address each picture where its copy lies -- one named from outside the document's directory without the steps up, one with an address of its own as it is: {srcs}")
            check(same(os.path.join(into, "fig", "dots.png"), os.path.join(beside, "fig", "dots.png")) and open(os.path.join(into, "fig", "dots.png"), "rb").read() == every
                  and same(os.path.join(into, "fig", "deep", "chart.svg"), os.path.join(beside, "fig", "deep", "chart.svg"))
                  and same(os.path.join(into, "html-shared", "logo.png"), os.path.join(work, "html-shared", "logo.png"))
                  and same(os.path.join(into, "fig", "film.mp4"), os.path.join(beside, "fig", "film.mp4")),
                  "a bitmap of every byte there is, a drawing with its line ends, a film: each copy is its file byte for byte, in the directories of its path")
            lying = sorted(os.path.relpath(os.path.join(at, name), into) for at, _, names in os.walk(into) for name in names)
            check(lying == ["dazy-index.js", "dazy-search.js", "dazy.css", "fig/deep/chart.svg", "fig/dots.png", "fig/film.mp4", "html-shared/logo.png", "index.html"],
                  f"what the pages do not show is not copied -- the picture for print beside the one a browser shows: {lying}")
    else:
        skipped.append("the pictures copied beside the pages (this engine cannot lay a file beside them: dazzle of 2026-12-25 with file-copy)")
        check(pictured(beside, "html-names.xml", os.path.join(beside, "site"), '(define %html-dir% "site")') == ("../chart.svg", True),
              "started beside the document with %html-dir%: the picture is not found from the pages")
        check(pictured(beside, "html-names.xml", os.path.join(beside, "out", "html"), '(define %html-dir% "out/html")') == ("../../chart.svg", True),
              "started beside the document with a %html-dir% of two directories: the picture is not found from the pages")
        check(pictured(beside, "html-names.xml", beside) == ("chart.svg", True),
              "started beside the document without %html-dir%: the pages lie beside the picture, and it is not found")
        check(pictured(os.path.join(beside, "started"), "../html-names.xml", os.path.join(beside, "started"), '(define %html-media-base% "../")') == ("../chart.svg", True),
              "started in the directory of the pages with %html-media-base%: the picture is not found from the pages")
        far = os.path.realpath(os.path.join(work, "html-far", "pages"))
        os.makedirs(os.path.dirname(far), exist_ok=True)
        got = pictured(beside, "html-names.xml", far, f'(define %html-dir% "{far}")', f'(define %html-media-base% "{os.path.relpath(beside, far)}/")')
        check(got[1] and os.path.isfile(os.path.join(far, "dazy.css")) and not os.path.exists(os.path.join(beside, far.lstrip("/").split("/")[0])),
              f"a %html-dir% from the top of the file system is not taken as it is: {got[0]}")

    # ---- an article: one page, in German
    pages, out = made("article", written("html-article.xml", ARTICLE))
    if pages:
        article = pages.get("index.html")
        check(list(pages) == ["index.html"] and article.first("article", "article") and article.first("html").get("lang") == "de",
              "an article is one page, an article of HTML, in its language")
        check(texts(article.all("h1")) == ["Der Hafen"] and texts(article.all("h2")) == ["1. Die Mole", "2. Die Einfahrt"] and texts(article.all("h3")) == ["1.1. Das Feuer"],
              f"its sections are numbered and headed by their depth: {texts(article.all('h2'))}")
        check(article.by_id("mole") and article.first("section", id="mole-section-1") and article.first("section", id="section-2"),
              "names: an ID, a place under an ID, a place under the document")
        check("\u201eRede\u201c" in article.said_all() and article.first("a", "xref").said() == "Abschnitt 1" and article.first("a", "skip").said() == "Zum Text"
              and article.first("p", "toc-title").said() == "Auf dieser Seite",
              f"the words the stylesheet writes are in the language of the document: {article.first('a', 'xref').said()!r}")
    # ---- a name stays what it is when something is added elsewhere
    before, _ = made("stable-1", written("html-stable-1.xml", ARTICLE))
    after, _ = made("stable-2", written("html-stable-2.xml", ARTICLE.replace('<section xml:id="mole">', '<section><title>Neu</title><para>Vorweg.</para></section>\n<section xml:id="mole">')))
    if before and after:
        check(after["index.html"].first("section", id="mole-section-1") and after["index.html"].first("section", id="mole-section-1").first("h3").said() == "2.1. Das Feuer",
              "the name of a section under an ID is the same when a section is added before it")
    # ---- no index terms: the box searches the titles, or is not there
    plain, out = made("plain", written("html-plain.xml", ARTICLE))
    if plain:
        data = open(os.path.join(out, "dazy-index.js"), encoding="utf-8").read()
        check("entries: [\n]," in data and '"Die Mole"' in data and plain["index.html"].first("div", "search").get("data-label") == "Suchen",
              "a document without index terms: the box searches its titles")
    none, out = made("none", filed.replace("html-filed", "html-plain"), "(define %html-search-titles% #f)")
    if none:
        check(not none["index.html"].first("div", "search") and not os.path.exists(os.path.join(out, "dazy-index.js")),
              "%html-search-titles% #f in a document without index terms: no box")

    # ==== what books that moved onto the outfit found

    # ---- the way to the pages around a page and the steps of a procedure
    # are two classes
    grammar_file = written("grammar.xml", GRAMMAR)
    os.makedirs(os.path.join(work, "fig"), exist_ok=True)
    if not os.path.exists(os.path.join(work, "fig", "berg.svg")):
        with open(os.path.join(work, "fig", "berg.svg"), "w") as f:
            f.write('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><path d="M0 20L20 0L40 20Z"/></svg>\n')
    pages, out = made("grammar", grammar_file)
    if pages:
        page = pages["sums.html"]
        steps = page.first("ol", "steps")
        navs = page.all("nav", "page-steps")
        css = css_of(out)
        bare = re.findall(r"(?<![\w-])(?<!ol)\.steps\b", css)
        check(steps and len(steps.all("li")) == 2 and not page.all("nav", "steps") and len(navs) >= 1,
              f"the steps of a procedure are ol.steps and the way to the pages around a page is nav.page-steps: {[n.get('class') for n in page.all('nav')]}")
        check(not bare and ".page-steps { display: flex" in css and "ol.steps > li" in css,
              f"the style sheet lays out the way to the pages around by .page-steps and says .steps only of the list of a procedure: {len(bare)} bare")
        around, text = classes_of(pages)
        check(not set(around) & set(text), f"no class of what stands around the text is a class of an element in it: {sorted(set(around) & set(text))}")

        # ---- a nonterminal leads to the production that defines it
        links = [(a.said(), a.get("href")) for a in page.first("p").all("a")]
        rhs = pages["grammar.html"].by_id("sum")
        inside = [(a.said(), a.get("href")) for a in rhs.all("a")] if rhs else []
        check(links == [("terms", "grammar.html#term")] and inside == [("Term", "grammar.html#term"), ("Term", "grammar.html#term")]
              and rhs and "Lost" in rhs.said(),
              f"a nonterminal leads to the production its def names, from another page and in a production, with a number sign before the ID and without; one that names none is its text: {links} {inside}")

        # ---- the places for what is one's own
        check(page.first("img") and not page.all("object") and not page.all("a", "own-button") and not pages["index.html"].all("p", "also"),
              "as the stylesheets come a picture is an img, and nothing stands under the title of the first page or at the head of a page")
    hooked = written("hooked.dsl", HOOKED % os.path.abspath(sheet))
    out = os.path.join(work, "html-hooked")
    said = set_html(engine, hooked, dcl, grammar_file, out)
    check(not said, f"a stylesheet that fills the places for what is one's own: {said}")
    if not said:
        # (the file the stylesheet's lines lead to)
        with open(os.path.join(out, "why.pdf"), "w") as f:
            f.write("%PDF-1.4\n")
        pages, faults = read_directory(out, pictures)
        check(not faults, f"hooked: {faults[0] if faults else ''}")
        first, page = pages["index.html"], pages["sums.html"]
        also = first.first("p", "also")
        section = first.first("main").first("section")
        order = [n.tag + "." + "-".join(n.classes()) for n in section.elements()] if section else []
        check(also and also.first("a").get("href") == "why.pdf" and "nav.toc" in order and order.index("p.also") < order.index("nav.toc"),
              f"$html-under-title$: what it gives stands under the title of the first page, above the contents: {order}")
        buttons = [len(p.all("a", "own-button")) for p in pages.values()]
        top = page.first("header", "page-top")
        check(all(n == 1 for n in buttons) and top and top.all("a", "own-button") and top.elements()[-1].get("class") == "own-button"
              and top.first("a", "own-button").said() == "PDF of sums",
              f"$html-page-top$: what it gives stands at the head of every page, behind the way to the pages around, and is handed the page's element: {buttons}")
        thing = page.first("object")
        check(thing and not page.all("img") and thing.get("data") in ("fig/berg.svg", "../fig/berg.svg") and thing.get("type") == "image/svg+xml"
              and thing.get("style") == "width: 40mm" and thing.said() == "A berg",
              f"$html-picture$: a picture is what the procedure makes of its address, its text and its sizes: {thing.get('data') if thing else None!r} {thing.get('style') if thing else None!r}")

    # ---- two books in one directory: the first page's ending, a suffix
    # before the ending of every name, each with its search and its index
    out = os.path.join(work, "html-two")
    german = written("grammar-de.xml", GRAMMAR.replace('xml:id="why"><title>Why</title>', 'xml:id="why" xml:lang="de"><title>Warum</title>'))
    endings = ('(define %html-ext% ".htm")', '(define %html-root-ext% ".html")')
    said = [set_html(engine, sheet, dcl, grammar_file, out, endings),
            set_html(engine, sheet, dcl, german, out, endings + ('(define %html-name-suffix% ".de")',))]
    said = [text for text in said if text]
    check(not said, f"two books into one directory: {said}")
    if not said:
        pages, faults = read_directory(out, pictures, (".html", ".htm"))
        names = sorted(pages)
        check(names == ["grammar.de.htm", "grammar.htm", "index.de.html", "index.html", "sums.de.htm", "sums.htm", "why-index-1.de.htm", "why-index-1.htm"] and not faults,
              f"%html-root-ext%, %html-name-suffix%: index.html beside pages that end in .htm, and a second book beside the first with .de before every ending: {names} {faults[:1]}")
        files = sorted(name for name in os.listdir(out) if name.endswith((".js", ".css")))
        check(files == ["dazy-index.de.js", "dazy-index.js", "dazy-search.js", "dazy.css"],
              f"each of the two books has its file of the search, and they share the style sheet and the script: {files}")
        if "sums.htm" in pages and "sums.de.htm" in pages:
            english, other = pages["sums.htm"], pages["sums.de.htm"]

            def ways(page):
                return {n.get("rel"): n.get("href") for n in page.all("link") if n.get("rel") in ("home", "prev", "next", "index")}

            check(ways(english) == {"home": "index.html", "prev": "index.html", "next": "grammar.htm", "index": "why-index-1.htm"}
                  and ways(other) == {"home": "index.de.html", "prev": "index.de.html", "next": "grammar.de.htm", "index": "why-index-1.de.htm"},
                  f"the pages of each book lead to the pages of that book: {ways(english)} {ways(other)}")
            boxes = [page.first("div", "search").get("data-source") for page in (english, other)]
            data = open(os.path.join(out, "dazy-index.de.js"), encoding="utf-8").read()
            check(boxes == ["dazy-index.js", "dazy-index.de.js"] and "sums.de.htm#" in data and "why-index-1.de.htm" in data and "sums.htm#" not in data,
                  f"the box of each book reads that book's file, whose places are that book's pages: {boxes}")
            check(other.first("html").get("lang") == "de" and other.first("h1").said() == "Kapitel 1. Sums",
                  f"each book says its language: {other.first('h1').said()!r}")
    out = os.path.join(work, "html-genindex-de")
    said = set_html(engine, sheet, dcl, written("grammar-noindex.xml", GRAMMAR.replace("<index/>\n", "")), out,
                    ('(define %html-generated-index% "genindex")', '(define %html-name-suffix% ".de")', '(define %html-ext% ".htm")'))
    check(not said, f"an index page made, with a suffix: {said}")
    if not said:
        pages, faults = read_directory(out, pictures, (".htm",))
        check(not faults, f"an index page made, with a suffix: {faults[:1]}")
        check("genindex.de.htm" in pages and "index.de.htm" in pages,
              f"the index page that is made has the suffix and the ending of the pages: {sorted(pages)}")

    # ---- a set whose books have parts; the first section on its chapter's
    # page; names in small letters
    moved = written("moved.xml", moved_document())
    pages, out = made("moved", moved)
    if pages:
        heads = [pages[f"Book{b}/P{b}{n}.html"].first("h1").said() for b in (1, 2, 3) for n in (1, 2)]
        check(heads == [f"Part {'I' if n == 1 else 'II'}. Part {b}{n}" for b in (1, 2, 3) for n in (1, 2)],
              f"a part counts within its book: {heads}")
        said = next((p.said() for p in pages["Book2/Ch21.html"].all("p") if p.said().startswith("See")), "")
        check(said == "See Part I, \u201cPart 31\u201d in Book 3 and Part II, \u201cPart 12\u201d in Book 1.",
              f"a reference to a part says the number its heading has, and of a part of another book its title and the book: {said!r}")
        toc = [a.said() for a in pages["Book3/index.html"].first("nav", "toc").all("a")][:1]
        check(toc == ["Part I. Part 31"], f"the contents of a book say its parts by their numbers in it: {toc}")
    pages, out = made("moved-first", moved, "(define %html-section-page-depth% 1)", "(define %html-first-section-stays% #t)")
    if pages:
        names = sorted(name for name in pages if name.startswith("Book1/"))
        check(names == ["Book1/Ch11.html", "Book1/Ch12.html", "Book1/P11.html", "Book1/P12.html", "Book1/Second11.html", "Book1/Second12.html", "Book1/index.html"],
              f"%html-first-section-stays%: the first section of a chapter has no page of its own, the others have: {names}")
        chapter = pages["Book1/Ch11.html"]
        check(chapter.by_id("First11") and "One." in chapter.said("main") and "Two." not in chapter.said("main")
              and {n.get("rel"): n.get("href") for n in chapter.all("link")}.get("next") == "Second11.html",
              "the chapter's page holds its first section, and the page behind it is the second")
        toc = {a.said(): a.get("href") for a in pages["Book1/index.html"].first("nav", "toc").all("a")}
        check(toc.get("1.1. First 11") == "Ch11.html#First11" and toc.get("1.2. Second 11") == "Second11.html",
              f"the contents lead to the first section on its chapter's page: {toc.get('1.1. First 11')!r} {toc.get('1.2. Second 11')!r}")
    pages, out = made("moved-all", moved, "(define %html-section-page-depth% 1)")
    if pages:
        check("Book1/First11.html" in pages and "Book1/Second11.html" in pages, "without it every section down to the depth has its page")
    pages, out = made("moved-small", moved, "(define %html-small-names% #t)")
    if pages:
        names = sorted(pages)
        check(names[:4] == ["book1/ch11.html", "book1/ch12.html", "book1/index.html", "book1/p11.html"] and all(name == name.lower() for name in names)
              and sorted(name for name in os.listdir(out) if os.path.isdir(os.path.join(out, name))) == ["book1", "book2", "book3"],
              f"%html-small-names%: the names of the files and of the books' directories are in small letters: {names[:4]}")
        link = next((p.first("a") for p in pages["book2/ch21.html"].all("p") if p.said().startswith("See")), NOTHING)
        check(link.get("href") == "../book3/p31.html" and pages["book3/p31.html"].by_id("P31"),
              f"a link leads to the file in small letters, and the place in the page is the ID as it is written: {link.get('href')!r}")

    if failed:
        for line in failed:
            print(line)
        return 1
    for line in skipped:
        print("SKIPPED  " + line)
    print(f"{checks} things asked of the HTML pages of core.xml, of more.xml and of documents written for it, and held: the pages a book is divided into and their names, the head of a page and what stands around its text, title matter and contents, numbers, labels and references as the printed pages say them, footnotes with links both ways, tables, listings with numbers and marks, an index filed as the printed one with its identifiers in the typewriter face, a set of books in directories of their own with the links between them, the places a line may end at in a long name, the words of a listing in colours, an index page made for a document without one, the pictures copied beside the pages, the steps of a procedure and the way to the pages around a page by classes of their own, a part counted within its book, a nonterminal that leads to its production, two books in two languages in one directory, the places for what is one's own, the parameters that divide and name the pages otherwise, the two languages")
    return 0


# A book for the switch between languages: three chapters and index terms
# (an index page is made for it), {lang} its language; {third} is the
# third chapter, which the second language has not.
ALTERNATE = """<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE book SYSTEM "dazy.dtd">
<book xmlns="http://docbook.org/ns/docbook" version="5.2" xml:id="harbour" xml:lang="{lang}"><title>{title}</title>
<chapter xml:id="one"><title>{one}</title><para>Text<indexterm><primary>tide</primary></indexterm>.</para></chapter>
<chapter xml:id="two"><title>{two}</title><para>Text<indexterm><primary>mole</primary></indexterm>.</para></chapter>
{third}</book>
"""
THIRD = '<chapter xml:id="three"><title>Three</title><para>Text.</para></chapter>\n'


def do_alternates(engine, sheet, dcl, work):
    failed = []
    checks = 0

    def check(held, text):
        nonlocal checks
        checks += 1
        if not held:
            failed.append(text)

    os.makedirs(work, exist_ok=True)
    with open(os.path.join(os.path.dirname(dcl), "dazy.dtd"), "rb") as f, open(os.path.join(work, "dazy.dtd"), "wb") as g:
        g.write(f.read())
    documents = {"en": ALTERNATE.format(lang="en", title="The Harbour", one="One", two="Two", third=THIRD),
                 "de": ALTERNATE.format(lang="de", title="Der Hafen", one="Eins", two="Zwei", third="")}
    paths = {}
    for language, text in documents.items():
        paths[language] = os.path.join(work, f"alternate-{language}.xml")
        with open(paths[language], "w", encoding="utf-8") as out:
            out.write(text)
    made = '(define %html-generated-index% "genindex")'

    def switch(page):
        """What leads from a page to other languages: in its text, and in its head."""
        nav = page.first("nav", "languages")
        return ([(a.get("hreflang"), a.get("lang"), a.get("href"), a.said(), a.get("rel")) for a in nav.all("a")] if nav else [],
                [(n.get("hreflang"), n.get("href"), n.get("title")) for n in page.all("link") if n.get("rel") == "alternate"])

    # the pages each document says it has: the list, against the pages written
    lists = {}
    for language in documents:
        plain = os.path.join(work, f"plain-{language}")
        said = [set_html(engine, sheet, dcl, paths[language], plain, (made,)),
                set_html(engine, sheet, dcl, paths[language], os.path.join(work, "lists"), (made, f'(define %html-pages-list% "{language}")'))]
        check(not any(said), f"the book in {language}, and the list of its pages: {said}")
        if any(said):
            continue
        with open(os.path.join(work, "lists", language), encoding="utf-8") as f:
            lists[language] = f.read().split("\n")
        check(lists[language][-1] == "" and sorted(lists[language][:-1]) == sorted(name for name in os.listdir(plain) if name.endswith(".html")),
              f"%html-pages-list%: the list of the pages of the book in {language} is the pages it has, a line each: {lists[language]}")
        lists[language] = lists[language][:-1]
        check(os.listdir(os.path.join(work, "lists")).count(language) == 1 and not any(name.endswith((".html", ".css", ".js")) for name in os.listdir(os.path.join(work, "lists"))),
              "%html-pages-list%: nothing is written but the list")
    if len(lists) == 2:
        check(lists["en"] == ["index.html", "one.html", "two.html", "three.html", "genindex.html"] and lists["de"] == ["index.html", "one.html", "two.html", "genindex.html"],
              f"the pages are listed in the order a reader goes through them, the index page that is made last: {lists}")
        both = os.path.join(work, "both")
        there = lambda language: "'(" + " ".join(f'"{name}"' for name in lists[language]) + ")"
        said = [set_html(engine, sheet, dcl, paths["en"], both, (made, f'(define %html-alternates% (list (list "de" "de/" {there("de")})))')),
                set_html(engine, sheet, dcl, paths["de"], os.path.join(both, "de"), (made, f'(define %html-alternates% (list (list "en" "../" {there("en")})))'))]
        check(not any(said), f"the two books, each with the other named: {said}")
        if not any(said):
            pages, faults = read_directory(both)
            check(not faults and len(pages) == 9, f"both languages in their directories, every link to a file that is there: {sorted(pages)} {faults[:2]}")
            for name in ("index.html", "one.html", "two.html", "genindex.html"):
                check(switch(pages[name]) == ([("de", "de", "de/" + name, "Deutsch", "alternate")], [("de", "de/" + name, "Deutsch")]),
                      f"{name}: the switch leads to the same page in German, by the name the language has in itself, in the text and in the head: {switch(pages[name])}")
                check(switch(pages["de/" + name]) == ([("en", "en", "../" + name, "English", "alternate")], [("en", "../" + name, "English")]),
                      f"de/{name}: the switch leads back to the same page in English: {switch(pages['de/' + name])}")
            check(switch(pages["three.html"]) == ([], []) and b"alternate" not in open(os.path.join(both, "three.html"), "rb").read(),
                  f"a page the other language has not has no switch: {switch(pages['three.html'])}")
            top = pages["one.html"].first("header", "page-top")
            order = [e.tag if e.tag != "nav" else "nav." + (e.get("class") or "") for e in top.elements()]
            check(order[-2:] == ["nav.page-steps", "nav.languages"] and pages["one.html"].first("nav", "languages").get("aria-label") == "Languages"
                  and pages["de/one.html"].first("nav", "languages").get("aria-label") == "Sprachen",
                  f"the switch stands at the head of the page behind the way to the pages around it, named in the language of the page: {order}")
            # without the parameter: the same bytes less the two lines of the switch
            for language, directory in (("en", both), ("de", os.path.join(both, "de"))):
                differ = []
                for name in lists[language]:
                    with open(os.path.join(directory, name), "rb") as f:
                        lines = f.read().split(b"\n")
                    with open(os.path.join(work, f"plain-{language}", name), "rb") as f:
                        plain = f.read().split(b"\n")
                    less = [line for line in lines if not (line.startswith(b'<link rel="alternate" ') or line.startswith(b'<nav class="languages" '))]
                    has = name != "three.html"
                    if less != plain or len(lines) - len(less) != (2 if has else 0):
                        differ.append(name)
                check(not differ, f"without %html-alternates% a page of the book in {language} is byte for byte the page with it less the two lines of the switch: {differ}")
        # every page there (#t); a language the stylesheets have no words of; pages with another suffix in the same directory
        out = os.path.join(work, "all")
        said = set_html(engine, sheet, dcl, paths["en"], out, (made, '(define %html-alternates% (list (list "de-AT" "https://example.org/de/" #t) (list "xx" "" #t ".xx")))'))
        check(not said, f"two other languages: {said}")
        if not said:
            page = read_page(os.path.join(out, "three.html"))
            check(switch(page)[0] == [("de-AT", "de-AT", "https://example.org/de/three.html", "Deutsch", "alternate"), ("xx", "xx", "three.xx.html", "xx", "alternate")],
                  f"#t: every page is there; an address is taken as it is; a language without words is said as it is written; a fourth thing is the suffix of the pages there: {switch(page)[0]}")
    # a set whose books have directories: the address goes the way up first
    with open(os.path.join(work, "alternate-set.xml"), "w", encoding="utf-8") as out:
        out.write(SET.replace('<mediaobject><imageobject><imagedata fileref="fig/berg.svg"/></imageobject></mediaobject>\n', ""))
    out = os.path.join(work, "set")
    said = [set_html(engine, sheet, dcl, os.path.join(work, "alternate-set.xml"), out, ('(define %html-alternates% (list (list "de" "de/" (quote ("index.html" "north/index.html")))))',)),
            set_html(engine, sheet, dcl, os.path.join(work, "alternate-set.xml"), os.path.join(work, "lists"), ('(define %html-pages-list% "set")',))]
    check(not any(said), f"a set with the switch: {said}")
    if not any(said):
        pages = {name: read_page(os.path.join(out, name)) for name in ("index.html", "north/index.html", "south/index.html")}
        check([switch(pages[name])[0] for name in pages] == [[("de", "de", "de/index.html", "Deutsch", "alternate")], [("de", "de", "../de/north/index.html", "Deutsch", "alternate")], []],
              f"a set: the page of a book in its directory leads up and then to the same directory there, and a book the other language has not has no switch: {[switch(pages[name])[0] for name in pages]}")
        with open(os.path.join(work, "lists", "set"), encoding="utf-8") as f:
            listed = f.read().split("\n")[:-1]
        written_pages = sorted(os.path.relpath(os.path.join(at, name), out).replace(os.sep, "/") for at, _, names in os.walk(out) for name in names if name.endswith(".html"))
        check(sorted(listed) == written_pages and "north/index.html" in listed, f"the list of the pages of a set names each with the directory of its book: {listed}")
    if failed:
        for line in failed:
            print(line)
        return 1
    print(f"{checks} things asked of the switch between languages and held: a book in two languages, the second without a chapter of the first -- every page leads to the same page of the other language, in its text and in its head, by the name the language has in itself; a page the other has not leads nowhere; the list of its pages a document says is the pages it has; without the parameter a page is the same bytes less the two lines of the switch; a set whose books have directories")
    return 0


if __name__ == "__main__":
    if len(sys.argv) >= 3 and sys.argv[1] == "read":
        sys.exit(do_read(sys.argv[2], "--pictures" in sys.argv[3:]))
    if len(sys.argv) == 3 and sys.argv[1] == "copies":
        import tempfile
        with tempfile.TemporaryDirectory() as scratch:
            sys.exit(0 if copies(sys.argv[2], scratch) else 1)
    if len(sys.argv) >= 7 and sys.argv[1] == "documents":
        sys.exit(do_documents(sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5], sys.argv[6:]))
    if len(sys.argv) == 8 and sys.argv[1] == "core":
        sys.exit(do_core(*sys.argv[2:]))
    if len(sys.argv) == 6 and sys.argv[1] == "alternates":
        sys.exit(do_alternates(*sys.argv[2:]))
    sys.stderr.write(__doc__)
    sys.exit(2)
