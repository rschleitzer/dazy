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
// with a bullet or a number before each item, text that keeps its lines,
// quotations, a table with its rows and cells (the rows may stand in
// elements between), a picture from the file its attribute names, and in
// a line bold, italic, underline, strike, low, high, code, a link and a
// break. A role told by the value of an attribute is one branch of the
// element's rule, a role in a context a rule for the element there.
//
// The pages can be edited: every element that takes text makes its own
// paragraph or its own sequence in its own rule and has a place while it
// is empty, every element is processed where it stands, the lines the
// stylesheet writes by itself (the mark of an item that begins with a
// list) are made in a mode, and nothing a valid document holds stops the
// engine. The text is ASCII, and what it takes from the document type --
// names, values -- is written so that it is no markup to the parser that
// reads a stylesheet.
//
// It is the beginning of a stylesheet, to be written on: the rules stand
// by what they are, each a few lines, with the procedures they share
// before them.
//
// Not here: numbers before headings, a table of contents, running heads;
// columns of a table by what the document says of them, cells that span,
// a head of a table set again on the next page; what stands among the
// rows of a table and is no row (not shown); a picture whose file is not
// there (nothing is shown); footnotes at the foot of the page; an element
// hidden because it is said ABOUT the document -- everything a document
// holds is on its pages; names of elements beyond ASCII (the file is then
// UTF-8 and the engine must be told so).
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
  const holding_items = items.filter(name => !takes_text(name));

  // ---- where an element can stand ----
  // An element that holds elements alone and begins a block of its own:
  // what is in it is not in the line of what it is in.
  const block_roles = ['list-ordered', 'list-unordered', 'list-item', 'quote', 'figure'];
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
  const in_item = name => with_lists && holders.get(name).some(holder => holding_items.includes(holder));

  // ---- headings ----
  // A heading in a context it is not said for: where that context holds
  // what has a heading that is said -- a chapter that holds sections --,
  // it is one step larger than the largest of those (level 0); anywhere
  // else it is the title of what it is in.
  const headings = roles.filter(r => r.role === 'heading' && r.attribute === null);
  // (the level a heading by how deep its context is nested begins at: one
  // below the heading of what holds that context, where one is said --
  // the sections of a memo begin below its subject)
  const base_of = context => 1 + Math.max(0, ...headings.filter(r => r.level !== 'depth'
    && (r.context !== null ? holds(r.context) : holders.get(r.element).flatMap(holds)).includes(context)).map(r => r.level ?? 1));
  const sectioned = new Set(headings.filter(r => r.context !== null).map(r => r.context));
  const above = new Set();
  for (let more = true; more;) {
    more = false;
    for (const name of names) {
      if (above.has(name) || sectioned.has(name) || takes_text(name)) continue;
      if (holds(name).some(held => sectioned.has(held) || above.has(held))) { above.add(name); more = true; }
    }
  }

  // ---- the rules ----
  // (the parts of the stylesheet a rule goes into, in their order)
  const SECTIONS = ['headings', 'paragraphs', 'lists', 'tables', 'listings', 'around', 'pictures', 'marks', 'text', 'elements', 'nothing'];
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
        return { section: 'headings', lines: [`(heading ${level})`], word: `a heading${said?.level === 'depth' ? ', by how deep it is nested' : ''}` };
      }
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
      return context !== null && above.has(context) ? { section: 'headings', lines: ['(heading 0)'], word: 'the heading of what holds sections', counted: 'text' }
        : { section: 'headings', lines: ['(caption)'], word: 'the title of what it is in', counted: 'text' };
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
    return {
      section: 'elements', word: '', counted: 'elements', stands: stands(name),
      lines: [stands(name) === 'line' ? '(make sequence (spaced-children))' : stands(name) === 'block' ? '(process-children)' : '(if (in-line?) (make sequence (spaced-children)) (process-children))'],
    };
  };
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
  const marked = ['    first-line-start-indent: (mark-hang)', '    (mark-here)'];
  const text_names = names.filter(takes_text);
  const type = doctype || names[0] || 'document';

  head('the page');
  body.push({ lines: ['', '(define %page-width% 210mm)', '(define %page-height% 297mm)', '(define %margin-left% 25mm)', '(define %margin-right% 25mm)', '(define %margin-top% 25mm)', '(define %margin-bottom% 25mm)', '',
    '(define %text-size% 10.5pt)', ';; (the height of a line, in sizes of its text)', '(define %line-spacing% 1.3)', ';; (what paragraphs are apart)', '(define %paragraph-space% 6pt)', '',
    '(define %text-font% "Times New Roman")'] });
  define_under(['%heading-font%'], '(define %heading-font% "Helvetica")');
  define_under(['%code-font%'], '(define %code-font% "Courier New")');
  define(['rgb'], '(define (rgb r g b)', '  (color (color-space "ISO/IEC 10179:1996//Color-Space Family::Device RGB") r g b))');
  define_under(['%link-color%'], '(define %link-color% (rgb 0 0.25 0.55))');
  define_under(['%name-color%'], '(define %name-color% (rgb 0.45 0.45 0.45))');
  body.push({ lines: ['',
    ';; The pages: one sequence of them for the whole document, the number of',
    ';; the page at its foot.',
    '(root',
    '  (make simple-page-sequence',
    '    page-width: %page-width%', '    page-height: %page-height%',
    '    left-margin: %margin-left%', '    right-margin: %margin-right%', '    top-margin: %margin-top%', '    bottom-margin: %margin-bottom%',
    '    header-margin: (/ %margin-top% 2)', '    footer-margin: (/ %margin-bottom% 2)',
    '    font-family-name: %text-font%', '    font-size: %text-size%', '    line-spacing: (* %text-size% %line-spacing%)',
    "    input-whitespace-treatment: 'collapse",
    '    center-footer: (make sequence font-size: (* 0.85 %text-size%) (page-number-sosofo))',
    '    (process-children)',
    '    (pages-end)))',
    '',
    ';; What the pages end with: a paragraph of no height that holds a rule of',
    ';; no size in its line. It leaves no ink, and it must stay: the engine',
    ';; tells whoever edits where an element without content stands when the',
    ';; next thing is put on the page -- without this an empty paragraph at',
    ';; the end of a document has no place, and an empty document no page.',
    '(define (pages-end)',
    '  (make paragraph',
    '    font-size: 0pt line-spacing: 0pt min-leading: 0pt',
    '    space-before: 0pt space-after: 0pt keep-with-previous?: #t',
    "    (make rule orientation: 'escapement length: 0pt line-thickness: 0pt)))"] });

  head('where an element stands',
    'An element that holds text is a paragraph where it stands among',
    'paragraphs and a piece of the line where it stands in one. Where the',
    'document type leaves no choice the rules below say which; where it',
    'leaves one, they ask.');
  define(['%text-elements%'], ';; The elements the document type lets hold text.', '(define %text-elements%', listed(text_names) + ')');
  define(['%block-elements%'], ';; The elements that hold elements alone and begin a block of their own:', ';; what is in them is not in the line of what they are in.', '(define %block-elements%', listed(names.filter(begins_block)) + ')');
  define(['in-line?'], ';; Does this element stand in a line of text -- in an element that holds',
    ';; text, or in one that holds elements and stands in a line itself?',
    '(define (in-line? #!optional (nd (current-node)))',
    '  (let ((up (parent nd)))',
    '    (cond ((or (node-list-empty? up) (not (gi up))) #f)',
    '          ((member (gi up) %text-elements%) #t)',
    '          ((member (gi up) %block-elements%) #f)',
    '          (else (in-line? up)))))');
  define(['first-element'], ';; The first element in a node; an empty list where it holds none.',
    '(define (first-element nd)',
    '  (let loop ((nl (children nd)))',
    '    (cond ((node-list-empty? nl) (empty-node-list))',
    '          ((gi (node-list-first nl)) (node-list-first nl))',
    '          (else (loop (node-list-rest nl))))))');
  define(['piece-or-paragraph'], ';; What is a piece of a line, where its element stands among paragraphs: a', ';; paragraph of its own.',
    '(define (piece-or-paragraph content)', '  (if (in-line?)', '      content', '      (make paragraph', '        space-after: %paragraph-space%',
    ...(with_lists ? indented(marked, 4) : []), '        content)))');
  define(['target-of'], ';; The element an ID names; an empty list for no ID and for one nothing has', ';; (between two steps of an editor a reference may name nothing).',
    '(define (target-of id)', '  (if (and id (> (string-length id) 0))', '      (element-with-id id)', '      (empty-node-list)))');
  define(['linked'], ';; What an element sets, as a link to the element its attribute names.',
    '(define (linked attribute content)', '  (let ((to (target-of (attribute-string attribute))))', '    (if (node-list-empty? to)', '        content', '        (make link destination: (node-list-address to) content))))');
  define(['spaced-children'], ';; What an element in a line holds, one beside the other with a space', ';; between: the document has none between two elements where no text may', ';; stand.',
    '(define (spaced-children)', '  (let loop ((nl (children (current-node))) (first? #t))', '    (cond ((node-list-empty? nl) (empty-sosofo))', '          ((not (gi (node-list-first nl))) (loop (node-list-rest nl) first?))',
    '          (else (sosofo-append', '                  (if first? (empty-sosofo) (literal " "))', '                  (process-node-list (node-list-first nl))', '                  (loop (node-list-rest nl) #f))))))');

  if (with_lists) {
    head('lists',
      'An item stands in from its list, and its mark -- a bullet, or its',
      'number -- hangs out to the left of its first line. An item that holds',
      'text makes that line itself. In one that holds paragraphs the first',
      'paragraph makes it, in its own rule: (mark-hang) and (mark-here) are',
      'there for that, and are nothing anywhere else. An item that begins',
      'with something else has its mark on a line of its own.');
    define(['%item-indent%'], '(define %item-indent% 6mm)');
    define(['counted-list?', 'bulleted-list?'], ';; Is this element a list whose items are counted? One whose items have a', ';; bullet?',
      '(define (counted-list? nd)', `  ${list_test('list-ordered')})`, '(define (bulleted-list? nd)', `  ${list_test('list-unordered')})`);
    define(['marked?'], ';; Has this item a mark: is it in a list?',
      '(define (marked? nd)', '  (let ((up (parent nd)))', '    (and (not (node-list-empty? up)) (gi up) (or (counted-list? up) (bulleted-list? up)))))');
    define(['list-depth'], ';; How many lists this node is in.',
      '(define (list-depth nd)', '  (let loop ((up (parent nd)) (n 0))', '    (if (or (node-list-empty? up) (not (gi up)))', '        n', '        (loop (parent up) (if (or (counted-list? up) (bulleted-list? up)) (+ n 1) n)))))');
    define(['mark-text', 'item-mark'], ';; The mark of an item: its number among the items, or a bullet -- a dash', ';; in a list in a list.',
      '(define (mark-text nd)', '  (if (counted-list? (parent nd))', '      (string-append (number->string (child-number nd)) ".")', '      (if (odd? (list-depth nd)) "\\U-2022;" "\\U-2013;")))',
      '(define (item-mark nd)', '  (make line-field', '    field-width: %item-indent%', '    (literal (mark-text nd))))');
    define(['%items%'], ';; The items that hold paragraphs.', `(define %items% '(${holding_items.map(str).join(' ')}))`);
    define(['begins-item?', 'mark-hang', 'mark-here'], ';; Does this element begin an item that has a mark?',
      '(define (begins-item? #!optional (nd (current-node)))', '  (let ((up (parent nd)))', '    (and (not (node-list-empty? up))', '         (member (gi up) %items%)', '         (marked? up)', '         (node-list=? nd (first-element up)))))',
      '(define (mark-hang)', '  (if (begins-item?) (- %item-indent%) 0pt))',
      '(define (mark-here)', '  (if (begins-item?) (item-mark (parent (current-node))) (empty-sosofo)))');
    define(['text-item'], ';; An item that holds text: a paragraph, its mark before its first line.',
      '(define (text-item)', '  (let ((nd (current-node)))', '    (make paragraph', '      start-indent: (+ (inherited-start-indent) %item-indent%)',
      '      first-line-start-indent: (if (marked? nd) (- %item-indent%) 0pt)', '      space-after: (/ %paragraph-space% 2)',
      '      (if (marked? nd) (item-mark nd) (empty-sosofo))', '      (process-children))))');
    define(['%item-paragraphs%'], ';; What begins an item with the item\'s mark in its own first line.', '(define %item-paragraphs%', listed(names.filter(name => in_item(name) && carries(name))) + ')');
    define(['item'], ';; An item that holds paragraphs: a group that stands in. Where it does not',
      ';; begin with a paragraph, its mark is a line the stylesheet writes -- made',
      ';; in a mode, so that the line is not the item\'s own paragraph: an element',
      ';; that holds paragraphs makes none in its own rule.',
      '(define (item)', '  (let ((nd (current-node)))', '    (make display-group', '      start-indent: (+ (inherited-start-indent) %item-indent%)',
      '      (if (and (marked? nd)', '               (not (member (gi (first-element nd)) %item-paragraphs%)))', '          (with-mode mark-alone (process-node-list nd))', '          (empty-sosofo))', '      (process-children))))');
    define(['mark-alone'], '(mode mark-alone', '  (default', '    (make paragraph', '      first-line-start-indent: (- %item-indent%)', '      keep-with-next?: #t', '      (item-mark (current-node)))))');
    put('lists');
  }

  head('headings',
    'A heading is a paragraph of its own, set by its level: 1 the heading of',
    'a section, 2 of a section in it, 0 of what holds sections.');
  define(['heading-size'], '(define (heading-size level)', '  (cond ((< level 1) (* 1.9 %text-size%))', '        ((= level 1) (* 1.5 %text-size%))', '        ((= level 2) (* 1.25 %text-size%))',
    '        ((= level 3) (* 1.1 %text-size%))', '        (else %text-size%)))');
  define(['heading'], '(define (heading level)', '  (make paragraph', '    font-family-name: %heading-font%', "    font-weight: 'bold", '    font-size: (heading-size level)', '    line-spacing: (* (heading-size level) 1.2)',
    '    space-before: (heading-size level)', '    space-after: (* 0.4 (heading-size level))', '    keep-with-next?: #t',
    ...(with_lists ? marked : []), '    (process-children)))');
  define(['caption'], ';; The title of what is no section: of a figure, of a note.',
    '(define (caption)', '  (make paragraph', '    font-family-name: %heading-font%', "    font-weight: 'bold", '    font-size: (* 0.95 %text-size%)', '    space-before: %paragraph-space%', '    space-after: (/ %paragraph-space% 2)', '    keep-with-next?: #t',
    ...(with_lists ? marked : []), '    (process-children)))');
  define(['nested'], ';; How many elements of a name this one is in.',
    '(define (nested name)', '  (let loop ((up (parent (current-node))) (n 0))', '    (if (or (node-list-empty? up) (not (gi up)))', '        n', '        (loop (parent up) (if (equal? (gi up) name) (+ n 1) n)))))');
  put('headings');
  head('paragraphs');
  put('paragraphs');
  head('text that keeps its lines');
  put('listings');
  head('set apart');
  define(['%quote-indent%'], '(define %quote-indent% 8mm)');
  put('around');

  head('tables',
    'A table is made by its element, a row by its row, a cell by its cell --',
    'each in its own rule, so that a new row and a cell that is still empty',
    'are there on the page. The columns are as many as the cells of a row and',
    'equally wide. What a table holds beside its rows -- a title -- stands',
    'before and behind it.');
  define(['min-row-height:'], '(declare-characteristic min-row-height', '  "UNREGISTERED::Dazzle//Characteristic::min-row-height" 0pt)');
  define(['%tables%'], `(define %tables% '(${real_tables.map(str).join(' ')}))`);
  define(['%table-parts%'], ';; (what may stand between a table and its rows)', `(define %table-parts% '(${[...parts].map(str).join(' ')}))`);
  define(['%rows%'], `(define %rows% '(${rows.map(str).join(' ')}))`);
  define(['%cells%'], `(define %cells% '(${cells.map(str).join(' ')}))`);
  define(['%cell-margin%'], '(define %cell-margin% 2pt)');
  define(['in-table?'], ';; Is this element among the rows of a table: in a table, with nothing but', ';; what holds rows between?',
    '(define (in-table? nd)', '  (let ((up (parent nd)))', '    (cond ((or (node-list-empty? up) (not (gi up))) #f)', '          ((member (gi up) %tables%) #t)', '          ((member (gi up) %table-parts%) (in-table? up))', '          (else #f))))');
  define(['row-or-part?', 'rows-of'], ';; The children of a node that are rows or hold rows ...',
    '(define (row-or-part? nd)', '  (if (or (member (gi nd) %rows%) (member (gi nd) %table-parts%)) #t #f))',
    '(define (rows-of nd)', '  (let loop ((nl (children nd)) (out (empty-node-list)))', '    (cond ((node-list-empty? nl) out)', '          ((row-or-part? (node-list-first nl))', '           (loop (node-list-rest nl) (node-list out (node-list-first nl))))', '          (else (loop (node-list-rest nl) out)))))');
  define(['beside-rows'], ';; ... and those that are not, before the first of them or behind it.',
    '(define (beside-rows nd before?)', '  (let loop ((nl (children nd)) (out (empty-node-list)) (seen? #f))', '    (cond ((node-list-empty? nl) out)', '          ((row-or-part? (node-list-first nl)) (loop (node-list-rest nl) out #t))',
    '          ((and (gi (node-list-first nl)) (if before? (not seen?) seen?))', '           (loop (node-list-rest nl) (node-list out (node-list-first nl)) seen?))', '          (else (loop (node-list-rest nl) out seen?)))))');
  define(['cells-of'], '(define (cells-of nd)', '  (let loop ((nl (children nd)) (out (empty-node-list)))', '    (cond ((node-list-empty? nl) out)', '          ((member (gi (node-list-first nl)) %cells%)', '           (loop (node-list-rest nl) (node-list out (node-list-first nl))))', '          (else (loop (node-list-rest nl) out)))))');
  define(['the-table'], ';; (No procedure may have the name of a class of flow objects: one named', ';; table would hide the table it makes.)', '(define (the-table)', '  (let ((nd (current-node)))', '    (make display-group', '      space-before: %paragraph-space%', '      space-after: %paragraph-space%',
    '      (process-node-list (beside-rows nd #t))', '      (make table', '        (process-node-list (rows-of nd)))', '      (process-node-list (beside-rows nd #f)))))');
  define(['the-rows'], ';; What stands between a table and its rows makes nothing itself.',
    '(define (the-rows)', '  (if (in-table? (current-node))', '      (process-node-list (rows-of (current-node)))', '      (process-children)))');
  define(['the-row'], ';; A row without content in its cells is as high as a line.',
    '(define (the-row)', '  (if (in-table? (current-node))', '      (make table-row', '        min-row-height: (* %text-size% %line-spacing%)', '        (process-node-list (cells-of (current-node))))', '      (process-children)))');
  define(['cell-of', 'in-row?'], '(define (cell-of content)', '  (make table-cell', '    cell-before-row-border: #t', '    cell-after-row-border: #t', '    cell-before-column-border: #t', '    cell-after-column-border: #t',
    '    cell-before-row-margin: %cell-margin%', '    cell-after-row-margin: %cell-margin%', '    cell-before-column-margin: %cell-margin%', '    cell-after-column-margin: %cell-margin%',
    '    start-indent: 0pt', '    end-indent: 0pt', '    first-line-start-indent: 0pt', '    content))',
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

  head('what the document type says nothing about',
    'No hint says what these elements are for. Each is set by what the',
    'document type lets it hold; to set one otherwise, write its rule out:',
    '',
    '  (element NAME',
    '    (make paragraph',
    "      font-posture: 'italic",
    '      (process-children)))');
  define(['text-paragraph'], ';; An element that holds text: a paragraph among paragraphs ...',
    '(define (text-paragraph)', '  (make paragraph', '    space-after: %paragraph-space%', ...(with_lists ? marked : []), '    (process-children)))');
  define(['text-piece'], ';; ... a piece of the line in a line (a link, where an attribute of it', ';; refers to another element) ...',
    '(define (text-piece #!optional (refers #f))', '  (if refers', '      (linked refers (make sequence (process-children)))', '      (make sequence (process-children))))');
  define(['text-here'], ';; ... and where it may stand in both, what it stands in decides.',
    '(define (text-here #!optional (refers #f))', '  (if (in-line?) (text-piece refers) (text-paragraph)))');
  define(['name-shown'], ';; An element that holds nothing shows its name, small and grey: a thing to', ';; see and to click on. Among paragraphs it is a line of its own.',
    '(define (name-shown)', '  (let ((name (make sequence', '                font-family-name: %heading-font%', '                font-size: (* 0.75 (inherited-font-size))', '                color: %name-color%',
    '                (literal (string-append "[" (gi (current-node)) "]")))))', '    (if (in-line?) name (make paragraph name))))');
  define(['%headings%', 'called'], ';; What an element is called: the text of its heading, of the element', ';; itself where it holds text, else its ID.',
    `(define %headings% '(${[...new Set(headings.map(r => r.element))].map(str).join(' ')}))`,
    '(define (called nd)', '  (let loop ((nl (children nd)))', '    (cond ((node-list-empty? nl)', '           (if (member (gi nd) %text-elements%) (data nd) (if (id nd) (id nd) (gi nd))))',
    '          ((member (gi (node-list-first nl)) %headings%) (data (node-list-first nl)))', '          (else (loop (node-list-rest nl))))))');
  define(['reference'], ';; An element that holds nothing and refers to another shows what that one', ';; is called, as a link to it. The text is taken as a string, never by', ';; processing the element again.',
    '(define (reference attribute)', '  (let ((to (target-of (attribute-string attribute))))', '    (if (node-list-empty? to)', '        (name-shown)',
    '        (let ((link (make link', '                      destination: (node-list-address to)', '                      (make sequence color: %link-color% (literal (called to))))))', '          (if (in-line?) link (make paragraph link))))))');
  put_by('text', [['block', 'text, among paragraphs: a paragraph'], ['line', 'text, in a line: a piece of the line'], ['both', 'text, in a line here and among paragraphs there']]);
  put_by('elements', [['block', 'elements: what they are, one under the other'], ['line', 'elements, in a line: one beside the other'], ['both', 'elements, in a line here and among paragraphs there']]);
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
    if (is(name, 'list-ordered', 'list-unordered', 'list-item', 'figure', 'image', 'break')) return false;
    if (is(name, 'paragraph', 'heading', 'codeblock')) return true;
    if (is(name, 'quote')) return takes_text(name);
    return takes_text(name);
  }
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
