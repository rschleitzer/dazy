// tests/web/blocks.mjs -- what a page says to whoever cannot see it: its
// text block by block (web/blocks.mjs), and the elements a view writes of
// it beside its canvases.
//
//   node blocks.mjs <core-dir> <engine-dir> <data-dir>
//     core-dir     core.wasm, core.mjs, editor.mjs, blocks.mjs, ... (web/build.sh)
//     engine-dir   engine.wasm, engine.mjs, library.mjs, wasi.mjs
//     data-dir     tests/data
//
// A browser is not needed: the view runs over the elements of elements.mjs
// and a pages.mjs that draws nothing, as in reading.mjs.
//
// Checked:
//  - the letter: the blocks of its pages, read one after the other, are
//    its paragraphs -- every character of the document once, in the order
//    of the document, and the mark of an item where the stylesheet puts it;
//  - a document made for it: a heading, a paragraph the page breaks at
//    white space, at soft hyphens, behind hyphens of its own and where it
//    breaks the line itself, items of lists with paragraphs and a list in
//    them, a table with a cell without content, a paragraph that goes over
//    the page; a running head (read once, with the paragraph it is of) and
//    a footer (read after the paragraphs); a head that is set in the header
//    only (read there);
//  - page descriptions written here: a page that ends in the middle of a
//    word, a line broken between two elements, lines of no paragraph above
//    and under the paragraphs, a cell the engine made no line for, text
//    that says nothing;
//  - the elements: a paragraph, a heading and its level, a list, its items
//    and how deep they are, a table, its rows and cells; none of them is
//    seen, none takes a key;
//  - the view: every page a group with its name and its blocks, with what
//    the editor's lists and table and the option `roles` say of them;
//    after a key only the page that says something else is written anew --
//    at once, or a while after the last of several keys.
import { readFileSync, mkdtempSync, copyFileSync, writeFileSync, rmSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL, fileURLToPath } from 'node:url';
import process from 'node:process';
import { Element } from './elements.mjs';

const [core_dir, engine_dir, data] = process.argv.slice(2).map(p => resolve(p));
if (!data) {
  console.log('usage: node blocks.mjs <core-dir> <engine-dir> <data-dir>');
  process.exit(2);
}
const load = (dir, name) => import(pathToFileURL(join(dir, name)).href);
const { Core } = await load(core_dir, 'core.mjs');
const core_wasi = await load(core_dir, 'wasi.mjs');
const { Engine } = await load(engine_dir, 'engine.mjs');
const { Editor, prolog_of } = await load(core_dir, 'editor.mjs');
const engine_wasi = await load(engine_dir, 'wasi.mjs');

// the view and the blocks of this repository, beside a pages.mjs that draws nothing
const here = dirname(fileURLToPath(import.meta.url));
const stage = mkdtempSync(join(tmpdir(), 'dazy-blocks-'));
copyFileSync(join(here, '..', '..', 'web', 'view.mjs'), join(stage, 'view.mjs'));
copyFileSync(join(here, '..', '..', 'web', 'blocks.mjs'), join(stage, 'blocks.mjs'));
writeFileSync(join(stage, 'pages.mjs'), 'export const load_fonts = async () => [];\nexport const load_images = async () => [];\nexport const draw_page = () => {};\n');
process.on('exit', () => rmSync(stage, { recursive: true, force: true }));
const { View } = await load(stage, 'view.mjs');
const { page_blocks, write_blocks, unseen } = await load(stage, 'blocks.mjs');

const failures = [];
const fail = text => { if (failures.length < 12) failures.push(text); };
let checks = 0;
const check = (ok, text) => { checks++; if (!ok) fail(text); };
const show = value => JSON.stringify(value);

const declaration = readFileSync(join(data, 'xml.dcl'));
const handles = JSON.parse(readFileSync(join(data, 'letter.json'), 'utf8'));
const core_module = await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm')));
const engine_module = await WebAssembly.compile(readFileSync(join(engine_dir, 'engine.wasm')));

async function editor_of(name, text, dtd, stylesheet, options) {
  const core = new Core(core_module, { cwd: '/work', files: new core_wasi.MemoryFiles({ '/work/xml.dcl': declaration, [`/work/${name}.dtd`]: dtd, [`/work/${name}.xml`]: text }) });
  const engine = new Engine(engine_module, { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work',
    files: new engine_wasi.MemoryFiles({ '/work/xml.dcl': declaration, [`/work/${name}.dtd`]: dtd, [`/work/${name}.dsl`]: stylesheet }) });
  const editor = new Editor({ core, engine, prolog: prolog_of(text), stylesheet: `${name}.dsl`, declaration: 'xml.dcl', ...options });
  if ((await editor.open(`${name}.xml`)).status !== 0) fail(`the editor does not open the ${name}`);
  return { core, editor };
}
// the names of the elements of a document and what each is in, by their indexes
async function named(core) {
  const names = [], parents = [];
  for (let i = 0, n = await core.elements(); i < n; i++) {
    const node = await core.element_node(i);
    names.push(await core.name(node));
    parents.push(await core.element_index(await core.parent(node)));
  }
  return { names, parents };
}
const SHY = String.fromCodePoint(0xAD), NBSP = String.fromCodePoint(0xA0), BULLET = String.fromCodePoint(0x2022);
const squeezed = text => text.replace(/\s+/g, '');
// the blocks of all pages, and of an element its texts page by page
const all = pages => pages.flat();
const texts_of = (pages, element) => all(pages).filter(b => b.element === element).map(b => b.text);

// ---- the letter ----
let letter_blocks = 0, letter_pages = 0;
{
  const letter = readFileSync(join(data, 'letter.xml'), 'utf8');
  const { core, editor } = await editor_of('letter', letter, readFileSync(join(data, 'letter.dtd')), readFileSync(join(data, 'letter.dsl')), handles);
  const plain = xml => xml.replace(/<br\/>/g, '\n').replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  // what the letter's paragraphs say, read from its text with other means; the mark of an item is the stylesheet's
  const expected = Array.from(letter.matchAll(/<(head|p|item)\b([^>]*)>([\s\S]*?)<\/\1>/g), m => (m[1] === 'item' ? /mark="([^"]*)"/.exec(m[2])[1] + '. ' : '') + plain(m[3]));
  const pages = page_blocks(editor.description);
  letter_pages = pages.length;
  letter_blocks = all(pages).length;
  check(pages.length === editor.description.pages.length, `${pages.length} pages of blocks for ${editor.description.pages.length} pages`);
  const { names } = await named(core);
  // the paragraphs in the order they are read, each with its texts page by page
  const order = [];
  for (const block of all(pages)) if (!order.includes(block.element)) order.push(block.element);
  check(show(order) === show(order.slice().sort((a, b) => a - b)) && order.every(e => e >= 0), `the paragraphs are read in the order ${show(order)}, not the document's`);
  check(show(order.map(e => names[e])) === show(Array.from(letter.matchAll(/<(head|p|item)\b/g), m => m[1])), `the paragraphs read are ${show(order.map(e => names[e]))}`);
  const read = order.map(e => texts_of(pages, e));
  check(show(read.map(parts => parts.join(' ').replace(/\s+/g, ' '))) === show(expected.map(t => t.replace(/\s+/g, ' '))), `the letter is read as ${show(read)}, and has ${show(expected)}`);
  // (a paragraph that is on one page is its text as it is, a line the document breaks a line of its own)
  read.forEach((parts, i) => { if (parts.length === 1) check(parts[0] === expected[i], `the paragraph ${i} is read as ${show(parts[0])}, and is ${show(expected[i])}`); });
  check(read.some(parts => parts.length === 1 && parts[0].includes('\n')), 'no paragraph of the letter is read with a line of its own where the document breaks it');
  check(squeezed(all(pages).map(b => b.text).join('')) === squeezed(expected.join('')), 'the characters of the letter are not read once each, in its order');
  check(all(pages).every(b => b.kind === 'paragraph' && b.level === undefined), `blocks nobody said anything of are ${show(all(pages).map(b => b.kind))}`);
  // continued: on a page behind the one the paragraph began on
  const before = new Set();
  pages.forEach((blocks, p) => {
    for (const b of blocks) check(b.continued === before.has(b.element), `on page ${p} the paragraph ${b.element} is ${b.continued ? '' : 'not '}said to go on from a page before`);
    for (const b of blocks) before.add(b.element);
  });
  // every block has what a block has, and no more
  check(all(pages).every(b => show(Object.keys(b).sort()) === show(['continued', 'element', 'kind', 'text'])), `a block is ${show(Object.keys(all(pages)[0]))}`);
}

// ---- a document made for it ----
const sheet_dtd = `<!ELEMENT sheet (title, (p|ul|table|note)*)>
<!ELEMENT title (#PCDATA)>
<!ELEMENT p (#PCDATA|b|br)*>
<!ELEMENT b (#PCDATA)>
<!ELEMENT br EMPTY>
<!ELEMENT ul (li+)>
<!ELEMENT li (p|ul)+>
<!ELEMENT table (row+)>
<!ELEMENT row (cell+)>
<!ELEMENT cell (#PCDATA|b)*>
<!ELEMENT note (#PCDATA)>
`;
// (the head of the page: the title once more, in a mode, or -- `only` -- the title there alone)
const sheet_dsl = only => `<!DOCTYPE style-sheet PUBLIC "-//James Clark//DTD DSSSL Style Sheet//EN">
<style-sheet>
<style-specification>
<style-specification-body>
(element sheet
  (make simple-page-sequence
    page-width: 120mm page-height: 150mm
    left-margin: 12mm right-margin: 12mm top-margin: 12mm bottom-margin: 12mm
    center-header: (with-mode running (process-first-descendant "title"))
    right-footer: (make sequence (literal "Sheet ") (page-number-sosofo))
    font-family-name: "Helvetica" font-size: 10pt line-spacing: 13pt
    (process-children)))
(mode running (element title (process-children)))
(element title ${only ? '(empty-sosofo)' : '(make paragraph font-size: 14pt line-spacing: 18pt space-after: 6pt (process-children))'})
(element p (make paragraph space-after: 5pt (process-children)))
(element b (make sequence font-weight: 'bold (process-children)))
(element br (make paragraph-break))
(element ul (process-children))
(element li (process-children))
(element (li p)
  (make paragraph start-indent: (if (node-list-empty? (ancestor "li" (parent (parent (current-node))))) 8mm 16mm) space-after: 2pt
    (if (= (child-number) 1) (literal "\\U-2022; ") (empty-sosofo))
    (process-children)))
(element table (make table space-after: 5pt (process-children)))
(element row (make table-row (process-children)))
(element cell
  (make table-cell
    (make paragraph start-indent: 1mm end-indent: 1mm (process-children))))
(element note (make paragraph (process-children)))
</style-specification-body>
</style-specification>
</style-sheet>
`;
const words = n => Array.from({ length: n }, (_, i) => `word${i + 1}`).join(' ');
const long = `It goes on and on to the end of the line and is broken there at a counter${SHY}demon${SHY}strations inter${SHY}nation${SHY}ali${SHY}zation un${SHY}charac${SHY}teris${SHY}tically well-known self-evident state-of-the-art mother-in-law twenty-one.`;
const sheet_xml = `<?xml version="1.0"?>
<!DOCTYPE sheet SYSTEM "sheet.dtd">
<sheet><title>Greetings</title>
<p>First line,<br/>second <b>line</b>.</p>
<p>${long}</p>
<ul><li><p>one</p><p>more of one</p><ul><li><p>inner</p></li></ul></li><li><p>two</p></li></ul>
<table><row><cell>alpha</cell><cell><b>beta</b></cell></row><row><cell>gamma</cell><cell/></row></table>
<note>${words(150)}</note>
<p>Last.</p></sheet>`;
const sheet_handles = { paragraph: 'p', line_break: 'br', lists: { bullets: { list: 'ul', item: 'li' } }, table: { table: 'table', row: 'row', cell: 'cell' } };
let sheet_editor = null, sheet_core = null;
{
  const { core, editor } = await editor_of('sheet', sheet_xml, sheet_dtd, sheet_dsl(false), sheet_handles);
  sheet_editor = editor; sheet_core = core;
  const { names, parents } = await named(core);
  const role = e => (names[e] === 'title' ? { heading: 1 }
    : names[parents[e]] === 'li' ? { item: parents[e], level: names[parents[parents[parents[e]]]] === 'li' ? 2 : 1 }
      : names[e] === 'cell' ? { cell: e, row: parents[e], table: parents[parents[e]] } : null);
  const pages = page_blocks(editor.description, { role });
  check(pages.length >= 2, `the document made for it has ${pages.length} pages`);
  const first = pages[0];
  const at = name => names.indexOf(name);
  // the head: the title, once -- in the header it is on the page a second time
  check(first[0].kind === 'heading' && first[0].level === 1 && first[0].text === 'Greetings' && all(pages).filter(b => b.text.includes('Greetings')).length === 1,
    `the title is read as ${show(all(pages).filter(b => b.text.includes('Greetings')))}`);
  // the footer: behind the paragraphs of its page, on every page
  pages.forEach((blocks, p) => check(blocks[blocks.length - 1].text === `Sheet ${p + 1}` && blocks[blocks.length - 1].element === -1 && blocks.filter(b => b.element === -1).length === 1,
    `page ${p} ends with ${show(blocks[blocks.length - 1])}, lines of no paragraph: ${blocks.filter(b => b.element === -1).length}`));
  // a line the document breaks is a line; an element in the paragraph is its text
  check(first[1].kind === 'paragraph' && first[1].text === 'First line,\nsecond line.', `the paragraph with a line break is read as ${show(first[1])}`);
  // lines the page broke: a blank at white space, nothing where a word was divided, nothing behind a hyphen of the document's
  const expected = long.replaceAll(SHY, '');
  check(first[2].text === expected, `the paragraph the page broke is read as ${show(first[2].text)}, and is ${show(expected)}`);
  // (and the page did break it at a soft hyphen: the engine's hyphen is on the page)
  check(editor.description.pages[0].lines.some(l => l[6] === first[2].element && l[5].length > 1 && l[5][l[5].length - 1][5] < 0), 'the page breaks no line of the paragraph at a soft hyphen: nothing is checked of it');
  // the items: paragraphs of one item with its id, the inner item deeper, the stylesheet's mark read
  const items = all(pages).filter(b => b.kind === 'item');
  check(show(items.map(b => [b.text, b.level, names[b.item]])) === show([[`${BULLET} one`, 1, 'li'], ['more of one', 1, 'li'], [`${BULLET} inner`, 2, 'li'], [`${BULLET} two`, 1, 'li']])
    && items[0].item === items[1].item && new Set(items.map(b => b.item)).size === 3, `the items are read as ${show(items)}`);
  // the cells: by rows, the cell without content a cell that says nothing (this stylesheet sets nothing in it: the page has no line of it)
  const cells = all(pages).filter(b => b.kind === 'cell');
  check(show(cells.map(b => b.text)) === show(['alpha', 'beta', 'gamma', '']) && cells[0].row === cells[1].row && cells[2].row === cells[3].row && cells[0].row !== cells[2].row
    && new Set(cells.map(b => b.table)).size === 1 && new Set(cells.map(b => b.cell)).size === 4, `the cells are read as ${show(cells)}`);
  // the paragraph that goes over the page: its words once, the part on the next page said to go on
  const note = at('note'), parts = all(pages).filter(b => b.element === note);
  check(parts.length >= 2 && parts.map(b => b.text).join(' ') === words(150) && !parts[0].continued && parts.slice(1).every(b => b.continued), `the paragraph over the pages is read in ${parts.length} parts: ${show(parts.map(b => [b.continued, b.text.slice(0, 12), b.text.slice(-8)]))}`);
  // everything once, in the order of the document
  const document_text = sheet_xml.slice(sheet_xml.indexOf('<sheet>')).replace(/<[^>]*>/g, ' ').replaceAll(SHY, '');
  const read = all(pages).filter(b => b.element >= 0).map(b => b.text).join(' ').replaceAll(BULLET, '');
  check(squeezed(read) === squeezed(document_text), 'the characters of the document made for it are not read once each, in its order');
  // without a role every block is a paragraph, with the same text
  const bare = page_blocks(editor.description);
  check(show(all(bare).map(b => b.text)) === show(all(pages).map(b => b.text).filter(t => t !== '')) && all(bare).every(b => b.kind === 'paragraph'),
    'without anything said of its elements the document is not read as paragraphs with the same text');
  // some pages alone (`only`): each says what it says with all of them
  // worked out -- the paragraph over the pages, the word divided at the
  // end of one, the title read once --, and of the others only the two
  // beside it are worked out
  let apart = 0;
  for (let p = 0; p < pages.length; p++) {
    const some = page_blocks(editor.description, { role, only: new Set([p]) });
    if (show(some[p]) !== show(pages[p])) apart++;
    if (some.some((blocks, q) => (blocks === null) !== (q < p - 1 || q > p + 1))) apart++;
  }
  const two = page_blocks(editor.description, { role, only: new Set([0, pages.length - 1]) });
  check(apart === 0 && pages.length >= 2 && show(two[0]) === show(pages[0]) && show(two[pages.length - 1]) === show(pages[pages.length - 1]),
    `a page asked for alone says what it says among all ${pages.length}, and only the pages beside it are worked out with it: ${apart} not`);
}
{
  // the title in the header only: read there, where it is on the page -- on every page it is on
  const { editor } = await editor_of('sheet', sheet_xml, sheet_dtd, sheet_dsl(true), sheet_handles);
  const pages = page_blocks(editor.description);
  pages.forEach((blocks, p) => check(blocks[0].text === 'Greetings' && blocks[0].element === -1 && blocks[blocks.length - 1].text === `Sheet ${p + 1}`,
    `with the title in the header only, page ${p} begins with ${show(blocks[0])} and ends with ${show(blocks[blocks.length - 1])}`));
}

// ---- page descriptions written here ----
// a text operation of a page says its text ([6]); a run is [x, width, op, char, count, element, offset, mode], a line [x, top, width, height, baseline, runs, paragraph]
function written(pages) {
  return { format: 'canvas', version: 1, fonts: [], images: [], pages: pages.map(({ lines, marks = [] }) => {
    const ops = [];
    return { width: 100000, height: 100000, ops, marks, lines: lines.map(([top, paragraph, ...pieces]) => {
      let x = 0;
      const runs = pieces.map(([text, element, offset, mode]) => {
        const count = Array.from(text ?? ' ').length;
        const run = text === null ? [x, 1000, -1, 0, 1, element, offset] : [x, count * 1000, ops.push(['text', x, top, 0, 10, '#000', text, [], 0]) - 1, 0, count, element, offset];
        if (mode) run.push(mode);
        x += count * 1000;
        return run;
      });
      return [0, top, x, 1000, top + 800, runs, paragraph];
    }) };
  }) };
}
let written_cases = 0;
{
  const texts = (description, options) => page_blocks(description, options).map(blocks => blocks.map(b => b.text));
  const expect = (description, expected, what, options) => { written_cases++; const got = texts(description, options); check(show(got) === show(expected), `${what}: read as ${show(got)}, not ${show(expected)}`); };
  // a page that ends in the middle of a word: the word is read whole, on the page before
  const divided = written([
    { lines: [[10, 5, ['The', 5, 0], [null, 5, 3], ['inter', 5, 4], ['-', -1, 0]]] },
    { lines: [[10, 5, ['national', 5, 10], [null, 5, 18], ['rest', 5, 19]]] }]);
  expect(divided, [['The international'], ['rest']], 'a word divided over two pages');
  check(page_blocks(divided)[1][0].continued && !page_blocks(divided)[0][0].continued, 'the part on the second page is not said to go on');
  expect(divided, [['The international'], ['rest']], 'a word divided over two pages, the first asked for alone', { only: new Set([0]) });
  expect(divided, [['The international'], ['rest']], 'a word divided over two pages, the second asked for alone', { only: new Set([1]) });
  // ... and where the next page has only the rest of the word, it has no block
  expect(written([{ lines: [[10, 5, ['inter', 5, 0], ['-', -1, 0]]] }, { lines: [[10, 5, ['national', 5, 6]]] }]), [['international'], []], 'a word divided over two pages, the second with nothing else');
  // ... and only the page behind takes part: a paragraph that turns up again later is not given what an earlier page lacked
  expect(written([{ lines: [[10, 5, ['inter', 5, 0], ['-', -1, 0]]] }, { lines: [[10, 6, ['other', 6, 0]]] }, { lines: [[10, 5, ['x', 5, 9], [null, 5, 10], ['rest', 5, 11]]] }]),
    [['inter'], ['other'], ['x rest']], 'a word divided at the end of a page, and its paragraph not on the next');
  // a hyphen of the stylesheet's that is no end of a line, and one the document has at the end of a line
  expect(written([{ lines: [[10, 5, ['-', -1, 0], [null, -1, 0], ['item', 5, 0]], [20, 5, ['next', 5, 5]]] }]), [['- item next']], 'a hyphen the stylesheet puts before the text');
  expect(written([{ lines: [[10, 5, ['a', 5, 0], ['-', -1, 0], ['b', 5, 1]], [20, 5, ['c', 5, 3]]] }]), [['a-b c']], 'a hyphen the stylesheet puts between two pieces');
  expect(written([{ lines: [[10, 5, ['-', -1, 0]], [20, 5, ['x', 5, 0]]] }]), [['- x']], 'a hyphen of the stylesheet alone in its line');
  expect(written([{ lines: [[10, 5, ['well-', 5, 0]], [20, 5, ['known', 5, 5]]] }]), [['well-known']], 'a line broken behind a hyphen of the document');
  expect(written([{ lines: [[10, 5, ['either/', 5, 0]], [20, 5, ['or', 5, 7]]] }]), [['either/or']], 'a line broken behind a stroke');
  // white space the page has not: a blank; no character between: the document breaks the line
  expect(written([{ lines: [[10, 5, ['one', 5, 0]], [20, 5, ['two', 5, 4]]] }]), [['one two']], 'a line broken at white space');
  expect(written([{ lines: [[10, 5, ['one', 5, 0]], [20, 5, ['two', 5, 3]]] }]), [['one\ntwo']], 'a line the document breaks');
  // a line that ends in one element and goes on in another: a blank
  expect(written([{ lines: [[10, 5, ['one', 6, 0]], [20, 5, ['two', 5, 0]]] }]), [['one two']], 'a line broken between two elements');
  // a blank the line has, and a piece of no character
  expect(written([{ lines: [[10, 5, ['a', 5, 0], [null, 5, 1], ['b', 5, 2], ['', 5, 3], ['c', 5, 3]]] }]), [['a bc']], 'a blank and a piece without a character');
  // two paragraphs, and the same paragraph twice with another between (never joined over it)
  expect(written([{ lines: [[10, 5, ['one', 5, 0]], [20, 6, ['two', 6, 0]], [30, 5, ['three', 5, 4]]] }]), [['one', 'two', 'three']], 'a paragraph, another, the first again');
  // lines of no paragraph before the first paragraph: above it they stay, under it they are read after the paragraphs -- in their order
  expect(written([{ lines: [[1, -1, ['head', -1, 0]], [90, -1, ['foot', -1, 0]], [95, -1, ['last', -1, 0]], [10, 5, ['text', 5, 0]], [20, 6, ['more', 6, 0]]] }]),
    [['head', 'text', 'more', 'foot', 'last']], 'a header and two lines of a footer');
  // ... a line of no paragraph among the paragraphs stays where it was set, with a header before them too
  expect(written([{ lines: [[1, -1, ['head', -1, 0]], [10, 5, ['text', 5, 0]], [50, -1, ['aside', -1, 0]], [20, 6, ['more', 6, 0]]] }]), [['head', 'text', 'aside', 'more']], 'a header, and a line of no paragraph among the paragraphs');
  // ... also without one, and a page without a paragraph is read as it was set
  expect(written([{ lines: [[10, 5, ['text', 5, 0]], [90, -1, ['aside', -1, 0]], [20, 6, ['more', 6, 0]]] }, { lines: [[90, -1, ['foot', -1, 0]], [1, -1, ['head', -1, 0]]] }]),
    [['text', 'aside', 'more'], ['foot', 'head']], 'a line of no paragraph among the paragraphs, and a page without one');
  // text in a mode: a second time it is not read, alone it is
  expect(written([{ lines: [[1, -1, ['Title', 5, 0, 1]], [10, 5, ['Title', 5, 0]]] }, { lines: [[1, -1, ['Title', 5, 0, 1]], [1, -1, ['Other', 7, 0, 1]]] }]), [['Title'], ['Other']], 'text set in a mode');
  // what says nothing is no block: white space alone, a blank that cannot be broken at -- but a cell is
  const blank = written([{ lines: [[10, 5, [NBSP, -1, 0]], [20, 6, [null, 6, 0]], [30, 7, [NBSP, -1, 0]], [40, 8, ['x', 8, 0]]] }]);
  expect(blank, [['x']], 'paragraphs of white space');
  expect(blank, [['', 'x']], 'a cell of white space', { role: e => (e === 7 ? { cell: 7, row: 1, table: 0 } : null) });
  // a cell the engine made no line for is a cell where the paragraphs of the page say that it is one, in the order of the document
  const cells = written([{ marks: [[4, 0, 10, 1], [5, 50, 10, 1], [6, 0, 20, 1], [7, 50, 20, 1], [9, 0, 30, 1], [3, 0, 10, 0]],
    lines: [[10, 4, ['a', 4, 0]], [20, 6, ['c', 6, 0]], [20, 7, ['d', 7, 0]]] }]);
  // (the element 3 would be a cell too, were it asked: but no paragraph was made for it; the element 9 is a heading without a line, and nothing)
  const cell = e => (e >= 3 && e <= 7 ? { cell: e, row: e < 6 ? 2 : 3, table: 1 } : e === 9 ? { heading: 1 } : null);
  expect(cells, [['a', '', 'c', 'd']], 'a cell without a line', { role: cell });
  check(show(page_blocks(cells, { role: cell })[0].map(b => [b.kind, b.element, b.row])) === show([['cell', 4, 2], ['cell', 5, 2], ['cell', 6, 3], ['cell', 7, 3]]), `the cells are ${show(page_blocks(cells, { role: cell })[0])}`);
  expect(cells, [['a', 'c', 'd']], 'paragraphs without a line that are no cells');
  // what is said of an element is asked once, and never of what is no element
  const asked = [];
  page_blocks(written([{ lines: [[1, -1, ['head', -1, 0]], [10, 5, ['a', 5, 0]], [20, 6, ['b', 6, 0]], [30, 5, ['c', 5, 2]]] }, { lines: [[10, 5, ['d', 5, 4]]] }]), { role: e => { asked.push(e); return null; } });
  check(show(asked) === show([5, 6]), `what the elements are was asked for ${show(asked)}`);
  // the kinds, each with what it has
  const kinds = page_blocks(written([{ lines: [[10, 5, ['h', 5, 0]], [20, 6, ['i', 6, 0]], [30, 7, ['c', 7, 0]], [40, 8, ['p', 8, 0]]] }]),
    { role: e => [{ heading: 3 }, { item: 'x' }, { cell: 'c', row: 'r', table: 't' }, null][e - 5] })[0];
  check(show(kinds) === show([{ element: 5, kind: 'heading', text: 'h', continued: false, level: 3 }, { element: 6, kind: 'item', text: 'i', continued: false, item: 'x', level: 1 },
    { element: 7, kind: 'cell', text: 'c', continued: false, cell: 'c', row: 'r', table: 't' }, { element: 8, kind: 'paragraph', text: 'p', continued: false }]), `the kinds of blocks are ${show(kinds)}`);
  // a description without lines (a page set without origins) says nothing, and breaks nothing
  check(show(page_blocks({ pages: [{ ops: [] }, { ops: [], lines: [] }] })) === '[[],[]]', 'a page without lines is not read as nothing');
}

// ---- the elements ----
// an element as what it is: its tag or role, its level, its text or what is in it
const told = e => {
  const role = e.getAttribute('role'), level = e.getAttribute('aria-level');
  const name = (role ?? e.tag) + (level ? ` ${level}` : '');
  return e.children.length > 0 ? [name, e.children.map(told)] : [name, e.textContent];
};
{
  const blocks = [
    { element: 1, kind: 'heading', text: 'Title', continued: false, level: 2 },
    { element: 2, kind: 'paragraph', text: 'One\ntwo', continued: false },
    { element: 3, kind: 'item', text: 'a', continued: false, item: 30, level: 1 },
    { element: 4, kind: 'item', text: 'a more', continued: false, item: 30, level: 1 },
    { element: 5, kind: 'item', text: 'inner', continued: false, item: 50, level: 2 },
    { element: 6, kind: 'item', text: 'b', continued: false, item: 60, level: 1 },
    { element: 7, kind: 'paragraph', text: 'Between', continued: false },
    { element: 8, kind: 'item', text: 'c', continued: false, item: 60, level: 1 },
    { element: 9, kind: 'cell', text: 'x', continued: false, cell: 90, row: 1, table: 0 },
    { element: 10, kind: 'cell', text: 'x more', continued: false, cell: 90, row: 1, table: 0 },
    { element: 11, kind: 'cell', text: '', continued: false, cell: 110, row: 1, table: 0 },
    { element: 12, kind: 'cell', text: 'y', continued: false, cell: 120, row: 2, table: 0 },
    { element: 13, kind: 'cell', text: 'z', continued: false, cell: 130, row: 3, table: 9 },
    { element: 14, kind: 'paragraph', text: 'After', continued: false },
    { element: 15, kind: 'cell', text: 'w', continued: false, cell: 150, row: 3, table: 9 },
  ];
  const target = new Element('div');
  target.appendChild(new Element('p'));
  const made = write_blocks(target, blocks);
  const expected = [['heading 2', 'Title'], ['p', 'One\ntwo'],
    ['list', [['listitem', [['p', 'a'], ['p', 'a more']]], ['listitem 2', [['p', 'inner']]], ['listitem', [['p', 'b']]]]],
    ['p', 'Between'], ['list', [['listitem', [['p', 'c']]]]],
    ['table', [['row', [['cell', [['p', 'x'], ['p', 'x more']]], ['cell', '']]], ['row', [['cell', [['p', 'y']]]]]]],
    ['table', [['row', [['cell', [['p', 'z']]]]]]], ['p', 'After'], ['table', [['row', [['cell', [['p', 'w']]]]]]]];
  check(show(target.children.map(told)) === show(expected) && made.length === target.children.length, `the elements of the blocks are ${show(target.children.map(told))}`);
  // nothing of it takes a key or the focus
  const every = e => [e, ...e.children.flatMap(every)];
  check(every(target).every(e => e.listeners.size === 0 && e.getAttribute('tabindex') === null && e.tag !== 'a' && e.tag !== 'button'), 'an element of the blocks listens or can have the focus');
  // written anew, what was there is gone
  write_blocks(target, [blocks[1]]);
  check(show(target.children.map(told)) === show([['p', 'One\ntwo']]), `written anew, the elements are ${show(target.children.map(told))}`);
  write_blocks(target, []);
  check(target.children.length === 0, 'written with nothing, the element still has something');
  // read and not seen: out of the way of the pointer, a line feed a line
  const hidden = unseen(new Element('div'));
  check(hidden.style.position === 'absolute' && hidden.style.width === '1px' && hidden.style.height === '1px' && hidden.style.overflow === 'hidden' && hidden.style.clipPath === 'inset(50%)'
    && hidden.style.whiteSpace === 'pre-line' && hidden.style.pointerEvents === 'none' && hidden.style.display === undefined && hidden.style.visibility === undefined,
    `an element nobody sees is styled ${show(hidden.style)}`);
}

// ---- the view ----
const settle = async view => { do { await view.busy; } while (view.waiting > 0); };
const key = (view, name, more = {}) => view.input.tell('keydown', { key: name, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...more });
function put(input, text) {
  input.text = input.text.slice(0, input.selectionStart) + text + input.text.slice(input.selectionEnd);
  input.selectionStart = input.selectionEnd = input.selectionStart + text.length;
}
const type = (view, text) => { put(view.input, text); view.input.tell('input'); };
const sheets = container => container.children.filter(c => c.className === 'dazy-page');
const blocks_of = frame => frame.children.find(c => c.className === 'dazy-blocks');
let view_pages = 0, waited = 0;
{
  const editor = sheet_editor, core = sheet_core;
  // a view that is told nothing of the title reads it as a paragraph; lists and table it knows from the editor
  const plain = new Element('div');
  const plain_view = new View(editor, plain, { blocks_wait: 0 });
  await plain_view.refresh();
  const plain_first = blocks_of(sheets(plain)[0]).children.map(told);
  check(show(plain_first[0]) === show(['p', 'Greetings']) && plain_first.some(e => e[0] === 'list') && plain_first.some(e => e[0] === 'table'), `without roles the first page says ${show(plain_first)}`);
  // ... and `roles` says what the editor does not know, or otherwise than it: the notes items, the cells none
  const other = new Element('div');
  const other_view = new View(editor, other, { blocks_wait: 0, roles: { note: 'item', cell: null } });
  await other_view.refresh();
  const other_all = sheets(other).flatMap(f => blocks_of(f).children.map(told));
  check(!other_all.some(e => e[0] === 'table') && other_all.filter(e => e[0] === 'list').length >= 2 && other_all.some(e => e[0] === 'p' && e[1] === 'alpha'), `with roles of its own the view says ${show(other_all.map(e => e[0]))}`);
  // (the view that is typed into is made last: the editor tells one view that it has set a page)
  const container = new Element('div');
  const view = new View(editor, container, { blocks_wait: 0, page_label: (page, pages) => `Sheet ${page}/${pages}`, roles: { title: { heading: 1 } } });
  await editor.document_edge(false);
  await view.refresh();
  const frames = sheets(container);
  view_pages = frames.length;
  // a page: a group with its name, its canvas hidden from whoever reads the screen, and beside it what it says
  check(frames.length === editor.description.pages.length && frames.every((f, i) => f.getAttribute('role') === 'group' && f.getAttribute('aria-label') === `Sheet ${i + 1}/${frames.length}`
    && f.children.find(c => c.tag === 'canvas').getAttribute('aria-hidden') === 'true' && blocks_of(f) && blocks_of(f).style.clipPath === 'inset(50%)'),
    `the pages of the view are ${show(frames.map(f => [f.getAttribute('role'), f.getAttribute('aria-label'), f.children.map(c => c.tag + '.' + c.className)]))}`);
  // what the editor knows of lists and tables and what `roles` says of the title, with no more said
  const { names, parents } = await named(core);
  const nodes = [];
  for (let i = 0; i < names.length; i++) nodes.push(await core.element_node(i));
  const role = e => (names[e] === 'title' ? { heading: 1 }
    : names[parents[e]] === 'li' ? { item: nodes[parents[e]], level: names[parents[parents[parents[e]]]] === 'li' ? 2 : 1 }
      : names[e] === 'cell' ? { cell: nodes[e], row: nodes[parents[e]], table: nodes[parents[parents[e]]] } : null);
  const expected = page_blocks(editor.description, { role });
  frames.forEach((f, i) => {
    const target = new Element('div');
    write_blocks(target, expected[i]);
    check(show(blocks_of(f).children.map(told)) === show(target.children.map(told)), `page ${i} of the view says ${show(blocks_of(f).children.map(told))}, its blocks are ${show(target.children.map(told))}`);
  });
  const first = blocks_of(frames[0]).children.map(told);
  check(show(first[0]) === show(['heading 1', 'Greetings']) && first.some(e => e[0] === 'list' && e[1].length === 3 && e[1][1][0] === 'listitem 2' && e[1][0][1].length === 2)
    && first.some(e => e[0] === 'table' && e[1].length === 2 && e[1].every(row => row[0] === 'row' && row[1].length === 2) && show(e[1][1][1][1]) === show(['cell', ''])),
    `the first page of the view says ${show(first)}`);
  // nothing of what the pages say takes a key: the text area has them
  const every = e => [e, ...e.children.flatMap(every)];
  check(frames.every(f => every(blocks_of(f)).every(e => e.listeners.size === 0 && e.getAttribute('tabindex') === null)), 'an element of what a page says listens or can have the focus');

  // a key: the page that says something else is written anew, the others are left
  const before = frames.map(f => blocks_of(f).replaced);
  await editor.document_edge(false);
  await view.refresh();
  check(show(frames.map(f => blocks_of(f).replaced)) === show(before), 'a step of the caret writes what the pages say anew');
  type(view, 'X');
  await settle(view);
  const after = frames.map(f => blocks_of(f).replaced);
  check(after[0] === before[0] + 1 && after.slice(1).every((n, i) => n === before[i + 1]) && show(told(blocks_of(frames[0]).children[0])) === show(['heading 1', 'XGreetings']),
    `after a character typed into the title the pages were written anew ${show(after.map((n, i) => n - before[i]))} times, and the first begins with ${show(told(blocks_of(frames[0]).children[0]))}`);
  key(view, 'z', { ctrlKey: true });
  await settle(view);
  check(show(told(blocks_of(frames[0]).children[0])) === show(['heading 1', 'Greetings']) && blocks_of(frames[0]).replaced === before[0] + 2, 'taken back, the page does not say what it said');

  // a view that waits: nothing is written with the key, and once for several keys
  const slow = new Element('div');
  const slow_view = new View(editor, slow, { blocks_wait: 150, roles: { title: { heading: 1 } } });
  await slow_view.refresh();
  const slow_frames = sheets(slow);
  check(slow_frames.every(f => blocks_of(f).children.length === 0 && blocks_of(f).replaced === 0), 'a view that waits writes what its pages say at once');
  const sleep = ms => new Promise(done => setTimeout(done, ms));
  await sleep(400);
  await settle(slow_view);
  check(slow_frames.every(f => blocks_of(f).replaced === 1) && show(told(blocks_of(slow_frames[0]).children[0])) === show(['heading 1', 'Greetings']), `after its wait the view has written its pages ${show(slow_frames.map(f => blocks_of(f).replaced))} times`);
  await editor.document_edge(false);
  await slow_view.refresh();
  for (const c of 'abc') { type(slow_view, c); await settle(slow_view); }
  check(blocks_of(slow_frames[0]).replaced === 1 && show(told(blocks_of(slow_frames[0]).children[0])) === show(['heading 1', 'Greetings']), 'a view that waits writes with every key');
  await sleep(400);
  await settle(slow_view);
  waited = blocks_of(slow_frames[0]).replaced - 1;
  check(waited === 1 && slow_frames.slice(1).every(f => blocks_of(f).replaced === 1) && show(told(blocks_of(slow_frames[0]).children[0])) === show(['heading 1', 'abcGreetings']),
    `after three keys and its wait the view has written its first page ${waited} times more, the others ${show(slow_frames.slice(1).map(f => blocks_of(f).replaced - 1))}; it begins with ${show(told(blocks_of(slow_frames[0]).children[0]))}`);
  // the wait begins anew with every page set: a key before it is over puts the writing off
  const now = blocks_of(slow_frames[0]).replaced;
  type(slow_view, 'd'); await settle(slow_view);
  await sleep(100);
  type(slow_view, 'e'); await settle(slow_view);
  await sleep(100);
  check(blocks_of(slow_frames[0]).replaced === now, 'a key within the wait does not put the writing off');
  await sleep(400);
  await settle(slow_view);
  check(blocks_of(slow_frames[0]).replaced === now + 1 && show(told(blocks_of(slow_frames[0]).children[0])) === show(['heading 1', 'abcdeGreetings']), `after two more keys the first page begins with ${show(told(blocks_of(slow_frames[0]).children[0]))}`);
  for (let i = 0; i < 5; i++) { key(slow_view, 'z', { ctrlKey: true }); await settle(slow_view); }
  await sleep(400);
  await settle(slow_view);
  // (a page less: its group goes, with what it said)
  check(slow_frames.length === sheets(slow).length, 'the pages of the view are not what they were');
}

if (failures.length > 0) {
  for (const f of failures) console.log('dazy-blocks: FAIL ' + f);
  process.exit(1);
}
console.log(`dazy-blocks: PASS (${checks} checks: the letter read as ${letter_blocks} blocks on ${letter_pages} page${letter_pages === 1 ? '' : 's'}, every character once; a document with a heading, lists, a table, ` +
  `lines broken at white space, at soft hyphens and by the document, a running head and a footer; ${written_cases} page descriptions written for it; the elements of the blocks; ` +
  `a view of ${view_pages} pages, written anew page by page, once for three keys where it waits)`);
