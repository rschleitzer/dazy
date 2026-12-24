#!/usr/bin/env python3
"""Hold a DTD against a RELAX NG schema, element by element.

    python3 -I against-schema.py [options] <dtd> <schema.rng>

A DTD cannot say all a RELAX NG schema says.  This program reads both and
says, for every element, whether the DTD takes what the schema takes:

  children    the names of the elements allowed in it, and whether text is
  model       the content model as a language: is every sequence of children
              the schema takes also taken by the DTD, and the other way round
  attributes  the names of its attributes
  values      the type of every attribute, and the values of an enumerated one

For each of the four an element is EQUAL, or the DTD takes MORE (which is to
be justified by whoever wrote the DTD), or it takes LESS.  LESS is an error:
a document valid by the schema would be refused.  The exit status is 1 then,
and also when the DTD lacks an element of the schema, when one of its content
models is not deterministic, or when it uses a prefix it does not bind to the
namespace the schema means.

An element the schema defines several times (an info that must have a title
and one that must not; the tbody of the two kinds of table) has ONE
declaration in a DTD.  Each definition is held against that declaration by
itself for LESS, and all of them together, as alternatives, for MORE.

Reported apart, because a DTD has no way to declare them:

  - wildcards of the schema (elements and attributes of any, or of one whole,
    namespace) and what the DTD declares in such a namespace,
  - the namespace declarations a DTD makes with #FIXED attributes,
  - the elements the schema defines several times,
  - attributes the DTD gives a default,
  - attributes of which the schema takes one set or another (a DTD declares
    each attribute by itself),
  - content models of the DTD that are not deterministic.

What is NOT compared: datatypes beyond the tokenized types of a DTD (an
integer, a date, a URI are CDATA there), and the Schematron rules of the
schema.

Options:
  --all        list also the elements that are equal in everything
  --models     show, for a model that takes more, where it first goes beyond
               the schema: after which children it takes one the schema does
               not take there, and where it may end too early
  --only NAME  look at this element only (may be repeated)

Only the standard library is used.  The schema is read as data: no external
reference is followed, nothing is executed.
"""

import re
import sys
import xml.etree.ElementTree as ET

RNG = "{http://relaxng.org/ns/structure/1.0}"
TEXT = "#text"                      # the symbol for character data in a model

# Element and attribute names of other namespaces are written with a prefix,
# as a DTD must write them.  A prefix the schema itself uses for a namespace
# is taken from the schema; these are for namespaces it names by URI only.
USUAL_PREFIXES = {
    "http://www.w3.org/XML/1998/namespace": "xml",
    "http://www.w3.org/1999/xlink": "xlink",
    "http://www.w3.org/1998/Math/MathML": "mml",
    "http://www.w3.org/2000/svg": "svg",
    "http://www.w3.org/1999/xhtml": "html",
    "http://docbook.org/ns/transclusion": "trans",
}

# The types of a DTD that a datatype of the schema corresponds to.  Every
# other datatype (integer, anyURI, date, ...) is character data to a DTD.
TOKENIZED = {"ID", "IDREF", "IDREFS", "NMTOKEN", "NMTOKENS", "ENTITY", "ENTITIES"}

# A declared type takes every value of the types listed with it.
TAKES = {
    "CDATA": None,                  # everything
    "NMTOKENS": {"NMTOKENS", "NMTOKEN", "IDREFS", "IDREF", "ID", "ENTITY", "ENTITIES", "enumerated"},
    "NMTOKEN": {"NMTOKEN", "IDREF", "ID", "ENTITY", "enumerated"},
    "IDREFS": {"IDREFS", "IDREF"},
    "IDREF": {"IDREF"},
    "ID": {"ID"},
    "ENTITIES": {"ENTITIES", "ENTITY"},
    "ENTITY": {"ENTITY"},
}


# ---------------------------------------------------------------------------
# Patterns
#
# A content model -- of the schema or of the DTD -- is a pattern over symbols:
# the names of child elements, and TEXT.  Patterns are interned tuples, so two
# that are built alike are the same object and can be compared and remembered
# cheaply:
#
#   EMPTY                    nothing
#   NONE                     no sequence at all (RELAX NG's notAllowed)
#   ("sym", name)            one child of that name, or one piece of text
#   ("choice", {p, ...})     one of them
#   ("group", p, q)          p, then q
#   ("interleave", p, q)     p and q, their children mixed in any order
#   ("more", p)              p once or several times

_interned = {}


def _intern(pattern):
    return _interned.setdefault(pattern, pattern)


EMPTY = _intern(("empty",))
NONE = _intern(("none",))


def sym(name):
    return _intern(("sym", name))


def choice(patterns):
    """One of the patterns; nested choices are flattened, NONE disappears."""
    alternatives = set()
    for p in patterns:
        if p[0] == "choice":
            alternatives |= p[1]
        elif p is not NONE:
            alternatives.add(p)
    if not alternatives:
        return NONE
    if len(alternatives) == 1:
        return next(iter(alternatives))
    return _intern(("choice", frozenset(alternatives)))


def group(p, q):
    if p is NONE or q is NONE:
        return NONE
    if p is EMPTY:
        return q
    if q is EMPTY:
        return p
    return _intern(("group", p, q))


def interleave(p, q):
    if p is NONE or q is NONE:
        return NONE
    if p is EMPTY:
        return q
    if q is EMPTY:
        return p
    if id(p) > id(q):               # interleave is commutative: one order
        p, q = q, p
    return _intern(("interleave", p, q))


def more(p):
    if p is NONE or p is EMPTY or p[0] == "more":
        return p
    return _intern(("more", p))


def optional(p):
    return choice([p, EMPTY])


def text():
    """Any amount of character data, also none."""
    return optional(more(sym(TEXT)))


_nullable = {}


def nullable(p):
    """Does the pattern take the empty sequence?"""
    known = _nullable.get(p)
    if known is None:
        kind = p[0]
        if kind == "empty":
            known = True
        elif kind in ("none", "sym"):
            known = False
        elif kind == "choice":
            known = any(nullable(q) for q in p[1])
        elif kind == "more":
            known = nullable(p[1])
        else:
            known = nullable(p[1]) and nullable(p[2])
        _nullable[p] = known
    return known


_after = {}


def after(p, name):
    """What is left of the pattern after one child of that name (the
    derivative of the pattern, as in James Clark's algorithm for RELAX NG)."""
    key = (p, name)
    known = _after.get(key)
    if known is None:
        kind = p[0]
        if kind in ("empty", "none"):
            known = NONE
        elif kind == "sym":
            known = EMPTY if p[1] == name else NONE
        elif kind == "choice":
            known = choice([after(q, name) for q in p[1]])
        elif kind == "group":
            known = group(after(p[1], name), p[2])
            if nullable(p[1]):
                known = choice([known, after(p[2], name)])
        elif kind == "interleave":
            known = choice([interleave(after(p[1], name), p[2]),
                            interleave(p[1], after(p[2], name))])
        else:
            known = group(after(p[1], name), optional(p))
        _after[key] = known
    return known


_symbols = {}


def symbols(p):
    """The names a pattern mentions."""
    known = _symbols.get(p)
    if known is None:
        kind = p[0]
        if kind == "sym":
            known = frozenset([p[1]])
        elif kind == "choice":
            known = frozenset().union(*[symbols(q) for q in p[1]])
        elif kind in ("group", "interleave"):
            known = symbols(p[1]) | symbols(p[2])
        elif kind == "more":
            known = symbols(p[1])
        else:
            known = frozenset()
        _symbols[p] = known
    return known


def not_within(inner, outer, alphabet):
    """A shortest sequence of symbols that `inner` takes and `outer` does not,
    or None where every sequence `inner` takes is taken by `outer`.

    Both are walked together, one symbol at a time.  A sequence is only
    reported whole: `inner` must take it to its end."""
    start = (inner, outer)
    came_by = {start: None}
    waiting = [start]
    while waiting:
        ahead = []
        for state in waiting:
            p, q = state
            if nullable(p) and not nullable(q):
                sequence = []
                while came_by[state] is not None:
                    state, name = came_by[state]
                    sequence.append(name)
                return sequence[::-1]
            for name in alphabet:
                p1 = after(p, name)
                if p1 is NONE:
                    continue
                following = (p1, after(q, name))
                if following not in came_by:
                    came_by[following] = (state, name)
                    ahead.append(following)
        waiting = ahead
    return None


def beyond(wider, narrower, alphabet):
    """Where `wider` first goes beyond `narrower`: walking both together as
    long as `narrower` can still follow, the places where `wider` takes a
    symbol that `narrower` does not, or may end where `narrower` may not.

    Returns (ends, takes): `ends` is a shortest sequence after which `wider`
    may end too early, or None; `takes` maps each such symbol to a shortest
    sequence it is taken after."""
    start = (wider, narrower)
    came_by = {start: None}
    waiting = [start]
    ends, takes = None, {}

    def sequence(state):
        names = []
        while came_by[state] is not None:
            state, name = came_by[state]
            names.append(name)
        return names[::-1]

    while waiting:
        ahead = []
        for state in waiting:
            p, q = state
            if ends is None and nullable(p) and not nullable(q):
                ends = sequence(state)
            for name in alphabet:
                p1 = after(p, name)
                if p1 is NONE:
                    continue
                q1 = after(q, name)
                if q1 is NONE:
                    if name not in takes:
                        takes[name] = sequence(state)
                    continue
                following = (p1, q1)
                if following not in came_by:
                    came_by[following] = (state, name)
                    ahead.append(following)
        waiting = ahead
    return ends, takes


# ---------------------------------------------------------------------------
# The schema


class Declared:
    """What one side says of an element."""

    def __init__(self, name):
        self.name = name
        self.models = []            # (where it is defined, pattern)
        self.children = set()
        self.text = False
        self.attributes = {}        # name -> Attribute
        self.any_attribute = set()  # wildcards for attributes, described
        self.any_child = set()      # wildcards for children, described
        self.one_of = set()         # schema: sets of attributes of which one set is taken
        self.required = None        # attributes no definition can do without
        self.mixed = False          # DTD: mixed content, or ANY
        self.any = False            # DTD: declared ANY
        self.ambiguous = []         # DTD: names two tokens compete for


class Attribute:
    def __init__(self):
        self.types = set()          # "CDATA", "ID", ..., "enumerated"
        self.values = set()         # of the enumerated ones
        self.datatypes = set()      # schema: the datatypes that are CDATA to a DTD
        self.default = None         # DTD: "#IMPLIED", "#REQUIRED", ("#FIXED", v), ("default", v)

    def type(self):
        """One type that takes all values the definitions allow."""
        if not self.types:
            return "CDATA"
        if len(self.types) == 1:
            return next(iter(self.types))
        for wider in ("IDREFS", "ENTITIES", "NMTOKEN", "NMTOKENS"):
            if all(t in TAKES[wider] for t in self.types):
                return wider
        return "CDATA"


class Schema:
    """A RELAX NG grammar in one file, read for what its elements take."""

    def __init__(self, path):
        self.prefixes = dict(USUAL_PREFIXES)
        root = None
        for event, what in ET.iterparse(path, events=("start-ns", "start")):
            if event == "start-ns":
                prefix, uri = what
                if prefix and uri not in self.prefixes:
                    self.prefixes[uri] = prefix
            elif root is None:
                root = what
        self.namespace = root.get("ns", "")
        self.defines = {}
        self.where = {}             # element node -> name of its define
        self.element_nodes = []
        self._collect(root, None)
        self.elements = {}          # name -> Declared
        self.wildcards = {}         # description -> Declared
        self._content = {}
        self._element_symbol = {}
        for node in self.element_nodes:
            self._read_element(node)

    # -- reading the grammar

    def _collect(self, node, define):
        for child in node:
            if child.tag == RNG + "define":
                name = child.get("name")
                if name in self.defines:
                    # DocBook's schema defines every name once.  A grammar
                    # that combines definitions is united here as a choice,
                    # which is right for combine="choice" and at least not
                    # tighter for combine="interleave".
                    self.defines[name].append(child)
                else:
                    self.defines[name] = [child]
                self._collect(child, name)
            else:
                if child.tag == RNG + "element":
                    self.element_nodes.append(child)
                    self.where[child] = define
                self._collect(child, define)

    def _qname(self, name, ns):
        """A name as a DTD writes it: with a prefix outside the schema's
        namespace."""
        if ":" in name:
            return name             # the schema's own prefix, kept
        if ns in ("", self.namespace):
            return name
        return self.prefixes.get(ns, "{" + ns + "}") + ":" + name

    def _name_class(self, node, ns):
        """(name, None) for a name, (None, description) for a wildcard."""
        if node.get("name") is not None:
            return self._qname(node.get("name").strip(), ns), None
        for child in node:
            if child.tag == RNG + "name":
                return self._qname(child.text.strip(), child.get("ns", ns)), None
            if child.tag == RNG + "anyName":
                excepted = [self.prefixes.get(n.get("ns", self.namespace), n.get("ns", self.namespace)) or "none"
                            for n in child.iter(RNG + "nsName")]
                if excepted:
                    return None, "any namespace but " + ", ".join(sorted(set(excepted)))
                return None, "any namespace"
            if child.tag == RNG + "nsName":
                uri = child.get("ns", ns)
                return None, "namespace " + self.prefixes.get(uri, uri)
        raise ValueError("an element or attribute without a name class")

    def _symbol_of(self, node):
        known = self._element_symbol.get(node)
        if known is None:
            name, wildcard = self._name_class(node, self.namespace)
            known = name if name is not None else "*" + wildcard
            self._element_symbol[node] = known
        return known

    def _patterns(self, node):
        """The patterns in a node: its children but for annotations and for
        the name class of an element or attribute.  (A name class that is a
        choice of names is not read; DocBook's schema has none, and
        _name_class refuses an element without a name it can read.)"""
        return [c for c in node if c.tag.startswith(RNG)
                and c.tag[len(RNG):] not in ("name", "anyName", "nsName", "param", "except")]

    def content(self, node, attributes, must):
        """The pattern of `node` over child elements and text.  The attributes
        met on the way are put into `attributes` (name -> list of value
        patterns; a wildcard under its description with a leading "*"), and
        the names of those that cannot be left out are returned through
        `must` (a list that receives one set).

        An attribute leaves EMPTY in the content: the model of the children
        is that of the element with whatever attributes make it widest."""
        kind = node.tag[len(RNG):]
        needed = set()
        if kind == "ref":
            name = node.get("name")
            key = name
            if key not in self._content:
                self._content[key] = None           # a reference in a circle
                found, found_must = {}, []
                alternatives = []
                for define in self.defines.get(name, []):
                    alternatives.append(self._all(define, found, found_must))
                if name not in self.defines:
                    raise ValueError("no definition of " + name)
                self._content[key] = (choice(alternatives), found,
                                      set.intersection(*found_must) if found_must else set())
            if self._content[key] is None:
                raise ValueError("a reference to " + name + " inside itself, outside any element")
            pattern, found, needed = self._content[key]
            for attribute, values in found.items():
                attributes.setdefault(attribute, []).extend(values)
        elif kind == "element":
            pattern = sym(self._symbol_of(node))
        elif kind == "attribute":
            name, wildcard = self._name_class(node, "")
            key = name if name is not None else "*" + wildcard
            attributes.setdefault(key, []).append(node)
            if name is not None:
                needed = {name}
            pattern = EMPTY
        elif kind in ("text", "data", "value", "list"):
            # Character data.  A datatype is not looked into: an element with
            # a date as its content has text.
            pattern = text()
        elif kind == "empty":
            pattern = EMPTY
        elif kind == "notAllowed":
            pattern = NONE
        elif kind in ("group", "define", "start", "div"):
            pattern = self._all(node, attributes, must)
            return pattern
        elif kind == "interleave":
            pattern = EMPTY
            for child in self._patterns(node):
                inner = []
                pattern = interleave(pattern, self.content(child, attributes, inner))
                needed |= inner[0]
        elif kind == "mixed":
            inner = []
            pattern = interleave(self._all(node, attributes, inner), text())
            needed = inner[0]
        elif kind == "optional":
            pattern = optional(self._all(node, attributes, []))
        elif kind == "zeroOrMore":
            pattern = optional(more(self._all(node, attributes, [])))
        elif kind == "oneOrMore":
            inner = []
            pattern = more(self._all(node, attributes, inner))
            needed = inner[0]
        elif kind == "choice":
            alternatives, needs, sets = [], [], []
            for child in self._patterns(node):
                inner, own = [], {}
                alternative = self.content(child, own, inner)
                alternatives.append(alternative)
                if child.tag != RNG + "notAllowed":
                    needs.append(inner[0])
                names = frozenset(name for name in own if name[0] not in "*|")
                if names:
                    sets.append(names)
                for attribute, values in own.items():
                    attributes.setdefault(attribute, []).extend(values)
            pattern = choice(alternatives)
            needed = set.intersection(*needs) if needs else set()
            if len(set(sets)) > 1:
                # alternatives with different attributes: which go together
                # is something a DTD cannot say; kept under the key "|"
                attributes.setdefault("|", []).append(frozenset(sets))
        else:
            raise ValueError("a pattern this program does not read: " + kind)
        must.append(needed)
        return pattern

    def _all(self, node, attributes, must):
        """The children of `node`, one after the other."""
        pattern = EMPTY
        needed = set()
        for child in self._patterns(node):
            inner = []
            pattern = group(pattern, self.content(child, attributes, inner))
            needed |= inner[0]
        must.append(needed)
        return pattern

    # -- what an element takes

    def _read_element(self, node):
        name, wildcard = self._name_class(node, self.namespace)
        if name is not None:
            declared = self.elements.setdefault(name, Declared(name))
        else:
            declared = self.wildcards.setdefault(wildcard, Declared(wildcard))
        attributes, must = {}, []
        pattern = self._all(node, attributes, must)
        declared.models.append((self.where.get(node) or "?", pattern))
        for symbol in symbols(pattern):
            if symbol == TEXT:
                declared.text = True
            elif symbol.startswith("*"):
                declared.any_child.add(symbol[1:])
            else:
                declared.children.add(symbol)
        for attribute, value_nodes in attributes.items():
            if attribute.startswith("*"):
                declared.any_attribute.add(attribute[1:])
                continue
            if attribute == "|":
                declared.one_of.update(value_nodes)
                continue
            read = declared.attributes.setdefault(attribute, Attribute())
            for value_node in value_nodes:
                self._read_values(value_node, read)
        declared.required = must[0] if declared.required is None else declared.required & must[0]

    def _read_values(self, node, read):
        """The type of an attribute from the pattern of its value."""
        patterns = self._patterns(node)
        if not patterns:
            read.types.add("CDATA")            # <attribute name="x"/>: text
        for pattern in patterns:
            self._read_value(pattern, read)

    def _read_value(self, node, read):
        kind = node.tag[len(RNG):]
        if kind == "value":
            value = " ".join((node.text or "").split()) if node.get("type", "token") == "token" else node.text or ""
            read.types.add("enumerated")
            read.values.add(value)
        elif kind == "data":
            type = node.get("type")
            read.types.add(type if type in TOKENIZED else "CDATA")
            if type not in TOKENIZED:
                read.datatypes.add(type)
        elif kind == "choice":
            for child in self._patterns(node):
                self._read_value(child, read)
        elif kind == "ref":
            for define in self.defines[node.get("name")]:
                for child in self._patterns(define):
                    self._read_value(child, read)
        else:                                   # text, list, a group, ...
            read.types.add("CDATA")


# ---------------------------------------------------------------------------
# The DTD


class DTD:
    """The declarations of a DTD in one file, parameter entities expanded."""

    def __init__(self, path):
        with open(path, encoding="utf-8") as file:
            source = file.read()
        source = re.sub(r"<!--.*?-->", "", source, flags=re.S)
        self.entities = {}
        self.elements = {}          # name -> Declared
        self.order = []
        self.namespaces = {}        # element -> {attribute "xmlns..." -> URI}
        position = 0
        declaration = re.compile(r"<!(ENTITY|ELEMENT|ATTLIST)\s+|%([^\s;]+);|<\?.*?\?>|\s+", re.S)
        while position < len(source):
            match = declaration.match(source, position)
            if not match:
                raise ValueError("not a declaration: " + source[position:position + 60])
            if match.group(2):                  # %name; between declarations
                source = source[:match.start()] + self._entity(match.group(2)) + source[match.end():]
                continue
            if not match.group(1):
                position = match.end()
                continue
            end = self._end(source, match.end())
            body = source[match.end():end]
            if match.group(1) == "ENTITY":
                self._entity_declared(body)
            elif match.group(1) == "ELEMENT":
                self._element_declared(self._expanded(body))
            else:
                self._attributes_declared(self._expanded(body))
            position = end + 1

    @staticmethod
    def _end(source, position):
        """The index of the > that ends a declaration, literals passed over."""
        quote = None
        while True:
            character = source[position]
            if quote:
                if character == quote:
                    quote = None
            elif character in "\"'":
                quote = character
            elif character == ">":
                return position
            position += 1

    def _entity(self, name):
        if name not in self.entities:
            raise ValueError("no parameter entity " + name)
        return self.entities[name]

    def _expanded(self, text):
        previous = None
        while previous != text:
            previous = text
            text = re.sub(r"%([^\s;%]+);", lambda m: " " + self._entity(m.group(1)) + " ", text)
        return text

    def _entity_declared(self, body):
        match = re.match(r"%\s+(\S+)\s+(\"[^\"]*\"|'[^']*')\s*$", body, re.S)
        if match and match.group(1) not in self.entities:      # the first one binds
            self.entities[match.group(1)] = self._expanded(match.group(2)[1:-1])
        # a general entity, or an external one, declares nothing compared here

    def _element_declared(self, body):
        name, model = body.split(None, 1)
        if name in self.elements and self.elements[name].models:
            raise ValueError("element " + name + " is declared twice")
        declared = self.elements.setdefault(name, Declared(name))
        if name not in self.order:
            self.order.append(name)
        model = "".join(model.split())
        if model == "EMPTY":
            pattern = EMPTY
        elif model == "ANY":
            declared.any = declared.mixed = declared.text = True
            pattern = None                      # made when all names are known
        else:
            tokens = re.findall(r"#PCDATA|[()|,?*+]|[^()|,?*+#]+", model)
            pattern, rest = self._model(tokens, 0)
            if rest != len(tokens):
                raise ValueError("content model of " + name + " does not end: " + model)
            declared.text = declared.mixed = "#PCDATA" in tokens
            declared.children = {t for t in tokens if t[0] not in "()|,?*+#"}
            declared.ambiguous = ambiguous(tokens)
        declared.models.append(("DTD", pattern))

    def _model(self, tokens, at):
        """One content particle from tokens[at]: (pattern, index behind it)."""
        token = tokens[at]
        if token == "(":
            parts, separator = [], None
            at += 1
            while True:
                part, at = self._model(tokens, at)
                parts.append(part)
                if tokens[at] == ")":
                    at += 1
                    break
                if separator not in (None, tokens[at]):
                    raise ValueError("both , and | in one group")
                separator = tokens[at]
                at += 1
            if separator == ",":
                pattern = EMPTY
                for part in parts:
                    pattern = group(pattern, part)
            else:
                pattern = choice(parts)
        elif token == "#PCDATA":
            pattern, at = text(), at + 1
        else:
            pattern, at = sym(token), at + 1
        if at < len(tokens) and tokens[at] in "?*+":
            occurrence = tokens[at]
            at += 1
            if occurrence == "?":
                pattern = optional(pattern)
            elif occurrence == "*":
                pattern = optional(more(pattern))
            else:
                pattern = more(pattern)
        return pattern, at

    def _attributes_declared(self, body):
        tokens = re.findall(r"\"[^\"]*\"|'[^']*'|\([^)]*\)|[^\s\"'()]+", body)
        name = tokens[0]
        declared = self.elements.setdefault(name, Declared(name))
        at = 1
        while at < len(tokens):
            attribute, type = tokens[at], tokens[at + 1]
            at += 2
            read = Attribute()
            if type == "NOTATION":
                type = tokens[at]
                at += 1
            if type.startswith("("):
                read.types.add("enumerated")
                read.values = {v.strip() for v in type[1:-1].split("|")}
            else:
                read.types.add(type)
            default = tokens[at]
            at += 1
            if default == "#FIXED":
                read.default = ("#FIXED", tokens[at][1:-1])
                at += 1
            elif default.startswith("#"):
                read.default = default
            else:
                read.default = ("default", default[1:-1])
            if attribute == "xmlns" or attribute.startswith("xmlns:"):
                self.namespaces.setdefault(name, {}).setdefault(attribute, read.default)
            elif attribute not in declared.attributes:          # the first one binds
                declared.attributes[attribute] = read

    def finish(self):
        """What can be said only when every declaration is read."""
        everything = choice([sym(name) for name in self.elements] + [sym(TEXT)])
        for declared in self.elements.values():
            if declared.any:
                declared.children = set(self.elements)
                declared.models = [("DTD", optional(more(everything)))]
        self.undeclared = sorted(name for name, declared in self.elements.items() if not declared.models)


def ambiguous(tokens):
    """The names for which a content model is not deterministic: where, after
    some child, two different tokens of that name could be the next one.

    The tokens of the model are numbered, and for each it is found which can
    follow it (Glushkov's construction).  XML demands that no two followers
    of one token carry the same name."""
    names = []                      # position -> name
    follow = {}                     # position -> set of positions

    def particle(at):
        """(nullable, first, last, index behind) of the particle at tokens[at]."""
        token = tokens[at]
        if token == "(":
            parts, separator = [], None
            at += 1
            while True:
                part = particle(at)
                parts.append(part)
                at = part[3]
                if tokens[at] == ")":
                    at += 1
                    break
                separator = tokens[at]
                at += 1
            if separator == ",":
                empty, first, last = True, set(), set()
                for part_empty, part_first, part_last, _ in parts:
                    for position in last:
                        follow[position] |= part_first
                    if empty:
                        first = first | part_first
                    last = part_last | last if part_empty else part_last
                    empty = empty and part_empty
            else:
                empty = any(p[0] for p in parts)
                first = set().union(*[p[1] for p in parts])
                last = set().union(*[p[2] for p in parts])
        elif token == "#PCDATA":
            empty, first, last, at = True, set(), set(), at + 1
        else:
            position = len(names)
            names.append(token)
            follow[position] = set()
            empty, first, last, at = False, {position}, {position}, at + 1
        if at < len(tokens) and tokens[at] in "?*+":
            if tokens[at] in "*+":
                for position in last:
                    follow[position] |= first
            if tokens[at] in "?*":
                empty = True
            at += 1
        return empty, first, last, at

    _, first, _, _ = particle(0)
    competing = set()
    for followers in [first] + list(follow.values()):
        seen = set()
        for position in followers:
            if names[position] in seen:
                competing.add(names[position])
            seen.add(names[position])
    return sorted(competing)


# ---------------------------------------------------------------------------
# Holding one against the other

EQUAL, MORE, LESS = "equal", "more", "LESS"


class Finding:
    """What is said of one element."""

    def __init__(self, name):
        self.name = name
        self.verdict = {}           # aspect -> EQUAL, MORE or LESS
        self.lines = []             # (aspect, verdict, text)

    def say(self, aspect, verdict, text=None):
        rank = [EQUAL, MORE, LESS]
        if rank.index(verdict) > rank.index(self.verdict.get(aspect, EQUAL)):
            self.verdict[aspect] = verdict
        else:
            self.verdict.setdefault(aspect, EQUAL)
        if text:
            self.lines.append((aspect, verdict, text))


def listed(names, most=14):
    names = sorted(names)
    if len(names) > most:
        return ", ".join(names[:most]) + ", ... (%d in all)" % len(names)
    return ", ".join(names)


def shown(sequence):
    return " ".join(sequence) if sequence else "(nothing)"


def compare(dtd, schema, name, show_models):
    ours, theirs = dtd.elements[name], schema.elements[name]
    finding = Finding(name)

    # (a) the children by their names, and text
    foreign = sorted(ours.children - set(schema.elements))    # e.g. mml:math: apart
    more_children = ours.children - theirs.children - set(foreign)
    fewer_children = theirs.children - ours.children
    finding.say("children", EQUAL)
    if more_children:
        finding.say("children", MORE, "takes also: " + listed(more_children))
    if fewer_children:
        finding.say("children", LESS, "does not take: " + listed(fewer_children))
    if ours.text and not theirs.text:
        finding.say("children", MORE, "takes text")
    if theirs.text and not ours.text:
        finding.say("children", LESS, "does not take text")

    # the model as a language
    finding.say("model", EQUAL)
    ours_pattern = ours.models[0][1]
    alphabet = sorted((ours.children | theirs.children) & set(schema.elements) | {TEXT})
    for where, pattern in theirs.models:
        sequence = not_within(pattern, ours_pattern, alphabet)
        if sequence is not None:
            finding.say("model", LESS, "refuses, valid by %s: %s" % (where, shown(sequence)))
    united = choice([pattern for _, pattern in theirs.models])
    ends, takes = beyond(ours_pattern, united, alphabet)
    if ends is not None or takes:
        finding.say("model", MORE)
        if show_models:
            if ends is not None:
                finding.say("model", MORE, "may end after: " + shown(ends))
            by_place = {}
            for name, sequence in takes.items():
                by_place.setdefault(tuple(sequence), []).append(name)
            for sequence, names in sorted(by_place.items(), key=lambda item: (len(item[0]), item[0])):
                finding.say("model", MORE, "after: %s -- takes: %s" % (shown(sequence), listed(names, 8)))
    if ours.ambiguous:
        finding.say("model", EQUAL)
        finding.lines.append(("model", "NOT DETERMINISTIC", "two tokens compete for: " + listed(ours.ambiguous)))

    # (b) the attributes by their names
    finding.say("attributes", EQUAL)
    more_attributes = set(ours.attributes) - set(theirs.attributes)
    fewer_attributes = set(theirs.attributes) - set(ours.attributes)
    if more_attributes:
        finding.say("attributes", MORE, "declares also: " + listed(more_attributes))
    if fewer_attributes:
        finding.say("attributes", LESS, "does not declare: " + listed(fewer_attributes))

    # (c) their types and values, and whether they may be left out
    finding.say("values", EQUAL)
    for attribute in sorted(set(ours.attributes) & set(theirs.attributes)):
        mine, yours = ours.attributes[attribute], theirs.attributes[attribute]
        my_type, your_type = mine.type(), yours.type()
        if my_type == "enumerated" and your_type == "enumerated":
            if yours.values - mine.values:
                finding.say("values", LESS, "%s does not take: %s" % (attribute, listed(yours.values - mine.values)))
            if mine.values - yours.values:
                finding.say("values", MORE, "%s takes also: %s" % (attribute, listed(mine.values - yours.values)))
        elif my_type == "enumerated":
            finding.say("values", LESS, "%s is (%s), the schema has %s" % (attribute, "|".join(sorted(mine.values)), your_type))
        elif my_type != your_type:
            takes = TAKES[my_type]
            if takes is None or your_type in takes:
                what = "(%s)" % "|".join(sorted(yours.values)) if your_type == "enumerated" else your_type
                finding.say("values", MORE, "%s is %s, the schema has %s" % (attribute, my_type, what))
            else:
                what = your_type + (" (%s)" % ", ".join(sorted(yours.datatypes)) if yours.datatypes else "")
                finding.say("values", LESS, "%s is %s, the schema has %s" % (attribute, my_type, what))
        if mine.default == "#REQUIRED" and attribute not in theirs.required:
            finding.say("values", LESS, "%s is #REQUIRED, the schema lets it be left out" % attribute)
        if mine.default != "#REQUIRED" and attribute in theirs.required:
            finding.say("values", MORE, "%s may be left out, the schema demands it" % attribute)
        if isinstance(mine.default, tuple) and mine.default[0] == "#FIXED":
            if not (your_type == "enumerated" and yours.values == {mine.default[1]}):
                finding.say("values", LESS, "%s is #FIXED \"%s\"" % (attribute, mine.default[1]))
    return finding, foreign


def main(arguments):
    show_all = show_models = False
    only, paths = [], []
    arguments = list(arguments)
    while arguments:
        argument = arguments.pop(0)
        if argument == "--all":
            show_all = True
        elif argument == "--models":
            show_models = True
        elif argument == "--only":
            only.append(arguments.pop(0))
        elif argument.startswith("-"):
            sys.exit(__doc__)
        else:
            paths.append(argument)
    if len(paths) != 2:
        sys.exit(__doc__)
    sys.setrecursionlimit(20000)

    dtd, schema = DTD(paths[0]), Schema(paths[1])
    dtd.finish()

    declared = [name for name in dtd.order if name not in dtd.undeclared]
    both = [name for name in declared if name in schema.elements]
    only_dtd = [name for name in declared if name not in schema.elements]
    only_schema = sorted(name for name in schema.elements if name not in dtd.elements or name in dtd.undeclared)
    if only:
        both = [name for name in both if name in only]

    print("DTD:    %s -- %d elements" % (paths[0], len(declared)))
    print("schema: %s -- %d elements, %d of them defined more than once"
          % (paths[1], len(schema.elements), sum(1 for d in schema.elements.values() if len(d.models) > 1)))
    print()

    aspects = ["children", "model", "attributes", "values"]
    counts = {aspect: {EQUAL: 0, MORE: 0, LESS: 0} for aspect in aspects}
    wholly = {EQUAL: 0, MORE: 0, LESS: 0}
    not_deterministic = []
    foreign_children = {}
    findings = []
    for name in both:
        finding, foreign = compare(dtd, schema, name, show_models)
        findings.append(finding)
        for child in foreign:
            foreign_children.setdefault(child, []).append(name)
        for aspect in aspects:
            counts[aspect][finding.verdict[aspect]] += 1
        worst = LESS if LESS in finding.verdict.values() else MORE if MORE in finding.verdict.values() else EQUAL
        wholly[worst] += 1
        if dtd.elements[name].ambiguous:
            not_deterministic.append(name)

    print("== Element by element")
    print()
    for finding in findings:
        different = [a for a in aspects if finding.verdict[a] != EQUAL] or any(l[1] == "NOT DETERMINISTIC" for l in finding.lines)
        if not different and not show_all:
            continue
        print("%s: %s" % (finding.name, ", ".join("%s %s" % (a, finding.verdict[a]) for a in aspects)))
        for aspect, verdict, line in finding.lines:
            print("    %-10s %-5s %s" % (aspect, verdict, line))
    print()

    print("== Elements in one of the two only")
    print()
    print("in the schema, not declared by the DTD (%d): %s" % (len(only_schema), listed(only_schema, 400) or "none"))
    if not only:
        only_schema_error = bool(only_schema)
    else:
        only_schema_error = False
    apart = [name for name in only_dtd if ":" in name]
    plain = [name for name in only_dtd if ":" not in name]
    print("declared by the DTD, not in the schema (%d): %s" % (len(plain), listed(plain, 400) or "none"))
    if dtd.undeclared:
        print("with attributes in the DTD but no element declaration (%d): %s" % (len(dtd.undeclared), listed(dtd.undeclared, 400)))
    print()

    print("== Apart: other namespaces and wildcards")
    print()
    for description, wildcard in sorted(schema.wildcards.items()):
        used_in = sorted(name for name, d in schema.elements.items() if description in d.any_child)
        print("the schema takes any element of: %s" % description)
        print("    in (%d): %s" % (len(used_in), listed(used_in, 30) or "elements of that kind only"))
    any_attribute = {}
    for name, d in schema.elements.items():
        for description in d.any_attribute:
            any_attribute.setdefault(description, []).append(name)
    for description, names in sorted(any_attribute.items()):
        print("the schema takes any attribute of: %s" % description)
        print("    on (%d): %s" % (len(names), listed(names, 12)))
    print("the DTD declares in other namespaces (%d): %s" % (len(apart), listed(apart, 400) or "nothing"))
    for child, parents in sorted(foreign_children.items()):
        print("    %s is taken in: %s" % (child, listed(parents, 30)))
    for name in apart:
        if dtd.elements[name].ambiguous:
            not_deterministic.append(name)
    print()

    print("== Apart: namespaces the DTD declares with #FIXED attributes")
    print()
    by_declaration = {}
    for name, declarations in dtd.namespaces.items():
        for attribute, default in declarations.items():
            value = default[1] if isinstance(default, tuple) else str(default)
            kind = default[0] if isinstance(default, tuple) else "no value"
            by_declaration.setdefault((attribute, kind, value), []).append(name)
    for (attribute, kind, value), names in sorted(by_declaration.items()):
        print("%s %s \"%s\" on %d elements" % (attribute, kind, value, len(names)))
    uri_of = {prefix: uri for uri, prefix in schema.prefixes.items()}
    unbound = []
    for name in declared:
        for attribute in dtd.elements[name].attributes:
            prefix = attribute.split(":")[0] if ":" in attribute else None
            if prefix and prefix != "xml":
                bound = dtd.namespaces.get(name, {}).get("xmlns:" + prefix)
                if not isinstance(bound, tuple) or bound[1] != uri_of.get(prefix):
                    unbound.append("%s/@%s" % (name, attribute))
    print("attributes with a prefix the DTD does not bind to the schema's namespace: %s" % (listed(unbound, 20) or "none"))
    without = [name for name in both if "xmlns" not in dtd.namespaces.get(name, {})]
    print("elements of the schema without a fixed xmlns: %s" % (listed(without, 20) or "none"))
    print()

    print("== Apart: attributes the DTD gives a default")
    print()
    defaults = {}
    for name in declared:
        for attribute, read in dtd.elements[name].attributes.items():
            if isinstance(read.default, tuple) and read.default[0] == "default":
                defaults.setdefault("%s \"%s\"" % (attribute, read.default[1]), []).append(name)
    for default, names in sorted(defaults.items()):
        print("%s on: %s" % (default, listed(names, 12)))
    if not defaults:
        print("none")
    print()

    print("== Apart: elements the schema defines several times")
    print()
    print("A DTD declares a name once.  Such a declaration is held against each of the")
    print("definitions for LESS and against all of them as alternatives for MORE: where")
    print("it is equal, it still takes in one place what the schema takes only in another.")
    print()
    several = [name for name in both if len(schema.elements[name].models) > 1]
    for name in several:
        print("%s: %s" % (name, ", ".join(where for where, _ in schema.elements[name].models)))
    if not several:
        print("none")
    print()

    print("== Apart: attributes the schema takes only one way or the other")
    print()
    print("A DTD declares each attribute by itself.  Where the schema takes one set of")
    print("attributes or another, the DTD takes them together too, and none of them.")
    print()
    together = {}
    for name in both:
        for sets in schema.elements[name].one_of:
            common = frozenset.intersection(*sets)
            described = "  or  ".join(sorted(listed(s - common, 6) or "(none)" for s in sets))
            if common:
                described += "   (each with: %s)" % listed(common, 6)
            together.setdefault(described, []).append(name)
    for described, names in sorted(together.items(), key=lambda item: -len(item[1])):
        print("%s" % described)
        print("    on (%d): %s" % (len(names), listed(names, 10)))
    if not together:
        print("none")
    print()

    print("== Apart: content models that are not deterministic")
    print()
    print(listed(not_deterministic, 400) or "none")
    print()

    print("== Summary")
    print()
    print("elements compared: %d" % len(both))
    print("%-12s %6s %6s %6s" % ("", EQUAL, MORE, LESS))
    for aspect in aspects:
        print("%-12s %6d %6d %6d" % (aspect, counts[aspect][EQUAL], counts[aspect][MORE], counts[aspect][LESS]))
    print("%-12s %6d %6d %6d" % ("in all", wholly[EQUAL], wholly[MORE], wholly[LESS]))
    once = [finding for finding in findings if len(schema.elements[finding.name].models) == 1]
    print("defined once in the schema: %d, of them equal in everything: %d; defined several times: %d"
          % (len(once), sum(1 for f in once if set(f.verdict.values()) == {EQUAL}), len(findings) - len(once)))
    print("in the schema only: %d; in the DTD only: %d; not deterministic: %d; prefixes not bound: %d"
          % (len(only_schema), len(plain), len(not_deterministic), len(unbound)))
    failed = wholly[LESS] or only_schema_error or not_deterministic or unbound
    print()
    print("The DTD takes LESS than the schema." if wholly[LESS] or only_schema_error
          else "The DTD takes everything the schema takes: the elements and text in every order\n"
               "the schema has them in, the attributes, the values of the enumerated ones.")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
