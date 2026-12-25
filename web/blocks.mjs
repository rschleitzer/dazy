// What a page says, block by block: its text in the order it is read, for
// whoever cannot see the page.
//
// A canvas says nothing to what reads the screen to its user. The engine's
// page description with origins (`dazzle -t canvas --origins`) says for
// every line of a page which paragraph it was made for and, for every piece
// of its text, which characters of the document it is. This module makes of
// that the text of each page as paragraphs, and elements that hold it. It
// knows no tree, no editor and no core: a page that only shows a document
// set by the engine can call it as well as an editor's view does.
//
//   const pages = page_blocks(description, { role });   // one list a page
//   write_blocks(element, pages[0]);                    // its elements
//   unseen(element);                                    // read, not shown
//
// A BLOCK is { element, kind, text, continued } and what its kind has:
// `element` the paragraph's element (its index in the order of the
// document; -1 for text that belongs to no paragraph of the document, the
// line of a header), `continued` whether the paragraph began on a page
// before. `kind` is 'paragraph' unless `role` says more of the element --
// the page description has indexes, not names, and what an element is its
// document knows and whoever shows it:
//
//   role(element)  ->  null                          a paragraph
//                      { heading: 2 }                a heading of that level
//                      { item: id, level: 1 }        in an item of a list
//                      { cell: id, row: id, table: id }   in a cell of a table
//
// The ids are whatever tells one item, cell, row or table from another:
// paragraphs with the same one are in the same.
//
// THE TEXT is what the page shows, as it is read and not as it is broken:
//  - the pieces of a line in their order, a blank where the line has one;
//  - two lines of a paragraph with a blank between them, where the line was
//    broken at white space (the document has characters there the page has
//    not); with nothing, where a word was divided -- the hyphen the engine
//    put there is no character of the document and is not read, and where
//    the page ends in the middle of a word, the rest of the word is read
//    with its beginning, on the page before; with nothing too behind a
//    hyphen the document has (well-known); and with a line feed where the
//    document breaks the line itself;
//  - text the stylesheet adds (the number of an item) is read where it
//    stands: who sees the page reads it too;
//  - text set a second time in a mode (a running head) is not read again --
//    but text that is set in a mode only is.
//
// THE ORDER is the engine's: it sets the lines of a page as the stylesheet
// lets the document flow, so the paragraphs come as the document has them,
// the cells of a row one after the other, a column after the column before
// it. Only lines that belong to no paragraph and were set before the first
// paragraph of the page (a header, a footer) are put by where they stand:
// one that stands under where the paragraphs begin is read after them.

const HYPHENS = new Set(['-', String.fromCodePoint(0x2010)]);
// behind these a line is broken without white space
const DIVIDERS = new Set(['-', String.fromCodePoint(0x2010), String.fromCodePoint(0x2013), String.fromCodePoint(0x2014), '/']);
const BLANKS = /^[\s\xa0]+|[\s\xa0]+$/g;

// a line as it is read: its text, the first and the last character of the
// document in it, whether it ends in a hyphen the document has not
function line_read(page, line, twice) {
  let text = '', first = null, last = null, hyphen = false;
  const runs = line[5];
  runs.forEach((run, index) => {
    const [, , op, char, count, element, offset, mode] = run;
    if (count < 1 || (mode && element >= 0 && twice.has(element))) return;
    const piece = op >= 0 ? Array.from(page.ops[op][6]).slice(char, char + count).join('') : ' ';
    if (element >= 0) {
      if (!first) first = { element, own: offset };
      last = { element, own: offset + count, character: op >= 0 ? piece.slice(-1) : ' ' };
    } else if (op >= 0 && index === runs.length - 1 && last && HYPHENS.has(piece)) {
      hyphen = true;
      return;
    }
    text += piece;
  });
  return { text, first, last, hyphen };
}

// what stands between two lines of a paragraph
function between(before, behind) {
  if (before.hyphen) return '';
  if (!before.last || !behind.first || before.last.element !== behind.first.element) return ' ';
  if (behind.first.own > before.last.own) return ' ';
  return DIVIDERS.has(before.last.character) ? '' : '\n';
}

// The pages that are worked out for the pages wanted (`only` of
// page_blocks): each of them, the page before it -- a paragraph that goes
// on from there is `continued`, and a word divided there ends here -- and
// the page behind it, which may begin with the rest of its last word.
export function pages_for(only, count) {
  const pages = new Set();
  for (const index of only) for (const p of [index - 1, index, index + 1]) if (p >= 0 && p < count) pages.add(p);
  return pages;
}

// `only`: the pages whose blocks are wanted (a set of their numbers from
// 0) -- of a book a view shows a few, and working out all of them for
// those is five hundred pages read. The list of a page that was not
// worked out is null; what is said of a page wanted is what is said of it
// with all pages worked out, but for a paragraph that goes on from
// further back than the page before with no line on that one.
export function page_blocks(description, { role = () => null, only = null } = {}) {
  const worked = only ? pages_for(only, description.pages.length) : null;
  // the elements with characters set in no mode: one of them set in a
  // mode is on the page a second time
  const twice = new Set();
  // (for some pages alone: asked only of the elements those pages set in
  // a mode, and of the whole document only where there is one)
  let asked = null;
  if (worked) {
    asked = new Set();
    for (const p of worked)
      for (const line of description.pages[p].lines || [])
        for (const run of line[5]) if (run[5] >= 0 && run[7]) asked.add(run[5]);
  }
  if (!asked || asked.size > 0)
    for (const page of description.pages)
      for (const line of page.lines || [])
        for (const run of line[5]) if (run[5] >= 0 && !run[7] && (!asked || asked.has(run[5]))) twice.add(run[5]);
  const roles = new Map();
  const role_of = element => {
    if (!roles.has(element)) roles.set(element, role(element) ?? null);
    return roles.get(element);
  };
  const seen = new Set();
  // element -> its block on the page before, where that ended within a word
  let divided = new Map();
  return description.pages.map((page, index) => {
    // (a page that is not worked out: what the page behind it goes on
    // from is not known)
    if (worked && !worked.has(index)) { divided = new Map(); return null; }
    const blocks = [];
    let current = null, last = null;
    for (const line of page.lines || []) {
      const read = line_read(page, line, twice);
      const paragraph = line[6] >= 0 ? line[6] : -1;
      if (read.text === '') continue;
      if (current && paragraph >= 0 && current.element === paragraph) {
        current.text += between(last, read) + read.text;
      } else {
        current = { element: paragraph, kind: 'paragraph', text: read.text, continued: paragraph >= 0 && seen.has(paragraph), top: line[1] };
        blocks.push(current);
      }
      current.hyphen = read.hyphen;
      last = read;
    }
    // a word the page before ended in the middle of is read there
    const open = new Map();
    for (const block of blocks) {
      const before = block.continued ? divided.get(block.element) : undefined;
      if (before) {
        const rest = /^\S*/.exec(block.text)[0];
        before.text += rest;
        block.text = block.text.slice(rest.length);
        divided.delete(block.element);
      }
      if (block.element >= 0 && block.hyphen) open.set(block.element, block);
    }
    divided = open;
    // lines of no paragraph set before the first paragraph: after the
    // paragraphs, where they stand under their beginning
    const body = blocks.findIndex(b => b.element >= 0);
    let ordered = blocks;
    if (body > 0) {
      const top = Math.min(...blocks.filter(b => b.element >= 0).map(b => b.top));
      const under = blocks.slice(0, body).filter(b => b.top > top);
      if (under.length > 0) ordered = [...blocks.filter(b => !under.includes(b)), ...under];
    }
    for (const block of ordered) {
      if (block.element >= 0) seen.add(block.element);
      const is = block.element >= 0 ? role_of(block.element) : null;
      if (is && is.heading !== undefined) { block.kind = 'heading'; block.level = is.heading; }
      else if (is && is.item !== undefined) { block.kind = 'item'; block.item = is.item; block.level = is.level ?? 1; }
      else if (is && is.cell !== undefined) { block.kind = 'cell'; block.cell = is.cell; block.row = is.row; block.table = is.table; }
      block.text = block.text.replace(BLANKS, '');
      delete block.top;
      delete block.hyphen;
    }
    // a cell without a line is a cell all the same: where the paragraphs
    // of the page say that one was made for it, before what comes behind
    // it in the document
    const here = new Set(ordered.map(b => b.element));
    for (const [element, , , paragraph] of page.marks || []) {
      if (paragraph !== 1 || here.has(element)) continue;
      here.add(element);
      const is = role_of(element);
      if (!is || is.cell === undefined) continue;
      const block = { element, kind: 'cell', text: '', continued: false, cell: is.cell, row: is.row, table: is.table };
      const at = ordered.findIndex(b => b.element > element);
      if (at < 0) ordered.push(block); else ordered.splice(at, 0, block);
    }
    // what says nothing is no block, but a cell
    return ordered.filter(b => b.text !== '' || b.kind === 'cell');
  });
}

// An element that is read and not shown, whatever the style sheet of its
// page says of it; a line feed in its text is a line of its own.
export function unseen(element) {
  Object.assign(element.style, { position: 'absolute', width: '1px', height: '1px', margin: '0', padding: '0', overflow: 'hidden',
    clipPath: 'inset(50%)', whiteSpace: 'pre-line', pointerEvents: 'none', userSelect: 'none' });
  return element;
}

// The blocks of a page as elements, in the place of whatever `target`
// held: a paragraph a `p`, a heading with its level, the items of a list
// in a list -- one item for the paragraphs of one --, the cells of a table
// in its rows. Nothing of it takes the focus.
export function write_blocks(target, blocks, { document = globalThis.document } = {}) {
  const made = [];
  const make = (tag, attributes = {}, text = null) => {
    const element = document.createElement(tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
    if (text !== null) element.textContent = text;
    return element;
  };
  let list = null, item = null, table = null, row = null, cell = null;
  for (const block of blocks) {
    if (block.kind !== 'item') { list = null; item = null; }
    if (block.kind !== 'cell') { table = null; row = null; cell = null; }
    if (block.kind === 'item') {
      if (!list) { list = make('div', { role: 'list' }); made.push(list); }
      if (!item || item.id !== block.item) {
        item = { id: block.item, element: make('div', block.level > 1 ? { role: 'listitem', 'aria-level': block.level } : { role: 'listitem' }) };
        list.appendChild(item.element);
      }
      item.element.appendChild(make('p', {}, block.text));
    } else if (block.kind === 'cell') {
      if (!table || table.id !== block.table) { table = { id: block.table, element: make('div', { role: 'table' }) }; made.push(table.element); row = null; }
      if (!row || row.id !== block.row) { row = { id: block.row, element: make('div', { role: 'row' }) }; table.element.appendChild(row.element); cell = null; }
      if (!cell || cell.id !== block.cell) { cell = { id: block.cell, element: make('div', { role: 'cell' }) }; row.element.appendChild(cell.element); }
      if (block.text !== '') cell.element.appendChild(make('p', {}, block.text));
    } else if (block.kind === 'heading') made.push(make('div', { role: 'heading', 'aria-level': block.level }, block.text));
    else made.push(make('p', {}, block.text));
  }
  target.replaceChildren(...made);
  return made;
}
