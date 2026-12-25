#!/usr/bin/env python3
"""htmlpages.py -- the HTML the stylesheets write, held.

    htmlpages.py read <directory>
        Every page of a directory read: what is no well-formed HTML5 as
        the stylesheets write it, an id said twice on a page, a link that
        leads to no file of the directory or to no id of that file. A
        line for each fault; exit status 1 where there is one.

    htmlpages.py documents <engine> <html.dsl> <xml.dcl> <work> <document>...
        Each document set into a directory of its own, without a message,
        and read as above.

    htmlpages.py core <engine> <html.dsl> <xml.dcl> <core.xml> <more.xml> <work>
        What the pages of two documents must say: the pages a book is
        divided into and their names, the head of a page, the way to the
        pages around it, the contents, numbers and references as the
        printed pages have them, footnotes with links both ways,
        listings, tables, the parameters that divide a document
        otherwise, and the index filed as print files it.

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
    "tbody", "table"}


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


def read_directory(directory):
    """Every page of a directory: ({name: Page}, faults)."""
    pages = {}
    faults = []
    for name in sorted(os.listdir(directory)):
        if name.endswith(".html"):
            pages[name] = read_page(os.path.join(directory, name))
            faults.extend(pages[name].faults)
    if "index.html" not in pages and pages:
        pass
    files = set(os.listdir(directory))
    for name, page in pages.items():
        for tag, attribute, address, line in page.links:
            if re.match(r"^[a-zA-Z][a-zA-Z0-9+.-]*:", address) or address.startswith("//"):
                continue                       # another site, mail
            if address.startswith("/"):
                faults.append(f"{name}:{line}: an address from the top of a host: {address}")
                continue
            file, _, anchor = address.partition("#")
            if tag in ("img", "video", "audio"):
                continue                       # a picture lies where the document has it
            if file and file not in files:
                faults.append(f"{name}:{line}: {address} leads to no file")
                continue
            target = pages.get(file) if file else page
            if anchor and target is not None and anchor not in target.ids:
                faults.append(f"{name}:{line}: {address} leads to no id of that page")
    return pages, faults


def set_html(engine, sheet, dcl, document, out, defines=()):
    """A document set as HTML into a directory: what the engine said."""
    os.makedirs(out, exist_ok=True)
    command = [engine, "-t", "sgml-html"]
    for define in defines:
        command += ["-V", define]
    command += ["-d", sheet, dcl, os.path.abspath(document)]
    env = dict(os.environ, SP_ENCODING="utf-8")
    done = subprocess.run(command, cwd=out, env=env, capture_output=True)
    said = (done.stdout + done.stderr).decode("utf-8", "replace").strip()
    if done.returncode != 0:
        return f"status {done.returncode}: {said.splitlines()[0] if said else ''}"
    return said.splitlines()[0] if said else ""


def do_read(directory):
    pages, faults = read_directory(directory)
    for fault in faults[:40]:
        print(fault)
    if len(faults) > 40:
        print(f"... and {len(faults) - 40} more")
    if not faults:
        ids = sum(len(p.ids) for p in pages.values())
        links = sum(len(p.links) for p in pages.values())
        print(f"ok {len(pages)} pages, {ids} ids, {links} links")
    return 1 if faults else 0


def do_documents(engine, sheet, dcl, work, documents):
    failed = 0
    pages_read = links = 0
    for k, document in enumerate(documents):
        out = os.path.join(work, f"html-{k}")
        said = set_html(engine, sheet, dcl, document, out)
        name = os.path.basename(document)
        if said:
            print(f"FAIL  {name} is not set as HTML: {said}")
            failed += 1
            continue
        pages, faults = read_directory(out)
        if not pages:
            print(f"FAIL  {name} set as HTML made no page")
            failed += 1
            continue
        if faults:
            print(f"FAIL  {name} as HTML: {faults[0]}" + (f" (and {len(faults) - 1} more)" if len(faults) > 1 else ""))
            failed += 1
        pages_read += len(pages)
        links += sum(len(p.links) for p in pages.values())
    if not failed:
        print(f"{len(documents)} documents set as HTML without a message: {pages_read} pages read, each well-formed, every id once on its page, {links} links that lead to a file and an id that are there")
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
snow<indexterm><primary>snow</primary><secondary>wet</secondary></indexterm>.</para>
<section xml:id="floes"><title>Floes</title><para>Floes<indexterm><primary>ice</primary><secondary>floes</secondary></indexterm> drift.<indexterm><primary>pack ice</primary><see>ice</see></indexterm></para></section></chapter>
</book>
<book xml:id="south"><title>The South</title>
<chapter><title>Ice</title><para>Ice<indexterm significance="preferred"><primary>ice</primary></indexterm> again, and
<indexterm><primary>\u00c4quator</primary></indexterm><indexterm><primary>%show-ice%</primary></indexterm><indexterm><primary>-t</primary></indexterm><indexterm><primary>no ice</primary></indexterm>more.</para></chapter>
</book>
<setindex/>
</set>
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
</section></chapter>
<index/>
</book>
""" % {"long": LONG, "parameter": "%always-format-the-soundings-of-the-outer-roads-as-a-table%", "unbroken": "anIdentifierWithoutAnyPlace" * 3}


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
        pages, faults = read_directory(out)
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
        steps = water.first("nav", "steps")
        check(steps and [(a.get("rel"), a.get("href")) for a in steps.all("a")] == [("prev", "pre.html"), ("up", "index.html"), ("next", "land.html")],
              f"the way to the page before, the one above and the one behind: {[(a.get('rel'), a.get('href')) for a in steps.all('a')] if steps else None}")
        box = water.first("div", "search")
        check(box and box.get("data-source") == "dazy-index.js" and box.first("a") and box.first("a").get("href") == "index.html",
              "the box of the search is a link as the page is written -- to the first page, where the document has no index")
        check(len(start.first("nav", "steps").all("a")) == 1 and pages["app.html"].first("nav", "steps").all("a")[-1].get("rel") == "up",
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
        check(all(a.get("href").startswith("index.html#") for a in one.first("nav", "toc").all("a")) and not one.first("nav", "steps"),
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
    pages, out = made("named", core, '(define %html-root-name% "start")', '(define %html-ext% ".htm")', '(define %html-dir% "site/book")',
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
        check(water.by_id("fig-plan").first("img").get("src") == "../../plan.svg", "%html-dir%: a picture is found from where the pages lie")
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
    pages, out = made("set", written("html-set.xml", SET))
    if pages:
        check(sorted(pages) == ["index.html", "north-chapter-1.html", "north.html", "set-setindex-1.html", "south-chapter-1.html", "south.html"]
              or "north.html" in pages and "south.html" in pages, f"a set: a page for each book and its chapters: {sorted(pages)}")
        start = pages["index.html"]
        check([(a.said(), a.get("href")) for a in start.first("nav", "toc").all("a")][:2] == [("The North", "north.html"), ("Chapter 1. Ice", "north-chapter-1.html")],
              f"the first page of a set names its books: {[(a.said(), a.get('href')) for a in start.first('nav', 'toc').all('a')][:3]}")
        index = next((p for name, p in pages.items() if p.first("nav", "index-letters")), None)
        ice = next((li for li in index.all("li") if li.first("span").said() == "ice"), None) if index else None
        places = ice.first("span", "places").all("a") if ice else []
        check(texts(places) == ["The South: Ice", "The North: Ice"] and places[0].parent.tag == "strong",
              f"the index of a set says the book of each place, the preferred one first and strong: {texts(places)}")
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
    pages, out = made("names", written("html-names.xml", NAMED))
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

    # ---- a picture that lies beside the document, in the ways the engine is started
    #      (the address a page says is followed: the file must lie there)
    beside = os.path.join(work, "html-beside")
    os.makedirs(os.path.join(beside, "started"), exist_ok=True)
    for name in ("html-names.xml", "dazy.dtd"):
        with open(os.path.join(work, name), "rb") as f, open(os.path.join(beside, name), "wb") as g:
            g.write(f.read())
    with open(os.path.join(beside, "chart.svg"), "w", encoding="utf-8") as f:
        f.write('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>\n')

    def pictured(start, document, into, *defines):
        """Set from `start`; the picture's address on the chapter's page in `into`, and whether a file lies there."""
        command = [engine, "-t", "sgml-html"]
        for define in defines:
            command += ["-V", define]
        done = subprocess.run(command + ["-d", sheet, dcl, document], cwd=start, env=dict(os.environ, SP_ENCODING="utf-8"), capture_output=True)
        page = os.path.join(into, "names.html")
        if done.returncode != 0 or done.stdout or done.stderr or not os.path.isfile(page):
            return (done.stdout + done.stderr).decode("utf-8", "replace").strip()[:200] or "no page", False
        src = read_page(page).by_id("fig-chart").first("img").get("src")
        return src, os.path.isfile(os.path.normpath(os.path.join(into, src or "none")))

    check(pictured(beside, "html-names.xml", os.path.join(beside, "site"), '(define %html-dir% "site")') == ("../chart.svg", True),
          "started beside the document with %html-dir%: the picture is not found from the pages")
    check(pictured(beside, "html-names.xml", os.path.join(beside, "out", "html"), '(define %html-dir% "out/html")') == ("../../chart.svg", True),
          "started beside the document with a %html-dir% of two directories: the picture is not found from the pages")
    check(pictured(beside, "html-names.xml", beside) == ("chart.svg", True),
          "started beside the document without %html-dir%: the pages lie beside the picture, and it is not found")
    check(pictured(os.path.join(beside, "started"), "../html-names.xml", os.path.join(beside, "started"), '(define %html-media-base% "../")') == ("../chart.svg", True),
          "started in the directory of the pages with %html-media-base%: the picture is not found from the pages")
    check(pictured(os.path.join(beside, "started"), "../html-names.xml", os.path.join(beside, "started")) == ("chart.svg", False),
          "started in the directory of the pages without %html-media-base%: the address is not what the document says (the stylesheets cannot know the way; the README says so)")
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

    if failed:
        for line in failed:
            print(line)
        return 1
    print(f"{checks} things asked of the HTML pages of core.xml, of more.xml and of documents written for it, and held: the pages a book is divided into and their names, the head of a page and what stands around its text, title matter and contents, numbers, labels and references as the printed pages say them, footnotes with links both ways, tables, listings with numbers and marks, an index filed as the printed one with its identifiers in the typewriter face, a set of books, the parameters that divide and name the pages otherwise, the two languages")
    return 0


if __name__ == "__main__":
    if len(sys.argv) >= 3 and sys.argv[1] == "read":
        sys.exit(do_read(sys.argv[2]))
    if len(sys.argv) >= 7 and sys.argv[1] == "documents":
        sys.exit(do_documents(sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5], sys.argv[6:]))
    if len(sys.argv) == 8 and sys.argv[1] == "core":
        sys.exit(do_core(*sys.argv[2:]))
    sys.stderr.write(__doc__)
    sys.exit(2)
