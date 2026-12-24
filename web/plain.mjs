// web/plain.mjs -- A STYLESHEET MADE FROM THE DOCUMENT TYPE.
//
// The editor edits the page a stylesheet makes, and a document type that
// has none cannot be edited. But much of a plain stylesheet follows from
// what the document type declares and from what it says its elements are
// for (web/hints.mjs): an element that holds text is a paragraph among
// paragraphs and a piece of the line in a line, one that holds elements is
// what they are, one that is called a heading is set as one. This makes
// that stylesheet, as a text of DSSSL for dazzle:
//
//   const made = await plain_of(core);          // the document type the core has open
//   const made = await plain_of(core, { under: lines_of(text) });
//                                               // ... with hints laid under it
//   made.text                                   // the stylesheet, one file
//   made.left                                   // what nothing was made of, a line each
//
//   plain_sheet({ elements, attributes, hints, doctype })
//                                               // the same, of what was asked already
//
// EVERY ELEMENT HAS A RULE: by its role where the hints say one, and by
// what it holds where they say none --
//
//   text       a paragraph where it stands among paragraphs, a piece of the
//              line where it stands in one; which of the two is decided
//              here where the document type leaves no choice, and on the
//              page where it does
//   elements   what they are, one under the other; in a line, one beside
//              the other
//   nothing    its name, small and grey: a thing to see and to click on --
//              or, where an attribute of it refers to another element,
//              what that one is called, as a link to it
//
// -- and by its role: headings in steps by their level (`depth`: by how
// deep the context is nested; where the heading of sections stands in
// what holds sections, it is one step larger there), paragraphs, lists
// with a bullet or a number before each item, terms with what is said of
// each, text that keeps its lines, quotations, remarks set apart, a table
// with its rows and cells (the rows may stand in elements between: its
// head, set heavy and again where the table goes on, its foot; its
// columns as wide as the document says and their text where it says), a
// picture from the file its attribute names, the title of a figure or a
// table, and in a line bold, italic, underline, strike, low, high, code,
// a link, a break, a footnote -- its number where it stands, what it
// holds at the foot of the page -- and what refers to another element,
// with what that one is called. What is said ABOUT the document is left
// out (a parameter shows it), what is its title page is a page of its
// own. A role told by the value of an attribute is one branch of the
// element's rule, a role in a context a rule for the element there.
//
// THE DOCUMENT AS A WHOLE, where the roles say what its sections are: the
// headings of sections have their numbers (1, 1.1, 1.1.1), a document
// with some of them has its contents before its text -- a line for each,
// with its page --, the title of the document stands at the head of its
// pages, and what holds sections in something that holds such -- a
// chapter of a book -- begins on a page of its own, its title at the head
// of its pages. Each of these is a parameter at the head of the file.
//
// The pages can be edited: every element that takes text makes its own
// paragraph or its own sequence in its own rule and has a place while it
// is empty, every element is processed where it stands, the lines the
// stylesheet writes by itself (the mark of an item that begins with a
// list, a line of the contents, the word over a remark) are made in a
// mode, a text shown again -- in the contents, at the head of a page, by
// what refers to it -- is taken as a string and never processed again,
// and nothing a valid document holds stops the engine. The text is ASCII, and what it takes from the document type --
// names, values -- is written so that it is no markup to the parser that
// reads a stylesheet.
//
// It is the beginning of a stylesheet, to be written on: the rules stand
// by what they are, each a few lines, with the procedures they share
// before them.
//
// `unruled(text, elements)` says the other way round what a stylesheet
// that was kept and written on lacks: the elements a document type
// declares for which it has no rule.
//
// Not here: cells that span; what stands among the rows of a table and is
// no row or column (not shown); a picture whose file is not there
// (nothing is shown); numbers of figures and tables, and lists of them; a
// heading by itself -- one that is not the heading of a section -- in the
// contents; pages that differ left and right; a text shown again with the
// marks it has in the document (it is a string); names of elements
// beyond ASCII (the file is then UTF-8 and the engine must be told so).
import { hints_of } from './hints.mjs';

// ---- how things are written ----

// a string of DSSSL: what would be markup to the parser of the stylesheet,
// and what is beyond ASCII, by its number
const str = text => '"' + [...String(text)].map(c => {
  const n = c.codePointAt(0);
  if (c === '"' || c === '\\') return '\\' + c;
  if (c === '<' || c === '&' || n < 32 || n > 126) return `\\U-${n.toString(16).toUpperCase().padStart(4, '0')};`;
  return c;
}).join('') + '"';
// a list of names, broken into lines
const listed = (names, indent = '  ') => {
  const lines = [];
  let line = indent + "'(";
  for (const name of names) {
    const word = str(name);
    if (line.length + word.length > 76 && line.trim() !== "'(") { lines.push(line.trimEnd()); line = indent + '  '; }
    line += word + ' ';
  }
  lines.push(line.trimEnd() + ')');
  return lines.join('\n');
};
// a line of a comment: no markup in it, ASCII
const plainly = text => String(text).replace(/&/g, 'and').replace(/</g, '(').replace(/[\u2013\u2014]/g, '-').replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"')
  .replace(/[^\x20-\x7E]/g, '?').replace(/\s+/g, ' ').trim();
const indented = (lines, by) => lines.map(line => (line === '' ? '' : ' '.repeat(by) + line));
// the lines of a piece of DSSSL written as one text
const L = text => text.replace(/^\n/, '').replace(/\n\s*$/, '').split('\n');

// The stylesheet of a document type.
//   elements    what it declares (Core `elements_declared`)
//   attributes  { element: its declared attributes (Core `declared_named`) }
//   hints       what it says its elements are for (`read_hints`), or null
//   doctype     the name of the document element of the document at hand
// Answers { text, left, made }: the stylesheet; what nothing was made of,
// a line each with why; and how many elements were set by a role, by what
// they hold ({ roles, text, elements, nothing }).
export function plain_sheet({ elements = [], attributes = {}, hints = null, doctype = '' } = {}) {
  const roles = hints?.roles ?? [];
  const left = [];
  const declared = new Map(elements.map(e => [e.name, e]));
  const names = elements.map(e => e.name);
  const content = name => declared.get(name)?.content ?? 'elements';
  const takes_text = name => ['mixed', 'text', 'any'].includes(content(name));
  const holds = name => (content(name) === 'any' ? names : (declared.get(name)?.holds ?? []).filter(held => declared.has(held)));
  const holders = new Map(names.map(name => [name, []]));
  for (const name of names) for (const held of holds(name)) holders.get(held).push(name);
  const is = (name, ...which) => roles.some(r => r.element === name && which.includes(r.role));
  const of_role = (...which) => [...new Set(roles.filter(r => which.includes(r.role)).map(r => r.element))];
  // the attribute of an element that refers to another, null for none
  const refers = name => (attributes[name] ?? []).find(a => a.refers)?.name ?? null;

  // ---- what is a table ----
  // The rows of a table may stand in elements between (a body, a group of
  // columns): those hold elements alone and are held by a table or by
  // another of them.
  const tables = names.filter(name => roles.some(r => r.element === name && r.role === 'table' && r.attribute === null));
  const rows = names.filter(name => roles.some(r => r.element === name && r.role === 'row' && r.attribute === null) && !tables.includes(name));
  const cells = names.filter(name => roles.some(r => r.element === name && r.role === 'cell' && r.attribute === null) && !tables.includes(name) && !rows.includes(name));
  const parts = new Set();
  {
    // (what holds a row, through elements that hold elements alone ...)
    const reach = new Set();
    for (let more = true; more;) {
      more = false;
      for (const name of names) {
        if (reach.has(name) || content(name) !== 'elements' || tables.includes(name) || rows.includes(name) || cells.includes(name)) continue;
        if (holds(name).some(held => rows.includes(held) || reach.has(held))) { reach.add(name); more = true; }
      }
    }
    // (... and is come to from a table)
    const walk = name => { for (const held of holds(name)) if (reach.has(held) && !parts.has(held)) { parts.add(held); walk(held); } };
    for (const table of tables) walk(table);
  }
  const rowed = name => holds(name).some(held => rows.includes(held) || parts.has(held));
  const real_tables = tables.filter(rowed);
  for (const r of roles) {
    if (['table', 'row', 'cell'].includes(r.role) && r.attribute !== null) left.push(`${r.role}: "${r.element}" told by an attribute -- it is set by what it holds`);
    else if (r.role === 'table' && !real_tables.includes(r.element)) left.push(`table: "${r.element}" holds no row, nor an element that holds one -- it is set by what it holds`);
  }
  const is_table = name => real_tables.includes(name);
  const is_row = name => rows.includes(name) && real_tables.length > 0;
  const is_cell = name => cells.includes(name) && real_tables.length > 0;
  const is_part = name => parts.has(name) && real_tables.length > 0;

  // (what holds the rows that are the head and the foot of a table)
  const by_name = role => names.filter(name => roles.some(r => r.element === name && r.role === role && r.attribute === null));
  const heads = by_name('table-head').filter(name => parts.has(name)), feet = by_name('table-foot').filter(name => parts.has(name) && !heads.includes(name));
  // (what describes a column, and what holds such between a table and them)
  const columns = by_name('column');
  const column_groups = names.filter(name => content(name) === 'elements' && !tables.includes(name) && !parts.has(name) && !rows.includes(name) && !cells.includes(name)
    && holds(name).some(held => columns.includes(held)) && holders.get(name).some(holder => tables.includes(holder) || parts.has(holder)));
  // (the attribute of an element that a role names: the width of a column, where the text of a cell stands)
  const said_by = (which, ...of) => roles.filter(r => of.includes(r.role) && r.attribute === null && r[which]).map(r => [r.element, r[which]])
    .filter(([element], i, all) => all.findIndex(([e]) => e === element) === i);
  const widths = said_by('width', 'column'), aligns = said_by('align', 'column', 'cell');

  // ---- what stands at the foot of a page, and what is said about the document ----
  const footnotes = by_name('footnote');
  // (the footnotes that hold paragraphs: the first of them has the number)
  const holding_notes = footnotes.filter(name => !takes_text(name));
  const metas = names.filter(name => roles.some(r => r.element === name && r.role === 'meta' && r.attribute === null && r.context === null));
  // (what is the title page: anywhere, or in an element)
  const title_roles = roles.filter(r => r.role === 'title-page' && r.attribute === null && !takes_text(r.element));
  const title_pages = [...new Set(title_roles.map(r => r.element))];
  // (in these the heading of what they stand in is looked for too)
  const fronts = names.filter(name => metas.includes(name) || title_pages.includes(name));

  // ---- lists ----
  // (a list may be told by the value of an attribute: asked on the page)
  const list_test = role => {
    const plain = [...new Set(roles.filter(r => r.role === role && r.attribute === null).map(r => r.element))];
    const told = roles.filter(r => r.role === role && r.attribute !== null);
    const tests = [];
    if (plain.length > 0) tests.push(`(member (gi nd) '(${plain.map(str).join(' ')}))`);
    for (const r of told) tests.push(`(and (equal? (gi nd) ${str(r.element)}) (member (attribute-string ${str(r.attribute)} nd) '(${r.values.map(str).join(' ')})))`);
    return tests.length === 0 ? '#f' : tests.length === 1 ? `(if ${tests[0]} #t #f)` : `(if (or ${tests.join('\n          ')}) #t #f)`;
  };
  const items = of_role('list-item');
  const lists = of_role('list-ordered', 'list-unordered');
  const with_lists = items.length > 0 && lists.length > 0;
  // (the items that hold paragraphs: the first of them has the mark)
  const holding_items = with_lists ? items.filter(name => !takes_text(name)) : [];
  // (what has a mark hanging before the first line of its first paragraph)
  const hanging = [...holding_items, ...holding_notes.filter(name => !holding_items.includes(name))];
  const with_marks = with_lists || footnotes.length > 0;

  // ---- where an element can stand ----
  // An element that holds elements alone and begins a block of its own:
  // what is in it is not in the line of what it is in.
  const block_roles = ['list-ordered', 'list-unordered', 'list-item', 'list-terms', 'definition', 'quote', 'note', 'figure', 'footnote', 'title-page'];
  const begins_block = name => !takes_text(name) && (is(name, ...block_roles) || is_table(name) || is_part(name) || is_row(name) || is_cell(name));
  const in_line = new Set(), among = new Set();
  for (const name of names) if (holders.get(name).length === 0 || name === doctype) among.add(name);
  for (let more = true; more;) {
    more = false;
    for (const name of names) {
      for (const holder of holders.get(name)) {
        if (!in_line.has(name) && (takes_text(holder) || (!begins_block(holder) && in_line.has(holder)))) { in_line.add(name); more = true; }
        if (!among.has(name) && !takes_text(holder) && (begins_block(holder) || among.has(holder))) { among.add(name); more = true; }
      }
    }
  }
  // 'line': in a line alone; 'block': among paragraphs alone; 'both'
  const stands = name => (in_line.has(name) ? (among.has(name) ? 'both' : 'line') : 'block');
  // (what is the first thing in an item that holds paragraphs)
  const in_item = name => holders.get(name).some(holder => hanging.includes(holder));

  // ---- headings ----
  // A heading in a context it is not said for: where that context holds
  // what has a heading that is said -- a chapter that holds sections --,
  // it is one step larger than the largest of those (level 0); anywhere
  // else it is the title of what it is in.
  const headings = roles.filter(r => r.role === 'heading' && r.attribute === null);
  // (the level a heading by how deep its context is nested begins at: one
  // below the heading of what holds that context, where one is said --
  // the sections of a memo begin below its subject; not below a heading
  // that may stand in such a section itself and begins none)
  const base_of = context => 1 + Math.max(0, ...headings.filter(r => r.level !== 'depth'
    && (r.context !== null ? holds(r.context) : holds(context).includes(r.element) ? [] : holders.get(r.element).flatMap(holds)).includes(context)).map(r => r.level ?? 1));
  const sectioned = new Set(headings.filter(r => r.context !== null).map(r => r.context));
  const above = new Set();
  for (let more = true; more;) {
    more = false;
    for (const name of names) {
      if (above.has(name) || sectioned.has(name) || takes_text(name)) continue;
      if (holds(name).some(held => sectioned.has(held) || above.has(held))) { above.add(name); more = true; }
    }
  }
  // (what has a number and a line in the contents: a section, and what holds sections)
  const numbered = names.filter(name => sectioned.has(name) || above.has(name));
  // The elements that make the pages where they are the document or a
  // chapter of it: those among them that hold elements alone, stand among
  // paragraphs and are nothing by a role.
  const divisions = numbered.filter(name => content(name) === 'elements' && stands(name) === 'block' && !roles.some(r => r.element === name));
  // (what begins on a page of its own: what holds sections, in something that holds such)
  const chapters = divisions.filter(name => above.has(name) && holders.get(name).some(holder => above.has(holder) && holder !== name));
  // (the titles: headings, and the titles of what is no section)
  const titles = [...new Set([...headings.map(r => r.element), ...by_name('caption')])].filter(takes_text);

  // ---- the rules ----
  // (the parts of the stylesheet a rule goes into, in their order)
  const SECTIONS = ['headings', 'paragraphs', 'lists', 'terms', 'tables', 'listings', 'around', 'notes', 'pictures', 'marks', 'about', 'text', 'elements', 'nothing'];
  const rules = Object.fromEntries(SECTIONS.map(s => [s, []]));
  const made = { roles: 0, text: 0, elements: 0, nothing: 0 };
  // (the two lines of a paragraph that may begin an item)
  const mark_lines = name => (in_item(name) ? ['first-line-start-indent: (mark-hang)', '(mark-here)'] : []);
  const paragraph = (name, characteristics, inner = ['(process-children)']) => ['(make paragraph', ...indented([...characteristics, ...mark_lines(name), ...inner], 2).slice(0, -1), indented(inner, 2).at(-1) + ')'];
  const make = (what, characteristics, inner = ['(process-children)']) => [`(make ${what}`, ...indented([...characteristics, ...inner], 2).slice(0, -1), indented(inner, 2).at(-1) + ')'];
  // a piece of a line: as it is where the element stands in lines alone
  const piece = (name, lines) => {
    const to = refers(name);
    if (to !== null) lines = [`(linked ${str(to)}`, ...indented(lines, 2).slice(0, -1), indented(lines, 2).at(-1) + ')'];
    if (stands(name) === 'line') return lines;
    return ['(piece-or-paragraph', ...indented(lines, 2).slice(0, -1), indented(lines, 2).at(-1) + ')'];
  };
  const INLINE = {
    bold: ["font-weight: 'bold"], italic: ["font-posture: 'italic"],
    sub: ['font-size: (* 0.7 (inherited-font-size))', 'position-point-shift: (* -0.25 (inherited-font-size))'],
    sup: ['font-size: (* 0.7 (inherited-font-size))', 'position-point-shift: (* 0.4 (inherited-font-size))'],
    code: ['font-family-name: %code-font%', 'font-size: (* 0.9 (inherited-font-size))'],
    link: ['color: %link-color%'],
  };
  // What an element is by a role (null: by what it holds), in a context:
  // { section, lines, word } -- the part its rule goes into, the rule's
  // body, and what a comment calls it.
  const form = (name, role, context, said = null) => {
    const kind = content(name);
    switch (role) {
      case 'bold': case 'italic': case 'sub': case 'sup': case 'code': case 'link':
        return { section: 'marks', lines: piece(name, make('sequence', INLINE[role])), word: { sub: 'low', sup: 'high', link: 'a link' }[role] ?? role };
      case 'underline': case 'strike':
        return { section: 'marks', lines: piece(name, make('score', [`type: '${role === 'underline' ? 'after' : 'through'}`])), word: role === 'underline' ? 'underlined' : 'struck through' };
      case 'break':
        return { section: 'marks', lines: stands(name) === 'line' ? ['(make paragraph-break)'] : ['(if (in-line?) (make paragraph-break) (empty-sosofo))'], word: 'a break in a paragraph' };
      case 'paragraph':
        return { section: 'paragraphs', lines: paragraph(name, ['space-after: %paragraph-space%']), word: 'a paragraph' };
      case 'heading': {
        const base = said?.level === 'depth' ? base_of(context) : 1;
        const level = said?.level === 'depth' ? (base === 1 ? `(nested ${str(context)})` : `(+ ${base - 1} (nested ${str(context)}))`) : String(said?.level ?? 1);
        // (the heading of a section has the section's number before it)
        const of_section = context !== null && said?.context === context;
        return on_title_page(context, { section: 'headings', lines: [`(${of_section ? 'section-heading' : 'heading'} ${level})`], word: `a heading${said?.level === 'depth' ? ', by how deep it is nested' : ''}` });
      }
      case 'caption':
        if (!takes_text(name)) break;
        return on_title_page(context, { section: 'headings', lines: ['(caption)'], word: 'the title of what it is in' });
      case 'list-terms':
        if (takes_text(name)) break;
        return { section: 'terms', lines: make('display-group', ['space-before: %paragraph-space%', 'space-after: %paragraph-space%']), word: 'terms, each with what is said of it' };
      case 'term':
        if (!takes_text(name)) break;
        return { section: 'terms', lines: ['(term)'], word: 'a term' };
      case 'definition':
        return { section: 'terms', lines: [takes_text(name) ? '(text-definition)' : '(definition)'], word: takes_text(name) ? 'what is said of a term: text' : 'what is said of a term: paragraphs' };
      case 'note':
        if (takes_text(name) && stands(name) === 'line') break;
        return { section: 'around', lines: [takes_text(name) ? '(text-note)' : '(note)'], word: 'a remark set apart' };
      case 'footnote':
        return { section: 'notes', lines: piece(name, [takes_text(name) ? '(text-footnote)' : '(footnote)']), word: takes_text(name) ? 'a footnote: text' : 'a footnote: paragraphs' };
      case 'reference': {
        const to = refers(name);
        if (to === null || kind !== 'empty') break;
        return { section: 'marks', lines: [`(reference ${str(to)})`], word: 'refers to another element: what that one is called' };
      }
      case 'meta': {
        const shown = form(name, null, context);
        return { section: 'about', lines: ['(if %show-meta%', ...indented(shown.lines, 4), '    (empty-sosofo))'], word: 'said about the document' };
      }
      case 'title-page':
        if (takes_text(name)) break;
        return { section: 'about', lines: ['(title-page)'], word: 'the title page' };
      case 'table-head': case 'table-foot':
        if (!(role === 'table-head' ? heads : feet).includes(name) || real_tables.length === 0) break;
        return { section: 'tables', lines: [`(${role === 'table-head' ? 'head' : 'foot'}-rows)`], word: role === 'table-head' ? 'the head of a table' : 'the foot of a table' };
      case 'column':
        return { section: 'tables', lines: ['(empty-sosofo)'], word: 'describes a column of a table' };
      case 'list-ordered': case 'list-unordered':
        if (!with_lists) break;
        return { section: 'lists', lines: make('display-group', ['space-before: %paragraph-space%', 'space-after: %paragraph-space%']), word: role === 'list-ordered' ? 'a list, its items counted' : 'a list' };
      case 'list-item':
        if (!with_lists) break;
        return { section: 'lists', lines: [takes_text(name) ? '(text-item)' : '(item)'], word: takes_text(name) ? 'an item: text' : 'an item: paragraphs' };
      case 'quote':
        if (takes_text(name) && stands(name) === 'line')
          return { section: 'around', lines: make('sequence', [], ['(literal "\\U-201C;")', '(process-children)', '(literal "\\U-201D;")']), word: 'words of another, in a line' };
        return {
          section: 'around', word: 'words of another, set apart',
          lines: takes_text(name)
            ? paragraph(name, ['start-indent: (+ (inherited-start-indent) %quote-indent%)', 'end-indent: (+ (inherited-end-indent) %quote-indent%)', 'space-before: %paragraph-space%', 'space-after: %paragraph-space%'])
            : make('display-group', ['start-indent: (+ (inherited-start-indent) %quote-indent%)', 'end-indent: (+ (inherited-end-indent) %quote-indent%)', 'space-before: %paragraph-space%', 'space-after: %paragraph-space%']),
        };
      case 'codeblock':
        return {
          section: 'listings', word: 'text that keeps its lines',
          lines: paragraph(name, ['font-family-name: %code-font%', 'font-size: (* 0.9 %text-size%)', 'line-spacing: (* 0.9 %text-size% %line-spacing%)',
            "lines: 'asis", "input-whitespace-treatment: 'preserve", 'space-before: %paragraph-space%', 'space-after: %paragraph-space%']),
        };
      case 'table':
        if (!is_table(name)) break;
        return { section: 'tables', lines: ['(the-table)'], word: 'a table' };
      case 'row':
        if (!is_row(name)) break;
        return { section: 'tables', lines: ['(the-row)'], word: 'a row of a table' };
      case 'cell':
        if (!is_cell(name)) break;
        return { section: 'tables', lines: [takes_text(name) ? '(the-text-cell)' : '(the-cell)'], word: takes_text(name) ? 'a cell: text' : 'a cell: paragraphs' };
      case 'image':
        if (!said?.src) { left.push(`image: "${name}" -- no attribute is said to name its file (src=); it is set by what it holds`); break; }
        return { section: 'pictures', lines: kind === 'empty' ? [`(picture ${str(said.src)})`] : ['(sosofo-append', `  (picture ${str(said.src)})`, '  (process-children))'], word: 'a picture' };
      case 'figure':
        if (takes_text(name)) break;
        return { section: 'around', lines: make('display-group', ['space-before: (* 2 %paragraph-space%)', 'space-after: (* 2 %paragraph-space%)']), word: 'a figure' };
      default:
    }
    // ---- by what it holds ----
    if (is_part(name)) return { section: 'tables', lines: ['(the-rows)'], word: 'holds rows of a table', counted: 'elements' };
    // (an element that is a heading elsewhere is a title here)
    if (headings.some(r => r.element === name) && takes_text(name)) {
      return on_title_page(context, context !== null && above.has(context) ? { section: 'headings', lines: ['(section-heading 0)'], word: 'the heading of what holds sections', counted: 'text' }
        : { section: 'headings', lines: ['(caption)'], word: 'the title of what it is in', counted: 'text' });
    }
    const to = refers(name);
    if (kind === 'empty') {
      if (to !== null) return { section: 'nothing', lines: [`(reference ${str(to)})`], word: '', counted: 'nothing' };
      return { section: 'nothing', lines: ['(name-shown)'], word: '', counted: 'nothing' };
    }
    if (takes_text(name)) {
      const link = to !== null ? ' ' + str(to) : '';
      return { section: 'text', lines: [stands(name) === 'line' ? `(text-piece${link})` : stands(name) === 'block' ? '(text-paragraph)' : `(text-here${link})`], word: '', counted: 'text', stands: stands(name) };
    }
    // (what holds sections makes the pages where it is the document, or a chapter)
    if (divisions.includes(name)) return { section: 'elements', word: '', counted: 'elements', stands: 'division', lines: ['(division)'] };
    return {
      section: 'elements', word: '', counted: 'elements', stands: stands(name),
      lines: [stands(name) === 'line' ? '(make sequence (spaced-children))' : stands(name) === 'block' ? '(process-children)' : '(if (in-line?) (make sequence (spaced-children)) (process-children))'],
    };
  };
  // A title in what is the title page: the title of the document, large.
  // Where that element is the title page in one element alone, the page
  // asks.
  function on_title_page(context, otherwise) {
    if (context === null || !title_pages.includes(context)) return otherwise;
    if (title_roles.some(r => r.element === context && r.context === null)) return { ...otherwise, section: 'about', lines: ['(page-title)'], word: 'the title of the document, on its title page' };
    return { ...otherwise, section: 'about', word: `on the title page the title of the document; else ${otherwise.word}`,
      lines: ['(if (title-page? (parent (current-node)))', '    (page-title)', ...indented(otherwise.lines, 4).slice(0, -1), indented(otherwise.lines, 4).at(-1) + ')'] };
  }
  // The rule of an element in a context (null: anywhere): the roles told
  // by a value of an attribute are its branches, and what it is without
  // one of them the last.
  const rule = (name, context) => {
    const mine = roles.filter(r => r.element === name && (r.context === context || r.context === null));
    const told = mine.filter(r => r.attribute !== null).sort((a, b) => (b.context === null ? 0 : 1) - (a.context === null ? 0 : 1));
    const plain = mine.find(r => r.attribute === null && r.context === context && context !== null) ?? mine.find(r => r.attribute === null && r.context === null) ?? null;
    const last = form(name, plain?.role ?? null, context, plain);
    const pattern = context === null ? name : `(${context} ${name})`;
    const tip = plainly((context !== null ? hints?.elements[name]?.tips[context] : null) ?? hints?.elements[name]?.tip ?? '');
    const comment = (word, tip_too = true) => (word || (tip && tip_too) ? `;; ${[word, tip_too ? tip : ''].filter(t => t).join(' -- ')}`.slice(0, 118) : null);
    if (told.length === 0) {
      if (context === null) made[last.counted ?? 'roles']++;
      const one = last.lines.length === 1 && `(element ${pattern} ${last.lines[0]})`.length <= 100;
      const text = [...(last.word ? [comment(last.word)] : []), ...(one ? [`(element ${pattern} ${last.lines[0]})`] : [`(element ${pattern}`, ...indented(last.lines, 2).slice(0, -1), indented(last.lines, 2).at(-1) + ')'])];
      rules[last.section].push({ name, lines: text, needs: last.lines, stands: last.stands ?? null, spaced: !!last.word || !one });
      return;
    }
    if (context === null) made.roles++;
    const branches = told.map(r => ({ test: `(member (attribute-string ${str(r.attribute)}) '(${r.values.map(str).join(' ')}))`, is: form(name, r.role, context, r), how: `${r.attribute}="${r.values.join('", "')}"` }));
    const text = [comment(branches.map(b => `${b.how}: ${b.is.word || 'by what it holds'}`).concat(`else: ${last.word || 'by what it holds'}`).join('; '), false), `(element ${pattern}`];
    branches.forEach((b, i) => {
      text.push(`  ${i === 0 ? '(cond ' : '      '}(${b.test}`);
      text.push(...indented(b.is.lines, 9).slice(0, -1), indented(b.is.lines, 9).at(-1) + ')');
    });
    text.push('        (else', ...indented(last.lines, 9).slice(0, -1), indented(last.lines, 9).at(-1) + ')))');
    rules[branches[0].is.section].push({ name, lines: text, needs: [...branches.flatMap(b => b.is.lines), ...last.lines], stands: null, spaced: true });
  };
  for (const name of names) {
    // (where its roles name a context, and where a heading stands in what holds its sections)
    const contexts = new Set(roles.filter(r => r.element === name && r.context !== null).map(r => r.context));
    if (headings.some(r => r.element === name) && !headings.some(r => r.element === name && r.context === null))
      for (const holder of holders.get(name)) if (above.has(holder)) contexts.add(holder);
    // (... and where a title stands on the title page)
    if (titles.includes(name)) for (const holder of holders.get(name)) if (title_pages.includes(holder)) contexts.add(holder);
    for (const context of names) if (contexts.has(context)) rule(name, context);
    rule(name, null);
  }

  // ---- the text ----
  // What the rules are written with is said in pieces, each with the
  // names it defines; a piece no rule and no other piece needs is left
  // out -- a stylesheet without a list has nothing about lists.
  const body = [];
  const head = (title, ...said) => body.push({ head: ['', `;; ${'-'.repeat(Math.max(4, 70 - title.length))} ${title}`, ...said.map(line => (line === '' ? ';;' : `;; ${line}`))] });
  const define = (defines, ...lines) => body.push({ defines, lines: ['', ...lines] });
  // (... right under the piece before it)
  const define_under = (defines, ...lines) => body.push({ defines, lines });
  const put = section => body.push({ rules: rules[section] });
  // (the rules of one part that stand in one way, together)
  const put_by = (section, groups) => { for (const [way, said] of groups) body.push({ rules: rules[section].filter(r => r.stands === way), said }); };
  const marked = with_marks ? ['    first-line-start-indent: (mark-hang)', '    (mark-here)'] : [];
  const text_names = names.filter(takes_text);
  const type = doctype || names[0] || 'document';
  const names_of = list => `'(${list.map(str).join(' ')})`;
  // (a list of names with its name: on one line where that is short)
  const def_list = (name, list) => (`(define ${name} ${names_of(list)})`.length <= 100 ? `(define ${name} ${names_of(list)})` : `(define ${name}\n${listed(list)})`);
  const unsaid = names.filter(name => footnotes.includes(name) || metas.includes(name));

  head('the page');
  body.push({ lines: ['', '(define %page-width% 210mm)', '(define %page-height% 297mm)', '(define %margin-left% 25mm)', '(define %margin-right% 25mm)', '(define %margin-top% 25mm)', '(define %margin-bottom% 25mm)', '',
    '(define %text-size% 10.5pt)', ';; (the height of a line, in sizes of its text)', '(define %line-spacing% 1.3)', ';; (what paragraphs are apart)', '(define %paragraph-space% 6pt)', '',
    '(define %text-font% "Times New Roman")'] });
  define_under(['%heading-font%'], '(define %heading-font% "Helvetica")');
  define_under(['%code-font%'], '(define %code-font% "Courier New")');
  define(['%heading-numbers%'], ...L(`
;; The headings of sections have their numbers before them: 1, 1.1, 1.1.1
;; (#f: none).
(define %heading-numbers% #t)`));
  define(['%contents-depth%', '%contents-from%', '%contents-title%'], ...L(`
;; The contents stand before the text: a line for each section down to this
;; depth (0: no contents), in a document that has at least so many of them,
;; under this word.
(define %contents-depth% 2)
(define %contents-from% 3)
(define %contents-title% "Contents")`));
  define(['%chapters%'], ...L(`
;; What begins on a page of its own, with its heading at the head of its
;; pages: these elements, where they stand in the document itself or in
;; another of them. (Of those whose rule is (division).)
${def_list('%chapters%', chapters)}`));
  define(['%show-meta%'], ...L(`
;; What is said about the document and is no part of its text is left out
;; (#t: it is shown where it stands).
(define %show-meta% #f)`));
  define(['rgb'], '(define (rgb r g b)', '  (color (color-space "ISO/IEC 10179:1996//Color-Space Family::Device RGB") r g b))');
  define_under(['%link-color%'], '(define %link-color% (rgb 0 0.25 0.55))');
  define_under(['%name-color%'], '(define %name-color% (rgb 0.45 0.45 0.45))');

  head('the pages', ...(divisions.length > 0
    ? ['The document makes its pages itself where it is an element that holds', 'sections (division, below); any other is set on one sequence of pages.']
    : ['One sequence of pages for the whole document.']));
  body.push({ lines: ['', ...(divisions.length > 0 ? L(`
(root
  (let ((doc (node-property 'document-element (current-node))))
    (if (member (gi doc) %divisions%)
        (process-node-list doc)
        (pages doc (process-node-list doc)))))`) : L(`
(root
  (let ((doc (node-property 'document-element (current-node))))
    (pages doc (process-node-list doc))))`))] });
  define(['if-first-page'], '(define if-first-page', '  (external-procedure "UNREGISTERED::James Clark//Procedure::if-first-page"))');
  define(['pages'], ...L(`
;; A sequence of pages for an element and what is set of it: the number of
;; the page at the foot${titles.length > 0 ? `, and at the head -- but on the first of them -- the
;; title of the document${divisions.length > 0 ? ' and, for a part of it, the heading of that' : ''}` : ''}.
(define (pages nd content)
  (make simple-page-sequence
    page-width: %page-width%
    page-height: %page-height%
    left-margin: %margin-left%
    right-margin: %margin-right%
    top-margin: %margin-top%
    bottom-margin: %margin-bottom%
    header-margin: (/ %margin-top% 2)
    footer-margin: (/ %margin-bottom% 2)
    font-family-name: %text-font%
    font-size: %text-size%
    line-spacing: (* %text-size% %line-spacing%)
    input-whitespace-treatment: 'collapse${titles.length > 0 ? `
    left-header: (if-first-page
                   (empty-sosofo)
                   (running-head (heading-text (document-of nd))))` : ''}${titles.length > 0 && divisions.length > 0 ? `
    right-header: (if-first-page
                    (empty-sosofo)
                    (running-head (if (document? nd) "" (numbered-title nd))))` : ''}
    center-footer: (make sequence
                     font-size: (* 0.85 %text-size%)
                     (page-number-sosofo))
    content
    (pages-end)))`));
  define(['running-head'], ...L(`
(define (running-head text)
  (make sequence
    font-size: (* 0.85 %text-size%)
    font-posture: 'italic
    (literal text)))`));
  body.push({ lines: ['', ...L(`
;; What the pages end with: a paragraph of no height that holds a rule of
;; no size in its line. It leaves no ink, and it must stay: the engine
;; tells whoever edits where an element without content stands when the
;; next thing is put on the page -- without this an empty paragraph at
;; the end of a document has no place, and an empty document no page.
(define (pages-end)
  (make paragraph
    font-size: 0pt line-spacing: 0pt min-leading: 0pt
    space-before: 0pt space-after: 0pt keep-with-previous?: #t
    (make rule orientation: 'escapement length: 0pt line-thickness: 0pt)))`)] });

  head('where an element stands',
    'An element that holds text is a paragraph where it stands among',
    'paragraphs and a piece of the line where it stands in one. Where the',
    'document type leaves no choice the rules below say which; where it',
    'leaves one, they ask.');
  define(['%text-elements%'], ';; The elements the document type lets hold text.', '(define %text-elements%', listed(text_names) + ')');
  define(['%block-elements%'], ';; The elements that hold elements alone and begin a block of their own:', ';; what is in them is not in the line of what they are in.', '(define %block-elements%', listed(names.filter(begins_block)) + ')');
  define(['in-line?'], ...L(`
;; Does this element stand in a line of text -- in an element that holds
;; text, or in one that holds elements and stands in a line itself?
(define (in-line? #!optional (nd (current-node)))
  (let ((up (parent nd)))
    (cond ((or (node-list-empty? up) (not (gi up))) #f)
          ((member (gi up) %text-elements%) #t)
          ((member (gi up) %block-elements%) #f)
          (else (in-line? up)))))`));
  define(['first-element'], ...L(`
;; The first element in a node; an empty list where it holds none.
(define (first-element nd)
  (let loop ((nl (children nd)))
    (cond ((node-list-empty? nl) (empty-node-list))
          ((gi (node-list-first nl)) (node-list-first nl))
          (else (loop (node-list-rest nl))))))`));
  define(['piece-or-paragraph'], ';; What is a piece of a line, where its element stands among paragraphs: a', ';; paragraph of its own.',
    '(define (piece-or-paragraph content)', '  (if (in-line?)', '      content', '      (make paragraph', '        space-after: %paragraph-space%',
    ...indented(marked, 4), '        content)))');
  define(['target-of'], ';; The element an ID names; an empty list for no ID and for one nothing has', ';; (between two steps of an editor a reference may name nothing).',
    '(define (target-of id)', '  (if (and id (> (string-length id) 0))', '      (element-with-id id)', '      (empty-node-list)))');
  define(['linked'], ';; What an element sets, as a link to the element its attribute names.',
    '(define (linked attribute content)', '  (let ((to (target-of (attribute-string attribute))))', '    (if (node-list-empty? to)', '        content', '        (make link destination: (node-list-address to) content))))');
  define(['spaced-children'], ';; What an element in a line holds, one beside the other with a space', ';; between: the document has none between two elements where no text may', ';; stand.',
    '(define (spaced-children)', '  (let loop ((nl (children (current-node))) (first? #t))', '    (cond ((node-list-empty? nl) (empty-sosofo))', '          ((not (gi (node-list-first nl))) (loop (node-list-rest nl) first?))',
    '          (else (sosofo-append', '                  (if first? (empty-sosofo) (literal " "))', '                  (process-node-list (node-list-first nl))', '                  (loop (node-list-rest nl) #f))))))');

  head('titles as text',
    'Where a heading is shown again -- at the head of a page, in the',
    'contents, by what refers to its section -- it is taken as a string:',
    'nothing of the document is processed a second time.');
  define(['%headings%'], ';; The elements that are headings, or the titles of what is no section.', ...def_list('%headings%', titles).split('\n'));
  define(['%fronts%'], ';; (in these the heading of what they stand in is looked for too)', ...def_list('%fronts%', fronts).split('\n'));
  if (unsaid.length > 0) {
    define(['text-of', '%unsaid%'], ...L(`
;; The text of an element, without what is no part of it: a footnote that
;; is called in it, what is said about the document.
${def_list('%unsaid%', unsaid)}
(define (text-of nd)
  (let loop ((nl (children nd)) (out ""))
    (cond ((node-list-empty? nl) out)
          ((not (gi (node-list-first nl)))
           (loop (node-list-rest nl) (string-append out (data (node-list-first nl)))))
          ((member (gi (node-list-first nl)) %unsaid%) (loop (node-list-rest nl) out))
          (else (loop (node-list-rest nl)
                      (string-append out (text-of (node-list-first nl))))))))`));
  } else define(['text-of'], '(define (text-of nd) (data nd))');
  define(['heading-text'], ...L(`
;; The heading of an element, "" where it has none.
(define (heading-text nd)
  (let loop ((nl (children nd)))
    (cond ((node-list-empty? nl) "")
          ((member (gi (node-list-first nl)) %headings%) (text-of (node-list-first nl)))${fronts.length > 0 ? `
          ((and (member (gi (node-list-first nl)) %fronts%)
                (not (equal? (heading-text (node-list-first nl)) "")))
           (heading-text (node-list-first nl)))` : ''}
          (else (loop (node-list-rest nl))))))`));
  define(['document?', 'document-of'], ...L(`
;; Is this element the document itself? The document an element is in.
(define (document? nd)
  (let ((up (parent nd)))
    (or (node-list-empty? up) (not (gi up)))))
(define (document-of nd)
  (if (document? nd) nd (document-of (parent nd))))`));
  define(['%numbered%', 'numbered?', 'section-number'], ...L(`
;; The elements that have a number: sections, and what holds sections.
${def_list('%numbered%', numbered)}
(define (numbered? nd)
  (if (member (gi nd) %numbered%) #t #f))
;; The number of a section: which one it is among those of its name in what
;; holds it, behind the number of that -- 2.1.3. The document has none.
(define (section-number nd)
  (let loop ((nd nd) (out ""))
    (if (or (document? nd) (not (numbered? nd)))
        out
        (loop (parent nd)
              (string-append (number->string (child-number nd))
                             (if (equal? out "") "" ".")
                             out)))))`));
  define(['numbered-title'], ...L(`
;; The heading of a section with its number, as a string.
(define (numbered-title nd)
  (let ((n (if %heading-numbers% (section-number nd) "")))
    (string-append n (if (equal? n "") "" " ") (heading-text nd))))`));
  define(['called'], ...L(`
;; What an element is called: its heading, with its number where it has
;; one; the text of the element itself where it holds text; else its ID.
(define (called nd)
  (cond ((not (equal? (heading-text nd) ""))${numbered.length > 0 ? `
         (if (numbered? nd) (numbered-title nd) (heading-text nd)))` : ' (heading-text nd))'}
        ((member (gi nd) %text-elements%) (text-of nd))
        ((id nd) (id nd))
        (else (gi nd))))`));

  if (divisions.length > 0) {
    head('the document and its parts',
      'An element that holds sections is set by (division). Where it is the',
      'document, it makes the pages: what stands before its first section,',
      'the contents, and the sections. Where it holds chapters (%chapters%),',
      'each of them is a sequence of pages of its own, and so is what stands',
      'before the first. Anywhere else it is what it holds.');
    define(['%divisions%'], ';; The elements whose rule is (division).', '(define %divisions%', listed(divisions) + ')');
    define(['chapter?', 'holds-chapters?', 'unpaged?'], ...L(`
(define (chapter? nd)
  (if (member (gi nd) %chapters%) #t #f))
(define (holds-chapters? nd)
  (let loop ((nl (children nd)))
    (cond ((node-list-empty? nl) #f)
          ((chapter? (node-list-first nl)) #t)
          (else (loop (node-list-rest nl))))))
;; Is this element on no page yet: the document, or a chapter in what is
;; on none itself?
(define (unpaged? nd)
  (or (document? nd)
      (and (chapter? nd)
           (member (gi (parent nd)) %divisions%)
           (unpaged? (parent nd)))))`));
    define(['before-first', 'from-first'], ...L(`
;; The children of a node before the first that is such a one, and from it.
(define (before-first nd such?)
  (let loop ((nl (children nd)) (out (empty-node-list)))
    (cond ((node-list-empty? nl) out)
          ((such? (node-list-first nl)) out)
          (else (loop (node-list-rest nl) (node-list out (node-list-first nl)))))))
(define (from-first nd such?)
  (let loop ((nl (children nd)))
    (cond ((node-list-empty? nl) nl)
          ((such? (node-list-first nl)) nl)
          (else (loop (node-list-rest nl))))))`));
    define(['with-contents'], ...L(title_pages.length > 0 ? `
;; These nodes of an element, one after the other; in the document, with
;; the contents before the first of them that is a section. What follows
;; the title page begins on a new page (turn?: the next thing that is set
;; does) -- the title page does not end its page itself: where nothing
;; follows it on its pages, none must be begun.
(define (with-contents nd nl)
  (if (document? nd)
      (let loop ((nl nl) (out (empty-sosofo)) (done? #f) (turn? #f))
        (cond ((node-list-empty? nl)
               (if done? out (sosofo-append out (contents-here nd turn?))))
              ((and (not done?) (numbered? (node-list-first nl)))
               (loop nl
                     (sosofo-append out (contents-here nd turn?))
                     #t
                     (and turn? (not (contents? nd)))))
              ((not-set? (node-list-first nl))
               (loop (node-list-rest nl)
                     (sosofo-append out (process-node-list (node-list-first nl)))
                     done?
                     turn?))
              (else
               (loop (node-list-rest nl)
                     (sosofo-append out
                       (on-new-page turn? (process-node-list (node-list-first nl))))
                     done?
                     (title-page? (node-list-first nl))))))
      (process-node-list nl)))
;; (a group that begins a page begins one though nothing is in it: what is
;; not set is not laid into one, nor the contents of a document without)
(define (on-new-page turn? content)
  (if turn?
      (make display-group break-before: 'page content)
      content))
(define (contents-here nd turn?)
  (if (contents? nd)
      (on-new-page turn? (contents nd))
      (empty-sosofo)))
;; (no element, or one that is left out: nothing of it is on a page)
(define (not-set? nd)
  (or (not (gi nd))
      (and (not %show-meta%) (member (gi nd) %fronts%) (not (title-page? nd)))))` : `
;; These nodes of an element, one after the other; in the document, with
;; the contents before the first of them that is a section.
(define (with-contents nd nl)
  (if (document? nd)
      (let loop ((nl nl) (out (empty-sosofo)) (done? #f))
        (cond ((node-list-empty? nl)
               (if done? out (sosofo-append out (contents nd))))
              ((and (not done?) (numbered? (node-list-first nl)))
               (loop nl (sosofo-append out (contents nd)) #t))
              (else
               (loop (node-list-rest nl)
                     (sosofo-append out (process-node-list (node-list-first nl)))
                     done?))))
      (process-node-list nl)))`));
    define(['chapters-on-pages'], ...L(`
;; These nodes, each on pages of its own: a chapter that is a division makes
;; them itself.
(define (chapters-on-pages nl)
  (let loop ((nl nl) (out (empty-sosofo)))
    (cond ((node-list-empty? nl) out)
          ((not (gi (node-list-first nl))) (loop (node-list-rest nl) out))
          ((and (chapter? (node-list-first nl))
                (member (gi (node-list-first nl)) %divisions%))
           (loop (node-list-rest nl)
                 (sosofo-append out (process-node-list (node-list-first nl)))))
          (else
           (loop (node-list-rest nl)
                 (sosofo-append out
                   (pages (node-list-first nl)
                          (process-node-list (node-list-first nl)))))))))`));
    define(['division'], ...L(`
(define (division)
  (let ((nd (current-node)))
    (cond ((not (unpaged? nd)) (process-children))
          ((holds-chapters? nd)
           (let ((front (before-first nd chapter?)))
             (sosofo-append
               (if (and (node-list-empty? front)
                        (not (and (document? nd) (contents? nd))))
                   (empty-sosofo)
                   (pages nd (with-contents nd front)))
               (chapters-on-pages (from-first nd chapter?)))))
          (else (pages nd (with-contents nd (children nd)))))))`));
    define(['%contents-indent%'], '(define %contents-indent% 6mm)');
    define(['contents', 'contents?', 'sections-in', 'depth-of'], ...L(`
;; THE CONTENTS: a line for each section of the document down to
;; %contents-depth% -- its number, its heading, the page it begins on --,
;; each a link to its section. The lines are the stylesheet's, and so each
;; is made in a mode with the section it names: no paragraph of the
;; contents is a paragraph of the document.
(define (depth-of nd)
  (let loop ((nd nd) (n 0))
    (if (or (document? nd) (not (numbered? nd)))
        n
        (loop (parent nd) (+ n 1)))))
;; (the sections in a node that have a line, in the order of the document)
(define (sections-in nd)
  (let loop ((nl (children nd)) (out (empty-node-list)))
    (cond ((node-list-empty? nl) out)
          ((and (numbered? (node-list-first nl))
                (<= (depth-of (node-list-first nl)) %contents-depth%))
           (loop (node-list-rest nl)
                 (node-list out
                            (node-list-first nl)
                            (sections-in (node-list-first nl)))))
          (else (loop (node-list-rest nl) out)))))
(define (contents? nd)
  (and (> %contents-depth% 0)
       (>= (node-list-length (sections-in nd)) (max 1 %contents-from%))))
(define (contents nd)
  (if (contents? nd)
      (make display-group
        space-after: (* 2 %text-size% %line-spacing%)
        (with-mode contents-title (process-node-list nd))
        (with-mode contents-line (process-node-list (sections-in nd))))
      (empty-sosofo)))`));
    define(['contents-title', 'contents-line', 'page-of'], ...L(`
(mode contents-title
  (default
    (make paragraph
      font-family-name: %heading-font%
      font-weight: 'bold
      font-size: (heading-size 1)
      line-spacing: (* (heading-size 1) 1.2)
      space-before: (heading-size 1)
      space-after: (* 0.6 (heading-size 1))
      keep-with-next?: #t
      (literal %contents-title%))))
(mode contents-line
  (default
    (let ((nd (current-node)))
      (make paragraph
        quadding: 'start
        start-indent: (+ (inherited-start-indent)
                         (* (- (depth-of nd) 1) %contents-indent%))
        font-weight: (if (= (depth-of nd) 1) 'bold 'medium)
        space-before: (if (= (depth-of nd) 1) (/ %paragraph-space% 2) 0pt)
        (make link
          destination: (node-list-address nd)
          (literal (numbered-title nd))
          (make leader font-weight: 'medium (literal " ."))
          (literal " ")
          (with-mode page-of (process-node-list nd)))))))
;; (the number of the page a node begins on)
(mode page-of
  (default (current-node-page-number-sosofo)))`));
  }

  if (with_marks) {
    head('what hangs before a first line',
      ...(with_lists ? ['The mark of an item of a list -- a bullet, or its number --'] : []),
      ...(with_lists && footnotes.length > 0 ? ['and the number of a footnote at the foot of its page hang'] : with_lists ? ['hangs'] : ['The number of a footnote at the foot of its page hangs']),
      'out to the left of the first line of what they stand before. What holds',
      'text makes that line itself. In what holds paragraphs the first',
      'paragraph makes it, in its own rule: (mark-hang) and (mark-here) are',
      'there for that, and are nothing anywhere else. What begins with',
      'something else has its mark on a line of its own.');
    define(['%item-indent%'], '(define %item-indent% 6mm)');
    define(['counted-list?', 'bulleted-list?'], ';; Is this element a list whose items are counted? One whose items have a', ';; bullet?',
      '(define (counted-list? nd)', `  ${list_test('list-ordered')})`, '(define (bulleted-list? nd)', `  ${list_test('list-unordered')})`);
    define(['list-depth'], ';; How many lists this node is in.',
      '(define (list-depth nd)', '  (let loop ((up (parent nd)) (n 0))', '    (if (or (node-list-empty? up) (not (gi up)))', '        n', '        (loop (parent up) (if (or (counted-list? up) (bulleted-list? up)) (+ n 1) n)))))');
    const in_list = ['(let ((up (parent nd)))', '  (and (not (node-list-empty? up)) (gi up) (or (counted-list? up) (bulleted-list? up))))'];
    define(['marked?'], `;; Has this element a mark: is it ${[...(with_lists ? ['an item in a list'] : []), ...(footnotes.length > 0 ? ['a footnote'] : [])].join(', or ')}?`,
      '(define (marked? nd)', ...(!with_lists ? ['  (if (member (gi nd) %footnotes%) #t #f))']
        : footnotes.length === 0 ? [...indented(in_list, 2).slice(0, -1), indented(in_list, 2).at(-1) + ')']
          : ['  (or (if (member (gi nd) %footnotes%) #t #f)', ...indented(in_list, 6).slice(0, -1), indented(in_list, 6).at(-1) + '))']));
    const list_mark = ['(if (counted-list? (parent nd))', '    (string-append (number->string (child-number nd)) ".")', '    (if (odd? (list-depth nd)) "\\U-2022;" "\\U-2013;"))'];
    define(['mark-text', 'item-mark'], ...(with_lists ? [';; The mark: the number of an item among the items, or a bullet -- a dash in a', `;; list in a list${footnotes.length > 0 ? '; of a footnote, its number' : ''}.`] : [';; The mark: the number of a footnote.']),
      '(define (mark-text nd)', ...(!with_lists ? ['  (footnote-number nd))']
        : footnotes.length === 0 ? [...indented(list_mark, 2).slice(0, -1), indented(list_mark, 2).at(-1) + ')']
          : ['  (if (member (gi nd) %footnotes%)', '      (footnote-number nd)', ...indented(list_mark, 6).slice(0, -1), indented(list_mark, 6).at(-1) + '))']),
      '(define (item-mark nd)', '  (make line-field', '    field-width: %item-indent%', '    (literal (mark-text nd))))');
    define(['%items%'], ';; What holds paragraphs and has a mark.', ...def_list('%items%', hanging).split('\n'));
    define(['begins-item?', 'mark-hang', 'mark-here'], ';; Does this element begin what has a mark?',
      '(define (begins-item? #!optional (nd (current-node)))', '  (let ((up (parent nd)))', '    (and (not (node-list-empty? up))', '         (member (gi up) %items%)', '         (marked? up)', '         (node-list=? nd (first-element up)))))',
      '(define (mark-hang)', '  (if (begins-item?) (- %item-indent%) 0pt))',
      '(define (mark-here)', '  (if (begins-item?) (item-mark (parent (current-node))) (empty-sosofo)))');
    define(['%item-paragraphs%'], ';; What begins an item or a footnote with the mark in its own first line.', '(define %item-paragraphs%', listed(names.filter(name => in_item(name) && carries(name))) + ')');
    define(['mark-alone'], ';; A mark on a line of its own is a line the stylesheet writes -- made in a', ';; mode, so that it is not a paragraph of the element it is made for: an',
      ';; element that holds paragraphs makes none in its own rule.',
      '(mode mark-alone', '  (default', '    (make paragraph', '      first-line-start-indent: (- %item-indent%)', '      keep-with-next?: #t', '      (item-mark (current-node)))))');
  }
  if (with_lists) {
    head('lists', 'An item stands in from its list.');
    define(['text-item'], ';; An item that holds text: a paragraph, its mark before its first line.',
      '(define (text-item)', '  (let ((nd (current-node)))', '    (make paragraph', '      start-indent: (+ (inherited-start-indent) %item-indent%)',
      '      first-line-start-indent: (if (marked? nd) (- %item-indent%) 0pt)', '      space-after: (/ %paragraph-space% 2)',
      '      (if (marked? nd) (item-mark nd) (empty-sosofo))', '      (process-children))))');
    define(['item'], ';; An item that holds paragraphs: a group that stands in. Where it does not', ';; begin with a paragraph, its mark is on a line of its own.',
      '(define (item)', '  (let ((nd (current-node)))', '    (make display-group', '      start-indent: (+ (inherited-start-indent) %item-indent%)',
      '      (if (and (marked? nd)', '               (not (member (gi (first-element nd)) %item-paragraphs%)))', '          (with-mode mark-alone (process-node-list nd))', '          (empty-sosofo))', '      (process-children))))');
    put('lists');
  }
  head('terms, each with what is said of it', 'A term is a line of its own, and what is said of it stands in under it.');
  define(['term'], ...L(`
(define (term)
  (make paragraph
    font-weight: 'bold
    space-before: (/ %paragraph-space% 2)
    keep-with-next?: #t`), ...marked, '    (process-children)))');
  define(['%term-indent%'], '(define %term-indent% 6mm)');
  define(['definition'], ...L(`
(define (definition)
  (make display-group
    start-indent: (+ (inherited-start-indent) %term-indent%)
    (process-children)))`));
  define(['text-definition'], ...L(`
(define (text-definition)
  (make paragraph
    start-indent: (+ (inherited-start-indent) %term-indent%)
    space-after: %paragraph-space%
    (process-children)))`));
  put('terms');

  head('headings',
    'A heading is a paragraph of its own, set by its level: 1 the heading of',
    'a section, 2 of a section in it, 0 of what holds sections.');
  define(['heading-size'], '(define (heading-size level)', '  (cond ((< level 1) (* 1.9 %text-size%))', '        ((= level 1) (* 1.5 %text-size%))', '        ((= level 2) (* 1.25 %text-size%))',
    '        ((= level 3) (* 1.1 %text-size%))', '        (else %text-size%)))');
  define(['heading'], ';; (number: what stands before its text, "" for nothing)',
    '(define (heading level #!optional (number ""))', '  (make paragraph', '    font-family-name: %heading-font%', "    font-weight: 'bold", '    font-size: (heading-size level)', '    line-spacing: (* (heading-size level) 1.2)',
    '    space-before: (heading-size level)', '    space-after: (* 0.4 (heading-size level))', '    keep-with-next?: #t',
    ...marked, '    (if (equal? number "")', '        (empty-sosofo)', '        (literal (string-append number "\\U-00A0; ")))', '    (process-children)))');
  define(['section-heading'], ';; The heading of a section: with the number of the section before it.',
    '(define (section-heading level)', '  (heading level', '           (if %heading-numbers%', '               (section-number (parent (current-node)))', '               "")))');
  define(['caption'], ';; The title of what is no section: of a figure, of a table, of a remark.',
    '(define (caption)', '  (make paragraph', '    font-family-name: %heading-font%', "    font-weight: 'bold", '    font-size: (* 0.95 %text-size%)', '    space-before: %paragraph-space%', '    space-after: (/ %paragraph-space% 2)', '    keep-with-next?: #t',
    ...marked, '    (process-children)))');
  define(['nested'], ';; How many elements of a name this one is in.',
    '(define (nested name)', '  (let loop ((up (parent (current-node))) (n 0))', '    (if (or (node-list-empty? up) (not (gi up)))', '        n', '        (loop (parent up) (if (equal? (gi up) name) (+ n 1) n)))))');
  put('headings');
  head('paragraphs');
  put('paragraphs');
  head('text that keeps its lines');
  put('listings');
  head('set apart');
  define(['%quote-indent%'], '(define %quote-indent% 8mm)');
  define(['%note-indent%'], '(define %note-indent% 6mm)');
  define(['note-of', 'note-word', 'capital'], ...L(`
;; A remark set apart: it stands in, with a line over it and under it. One
;; that begins with no title has a word over it: the name of its element,
;; as it is written -- Note for note. That word is a line the stylesheet
;; writes, made in a mode (see the mark of an item).
(define (note-of content)
  (let ((nd (current-node)))
    (make display-group
      start-indent: (+ (inherited-start-indent) %note-indent%)
      end-indent: (+ (inherited-end-indent) %note-indent%)
      space-before: (* 1.5 %paragraph-space%)
      space-after: (* 1.5 %paragraph-space%)
      (make rule
        orientation: 'horizontal
        line-thickness: 0.4pt
        space-after: %paragraph-space%
        keep-with-next?: #t)
      (if (member (gi (first-element nd)) %headings%)
          (empty-sosofo)
          (with-mode note-word (process-node-list nd)))
      content
      (make rule
        orientation: 'horizontal
        line-thickness: 0.4pt
        space-before: (/ %paragraph-space% 2)
        keep-with-previous?: #t))))
(mode note-word
  (default
    (make paragraph
      font-family-name: %heading-font%
      font-weight: 'bold
      font-size: (* 0.85 %text-size%)
      keep-with-next?: #t
      (literal (let ((name (gi (current-node))))
                 (string-append
                   (string (capital (string-ref name 0)))
                   (substring name 1 (string-length name))))))))
;; (a small letter of the twenty-six as a capital)
(define (capital c)
  (let loop ((i 0))
    (cond ((= i 26) c)
          ((equal? c (string-ref "abcdefghijklmnopqrstuvwxyz" i))
           (string-ref "ABCDEFGHIJKLMNOPQRSTUVWXYZ" i))
          (else (loop (+ i 1))))))`));
  define(['note'], '(define (note)', '  (note-of (process-children)))');
  define(['text-note'], '(define (text-note)', '  (note-of (make paragraph (process-children))))');
  put('around');

  head('footnotes',
    'Where a footnote stands, its number, small and high; what it holds at',
    'the foot of the page it is called on. The engine sets it there, with a',
    'line over the first of a page, and what does not fit goes on at the foot',
    'of the next page. A footnote that holds paragraphs has its number before',
    'the first of them, as an item of a list has its mark.');
  define(['page-footnote', 'footnote-separator-length:'], '(declare-flow-object-class page-footnote', '  "UNREGISTERED::Sebastian Rahtz//Flow Object Class::page-footnote")',
    '(declare-characteristic footnote-separator-length', '  "UNREGISTERED::Dazzle//Characteristic::footnote-separator-length" 144pt)');
  define(['%footnotes%'], ...def_list('%footnotes%', footnotes).split('\n'));
  define(['%footnote-size%'], '(define %footnote-size% (* 0.85 %text-size%))');
  define(['footnote-number', 'note-mark'], ...L(`
;; The number of a footnote: counted through the document, among the
;; elements of its name.
(define (footnote-number nd)
  (number->string (element-number nd)))
(define (note-mark nd)
  (make sequence
    font-size: (* 0.7 (inherited-font-size))
    position-point-shift: (* 0.4 (inherited-font-size))
    font-posture: 'upright
    font-weight: 'medium
    (literal (footnote-number nd))))`));
  define(['at-the-foot'], ...L(`
;; What stands at the foot of the page. The group says every characteristic
;; of its text anew: a footnote would have the indent, the face and the
;; weight of the place that calls it else -- of a heading, an item, a cell.
(define (at-the-foot content)
  (make page-footnote
    footnote-separator-length: 40mm
    (make display-group
      start-indent: %item-indent%
      end-indent: 0pt
      first-line-start-indent: 0pt
      quadding: 'start
      font-family-name: %text-font%
      font-size: %footnote-size%
      line-spacing: (* %footnote-size% %line-spacing%)
      font-weight: 'medium
      font-posture: 'upright
      color: (rgb 0 0 0)
      content)))`));
  define(['footnote'], ...L(`
;; A footnote that holds paragraphs ...
(define (footnote)
  (let ((nd (current-node)))
    (make sequence
      (note-mark nd)
      (at-the-foot
        (sosofo-append
          (if (member (gi (first-element nd)) %item-paragraphs%)
              (empty-sosofo)
              (with-mode mark-alone (process-node-list nd)))
          (process-children))))))`));
  define(['text-footnote'], ...L(`
;; ... and one that holds text: a paragraph, its number before its first line.
(define (text-footnote)
  (let ((nd (current-node)))
    (make sequence
      (note-mark nd)
      (at-the-foot
        (make paragraph
          first-line-start-indent: (- %item-indent%)
          (item-mark nd)
          (process-children))))))`));
  put('notes');

  const with_columns = columns.length > 0, with_aligns = aligns.length > 0;
  head('tables',
    'A table is made by its element, a row by its row, a cell by its cell --',
    'each in its own rule, so that a new row and a cell that is still empty',
    ...(with_columns ? ['are there on the page. The columns are as the document describes them',
      '(their widths: a share as 2* or 30%, a length as 3cm), and where it',
      'describes none as many as the cells of a row and equally wide.']
      : ['are there on the page. The columns are as many as the cells of a row and', 'equally wide.']),
    'What a table holds beside its rows -- a title -- stands before and behind', 'it.');
  define(['min-row-height:'], '(declare-characteristic min-row-height', '  "UNREGISTERED::Dazzle//Characteristic::min-row-height" 0pt)');
  define(['%tables%'], ...def_list('%tables%', real_tables).split('\n'));
  define(['%table-parts%'], ';; (what may stand between a table and its rows)', ...def_list('%table-parts%', [...parts]).split('\n'));
  define(['%rows%'], ...def_list('%rows%', rows).split('\n'));
  define(['%cells%'], ...def_list('%cells%', cells).split('\n'));
  define(['%cell-margin%'], '(define %cell-margin% 2pt)');
  define(['in-table?'], ';; Is this element among the rows of a table: in a table, with nothing but', ';; what holds rows between?',
    '(define (in-table? nd)', '  (let ((up (parent nd)))', '    (cond ((or (node-list-empty? up) (not (gi up))) #f)', '          ((member (gi up) %tables%) #t)', '          ((member (gi up) %table-parts%) (in-table? up))', '          (else #f))))');
  define(['row-or-part?', 'rows-of'], ';; The children of a node that are rows or hold rows ...',
    '(define (row-or-part? nd)', '  (if (or (member (gi nd) %rows%) (member (gi nd) %table-parts%)) #t #f))',
    '(define (rows-of nd)', '  (let loop ((nl (children nd)) (out (empty-node-list)))', '    (cond ((node-list-empty? nl) out)', '          ((row-or-part? (node-list-first nl))', '           (loop (node-list-rest nl) (node-list out (node-list-first nl))))', '          (else (loop (node-list-rest nl) out)))))');
  define(['beside-rows'], `;; ... and those that are not${with_columns ? ' (nor describe columns)' : ''}, before the first of them or behind it.`,
    '(define (beside-rows nd before?)', '  (let loop ((nl (children nd)) (out (empty-node-list)) (seen? #f))', '    (cond ((node-list-empty? nl) out)', '          ((row-or-part? (node-list-first nl)) (loop (node-list-rest nl) out #t))',
    ...(with_columns ? ['          ((member (gi (node-list-first nl)) %column-elements%) (loop (node-list-rest nl) out seen?))'] : []),
    '          ((and (gi (node-list-first nl)) (if before? (not seen?) seen?))', '           (loop (node-list-rest nl) (node-list out (node-list-first nl)) seen?))', '          (else (loop (node-list-rest nl) out seen?)))))');
  define(['cells-of'], '(define (cells-of nd)', '  (let loop ((nl (children nd)) (out (empty-node-list)))', '    (cond ((node-list-empty? nl) out)', '          ((member (gi (node-list-first nl)) %cells%)', '           (loop (node-list-rest nl) (node-list out (node-list-first nl))))', '          (else (loop (node-list-rest nl) out)))))');
  if (with_columns) {
    const said_of = pairs => pairs.map(([element, attribute]) => `((equal? (gi nd) ${str(element)}) (attribute-string ${str(attribute)} nd))`);
    define(['%column-elements%', 'columns-in'], ...L(`
;; THE COLUMNS. The elements that describe the columns of a table, and what
;; may hold them; those of a table, in their order: its children, or those
;; of what stands between it and its rows.
${def_list('%column-elements%', [...columns, ...column_groups])}
${def_list('%columns%', columns)}
(define (columns-in nd)
  (let loop ((nl (children nd)) (out (empty-node-list)))
    (cond ((node-list-empty? nl) out)
          ((member (gi (node-list-first nl)) %columns%)
           (loop (node-list-rest nl) (node-list out (node-list-first nl))))
          ((or (member (gi (node-list-first nl)) %column-elements%)
               (member (gi (node-list-first nl)) %table-parts%))
           (loop (node-list-rest nl) (node-list out (columns-in (node-list-first nl)))))
          (else (loop (node-list-rest nl) out)))))`));
    define(['width-said', 'number-before', 'column-width'], ...L(`
;; How wide a column is said to be: a share of what is left (2*, 30%), a
;; length (3cm, 40pt, a number alone: points); one share where nothing is
;; said or what is said is not read.
(define (width-said nd)
  (cond ${widths.length > 0 ? said_of(widths).join('\n        ') : '(#f #f)'}
        (else #f)))
;; (the number a text begins with, before its last k characters; #f for none)
(define (number-before text k)
  (if (> (string-length text) k)
      (string->number (substring text 0 (- (string-length text) k)))
      #f))
(define (column-width said)
  (let* ((text (if said said ""))
         (n (string-length text))
         (unit (if (> n 2) (substring text (- n 2) n) ""))
         (v (number-before text 2)))
    (cond ((= n 0) (table-unit 1))
          ((member (string-ref text (- n 1)) '(#\\* #\\%))
           (table-unit (if (and (number-before text 1) (> (number-before text 1) 0))
                           (number-before text 1)
                           1)))
          ((string->number text) (* (string->number text) 1pt))
          ((not v) (table-unit 1))
          ((equal? unit "pt") (* v 1pt))
          ((equal? unit "mm") (* v 1mm))
          ((equal? unit "cm") (* v 1cm))
          ((equal? unit "in") (* v 1in))
          ((equal? unit "pc") (* v 12pt))
          ((equal? unit "px") (* v 0.75pt))
          (else (table-unit 1)))))`));
    define(['table-columns', 'cells-across'], ...L(`
;; (how many cells the first row of a table has)
(define (cells-across nd)
  (let loop ((nl (rows-of nd)))
    (cond ((node-list-empty? nl) 0)
          ((member (gi (node-list-first nl)) %rows%)
           (node-list-length (cells-of (node-list-first nl))))
          ((> (cells-across (node-list-first nl)) 0) (cells-across (node-list-first nl)))
          (else (loop (node-list-rest nl))))))
;; The columns of a table: as many as it describes, and as its first row
;; has cells.
(define (table-columns nd)
  (let loop ((nl (columns-in nd)) (k 1) (out (empty-sosofo)))
    (if (and (node-list-empty? nl) (> k (cells-across nd)))
        out
        (loop (if (node-list-empty? nl) nl (node-list-rest nl))
              (+ k 1)
              (sosofo-append out
                (make table-column
                  column-number: k
                  width: (column-width (if (node-list-empty? nl)
                                           #f
                                           (width-said (node-list-first nl))))))))))`));
  }
  if (with_aligns) {
    const said_of = pairs => pairs.map(([element, attribute]) => `((equal? (gi nd) ${str(element)}) (attribute-string ${str(attribute)} nd))`);
    const of_columns = aligns.some(([element]) => columns.includes(element));
    define(['align-said', 'cell-quadding', 'table-of'], ...L(`
;; WHERE THE TEXT OF A CELL STANDS: as the cell says${of_columns ? ', else as its column\n;; says' : ''} (left, center, right, justify).
(define (align-said nd)
  (cond ${said_of(aligns).join('\n        ')}
        (else #f)))${of_columns ? `
;; (the table a row is in; which of the cells of its row a cell is)
(define (table-of nd)
  (let ((up (parent nd)))
    (cond ((or (node-list-empty? up) (not (gi up))) up)
          ((member (gi up) %tables%) up)
          (else (table-of up)))))
(define (cell-index nd)
  (let loop ((nl (cells-of (parent nd))) (k 1))
    (cond ((node-list-empty? nl) k)
          ((node-list=? (node-list-first nl) nd) k)
          (else (loop (node-list-rest nl) (+ k 1))))))
(define (column-of nd)
  (let loop ((nl (columns-in (table-of (parent nd)))) (k (cell-index nd)))
    (cond ((node-list-empty? nl) nl)
          ((= k 1) (node-list-first nl))
          (else (loop (node-list-rest nl) (- k 1))))))` : ''}
(define (cell-quadding nd)
  (let ((said (if (align-said nd)
                  (align-said nd)${of_columns ? `
                  (if (node-list-empty? (column-of nd)) #f (align-said (column-of nd)))` : `
                  #f`})))
    (cond ((equal? said "center") 'center)
          ((equal? said "right") 'end)
          ((equal? said "justify") 'justify)
          ((equal? said "left") 'start)
          (else (inherited-quadding)))))`));
  }
  // (a table in a table of the roles -- an element around the one that holds the rows -- holds no row itself)
  const nested_tables = real_tables.some(name => holds(name).some(held => real_tables.includes(held)));
  const table_made = ['(make display-group', '  space-before: %paragraph-space%', '  space-after: %paragraph-space%',
    '  (process-node-list (beside-rows nd #t))', '  (make table',
    ...(with_columns || heads.length + feet.length > 0 ? ['    (make table-part', ...(with_columns ? ['      (table-columns nd)'] : []), '      (process-node-list (rows-of nd))))'] : ['    (process-node-list (rows-of nd)))']),
    '  (process-node-list (beside-rows nd #f)))'];
  define(['the-table'], ';; (No procedure may have the name of a class of flow objects: one named', ';; table would hide the table it makes.)',
    ...(nested_tables ? [';; An element that is a table and holds no row -- it holds another that is', ';; the table -- is what it holds.'] : []),
    '(define (the-table)', '  (let ((nd (current-node)))',
    ...(nested_tables ? ['    (if (node-list-empty? (rows-of nd))', '        (process-children)', ...indented(table_made, 8).slice(0, -1), indented(table_made, 8).at(-1) + ')))']
      : [...indented(table_made, 4).slice(0, -1), indented(table_made, 4).at(-1) + '))']));
  define(['the-rows'], ';; What stands between a table and its rows makes nothing itself.',
    '(define (the-rows)', '  (if (in-table? (current-node))', '      (process-node-list (rows-of (current-node)))', '      (process-children)))');
  define(['labelled-rows'], ...L(`
;; The rows that are the head of a table are set heavy, and again where the
;; table goes on on the next page; those that are its foot at its end.
(define (labelled-rows which)
  (if (in-table? (current-node))
      (make sequence
        label: which
        font-weight: 'bold
        (process-node-list (rows-of (current-node))))
      (process-children)))`));
  define_under(['head-rows'], "(define (head-rows) (labelled-rows 'header))");
  define_under(['foot-rows'], "(define (foot-rows) (labelled-rows 'footer))");
  define(['the-row'], ';; A row without content in its cells is as high as a line.',
    '(define (the-row)', '  (if (in-table? (current-node))', '      (make table-row', '        min-row-height: (* %text-size% %line-spacing%)', '        (process-node-list (cells-of (current-node))))', '      (process-children)))');
  define(['cell-of', 'in-row?'], '(define (cell-of content)', '  (make table-cell', '    cell-before-row-border: #t', '    cell-after-row-border: #t', '    cell-before-column-border: #t', '    cell-after-column-border: #t',
    '    cell-before-row-margin: %cell-margin%', '    cell-after-row-margin: %cell-margin%', '    cell-before-column-margin: %cell-margin%', '    cell-after-column-margin: %cell-margin%',
    '    start-indent: 0pt', '    end-indent: 0pt', '    first-line-start-indent: 0pt', ...(with_aligns ? ['    quadding: (cell-quadding (current-node))'] : []), '    content))',
    '(define (in-row?)', '  (let ((up (parent (current-node))))', '    (and (not (node-list-empty? up)) (member (gi up) %rows%) (in-table? up))))');
  define(['the-text-cell'], ';; A cell that holds text is a paragraph ...',
    '(define (the-text-cell)', '  (if (in-row?)', '      (cell-of (make paragraph (process-children)))', '      (make paragraph (process-children))))');
  define(['the-cell'], ';; ... and one that holds paragraphs holds those.', '(define (the-cell)', '  (if (in-row?)', '      (cell-of (process-children))', '      (process-children)))');
  put('tables');

  head('pictures',
    'A picture is the file its attribute names (PNG, JPEG, SVG), as large as',
    'it is and as wide as the text at most; in a line, as high as the line.',
    'Where the attribute names nothing the element shows its name.');
  define(['picture'], '(define (picture attribute)', '  (let ((file (attribute-string attribute)))', '    (cond ((or (not file) (= (string-length file) 0)) (name-shown))',
    '          ((in-line?)', '           (make external-graphic', '             entity-system-id: file', '             display?: #f', '             max-height: (* 1.2 (inherited-font-size))', "             scale: 'max-uniform))",
    '          (else', '           (make external-graphic', '             entity-system-id: file', '             display?: #t', "             display-alignment: 'start",
    '             space-before: %paragraph-space%', '             space-after: %paragraph-space%)))))');
  put('pictures');

  head('in a line', 'What a hand calls bold, italic, code: each a sequence with what makes it', 'so. The caret in such an element has its shape from that sequence while', 'the element is still empty.');
  put('marks');

  head('about the document',
    'What is said about the document and is no part of its text is left out',
    '(%show-meta%); what is its title page has its lines in the middle and',
    'the title of the document large, and what follows it in a document that',
    'has sections begins on a new page (with-contents).');
  if (title_roles.length > 0) {
    // (an element that is the title page anywhere, or in some elements alone)
    const pairs = title_pages.map(name => (title_roles.some(r => r.element === name && r.context === null) ? `(equal? (gi nd) ${str(name)})`
      : `(and (equal? (gi nd) ${str(name)})\n               (member (gi (parent nd)) ${names_of(title_roles.filter(r => r.element === name).map(r => r.context))}))`));
    define(['title-page?'], ';; Is this element the title page?',
      '(define (title-page? nd)', `  (if (or ${pairs.join('\n          ')})`, '      #t', '      #f))');
  }
  define(['title-page'], ...L(`
(define (title-page)
  (make display-group
    quadding: 'center
    (process-children)))`));
  define(['page-title'], ...L(`
(define (page-title)
  (make paragraph
    font-family-name: %heading-font%
    font-weight: 'bold
    font-size: (* 2.6 %text-size%)
    line-spacing: (* 3.1 %text-size%)
    space-before: (* 0.2 %page-height%)
    space-after: (* 2.6 %text-size%)
    quadding: 'center
    (process-children)))`));
  put('about');

  head('what the document type says nothing about',
    'No hint says what these elements are for. Each is set by what the',
    'document type lets it hold; to set one otherwise, write its rule out:',
    '',
    '  (element NAME',
    '    (make paragraph',
    "      font-posture: 'italic",
    '      (process-children)))');
  define(['text-paragraph'], ';; An element that holds text: a paragraph among paragraphs ...',
    '(define (text-paragraph)', '  (make paragraph', '    space-after: %paragraph-space%', ...marked, '    (process-children)))');
  define(['text-piece'], ';; ... a piece of the line in a line (a link, where an attribute of it', ';; refers to another element) ...',
    '(define (text-piece #!optional (refers #f))', '  (if refers', '      (linked refers (make sequence (process-children)))', '      (make sequence (process-children))))');
  define(['text-here'], ';; ... and where it may stand in both, what it stands in decides.',
    '(define (text-here #!optional (refers #f))', '  (if (in-line?) (text-piece refers) (text-paragraph)))');
  define(['name-shown'], ';; An element that holds nothing shows its name, small and grey: a thing to', ';; see and to click on. Among paragraphs it is a line of its own.',
    '(define (name-shown)', '  (let ((name (make sequence', '                font-family-name: %heading-font%', '                font-size: (* 0.75 (inherited-font-size))', '                color: %name-color%',
    '                (literal (string-append "[" (gi (current-node)) "]")))))', '    (if (in-line?) name (make paragraph name))))');
  define(['reference'], ';; An element that holds nothing and refers to another shows what that one', ';; is called, as a link to it. The text is taken as a string, never by', ';; processing the element again.',
    '(define (reference attribute)', '  (let ((to (target-of (attribute-string attribute))))', '    (if (node-list-empty? to)', '        (name-shown)',
    '        (let ((link (make link', '                      destination: (node-list-address to)', '                      (make sequence color: %link-color% (literal (called to))))))', '          (if (in-line?) link (make paragraph link))))))');
  put_by('text', [['block', 'text, among paragraphs: a paragraph'], ['line', 'text, in a line: a piece of the line'], ['both', 'text, in a line here and among paragraphs there']]);
  put_by('elements', [['division', 'elements that hold sections: the document and its parts (division)'], ['block', 'elements: what they are, one under the other'], ['line', 'elements, in a line: one beside the other'], ['both', 'elements, in a line here and among paragraphs there']]);
  body.push({ rules: rules.nothing, said: 'nothing' });

  // what is needed: the names the rules use (not those of the elements
  // they are for), and those the pieces taken use -- so no variable of a
  // piece has the name of a procedure another piece defines
  const words = lines => new Set(lines.join('\n').replace(/"(?:[^"\\]|\\.)*"/g, ' ').replace(/;.*$/gm, ' ').split(/[\s()']+/).filter(word => word));
  const needed = new Set();
  for (const piece of body) for (const word of words(piece.rules ? piece.rules.flatMap(r => r.needs) : piece.defines ? [] : piece.lines ?? [])) needed.add(word);
  for (let more = true; more;) {
    more = false;
    for (const piece of body) {
      if (!piece.defines || piece.taken || !piece.defines.some(name => needed.has(name))) continue;
      piece.taken = true;
      more = true;
      for (const word of words(piece.lines)) needed.add(word);
    }
  }
  const out = ['<!DOCTYPE style-sheet PUBLIC "-//James Clark//DTD DSSSL Style Sheet//EN">',
    '<!--',
    `    A stylesheet for documents of the type ${plainly(type).replace(/-+/g, '-')}, made by dazy from the`,
    '    document type: every element it declares has a rule here, by what the',
    '    document type says the element is for, and where it says nothing by',
    '    what it lets the element hold.',
    '',
    '    It is written to be written on. The sizes and fonts stand first, then',
    '    what the rules share, then the rules: change a rule where an element',
    '    is to look otherwise. Two things keep the pages such that they can be',
    '    edited: an element that holds text makes its own paragraph or its',
    '    own sequence in its own rule, and every element is processed where',
    '    it stands, with (process-children).',
    '',
    '    DSSSL, for dazzle. The file is read as SGML: no less-than sign and no',
    '    ampersand in a string or a comment of it (a character by its number:',
    '    backslash, U, a dash, four digits of sixteen, a semicolon).',
    '-->',
    '<style-sheet>', '<style-specification>', '<style-specification-body>'];
  // (a heading only over something)
  body.forEach((piece, i) => {
    if (piece.head) {
      let some = false;
      for (let k = i + 1; k < body.length && !body[k].head; k++) some ||= body[k].rules ? body[k].rules.length > 0 : !body[k].defines || !!body[k].taken;
      if (some) out.push(...piece.head);
    } else if (piece.rules) {
      if (piece.rules.length === 0) return;
      if (piece.said) out.push('', `;; ${piece.said}`);
      let before = piece.said ? { spaced: false } : null;
      for (const r of piece.rules) {
        if (before === null || r.spaced || before.spaced) out.push('');
        out.push(...r.lines);
        before = r;
      }
    } else if (!piece.defines || piece.taken) out.push(...piece.lines);
  });
  out.push('', '</style-specification-body>', '</style-specification>', '</style-sheet>', '');
  return { text: out.join('\n'), left, made };

  // (does the rule of an element make a paragraph that can carry the mark
  // of the item it begins: whatever makes a paragraph of its own)
  function carries(name) {
    if (is_table(name) || is_part(name) || is_row(name) || is_cell(name) || content(name) === 'empty') return false;
    if (is(name, 'list-ordered', 'list-unordered', 'list-item', 'figure', 'image', 'break',
      'list-terms', 'definition', 'note', 'footnote', 'reference', 'meta', 'title-page', 'table-head', 'table-foot', 'column')) return false;
    if (is(name, 'paragraph', 'heading', 'codeblock', 'caption', 'term')) return true;
    if (is(name, 'quote')) return takes_text(name);
    return takes_text(name);
  }
}

// WHAT A STYLESHEET LACKS: the elements a document type declares for which
// it has no rule -- for one that was kept and written on while the
// document type went on. `texts` the stylesheet, every file of it;
// `names` the elements declared. A rule is `(element name ...)` or
// `(element (... name) ...)`, in whatever mode. Null where the stylesheet
// has a `default` rule outside of any mode: that one sets every element,
// and nothing is lacking.
export function unruled(texts, names) {
  const ruled = new Set();
  for (const text of [texts].flat()) {
    // (no comment and no string: a rule is none in either)
    const code = String(text).replace(/<!--[\s\S]*?-->/g, ' ').replace(/"(?:[^"\\]|\\.)*"|;[^\n]*/g, found => (found[0] === '"' ? '""' : ''));
    for (const found of code.matchAll(/\(\s*element\s+(?:\(([^()]*)\)|([^\s()]+))/g))
      ruled.add((found[1] !== undefined ? found[1].trim().split(/\s+/).at(-1) : found[2]).toLowerCase());
    let depth = 0;
    for (let i = 0; i < code.length; i++) {
      if (code[i] === ')') depth--;
      else if (code[i] === '(') {
        if (depth === 0 && /^\(\s*default[\s()]/.test(code.slice(i, i + 40))) return null;
        depth++;
      }
    }
  }
  return names.filter(name => !ruled.has(name.toLowerCase()));
}

// The stylesheet of the document type a core has open: what it declares
// asked, its hints read (`under`: hints laid under a document type that
// says none itself, as `hints_of` takes them), and the stylesheet made.
// Answers what `plain_sheet` does, with `hints` (null where there are
// none) and `doctype`.
export async function plain_of(core, { under = null, hints = undefined } = {}) {
  const elements = await core.elements_declared();
  const attributes = {};
  for (const { name } of elements) attributes[name] = await core.declared_named(name);
  if (hints === undefined) hints = await hints_of(core, { under });
  let doctype = '';
  if (await core.elements() > 0) doctype = await core.name(await core.element_node(0));
  return { ...plain_sheet({ elements, attributes, hints, doctype }), hints, doctype };
}
