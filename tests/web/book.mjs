// tests/web/book.mjs -- a book held against its pages: text that is shown
// more than once has one place.
//
//   node book.mjs <core-dir> <engine-dir> <data-dir>
//     the book of tests/data (book.xml, book.dtd, book.dsl), and what must
//     be true of its pages
//   node book.mjs <core-dir> <engine-dir> <root-dir> <document> <stylesheet> [declaration]
//     any document: <root-dir> is laid before the core and the engine as
//     their files, <document> and <stylesheet> are paths in it, and
//     <declaration> the SGML declaration read before the document (without
//     one a catalog of the directory names it). Held as the book is, and
//     measured: what opening it and a setting of it take.
//
// A stylesheet for books shows text of the document more than once -- a
// title in its heading, in the contents, at the head of every page, in a
// reference to its chapter -- and sets text in a mode that it shows nowhere
// else (the first paragraph of an item behind its bullet). Checked:
//  - the pages of the file and of what the core writes of it are the same
//    pages, byte for byte;
//  - every run of the pages IS the characters the core has for that element
//    at that offset;
//  - every character a run sets has a place (geometry.mjs), one, and a
//    point in it is that place again -- but where a line too wide for its
//    cell lies over the cell beside it, which is counted; the core shows
//    the place by that edge;
//  - of the book: the title of the book has its place on the title page
//    and not at the head of a page; the title of a chapter in its heading,
//    over the first paragraph of the chapter -- not in the contents and not
//    in a reference, not in one that begins that paragraph either; the head
//    of the table on the page its table begins on; and the paragraph set in
//    a mode has a place like any other -- and IS a paragraph of the page:
//    the title in the line of its heading, not in the contents.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import process from 'node:process';

const [core_dir, engine_dir, root, document = 'book.xml', stylesheet = 'book.dsl', given] = process.argv.slice(2).map((p, i) => (i < 3 ? resolve(p) : p));
if (!root) {
  console.log('usage: node book.mjs <core-dir> <engine-dir> <data-dir> | <root-dir> <document> <stylesheet> [declaration]');
  process.exit(2);
}
const own_book = process.argv.length === 5;
const declaration = own_book ? 'xml.dcl' : given || '';
const load = (dir, name) => import(pathToFileURL(join(dir, name)).href);
const { Core, KIND } = await load(core_dir, 'core.mjs');
const core_wasi = await load(core_dir, 'wasi.mjs');
const { Engine } = await load(engine_dir, 'engine.mjs');
const engine_wasi = await load(engine_dir, 'wasi.mjs');
const { Geometry } = await load(core_dir, 'geometry.mjs');
const { prolog_of } = await load(core_dir, 'editor.mjs');

const failures = [];
let failed = 0;
const fail = text => { failed++; if (failures.length < 12) failures.push(text); };
const points = text => Array.from(text, c => c.codePointAt(0));
const SPACE = new Set([0x20, 0x09, 0x0A, 0x0D, 0x200B]);
const ms = t => Math.round(performance.now() - t);
const mb = n => Math.round(n / 1e6);

// the files of the directory, but what a setting writes and what is no text
// of a document or a stylesheet of ours to read
const files = {};
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.')) continue;
    const path = join(dir, name), s = statSync(path);
    if (s.isDirectory()) walk(path);
    else if (s.size < 4e6 && !/\.(pdf|rtf|fot|esis)$/.test(name)) files['/work/' + relative(root, path)] = readFileSync(path);
  }
})(root);
const source = readFileSync(join(root, document), 'utf8');
const prolog = prolog_of(source);

const core = new Core(await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm'))), { cwd: '/work', files: new core_wasi.MemoryFiles(files) });
let t = performance.now();
const opened = await core.open(document, { declaration });
const open_ms = ms(t);
if (opened.status !== 0) {
  console.log(`dazy-book: FAIL -- ${document} is not opened: status ${opened.status}\n${opened.messages}`);
  process.exit(1);
}
const n = await core.elements();
const node = [], own = [];
for (let e = 0; e < n; e++) {
  node.push(await core.element_node(e));
  own.push(points(await core.own_text(node[e])));
}

const engine_files = new engine_wasi.MemoryFiles(files);
const engine = new Engine(await WebAssembly.compile(readFileSync(join(engine_dir, 'engine.wasm'))),
  { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work', files: engine_files });
let set_ms = 0;
async function set(name, text) {
  engine_files.write('/work/' + name, text);
  const t = performance.now();
  const { status, stderr } = await engine.run(['-t', 'canvas', '--origins', '-o', name + '.json', '-d', stylesheet, ...(declaration ? [declaration] : []), name]);
  set_ms = ms(t);
  if (status !== 0 || stderr) throw new Error(`the engine did not set ${name}: status ${status}\n${stderr.split('\n').slice(0, 8).join('\n')}`);
  return engine_files.text('/work/' + name + '.json');
}
const of_file = await set('dazy-file.xml', source);
const of_core = await set('dazy-core.xml', prolog + await core.xml() + '\n');
if (of_file !== of_core) fail('the pages of what the core writes are not the pages of the file');
const doc = JSON.parse(of_core);

// every run is the document
let runs = 0, characters = 0;
const set_at = new Set();
doc.pages.forEach((page, p) => page.lines.forEach((line, l) => {
  for (const r of line[5]) {
    const [, , op, char, count, element, offset] = r;
    runs++;
    if (element < 0) continue;
    const o = own[element];
    if (!o || offset < 0 || offset + count > o.length) { fail(`page ${p + 1} line ${l + 1}: run ${JSON.stringify(r)} outside element ${element}`); continue; }
    const text = op >= 0 ? points(page.ops[op][6]).slice(char, char + count) : null;
    for (let k = 0; k < count; k++) {
      const c = o[offset + k];
      if (!(text ? c === text[k] : SPACE.has(c))) { fail(`page ${p + 1} line ${l + 1}: run ${JSON.stringify(r)} is not the characters of element ${element} at ${offset}`); break; }
      characters++;
      set_at.add(element * 0x200000 + offset + k);
    }
  }
}));

// every character that is set has one place; of those looked at closely (all
// of a small document, one in so many of a large one) a point in it is that
// place again, and the core shows the place by that edge
t = performance.now();
const g = new Geometry(doc);
const geometry_ms = ms(t);
const every = Math.max(1, Math.floor(set_at.size / 20000));
let placed = 0, looked = 0, at_turn = 0, overlaid = 0;
for (const key of set_at) {
  const element = Math.floor(key / 0x200000), at = key % 0x200000;
  const left = g.left(element, at), right = g.right(element, at);
  // (white space a line of its place was broken at has none, though the
  // head of a page shows it in a line of its own)
  if (!left && !right && SPACE.has(own[element][at])) continue;
  if (!left || !right || right.x < left.x || left.line !== right.line) { fail(`character ${at} of element ${element} has the edges ${JSON.stringify([left, right])}`); continue; }
  placed++;
  if (at_turn++ % every !== 0) continue;
  looked++;
  const box = g.box(left.line);
  if (right.x > left.x) {
    const x = left.x + (right.x - left.x) / 4, y = box.top + box.height / 2;
    const struck = g.hit(box.page, x, y);
    if (!struck || struck.element !== element || struck.own !== at || struck.side !== 'left') {
      // (where a line too wide for its cell lies over the cell beside it,
      // the point is in both lines: that is counted, and told)
      const other = struck ? g.box(struck.line) : null;
      // (... or, where the cells of a row are known, in the column of the cell beside it)
      const row = g.row_of.get(g.lines[left.line].paragraph);
      const beside = row ? row.cells[row.cells.findIndex(c => c.element === g.lines[left.line].paragraph) + 1] : undefined;
      if (other && struck.line !== left.line && x >= other.x && x <= other.x + other.width && y >= other.top && y <= other.top + other.height) overlaid++;
      else if (struck && beside !== undefined && x >= beside.x) overlaid++;
      else fail(`a point in character ${at} of element ${element} (page ${box.page + 1}) is ${JSON.stringify(struck)}`);
    }
  }
  for (const [side, after] of [[0, true], [1, false]]) {
    const shown = await core.edge(node[element], await core.own_place(node[element], at + side, after), after);
    if (shown.kind !== 1 || shown.element !== element || shown.own !== at || shown.side !== side)
      fail(`the place at the ${side ? 'right' : 'left'} edge of character ${at} of element ${element} shows as ${JSON.stringify(shown)}`);
  }
}

// the book of tests/data: where its text has its place
if (own_book) {
  const name = [], parent = [];
  for (let e = 0; e < n; e++) {
    name.push(await core.name(node[e]));
    const up = await core.parent(node[e]);
    parent.push(await core.kind(up) === KIND.ELEMENT ? await core.name(up) : '');
  }
  const line_of = e => { const edge = g.left(e, 0); return edge ? edge.line : -1; };
  const page_of = e => { const l = line_of(e); return l < 0 ? -1 : g.box(l).page; };
  const again = l => { const b = g.box(l); return doc.pages[b.page].lines.some(x => x[7] === 1 && x[1] === b.top && x[0] === b.x); };
  let chapters = 0, items = 0, heads = 0;
  for (let e = 0; e < n; e++) {
    if (name[e] === 'title' && parent[e] === 'book') {
      if (page_of(e) !== 0 || again(line_of(e))) fail(`the title of the book has its place on page ${page_of(e) + 1}${again(line_of(e)) ? ', at the head of the page' : ''}`);
    } else if (name[e] === 'title' && parent[e] === 'chapter') {
      chapters++;
      // the first paragraph of the chapter: the next element that is one
      let p = e + 1;
      while (p < n && !(name[p] === 'p' && parent[p] === 'chapter')) p++;
      const heading = line_of(e), first = line_of(p);
      if (heading < 0 || first < 0 || g.box(heading).page !== g.box(first).page || !(heading < first) || g.line_beside(heading, 1) !== first)
        fail(`the title of chapter ${chapters} has its place in line ${heading} (page ${page_of(e) + 1}), the first paragraph of the chapter begins in line ${first} (page ${page_of(p) + 1})`);
      // set in a mode, in its heading and in the contents: its paragraph is the heading's line
      const lines = g.block_lines.get(e) ?? [];
      if (lines.length !== 1 || lines[0] !== heading) fail(`the title of chapter ${chapters} is the paragraph of the lines ${JSON.stringify(lines)}, and its heading is line ${heading}`);
    } else if (name[e] === 'p' && parent[e] === 'item') {
      items++;
      if (line_of(e) < 0) fail(`the paragraph ${e} of an item has no place`);
      // (the first of an item is set in a mode and nowhere else)
      if (!(g.block_lines.get(e) ?? []).includes(line_of(e))) fail(`the paragraph ${e} of an item is no paragraph of the page`);
    } else if (name[e] === 'cell' && parent[e] === 'head') {
      heads++;
      let row = e + 1;
      while (row < n && !(name[row] === 'cell' && parent[row] === 'row')) row++;
      if (page_of(e) < 0 || page_of(e) !== page_of(row)) fail(`the cell ${e} of the head has its place on page ${page_of(e) + 1}, the first row is on page ${page_of(row) + 1}`);
    }
  }
  if (chapters !== 2 || items !== 3 || heads !== 2) fail(`the book has ${chapters} chapters, ${items} paragraphs in items and ${heads} cells in its head`);
  // the table goes on to another page, with its head again: else nothing was held
  if (!(doc.pages.length >= 5) || !(g.found.again >= 4) || !(g.found.between >= 3))
    fail(`the book has ${doc.pages.length} pages; places found ${JSON.stringify(g.found)}`);
}

const shown_more = g.found.again + g.found.plain + g.found.between + g.found.nearest;
const told = `${doc.pages.length} pages, ${runs} runs, ${characters} characters shown, the ${placed} of the document among them each at its one place (${looked} looked at closely${overlaid ? `, ${overlaid} of them where one line lies over another` : ''}); `
  + `${shown_more} elements shown more than once: ${g.found.again} beside lines set again, ${g.found.plain} beside a mode, ${g.found.between} between their neighbours, ${g.found.nearest} nearest to them`;
if (failed > 0) {
  console.log(`dazy-book: FAIL (${failed}; ${told})`);
  for (const f of failures) console.log('  ' + f);
  process.exit(1);
}
console.log(`dazy-book: PASS (${told}${own_book ? '' : `; opened in ${open_ms} ms, set in ${set_ms} ms, its places found in ${geometry_ms} ms; the core's memory ${mb(core.memory_bytes())} MB, the engine's ${mb(engine.memory_bytes())} MB`})`);
