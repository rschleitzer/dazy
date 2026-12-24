// web/hints.mjs -- WHAT A DOCUMENT TYPE SAYS TO WHOEVER EDITS ITS DOCUMENTS.
//
// A document type knows what its elements are FOR, and the editor does not:
// that `note` is a remark set apart, that `b` is what a hand calls bold,
// that `li` is the item of `ul`. It says so in processing instructions of
// its own -- not in comments, which no parser hands on and which belong to
// a declaration only by standing beside it:
//
//   <?ed-version 1?>
//   <?ed element="note" tip="A remark, set apart from the text"?>
//   <?ed element="title" context="figure" tip="The caption of the figure"?>
//   <?ed attlist="list" attr="type" tip="How the items are counted"?>
//   <?ed attlist="list" attr="type" value="ordered" tip="Numbered"?>
//   <?ed element="b" role="bold"?>
//   <?ed element="hi" attr="rend" value="sup" role="sup"?>
//   <?ed element="title" context="section" role="heading" level="depth"?>
//
// The target is `ed`, what follows are pseudo-attributes as the XML
// declaration has them, and what a hint is about is always NAMED
// (`element`, or `attlist` with `attr`), never where it stands. Several
// may speak of one element; they are laid together.
//
//   element    the element the hint is about
//   attlist    the element whose attribute it is about, with
//   attr       the attribute (with `element`: the attribute a role is told by)
//   value      a value of that attribute
//   context    the element it holds only in (a parent)
//   tip        one line for a list to choose from: WHEN this and not another
//   role       what a hand calls it (ROLES)
//   level      of a heading: a number, or `depth` -- as deep as its context is nested
//   src        of an image: the attribute that names the file
//   icon       an icon other than the role's own
//   preferred  `yes`: this one, where more than one is the role in a context
//
// The parser reads them with the document type (Core `hints`); here they
// are read, HELD AGAINST THE DOCUMENT TYPE -- a hint that names what is
// not declared is a mistake, and is said --, and made what the editor
// already takes: its handles (`handles_of`: "bold" is the element `b`,
// the lists, the table, the sections, the break in a paragraph), and the
// tips a bar and a card show (`tips_of`).
//
//   const hints = await hints_of(core);      // null: the document type says nothing
//   const hints = await hints_of(core, { under: lines_of(text) });
//                                             // ... then those of a file laid under it
//   hints.errors, hints.warnings              // what is wrong with them, a line each
//   new Editor({ ..., ...hints.handles })     // what a hand calls the elements
//   path_bar(..., { tips: tips_of(hints) })
//
// Not here: a role that depends on where the caret is (of several
// candidates the preferred is the role everywhere); a list told by the
// value of an attribute; a table whose rows are not its children (CALS);
// the roles `quote`, `image` and `figure`, which the editor has no command
// for -- all of them are read, checked and kept (`roles`, `left`).
//
// The role `break` is no mark: it is the element that ends a line in a
// paragraph (it holds nothing), the editor's `line_break`.

// what a hand calls the elements: in a line of text, and paragraphs and around them
export const ROLES = {
  inline: ['bold', 'italic', 'underline', 'strike', 'sub', 'sup', 'code', 'link', 'break'],
  block: ['paragraph', 'heading', 'list-ordered', 'list-unordered', 'list-item', 'quote', 'codeblock', 'table', 'row', 'cell', 'image', 'figure'],
};
// the vocabulary this reads (`<?ed-version 1?>`)
export const VERSION = 1;

const NAMES = ['element', 'attlist', 'attr', 'value', 'context', 'tip', 'role', 'level', 'src', 'icon', 'preferred'];
const ALL_ROLES = new Set([...ROLES.inline, ...ROLES.block]);
// the handles of the editor's lists, by the role of a list
const LISTS = { 'list-unordered': 'bullets', 'list-ordered': 'numbers' };

// A processing instruction as it was written, without `<?` and `?>`:
// { target, given: { name: value }, wrong } -- `wrong`: why it could not be
// read, null if it could. A value stands between two quotes of one kind
// and is taken as it is: no reference is resolved in a processing
// instruction.
export function parse_hint(line) {
  const text = line.replace(/\?\s*$/, '').trim();
  const target = /^\S+/.exec(text)?.[0] ?? '';
  let rest = text.slice(target.length);
  const given = {};
  let wrong = null;
  if (target !== 'ed') return { target, given, rest: rest.trim(), wrong };
  const one = /^\s+([\w.-]+)\s*=\s*("[^"]*"|'[^']*')/;
  while (rest.trim() !== '') {
    const found = one.exec(rest);
    if (!found) { wrong = `not read from "${rest.trim().slice(0, 24)}": name="value" is expected`; break; }
    const [all, name, quoted] = found;
    if (!NAMES.includes(name)) { wrong = `"${name}" is no name this vocabulary has`; break; }
    if (name in given) { wrong = `"${name}" is said twice`; break; }
    given[name] = quoted.slice(1, -1);
    rest = rest.slice(all.length);
  }
  return { target, given, rest: '', wrong };
}

// The hints of a document type, read and held against it.
//   lines       the processing instructions (Core `hints`)
//   elements    what the document type declares (Core `elements_declared`)
//   attributes  { element: its declared attributes (Core `declared_named`) }
// Answers { version, elements, attributes, roles, errors, warnings }:
//   elements    { name: { tip, tips: { context: tip } } }
//   attributes  { element: { attribute: { tip, values: { value: tip } } } }
//   roles       [{ role, element, attribute, values, context, level, src, icon, preferred, tip }]
// A hint with a mistake is left out and said in `errors`.
// `lenient`: for hints that were not written for this document type alone
// (those of DocBook, laid under whatever version a document has) -- one
// about an element or an attribute that is not declared is passed over
// and counted (`passed`), not said.
export function read_hints(lines, { elements = [], attributes = {}, lenient = false } = {}) {
  const hints = { version: null, elements: {}, attributes: {}, roles: [], errors: [], warnings: [], passed: 0 };
  const declared = new Map(elements.map(e => [e.name, e]));
  const takes = (parent, child) => { const p = declared.get(parent); return !!p && (p.content === 'any' || p.holds.includes(child)); };
  const attribute = (element, name) => (attributes[element] ?? []).find(a => a.name === name) ?? null;
  for (const line of lines) {
    const { target, given, rest, wrong } = parse_hint(line);
    const refuse = why => hints.errors.push(`<?${line.trim()}?>: ${why}`);
    // (what is not declared: a mistake, or not of this version)
    const absent = why => { if (lenient) hints.passed++; else refuse(why); };
    if (target === 'ed-version') {
      if (!/^\d+$/.test(rest)) refuse('a version is a number');
      else if (Number(rest) !== VERSION) refuse(`version ${rest} of the hints is not read here (${VERSION} is)`);
      else hints.version = VERSION;
      continue;
    }
    if (target !== 'ed') { refuse(`"${target}" is no target of the hints`); continue; }
    if (wrong) { refuse(wrong); continue; }
    const { element, attlist, attr, value, context, tip, role, level, src, icon, preferred } = given;
    if ((element === undefined) === (attlist === undefined)) { refuse('a hint is about an element OR about an attribute of one (element=, or attlist= with attr=)'); continue; }
    const about = element ?? attlist;
    if (!declared.has(about)) { absent(`no element "${about}" is declared`); continue; }
    if (attr !== undefined && !attribute(about, attr)) { absent(`"${about}" has no attribute "${attr}"`); continue; }
    if (value !== undefined && attr === undefined) { refuse('a value is a value of an attribute (attr=)'); continue; }
    if (value !== undefined && attribute(about, attr).tokens && !attribute(about, attr).tokens.includes(value)) { refuse(`"${value}" is no value "${attr}" of "${about}" is declared to take`); continue; }

    // ---- about an attribute: a tip for it, or for one of its values ----
    if (attlist !== undefined) {
      if (attr === undefined) { refuse('attlist= names the element; attr= says which attribute'); continue; }
      const more = ['context', 'role', 'level', 'src', 'icon', 'preferred'].find(name => name in given);
      if (more) { refuse(`"${more}" is said of an element, not of an attribute`); continue; }
      if (tip === undefined) { refuse('it says nothing (tip=)'); continue; }
      const of = ((hints.attributes[attlist] ??= {})[attr] ??= { tip: null, values: {} });
      if (value === undefined) {
        if (of.tip !== null) hints.warnings.push(`<?${line.trim()}?>: a second tip for "${attr}" of "${attlist}"; the first stays`);
        else of.tip = tip;
      } else if (value in of.values) hints.warnings.push(`<?${line.trim()}?>: a second tip for the value "${value}"; the first stays`);
      else of.values[value] = tip;
      continue;
    }

    // ---- about an element ----
    if (context !== undefined) {
      if (!declared.has(context)) { absent(`no element "${context}" is declared`); continue; }
      if (!takes(context, element)) { absent(`"${context}" does not take "${element}"`); continue; }
    }
    if (tip === undefined && role === undefined) { refuse('it says nothing (tip= or role=)'); continue; }
    if (role === undefined) {
      const more = ['attr', 'level', 'src', 'icon', 'preferred'].find(name => name in given);
      if (more) { refuse(`"${more}" is said of a role (role=)`); continue; }
      const of = (hints.elements[element] ??= { tip: null, tips: {} });
      if (context === undefined) {
        if (of.tip !== null) hints.warnings.push(`<?${line.trim()}?>: a second tip for "${element}"; the first stays`);
        else of.tip = tip;
      } else if (context in of.tips) hints.warnings.push(`<?${line.trim()}?>: a second tip for "${element}" in "${context}"; the first stays`);
      else of.tips[context] = tip;
      continue;
    }
    if (!ALL_ROLES.has(role)) { refuse(`"${role}" is no role (${[...ALL_ROLES].join(', ')})`); continue; }
    if (attr !== undefined && value === undefined) { refuse('a role told by an attribute is told by a value of it (value=)'); continue; }
    if (level !== undefined && role !== 'heading') { refuse('a level is a heading\'s'); continue; }
    if (level !== undefined && level !== 'depth' && !/^[1-9]\d*$/.test(level)) { refuse('a level is a number, or "depth"'); continue; }
    if (level === 'depth' && context === undefined) { refuse('"depth" is how deep the context is nested (context=)'); continue; }
    if (src !== undefined && role !== 'image') { refuse('src= is an image\'s'); continue; }
    if (src !== undefined && !attribute(element, src)) { refuse(`"${element}" has no attribute "${src}"`); continue; }
    if (preferred !== undefined && preferred !== 'yes' && preferred !== 'no') { refuse('preferred= is "yes" or "no"'); continue; }
    if (role === 'break' && (attr !== undefined || declared.get(element).content !== 'empty')) { refuse('a break is an element that holds nothing (EMPTY), told by its name'); continue; }
    // (the values of one attribute of one element that are one role are one way to say it)
    const same = hints.roles.find(r => r.role === role && r.element === element && r.attribute === (attr ?? null) && r.context === (context ?? null));
    if (same) {
      if (attr === undefined || same.values.includes(value)) { hints.warnings.push(`<?${line.trim()}?>: said before`); continue; }
      same.values.push(value);
      if (preferred === 'yes') same.preferred = true;
      continue;
    }
    hints.roles.push({
      role, element, attribute: attr ?? null, values: attr === undefined ? [] : [value], context: context ?? null,
      level: level === undefined ? null : level === 'depth' ? 'depth' : Number(level), src: src ?? null, icon: icon ?? null,
      preferred: preferred === 'yes', tip: tip ?? null,
    });
    // (the tip of an element that is told by nothing but its name is the element's)
    if (tip !== undefined && attr === undefined) {
      const of = (hints.elements[element] ??= { tip: null, tips: {} });
      if (context === undefined) of.tip ??= tip;
      else of.tips[context] ??= tip;
    }
  }

  // ---- what the roles need of each other ----
  const of_role = role => hints.roles.filter(r => r.role === role);
  // (a row of a table may stand in what the table holds for its rows)
  const within = (outer, inner, seen = new Set()) => {
    if (takes(outer, inner)) return true;
    seen.add(outer);
    return (declared.get(outer)?.holds ?? []).some(name => !seen.has(name) && declared.get(name)?.content === 'elements' && within(name, inner, seen));
  };
  for (const list of [...of_role('list-ordered'), ...of_role('list-unordered')])
    if (!of_role('list-item').some(item => takes(list.element, item.element) && (item.context === null || item.context === list.element)))
      hints.errors.push(`the list "${list.element}" takes no element that is a list-item`);
  for (const table of of_role('table'))
    if (!of_role('row').some(row => within(table.element, row.element)))
      hints.errors.push(`the table "${table.element}" takes no element that is a row`);
  for (const row of of_role('row'))
    if (!of_role('cell').some(cell => takes(row.element, cell.element)))
      hints.errors.push(`the row "${row.element}" takes no element that is a cell`);
  // more than one that is a role in one context, and none preferred
  const groups = new Map();
  for (const r of hints.roles) {
    const key = `${r.role}\t${r.context ?? ''}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  for (const [key, group] of groups) {
    // (the lists of a document type are several, and so are their parts)
    if (group.length < 2 || ['list-item', 'codeblock', 'quote', 'image', 'figure', 'heading', 'cell', 'row'].includes(group[0].role)) continue;
    if (group.filter(r => r.preferred).length === 1) continue;
    const [role, context] = key.split('\t');
    hints.warnings.push(`${group.map(r => `"${r.element}"`).join(' and ')} are both "${role}"${context ? ` in "${context}"` : ''}: preferred="yes" says which; the first is taken`);
  }
  return hints;
}

// the one that is a role: the preferred, or the first said
const chosen = (hints, role, fits = () => true) => {
  const all = hints.roles.filter(r => r.role === role && fits(r));
  return all.find(r => r.preferred) ?? all[0] ?? null;
};

// THE HANDLES OF THE EDITOR OUT OF THE ROLES: what `new Editor({...})`
// and a bar take -- `marks` (a role in a line by its own name: "bold",
// "sub"), `line_break`, `paragraph`, `lists` ("bullets", "numbers"),
// `table`, `sections`, `verbatim`, `enter`, `roles` (the headings, for who
// reads the page) and `asked` (the attributes a link must have). `left`:
// the roles nothing is made of, a line each with why.
export function handles_of(hints, { elements = [], attributes = {} } = {}) {
  const declared = new Map(elements.map(e => [e.name, e]));
  const takes = (parent, child) => { const p = declared.get(parent); return !!p && (p.content === 'any' || p.holds.includes(child)); };
  const handles = {}, left = [];
  // ---- in a line ----
  for (const role of ROLES.inline) {
    const is = chosen(hints, role);
    if (!is) continue;
    // (what ends a line in a paragraph is no mark)
    if (role === 'break') { handles.line_break = is.element; continue; }
    (handles.marks ??= {})[role] = is.attribute === null ? is.element : { element: is.element, attribute: is.attribute, values: is.values };
    if (role === 'link') {
      const required = (attributes[is.element] ?? []).filter(a => a.required && a.name !== is.attribute).map(a => a.name);
      if (required.length > 0) (handles.asked ??= {})[is.element] = required;
    }
  }
  // ---- paragraphs ----
  const paragraph = chosen(hints, 'paragraph');
  if (paragraph) {
    if (paragraph.attribute !== null) left.push(`paragraph: "${paragraph.element}" told by an attribute`);
    else handles.paragraph = paragraph.element;
  }
  const verbatim = hints.roles.filter(r => r.role === 'codeblock' && r.attribute === null).map(r => r.element);
  if (verbatim.length > 0) handles.verbatim = [...new Set(verbatim)];
  // ---- lists: the list, its item, and whether the item holds paragraphs ----
  for (const [role, handle] of Object.entries(LISTS)) {
    const list = chosen(hints, role);
    if (!list) continue;
    if (list.attribute !== null) { left.push(`${role}: a list told by the value of an attribute ("${list.element}" ${list.attribute}="${list.values[0]}")`); continue; }
    const item = chosen(hints, 'list-item', r => r.attribute === null && r.context === list.element && takes(list.element, r.element))
      ?? chosen(hints, 'list-item', r => r.attribute === null && r.context === null && takes(list.element, r.element));
    if (!item) continue;
    const holds = declared.get(item.element)?.content === 'elements';
    (handles.lists ??= {})[handle] = holds ? { list: list.element, item: item.element, holds: true } : { list: list.element, item: item.element };
  }
  // ---- a table whose rows are its children ----
  const table = chosen(hints, 'table');
  if (table) {
    const row = chosen(hints, 'row', r => takes(table.element, r.element));
    const cell = row && chosen(hints, 'cell', r => takes(row.element, r.element));
    if (table.attribute !== null || !row || !cell) left.push(`table: "${table.element}" -- its rows are not its children, or a part of it is told by an attribute`);
    else handles.table = { table: table.element, row: row.element, cell: cell.element };
  }
  // ---- headings: the heading of a section, and a heading by itself ----
  const headings = hints.roles.filter(r => r.role === 'heading' && r.attribute === null);
  const of_sections = headings.filter(r => r.context !== null);
  if (of_sections.length > 0) {
    const title = of_sections[0].element;
    const mine = of_sections.filter(r => r.element === title);
    for (const other of of_sections) if (other.element !== title) left.push(`heading: "${other.element}" in "${other.context}" -- the sections have one heading, "${title}"`);
    const ladders = mine.filter(r => r.level === 'depth').map(r => [r.context]);
    const counted = mine.filter(r => r.level !== 'depth').sort((a, b) => (a.level ?? 1) - (b.level ?? 1)).map(r => r.context);
    if (counted.length > 0) ladders.unshift(counted);
    handles.sections = { title, levels: ladders.length === 1 ? ladders[0] : ladders };
    if (handles.paragraph) handles.enter = { [title]: handles.paragraph };
  }
  for (const heading of headings) {
    const level = heading.level === 'depth' || heading.level === null ? (heading.context === null ? 1 : 2) : heading.level;
    const known = (handles.roles ??= {})[heading.element];
    if (!known || known.heading > level) handles.roles[heading.element] = { heading: level };
  }
  for (const role of ['quote', 'image', 'figure'])
    for (const r of hints.roles.filter(r => r.role === role)) left.push(`${role}: "${r.element}" -- the editor has no command for it`);
  return { handles, left };
}

// The tips, for a bar and a card: `element(name, parent)` -- the tip of
// an element in that parent before the one it has anywhere --,
// `attribute(element, name)`, `value(element, name, value)`; null where
// the document type says none.
export function tips_of(hints) {
  if (!hints) return null;
  return {
    element: (name, parent = null) => { const of = hints.elements[name]; return of ? (parent !== null ? of.tips[parent] : undefined) ?? of.tip : null; },
    attribute: (element, name) => hints.attributes[element]?.[name]?.tip ?? null,
    value: (element, name, value) => hints.attributes[element]?.[name]?.values[value] ?? null,
  };
}

// The processing instructions `ed` of a text -- a file of hints, a piece
// of a document type --, each as Core `hints` says one.
export function lines_of(text) {
  return [...text.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<\?(ed(?:-[\w.-]+)?(?:\s[\s\S]*?)?)\?>/g)].map(found => found[1].replace(/\s+/g, ' ').trim());
}

// The hints of the document type a core has open: read, held against it,
// with the handles they make (`handles`, `left`). Null where the document
// type says none. `under`: hints laid under a document type that says
// none itself (lines, as `lines_of` gives them) -- read leniently, and
// `own` is false then.
export async function hints_of(core, { under = null } = {}) {
  let lines = await core.hints();
  const own = lines.length > 0;
  if (!own && under) lines = under;
  if (lines.length === 0) return null;
  const elements = await core.elements_declared();
  const names = new Set(elements.map(e => e.name));
  // (the attributes of the elements a hint names)
  const attributes = {};
  for (const line of lines) {
    const { given } = parse_hint(line);
    for (const name of [given.element, given.attlist])
      if (name !== undefined && names.has(name) && !(name in attributes)) attributes[name] = await core.declared_named(name);
  }
  const hints = read_hints(lines, { elements, attributes, lenient: !own });
  return { ...hints, ...handles_of(hints, { elements, attributes }), own };
}

// THE CATALOGUE of a document type for who edits its documents, as one
// thing to write down (JSON): every element with what it holds, its
// attributes as they are declared, its tips and what a hand calls it.
// Where in an element another may stand is not in it: that is the
// parser's automaton, asked at a place (Core `catalogue`).
export async function catalogue_of(core, given = {}) {
  const hints = await hints_of(core, given) ?? { version: null, elements: {}, attributes: {}, roles: [], errors: [], warnings: [], handles: {}, left: [] };
  const elements = {};
  for (const { name, content, holds } of await core.elements_declared()) {
    const told = hints.attributes[name] ?? {};
    elements[name] = {
      content, holds,
      attributes: (await core.declared_named(name)).map(a => ({ ...a, tip: told[a.name]?.tip ?? null, values: told[a.name]?.values ?? {} })),
      tip: hints.elements[name]?.tip ?? null,
      tips: hints.elements[name]?.tips ?? {},
      roles: hints.roles.filter(r => r.element === name),
    };
  }
  return { version: hints.version ?? VERSION, elements, handles: hints.handles, left: hints.left, errors: hints.errors, warnings: hints.warnings };
}
