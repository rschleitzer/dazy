// tests/web/probe.mjs -- the document in the library, and the page the
// engine sets from it.
//
//   node probe.mjs <core-dir> <engine-dir> <data-dir>
//     core-dir     core.wasm, core.mjs, library.mjs, wasi.mjs (web/build.sh)
//     engine-dir   engine.wasm, engine.mjs, library.mjs, wasi.mjs (dazzle's
//                  web/build.sh dazzle)
//     data-dir     tests/data
//
// Two libraries, an instance of each: the core holds the document, the
// engine sets it. What crosses between them is the XML the core writes.
// The engine says of every run of text on the page which characters of
// which element it is (`--origins`: the element as its index in the order
// of the document, an offset in its own characters); the core turns that
// into a node and a place.
//
// Checked:
//  - every run of the page IS the characters the core has for that element
//    at that offset, and every character of the document that shows is set
//    exactly once -- as the document was opened, and again after every
//    change;
//  - a "click" on a word of the page becomes a place of the document, and
//    text typed there is on the next page, in the same element;
//  - a paragraph split moves the elements behind it one index on, and the
//    page still is the document;
//  - a place kept is carried through steps, back and again;
//  - a step that would leave the document invalid, and one into what a rule
//    protects, are refused with their reason, and the host's is taken;
//  - everything taken back, the page is byte for byte the first page; taken
//    again, the last one;
//  - three hundred keystrokes, each its own group, the document compacted
//    every fifty: the memory of the core does not grow after the first
//    hundred, and what a keystroke takes is told;
//  - a document that is not valid is not opened, the parser's words come
//    back, and the library goes on.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import process from 'node:process';

const [core_dir, engine_dir, data] = process.argv.slice(2).map(p => resolve(p));
if (!data) {
  console.log('usage: node probe.mjs <core-dir> <engine-dir> <data-dir>');
  process.exit(2);
}
const load = (dir, name) => import(pathToFileURL(join(dir, name)).href);
const { Core, REFUSED, INVALID, KIND, LOCKED } = await load(core_dir, 'core.mjs');
const core_wasi = await load(core_dir, 'wasi.mjs');
const { Engine } = await load(engine_dir, 'engine.mjs');
const { Geometry } = await load(core_dir, 'geometry.mjs');
const { Editor, prolog_of } = await load(core_dir, 'editor.mjs');
const { from_html, to_html } = await load(core_dir, 'clipboard.mjs');
const engine_wasi = await load(engine_dir, 'wasi.mjs');

const failures = [];
const fail = text => { if (failures.length < 12) failures.push(text); };
const points = text => Array.from(text, c => c.codePointAt(0));
const SPACE = new Set([0x20, 0x09, 0x0A, 0x0D, 0x200B]);

const declaration = readFileSync(join(data, 'xml.dcl'));
const dtd = readFileSync(join(data, 'letter.dtd'));
const stylesheet = readFileSync(join(data, 'letter.dsl'));
const letter = readFileSync(join(data, 'letter.xml'), 'utf8');
// what stands before the document element is not the core's: the host
// keeps it and puts it before the XML the core writes
const prolog = prolog_of(letter);
if (prolog !== letter.slice(0, letter.indexOf('<letter'))) fail('the prolog of the letter is not what stands before its document element');

const core_files = new core_wasi.MemoryFiles({ '/work/xml.dcl': declaration, '/work/letter.dtd': dtd, '/work/letter.xml': letter });
const core = new Core(await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm'))), { cwd: '/work', files: core_files });
const engine_files = new engine_wasi.MemoryFiles({ '/work/xml.dcl': declaration, '/work/letter.dtd': dtd, '/work/letter.dsl': stylesheet });
const engine = new Engine(await WebAssembly.compile(readFileSync(join(engine_dir, 'engine.wasm'))),
  { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work', files: engine_files });

// the document as it stands, set: the page description as text and read
async function set() {
  const xml = await core.xml();
  engine_files.write('/work/doc.xml', prolog + xml + '\n');
  const { status, stderr } = await engine.run(['-t', 'canvas', '--origins', '-o', 'doc.json', '-d', 'letter.dsl', 'xml.dcl', 'doc.xml']);
  if (status !== 0 || stderr) throw new Error(`the engine did not set the document: status ${status}\n${stderr}`);
  const text = engine_files.text('/work/doc.json');
  return { text, doc: JSON.parse(text) };
}

// the page held against the document in the core
let total_runs = 0, total_characters = 0, times_held = 0, total_edges = 0;
async function held(doc, label) {
  const n = await core.elements();
  const own = [];
  for (let e = 0; e < n; e++) {
    const node = await core.element_node(e);
    if (await core.kind(node) !== KIND.ELEMENT || await core.element_index(node) !== e) fail(`${label}: element ${e} is node ${node}, which is not that element`);
    own.push(points(await core.own_text(node)));
  }
  const times = new Map();
  doc.pages.forEach((page, p) => {
    for (const [element] of page.marks)
      if (!(element >= 0 && element < n)) fail(`${label} page ${p + 1}: a mark of element ${element}, of ${n}`);
    page.lines.forEach((line, l) => {
      for (const r of line[5]) {
        const [, , op, char, count, element, offset] = r;
        total_runs++;
        if (element < 0) continue;
        const o = own[element];
        if (!o || offset < 0 || offset + count > o.length) { fail(`${label} page ${p + 1} line ${l + 1}: run ${JSON.stringify(r)} outside element ${element}`); continue; }
        const text = op >= 0 ? points(page.ops[op][6]).slice(char, char + count) : null;
        for (let k = 0; k < count; k++) {
          const c = o[offset + k];
          if (!(text ? c === text[k] : SPACE.has(c))) { fail(`${label} page ${p + 1} line ${l + 1}: run ${JSON.stringify(r)} is not the characters of element ${element} at ${offset}`); break; }
          total_characters++;
          times.set(element + ':' + (offset + k), (times.get(element + ':' + (offset + k)) || 0) + 1);
        }
      }
    });
  });
  own.forEach((o, element) => o.forEach((c, at) => {
    const t = times.get(element + ':' + at) || 0;
    if (SPACE.has(c) ? t > 1 : t !== 1) fail(`${label}: character ${at} of element ${element} (U+${c.toString(16)}) is set ${t} times`);
  }));
  // A character that is set has two edges. A point in its left quarter is
  // its left edge; and each edge is a place of the document, which the core
  // shows by that very edge again: place -> point -> place is the identity.
  const g = new Geometry(doc);
  for (const key of times.keys()) {
    const [element, at] = key.split(':').map(Number);
    const left = g.left(element, at), right = g.right(element, at);
    if (!left || !right || right.x < left.x || left.line !== right.line) { fail(`${label}: character ${at} of element ${element} has the edges ${JSON.stringify([left, right])}`); continue; }
    const box = g.box(left.line);
    if (right.x > left.x) {
      const struck = g.hit(box.page, left.x + (right.x - left.x) / 4, box.top + box.height / 2);
      if (!struck || struck.element !== element || struck.own !== at || struck.side !== 'left')
        fail(`${label}: a point in character ${at} of element ${element} is ${JSON.stringify(struck)}`);
    }
    const node = await core.element_node(element);
    for (const [side, after] of [[0, true], [1, false]]) {
      const place = await core.own_place(node, at + side, after);
      const shown = await core.edge(node, place, after);
      if (shown.kind !== 1 || shown.element !== element || shown.own !== at || shown.side !== side)
        fail(`${label}: the place at the ${side ? 'right' : 'left'} edge of character ${at} of element ${element} shows as ${JSON.stringify(shown)}`);
      total_edges++;
    }
  }
  times_held++;
}

// where a word stands on the page: the element and the offset in its own
// characters of the word's first character
function click(doc, word) {
  for (const page of doc.pages)
    for (const line of page.lines)
      for (const [, , op, char, count, element, offset] of line[5]) {
        if (op < 0 || element < 0) continue;
        const text = Array.from(page.ops[op][6]).slice(char, char + count);
        const at = text.join('').indexOf(word);
        if (at >= 0) return { element, own: offset + Array.from(text.join('').slice(0, at)).length };
      }
  return null;
}

// ---- as opened ----
const opened = await core.open('letter.xml', { declaration: 'xml.dcl' });
if (opened.status !== 0) {
  console.log(`dazy-web: FAIL the letter is not opened: status ${opened.status}\n${opened.messages}`);
  process.exit(1);
}
const begin = await core.xml();
const first = await set();
await held(first.doc, 'as opened');
if (first.doc.pages.length < 1 || first.doc.pages[0].lines.length < 6) fail(`as opened: ${first.doc.pages.length} pages, too few lines for the letter`);

// ---- typing where the page was clicked ----
const reader = click(first.doc, 'reader');
if (!reader) fail('as opened: no "reader" on the page');
const italic = await core.element_node(reader ? reader.element : 0);
if (await core.name(italic) !== 'i') fail(`the click on "reader" is in a ${await core.name(italic)}, not in the i`);
// before the fourth character of the word; a place kept there goes on with what is typed
const caret = await core.own_place(italic, reader.own + 3, true);
await core.group();
if (!await core.keep(0, italic, caret, true) || !await core.keep(1, italic, caret, false)) fail('the place of the click is not kept');
if (!await core.replace_text(italic, caret, caret, 'X') || !await core.replace_text(italic, caret + 1, caret + 1, 'Y')) fail('typing in the i is refused');
const kept = await core.kept(0), stayed = await core.kept(1);
if (!kept || kept.holder !== italic || kept.at !== caret + 2) fail(`the caret is at ${JSON.stringify(kept)} after two characters, not at ${caret + 2}`);
if (!stayed || stayed.at !== caret) fail(`the place that stays before what comes in is at ${JSON.stringify(stayed)}`);
if (await core.own_before(italic, kept.at) !== reader.own + 5) fail('the caret is not five characters into the word');
const typed = await set();
await held(typed.doc, 'typed');
const again = click(typed.doc, 'reaXYder');
if (!again || again.element !== reader.element || again.own !== reader.own) fail(`the typed text is not on the page where it was typed: ${JSON.stringify(again)}`);

// ---- a paragraph split: the elements behind it move one index on ----
// (a text operation of the page is a word: the click is on "second", and
// the split two characters before it, where "A second line" begins)
const second_line = click(typed.doc, 'second');
if (!second_line) throw new Error('no "second" on the page');
const paragraph = await core.element_node(second_line.element);
const elements_before = await core.elements();
await core.group();
// before that character: behind the line break that stands there
if (!await core.split(paragraph, await core.own_place(paragraph, second_line.own - 2, true))) fail('the paragraph is not split');
if (await core.elements() !== elements_before + 1) fail('the split made no element');
const split = await set();
await held(split.doc, 'split');
// the paragraph, its b, i and br, and then the new one
const moved = click(split.doc, 'second');
if (!moved || moved.element !== second_line.element + 4 || moved.own !== 2)
  fail(`"second" is at ${JSON.stringify(moved)} after the split, not two characters into element ${second_line.element + 4}`);
const still = await core.kept(0);
if (!still || still.holder !== italic || still.at !== caret + 2) fail('the caret moved with a split that was not where it is');

// ---- refused, with a reason ----
const root = await core.element_node(0), head = await core.element_node(1);
if (await core.replace_text(root, 0, 0, 'x')) fail('text in the letter itself is taken');
let why = await core.refusal();
if (why.reason !== REFUSED.INVALID || why.detail !== INVALID.CONTENT) fail(`text in the letter itself is refused as ${JSON.stringify(why)}`);
if (!await core.protect(LOCKED, 'head')) fail('the rule is not taken');
if (await core.replace_text(head, 0, 0, 'x')) fail('the user types in the locked head');
why = await core.refusal();
if (why.reason !== REFUSED.PROTECTED || why.node !== head) fail(`typing in the locked head is refused as ${JSON.stringify(why)}`);
await core.group();
if (!await core.replace_text(head, 0, await core.units(head), 'Welcome', true)) fail('the host does not write the locked head');
const last = await set();
await held(last.doc, 'the head rewritten');
if (!click(last.doc, 'Welcome')) fail('the head the host wrote is not on the page');

// ---- back, and again ----
let groups = 0;
while (await core.can_undo()) { if (await core.undo() < 1) { fail('a group without steps'); break; } groups++; }
if (groups !== 3) fail(`${groups} groups were taken back, not 3`);
if (await core.xml() !== begin) fail('everything taken back, the document is not the one that was opened');
const back = await set();
if (back.text !== first.text) fail('everything taken back, the page is not the first page');
const home = await core.kept(0);
if (!home || home.holder !== italic || home.at !== caret) fail(`everything taken back, the caret is at ${JSON.stringify(home)}, not where it was put`);
while (await core.can_redo()) await core.redo();
const forth = await set();
if (forth.text !== last.text) fail('everything taken again, the page is not the last page');
while (await core.can_undo()) await core.undo();

// ---- keystrokes ----
const KEYS = 300;
const closing = await core.element_node(6);
const end = await core.units(closing);
const core_ms = [], all_ms = [];
let settled = 0, page = null;
for (let i = 0; i < KEYS; i++) {
  const t0 = performance.now();
  await core.group();
  if (!await core.replace_text(closing, end + i, end + i, i % 6 === 5 ? ' ' : 'a')) { fail(`keystroke ${i + 1} is refused`); break; }
  const xml = await core.xml();
  const t1 = performance.now();
  engine_files.write('/work/doc.xml', prolog + xml + '\n');
  const { status, stderr } = await engine.run(['-t', 'canvas', '--origins', '-o', 'doc.json', '-d', 'letter.dsl', 'xml.dcl', 'doc.xml']);
  if (status !== 0 || stderr) { fail(`keystroke ${i + 1}: the engine: status ${status} ${stderr}`); break; }
  page = JSON.parse(engine_files.text('/work/doc.json'));
  const t2 = performance.now();
  core_ms.push(t1 - t0);
  all_ms.push(t2 - t0);
  if (i % 50 === 49) await core.compact(20);
  if (i === 99) settled = core.memory_bytes();
}
if (page) await held(page, 'after the keystrokes');
const grown = core.memory_bytes();
if (grown !== settled) fail(`the memory of the core grew from ${settled} bytes after 100 keystrokes to ${grown} after ${KEYS}`);
let taken_back = 0;
while (await core.can_undo()) { await core.undo(); taken_back++; }
if (taken_back !== 20) fail(`${taken_back} keystrokes are taken back after the last compaction, not the 20 kept`);
const median = a => a.slice().sort((x, y) => x - y)[a.length >> 1];

// ---- a document that is not valid ----
core_files.write('/work/bad.xml', prolog + '<letter><p>no head</p></letter>\n');
const bad = await core.open('bad.xml', { declaration: 'xml.dcl' });
if (bad.status !== 1 || !bad.messages) fail(`a letter without a head is opened: status ${bad.status}, "${bad.messages}"`);
if (await core.count() !== -2) fail('a document is open after one was refused');
const reopened = await core.open('letter.xml', { declaration: 'xml.dcl' });
if (reopened.status !== 0 || await core.xml() !== begin) fail('the letter is not opened again after a document was refused');
if (core.library.instances !== 1) fail(`the core took ${core.library.instances} instances`);

// ---- the editor: a caret, a click, typing, the keys that take away ----
// (what a hand calls the elements and attributes of a letter: the file the page takes too)
const handles = JSON.parse(readFileSync(join(data, 'letter.json'), 'utf8'));
const editor = new Editor({ core, engine, prolog, stylesheet: 'letter.dsl', declaration: 'xml.dcl', ...handles });
const sets = [];
editor.on_set = () => sets.push(1);
if ((await editor.open('letter.xml')).status !== 0) fail('the editor does not open the letter');
if (editor.description.pages.length !== first.doc.pages.length || JSON.stringify(editor.description) !== JSON.stringify(first.doc)) fail('the editor sets another page than the probe did');
{
  const g = editor.geometry;
  // before the first character of the document: the G of the head
  let caret = await editor.caret();
  const head_start = g.left(1, 0), head_box = g.box(head_start.line);
  if (!caret || caret.page !== 0 || caret.x !== head_start.x || caret.top !== head_box.top || caret.height !== head_box.height)
    fail(`the caret of a letter just opened is at ${JSON.stringify(caret)}`);
  // a click into the left half of the d of "reader", and typing there
  const word = click(editor.description, 'reader');
  const d_left = g.left(word.element, word.own + 3), d_right = g.right(word.element, word.own + 3), d_box = g.box(d_left.line);
  if (!await editor.click(d_box.page, d_left.x + (d_right.x - d_left.x) / 4, d_box.top + d_box.height / 2)) fail('a click on a character is not taken');
  caret = await editor.caret();
  if (!caret || caret.x !== d_left.x || caret.top !== d_box.top) fail(`the caret after a click on the d is at ${JSON.stringify(caret)}, not at ${d_left.x}`);
  const before = sets.length;
  if (!await editor.insert('X') || !await editor.insert('Y')) fail('the editor does not type');
  if (sets.length !== before + 2) fail(`typing two characters set the page ${sets.length - before} times`);
  if (!click(editor.description, 'reaXYder')) fail('what the editor typed is not on its page');
  caret = await editor.caret();
  const y_right = editor.geometry.right(word.element, word.own + 4);
  if (!caret || !y_right || caret.x !== y_right.x) fail(`the caret after typing is at ${JSON.stringify(caret)}, not behind the Y at ${y_right && y_right.x}`);
  // the backspace key takes the Y, the delete key the d behind the caret
  if (!await editor.erase(-1)) fail('the backspace key takes nothing');
  if (!await editor.erase(1)) fail('the delete key takes nothing');
  if (!click(editor.description, 'reaXer')) fail('backspace and delete did not leave "reaXer"');
  caret = await editor.caret();
  const x_right = editor.geometry.right(word.element, word.own + 3);
  if (!caret || caret.x !== x_right.x) fail('the caret is not behind the X after backspace and delete');
  // at the end of the i the delete key takes what stands behind it, two
  // elements up: the "!"
  const i_node = await core.element_node(word.element);
  await core.keep(0, i_node, await core.units(i_node), true);
  await core.keep(1, i_node, await core.units(i_node), true);
  if (!await editor.erase(1) || !(await core.xml()).includes('reaXer</i></b><br/>')) fail('the delete key at the end of the i did not take the "!" behind it');
  const kept_i = await core.kept(1);
  if (kept_i.holder !== i_node || kept_i.at !== await core.units(i_node)) fail('the caret left the end of the i when the "!" behind it went');
  if (!await editor.undo() || !(await core.xml()).includes('reaXer</i></b>!<br/>')) fail('the "!" does not come back');
  // back: the delete, the backspace, the run of typing as one -- and again
  for (const want of ['reaXder', 'reaXYder', 'reader']) {
    if (!await editor.undo()) fail('nothing to take back');
    if (!click(editor.description, want)) fail(`taken back, "${want}" is not on the page`);
  }
  if (await editor.undo()) fail('more is taken back than was done');
  if (JSON.stringify(editor.description) !== JSON.stringify(first.doc)) fail('everything taken back, the editor\'s page is not the first page');
  // (the caret was put at the end of the i above, and has stayed there
  // through everything that was taken back)
  caret = await editor.caret();
  const r_right = editor.geometry.right(word.element, word.own + 5);
  if (!caret || caret.x !== r_right.x) fail(`everything taken back, the caret is at ${JSON.stringify(caret)}, not behind "reader" at ${r_right.x}`);
  if (!await editor.redo() || !click(editor.description, 'reaXYder')) fail('the typing is not taken again as one');
  // a click beside a line is the end of that line; typing there goes on in it
  const para = click(editor.description, 'Hello,');
  const line = editor.geometry.left(para.element, para.own).line, lbox = editor.geometry.box(line), lend = editor.geometry.line_end(line);
  if (!await editor.click(lbox.page, lbox.x + lbox.width + 20000, lbox.top + 1)) fail('a click beside a line is not taken');
  caret = await editor.caret();
  if (!caret || caret.x !== lend.x || caret.top !== lbox.top) fail(`the caret after a click beside a line is at ${JSON.stringify(caret)}, not at the line's end ${lend.x}`);
}

// ---- the editor: the caret's steps, and the selection ----
let steps_walked = 0;
{
  if (!await editor.undo() || JSON.stringify(editor.description) !== JSON.stringify(first.doc)) fail('the typing taken back, the editor\'s page is not the first page');
  const g = editor.geometry, doc = editor.description;
  const see = async () => { const c = await editor.caret(); return c ? `${c.page}:${c.top}:${c.x}` : 'nowhere'; };
  const where = (edge) => { const box = g.box(edge.line); return `${box.page}:${box.top}:${edge.x}`; };
  // the caret before the n-th character of a word on the page
  const put = async (w, n = 0) => {
    const l = g.left(w.element, w.own + n), r = g.right(w.element, w.own + n), box = g.box(l.line);
    if (!await editor.click(box.page, l.x + (r.x - l.x) / 4, box.top + box.height / 2)) fail('a click on a character is not taken');
  };
  const same = (p, q) => !!p && !!q && p.holder === q.holder && p.at === q.at;
  const boxes = async () => (await editor.selection_boxes()).map(b => `${b.page}:${b.top}:${b.x}+${b.width}`).join(' ');
  const reader = click(doc, 'reader'), dear = click(doc, 'dear'), second = click(doc, 'second'), capital = click(doc, 'A');
  const hello = click(doc, 'Hello,'), greetings = click(doc, 'Greetings'), umlauts = click(doc, 'Grüße'), euro = click(doc, '€');
  const one = click(doc, 'one'), two = click(doc, 'two'), behind = click(doc, 'behind');
  for (const [name, w] of Object.entries({ reader, dear, second, capital, hello, greetings, umlauts, euro, one, two, behind }))
    if (!w) fail(`the word "${name}" is not on the page`);

  // a character forward and back, through the elements that begin between
  await put(reader);
  if (!await editor.step(1) || await see() !== where(g.left(reader.element, reader.own + 1))) fail(`a step right from before "reader" goes to ${await see()}`);
  if (!await editor.step(-1) || await see() !== where(g.left(reader.element, reader.own))) fail(`a step left goes to ${await see()}, not back before "reader"`);
  if (!await editor.step(-1) || await see() !== where(g.right(dear.element, dear.own + 3))) fail(`a step left from before "reader" goes to ${await see()}, not before the space behind "dear"`);

  // the whole document a step at a time: every place shows on the page, in
  // reading order, and the way back passes the same points
  let characters = 0;
  for (let e = 0; e < await core.elements(); e++) characters += points(await core.own_text(await core.element_node(e))).length;
  await editor.document_edge(false);
  const begin_at = await see(), way = [begin_at];
  let order = [0, -1, -1];
  for (;;) {
    const before = await core.kept(1);
    if (!await editor.step(1)) break;
    if (same(before, await core.kept(1))) { fail('a step that was taken left the caret where it was'); break; }
    const c = await editor.caret();
    if (!c) { fail(`after ${way.length} steps the caret shows nowhere`); break; }
    const now = [c.page, c.top, c.x];
    if (now[0] < order[0] || (now[0] === order[0] && (now[1] < order[1] || (now[1] === order[1] && now[2] < order[2])))) fail(`step ${way.length} goes back on the page: from ${order} to ${now}`);
    order = now;
    way.push(await see());
    if (way.length > 2000) { fail('the steps through the document do not end'); break; }
  }
  // five paragraphs: four boundaries; one line break
  steps_walked = way.length - 1;
  if (steps_walked !== characters + 4 + 1) fail(`${steps_walked} steps through a document of ${characters} characters, four paragraph boundaries and a line break`);
  if (await see() !== where(g.right(two.element, two.own + 2))) fail(`the last step ends at ${await see()}, not behind "two"`);
  for (let i = way.length - 2; i >= 0; i--) {
    if (!await editor.step(-1)) { fail(`the way back ends after ${way.length - 2 - i} steps`); break; }
    const now = await see();
    if (now !== way[i]) { fail(`${way.length - 1 - i} steps back the caret is at ${now}, where forward it was at ${way[i]}`); break; }
  }
  if (await editor.step(-1)) fail('a step is taken before the beginning of the document');

  // a word at a time: to the beginning of the next word -- a sign is a word
  // of its own --, over a line break and to the end of a paragraph; back to
  // the beginning of the word
  await put(reader, 3);
  if (!await editor.step(1, { word: true }) || await see() !== where(g.right(reader.element, reader.own + 5))) fail(`a word right from inside "reader" goes to ${await see()}, not before the "!" behind it`);
  if (!await editor.step(1, { word: true }) || await see() !== where(g.left(capital.element, capital.own))) fail(`a word right from before the "!" goes to ${await see()}, not before the "A" behind the line break`);
  if (!await editor.step(-1, { word: true }) || await see() !== where(g.right(reader.element, reader.own + 5))) fail(`a word left from there goes to ${await see()}, not before the "!"`);
  if (!await editor.step(-1, { word: true }) || await see() !== where(g.left(reader.element, reader.own))) fail(`a word left from before the "!" goes to ${await see()}, not before "reader"`);
  if (!await editor.step(-1, { word: true }) || await see() !== where(g.left(dear.element, dear.own))) fail(`a word left from before "reader" goes to ${await see()}, not before "dear"`);
  await put(euro);
  if (!await editor.step(1, { word: true }) || await see() !== where(g.right(euro.element, euro.own))) fail(`a word right from the last word of a paragraph goes to ${await see()}, not to the paragraph's end`);
  if (!await editor.step(1, { word: true }) || await see() !== where(g.left(one.element, one.own))) fail(`a word right from the end of a paragraph goes to ${await see()}, not to the beginning of the next`);
  if (!await editor.step(-1, { word: true }) || await see() !== where(g.right(euro.element, euro.own))) fail(`a word left from the beginning of a paragraph goes to ${await see()}, not to the end of the one before`);

  // a selection: the anchor stays, the caret goes
  const s0 = g.left(second.element, second.own), s3 = g.left(second.element, second.own + 3), s6 = g.right(second.element, second.own + 5);
  const s_box = g.box(s0.line), three = `${s_box.page}:${s_box.top}:${s0.x}+${s3.x - s0.x}`;
  await put(second);
  if (await editor.selected() || await boxes() !== '') fail('something is selected after a click');
  for (let i = 0; i < 3; i++) await editor.step(1, { extend: true });
  if (!await editor.selected() || await boxes() !== three) fail(`three characters selected forward show as "${await boxes()}", not "${three}"`);
  // a step without the Shift key takes no step: to the end it points to
  if (!await editor.step(1) || await editor.selected() || await see() !== where(s3)) fail(`a step right on a selection goes to ${await see()}, not to its end`);
  for (let i = 0; i < 3; i++) await editor.step(-1, { extend: true });
  if (await boxes() !== three) fail(`three characters selected back show as "${await boxes()}", not "${three}"`);
  if (await see() !== where(s0)) fail('selected back, the caret is not at the beginning of the selection');
  if (!await editor.step(1) || await editor.selected() || await see() !== where(s3)) fail(`a step right on a selection made back goes to ${await see()}, not to its end`);
  for (let i = 0; i < 3; i++) await editor.step(-1, { extend: true });
  if (!await editor.step(-1) || await editor.selected() || await see() !== where(s0)) fail(`a step left on a selection goes to ${await see()}, not to its beginning`);

  // the rule of the Shift key, for every movement there is: with it the
  // anchor stays where it was, without it the anchor is where the caret is
  const movements = {
    'a character right': o => editor.step(1, o), 'a character left': o => editor.step(-1, o),
    'a word right': o => editor.step(1, { word: true, ...o }), 'a word left': o => editor.step(-1, { word: true, ...o }),
    'a line down': o => editor.line(1, o), 'a line up': o => editor.line(-1, o),
    'a page down': o => editor.line(1, { lines: 3, ...o }), 'a page up': o => editor.line(-1, { lines: 3, ...o }),
    'the beginning of the line': o => editor.line_edge(false, o), 'the end of the line': o => editor.line_edge(true, o),
    'the beginning of the document': o => editor.document_edge(false, o), 'the end of the document': o => editor.document_edge(true, o),
    'the paragraph before': o => editor.paragraph(-1, o), 'the next paragraph': o => editor.paragraph(1, o),
  };
  for (const [name, move] of Object.entries(movements)) {
    await put(second, 3);
    const from = await core.kept(1);
    if (!await move({ extend: true })) fail(`${name}, with the Shift key: not taken`);
    let now = await editor.selection();
    if (!same(now.anchor, from)) fail(`${name}, with the Shift key: the anchor went from ${JSON.stringify(from)} to ${JSON.stringify(now.anchor)}`);
    if (same(now.focus, from) || await boxes() === '') fail(`${name}, with the Shift key: nothing is selected`);
    await put(second, 3);
    if (!await move({})) fail(`${name}: not taken`);
    now = await editor.selection();
    if (same(now.focus, from)) fail(`${name}: the caret stays`);
    if (!same(now.anchor, now.focus) || await boxes() !== '') fail(`${name}: something is selected`);
  }

  // lines: down and up at the x the run began at, through a shorter line
  const long_line = s0.line, long_end = g.line_end(long_line);
  const short_line = g.left(umlauts.element, umlauts.own).line, short_end = g.line_end(short_line);
  if (!(short_end.x < long_end.x)) fail('the probe needs the line of the second paragraph shorter than a line of the first');
  await editor.click(s_box.page, long_end.x - 100, s_box.top + 1);
  const far = await see();
  let down = 0;
  while (down < 10 && (await editor.caret()).top !== g.box(short_line).top) { if (!await editor.line(1)) break; down++; }
  if (await see() !== where(short_end)) fail(`${down} lines down from the end of a long line the caret is at ${await see()}, not at the end of the shorter line`);
  for (let i = 0; i < down; i++) await editor.line(-1);
  if (await see() !== far) fail(`as many lines up again the caret is at ${await see()}, not where it began (${far})`);
  // the ends of a line, of the document, a page
  await put(second, 3);
  if (!await editor.line_edge(false) || await see() !== where(g.line_start(long_line))) fail(`the beginning of the line is ${await see()}`);
  if (!await editor.line_edge(true) || await see() !== where(long_end)) fail(`the end of the line is ${await see()}, not ${where(long_end)}`);
  if (!await editor.step(1) || !await editor.step(1) || (await editor.caret()).top === s_box.top) fail('two steps right from the end of a line do not leave the line');
  if (!await editor.document_edge(true) || await see() !== where(g.right(two.element, two.own + 2))) fail(`the end of the document is ${await see()}`);
  if (!await editor.document_edge(false) || await see() !== begin_at) fail(`the beginning of the document is ${await see()}`);
  await editor.line(1, { lines: 100 });
  if ((await editor.caret()).top !== g.box(g.left(two.element, two.own).line).top) fail('a hundred lines down do not end in the last line');
  if (await editor.line(1)) fail('a line down is taken in the last line');
  await editor.line(-1, { lines: 100 });
  if ((await editor.caret()).top !== g.box(g.left(greetings.element, greetings.own).line).top) fail('a hundred lines up do not end in the first line');
  // paragraphs: to the beginning of this one, of the one before, of the next
  await put(second, 3);
  if (!await editor.paragraph(-1) || await see() !== where(g.left(hello.element, hello.own))) fail(`the beginning of the paragraph is ${await see()}`);
  if (!await editor.paragraph(-1) || await see() !== where(g.left(greetings.element, greetings.own))) fail(`from there, the beginning of the paragraph before is ${await see()}`);
  if (await editor.paragraph(-1)) fail('a paragraph before the first is gone to');
  if (!await editor.paragraph(1) || await see() !== where(g.left(hello.element, hello.own))) fail(`the next paragraph begins at ${await see()}`);
  if (!await editor.paragraph(1) || await see() !== where(g.left(umlauts.element, umlauts.own))) fail(`the paragraph behind it begins at ${await see()}`);
  await put(two, 1);
  if (!await editor.paragraph(1) || await see() !== where(g.right(two.element, two.own + 2))) fail(`from the last paragraph, the next is ${await see()}, not the end of the document`);
  if (await editor.paragraph(1)) fail('a paragraph behind the last is gone to');

  // everything; the word and the paragraph at a point
  const set_lines = g.lines.map((l, i) => i).filter(i => g.lines[i].runs.length > 0);
  if (!await editor.select_all()) fail('nothing is selected by "everything"');
  const all = await editor.selection_boxes(), top_line = g.line_start(set_lines[0]), bottom_line = g.line_end(set_lines[set_lines.length - 1]);
  if (all.length !== set_lines.length) fail(`everything selected shows in ${all.length} lines of ${set_lines.length}`);
  else if (all[0].x !== top_line.x || all[all.length - 1].x + all[all.length - 1].width !== bottom_line.x) fail('everything selected does not reach from the first character to the last');
  const s2 = g.left(second.element, second.own + 2);
  if (!await editor.select_word(s_box.page, s2.x + 10, s_box.top + 1)) fail('a double click on a word selects nothing');
  if (await boxes() !== `${s_box.page}:${s_box.top}:${s0.x}+${s6.x - s0.x}`) fail(`the word "second" selected shows as "${await boxes()}"`);
  if (await see() !== where(s6)) fail('a word selected, the caret is not at its end');
  if (!await editor.select_paragraph(s_box.page, s2.x + 10, s_box.top + 1)) fail('a triple click selects nothing');
  const p_first = g.left(hello.element, hello.own).line, p_last = g.left(behind.element, behind.own).line;
  const p_lines = set_lines.filter(i => i >= p_first && i <= p_last), paragraph = await editor.selection_boxes();
  if (paragraph.length !== p_lines.length) fail(`a paragraph of ${p_lines.length} lines selected shows in ${paragraph.length}`);
  else if (paragraph[0].x !== g.line_start(p_first).x || paragraph[0].top !== g.box(p_first).top
    || paragraph[paragraph.length - 1].x + paragraph[paragraph.length - 1].width !== g.line_end(p_last).x) fail('a paragraph selected does not reach from its first character to its last');
  if (JSON.stringify(editor.description) !== JSON.stringify(first.doc)) fail('moving and selecting changed the page');
}

// ---- the editor: what is selected goes, paragraphs become one and two ----
{
  const original = await core.xml();
  const see = async () => { const c = await editor.caret(); return c ? `${c.page}:${c.top}:${c.x}` : 'nowhere'; };
  const where = (edge) => { const box = editor.geometry.box(edge.line); return `${box.page}:${box.top}:${edge.x}`; };
  const find = (text) => { const w = click(editor.description, text); if (!w) fail(`"${text}" is not on the page`); return w || { element: 0, own: 0 }; };
  const put = async (w, n = 0) => {
    const g = editor.geometry, l = g.left(w.element, w.own + n), r = g.right(w.element, w.own + n), box = g.box(l.line);
    if (!await editor.click(box.page, l.x + (r.x - l.x) / 4, box.top + box.height / 2)) fail('a click on a character is not taken');
  };
  const pristine = async (what) => {
    if (await core.xml() !== original) fail(`${what}: the document is not the one it was`);
    else if (JSON.stringify(editor.description) !== JSON.stringify(first.doc)) fail(`${what}: the page is not the first page`);
  };
  // the history is empty here: everything above was taken back
  while (await editor.undo());

  // typing takes the place of what is selected, and both are taken back as one
  let w = find('second'), g = editor.geometry, box = g.box(g.left(w.element, w.own).line);
  await editor.select_word(box.page, g.left(w.element, w.own + 2).x + 10, box.top + 1);
  if (!await editor.insert('X') || !await editor.insert('Y')) fail('typing over a selection is not taken');
  if (!(await core.xml()).includes('<br/>A XY line') || await editor.selected()) fail('typing did not take the place of the word selected');
  if (await see() !== where(editor.geometry.right(find('XY').element, find('XY').own + 1))) fail(`after typing over a selection the caret is at ${await see()}`);
  if (!await editor.undo()) fail('typing over a selection is not taken back');
  await pristine('typing over a selection taken back');
  if (await editor.undo()) fail('typing over a selection was more than one group');

  // a word before the caret
  await put(find('second'), 3);
  if (!await editor.erase(-1, { word: true }) || !(await core.xml()).includes('<br/>A ond line')) fail('the backspace key with a word does not take "sec"');
  if (await see() !== where(editor.geometry.left(find('ond').element, find('ond').own))) fail(`a word taken, the caret is at ${await see()}`);
  await editor.undo();
  await pristine('a word taken and back');

  // the backspace key at the beginning of a paragraph: one with the one
  // before; the Enter key there: two again
  await put(find('Grüße'));
  const lines_before = editor.geometry.lines.length;
  if (!await editor.erase(-1)) fail('the backspace key at the beginning of a paragraph is not taken');
  let joined = find('it.Grüße');
  if (await see() !== where(editor.geometry.left(joined.element, joined.own + 3))) fail(`two paragraphs made one, the caret is at ${await see()}, not at the seam`);
  if ((await core.xml()).includes('role=')) fail('the second paragraph left its attributes to the first');
  if (!await editor.enter()) fail('the Enter key is not taken');
  w = find('Grüße');
  g = editor.geometry;
  if (await see() !== where(g.left(w.element, w.own)) || g.line_start(g.left(w.element, w.own).line).x !== g.left(w.element, w.own).x) fail(`after the Enter key the caret is at ${await see()}, not before "Grüße" at the beginning of a line`);
  if (g.lines.length !== lines_before) fail('the Enter key did not make the lines there were before');
  if (!await editor.undo() || !await editor.undo() || await editor.undo()) fail('a paragraph joined and split is not two groups');
  await pristine('a paragraph joined and split, both back');

  // what a document may not be is not done: a head takes no b
  w = find('Greetings');
  g = editor.geometry;
  await editor.click(0, g.right(w.element, w.own + 8).x + 20000, g.box(g.left(w.element, w.own).line).top + 1);
  const at_end = await see();
  if (await editor.erase(1)) fail('the delete key at the end of the head joined a paragraph with a b to it');
  if (await see() !== at_end || await editor.selected()) fail('a delete key that was refused moved the caret or left a selection');
  if (await editor.enter()) fail('the Enter key made two heads');
  if (await core.can_undo()) fail('a command that was refused left something to take back');
  await pristine('two commands refused');
  // ... nor everything at once (a letter has a paragraph)
  await editor.select_all();
  if (await editor.erase(-1) || !await editor.selected() || await core.can_undo()) fail('everything selected was deleted, or its selection is gone');
  await pristine('everything selected and the backspace key');

  // the Enter key inside an element inside an element, and the backspace
  // key there: the same document again
  await put(find('reader'), 3);
  if (!await editor.enter()) fail('the Enter key inside the i is not taken');
  if (!(await core.xml()).includes('<b>dear <i>rea</i></b></p><p><b><i>der</i></b>!<br/>')) fail('the Enter key inside the i did not make two of the i, the b and the paragraph');
  w = find('der');
  if (await see() !== where(editor.geometry.left(w.element, w.own))) fail(`after the Enter key inside the i the caret is at ${await see()}`);
  if (!await editor.insert('n')) fail('typing behind the Enter key is not taken');
  if (!(await core.xml()).includes('<p><b><i>nder</i></b>!')) fail('what is typed behind the Enter key is not in the second i');
  await editor.undo();
  if (!await editor.erase(-1) || await core.xml() !== original) fail('the backspace key behind the Enter key does not make the document it was');
  await editor.undo();
  await editor.undo();
  await pristine('Enter and backspace inside the i, both back');

  // the Enter key before a space: the layout drops the space the second
  // paragraph begins with, and the caret shows before its first word
  await put(find('second'), 5);
  await editor.step(1);
  if (!await editor.enter() || !(await core.xml()).includes('A second</p><p> line')) fail('the Enter key before a space is not taken');
  w = find('line');
  if (await see() !== where(editor.geometry.left(w.element, w.own))) fail(`behind the Enter key before a space the caret is at ${await see()}, not before the first word of the paragraph`);
  await editor.undo();
  await pristine('the Enter key before a space taken back');
  // a space typed at the end of a paragraph moves the caret
  w = find('€');
  await editor.click(0, editor.geometry.right(w.element, w.own).x + 20000, editor.geometry.box(editor.geometry.left(w.element, w.own).line).top + 1);
  const before_space = (await editor.caret()).x;
  if (!await editor.insert(' ') || !((await editor.caret()).x > before_space)) fail('a space typed at the end of a paragraph does not move the caret');
  await editor.undo();
  await pristine('a space at the end of a paragraph taken back');

  // a paragraph without content: the caret stands in it, the steps and the
  // lines pass through it, typing fills it, the backspace key takes it
  w = find('€');
  g = editor.geometry;
  await editor.click(0, g.right(w.element, w.own).x + 20000, g.box(g.left(w.element, w.own).line).top + 1);
  const end_of_p = await see();
  if (!await editor.enter()) fail('the Enter key at the end of a paragraph is not taken');
  if (!(await core.xml()).includes('€</p><p role="a &quot;b&quot;"/><list>')) fail('the Enter key at the end of a paragraph did not make one like it behind it');
  g = editor.geometry;
  const item = find('one'), item_box = g.box(g.left(item.element, item.own).line);
  let caret = await editor.caret();
  if (!caret || caret.top !== item_box.top || caret.x !== g.line_start(g.left(find('Grüße').element, find('Grüße').own).line).x || caret.height <= 0)
    fail(`in a paragraph without content the caret is at ${JSON.stringify(caret)}, not at the margin where the next paragraph begins (${item_box.top})`);
  const in_bare = await see();
  // (it takes no room: a click on the line that begins where it is, is a click on that line)
  await editor.click(item_box.page, g.left(item.element, item.own + 1).x + 10, item_box.top + item_box.height / 2);
  if (await see() !== where(g.left(item.element, item.own + 1))) fail(`a click on the line behind a paragraph without content goes to ${await see()}`);
  await editor.step(-1);
  if (!await editor.step(-1) || await see() !== in_bare) fail(`a step left from the paragraph behind goes to ${await see()}, not into the one without content`);
  if (!await editor.step(-1) || await see() !== end_of_p) fail(`a step left from a paragraph without content goes to ${await see()}`);
  if (!await editor.step(1) || await see() !== in_bare) fail(`a step right into a paragraph without content goes to ${await see()}`);
  if (!await editor.step(1) || await see() !== where(g.left(item.element, item.own))) fail(`a step right out of a paragraph without content goes to ${await see()}`);
  if (!await editor.line(-1) || await see() !== in_bare) fail(`a line up from the paragraph behind goes to ${await see()}, not into the one without content`);
  if (!await editor.line(-1) || (await editor.caret()).top !== g.box(g.left(find('Grüße').element, find('Grüße').own).line).top) fail('a line up from a paragraph without content does not go to the paragraph before');
  if (!await editor.line(1) || await see() !== in_bare) fail('a line down does not go into a paragraph without content');
  if (!await editor.insert('n') || !await editor.insert('e') || !await editor.insert('w')) fail('typing into a paragraph without content is not taken');
  w = find('new');
  g = editor.geometry;
  if (await see() !== where(g.right(w.element, w.own + 2)) || g.box(g.left(w.element, w.own).line).top !== item_box.top) fail(`typed into a paragraph without content, the caret is at ${await see()}`);
  if (g.box(g.left(find('one').element, find('one').own).line).top <= item_box.top) fail('a paragraph that got content did not move what stands behind it');
  await editor.undo();
  if (await see() !== in_bare) fail('the typing taken back, the caret is not in the paragraph without content');
  if (!await editor.erase(-1) || await see() !== end_of_p) fail(`the backspace key in a paragraph without content leaves the caret at ${await see()}`);
  await pristine('a paragraph made and taken by the backspace key');
  while (await editor.undo());
  await pristine('and all of that back');

  // an item without content has a line all the same -- its number --, and
  // the caret stands behind that
  w = find('one');
  g = editor.geometry;
  const one_box = g.box(g.left(w.element, w.own).line), one_x = g.left(w.element, w.own).x;
  await editor.click(one_box.page, g.right(w.element, w.own + 2).x + 20000, one_box.top + 1);
  if (!await editor.enter() || !(await core.xml()).includes('<item mark="1">one</item><item mark="1"/>')) fail('the Enter key at the end of an item did not make one like it');
  caret = await editor.caret();
  if (!caret || caret.x !== one_x || !(caret.top > one_box.top)) fail(`in an item without content the caret is at ${JSON.stringify(caret)}, not behind its number at ${one_x} in a line of its own`);
  if (!await editor.erase(-1)) fail('the backspace key in an item without content is not taken');
  await pristine('an item made and taken by the backspace key');
  while (await editor.undo());

  // a line break within the paragraph, where the document takes one
  await put(find('second'), 3);
  if (!await editor.break_line() || !(await core.xml()).includes('A sec<br/>ond line')) fail('a line break is not taken');
  w = find('ond');
  g = editor.geometry;
  if (await see() !== where(g.left(w.element, w.own)) || g.line_start(g.left(w.element, w.own).line).x !== g.left(w.element, w.own).x) fail(`behind a line break the caret is at ${await see()}, not at the beginning of the next line`);
  if (!await editor.erase(-1)) fail('the backspace key behind a line break is not taken');
  await pristine('a line break made and taken');
  await put(find('reader'), 3);
  if (await editor.break_line()) fail('a line break is taken where the document has none (in an i)');
  while (await editor.undo());

  // a selection over three paragraphs, typed over
  await put(find('behind'), 2);
  w = find('two');
  g = editor.geometry;
  const two_box = g.box(g.left(w.element, w.own).line);
  await editor.click(two_box.page, g.left(w.element, w.own + 1).x + 10, two_box.top + 1, true);
  if (!await editor.selected()) fail('a click with the Shift key selects nothing');
  if (!await editor.insert('Z')) fail('typing over three paragraphs is not taken');
  if (!(await core.xml()).endsWith('stands beZ<b>wo</b></p></letter>')) fail(`typing over three paragraphs leaves ${(await core.xml()).slice(-60)}`);
  await editor.undo();
  await pristine('typing over three paragraphs taken back');

  // the clipboard, as text: what is selected, a line for every paragraph
  // and every line break
  if (await editor.copy() !== '') fail('something is copied with nothing selected');
  w = find('second');
  g = editor.geometry;
  box = g.box(g.left(w.element, w.own).line);
  await editor.select_word(box.page, g.left(w.element, w.own + 2).x + 10, box.top + 1);
  if (await editor.copy() !== 'second') fail(`a word selected is copied as "${await editor.copy()}"`);
  await put(find('reader'), 3);
  await editor.click(box.page, g.left(w.element, w.own + 3).x + 10, box.top + 1, true);
  if (await editor.copy() !== 'der!\nA sec') fail(`a selection over a line break is copied as ${JSON.stringify(await editor.copy())}`);
  await put(find('behind'), 2);
  w = find('Grüße');
  g = editor.geometry;
  await editor.click(0, g.left(w.element, w.own + 2).x + 10, g.box(g.left(w.element, w.own).line).top + 1, true);
  if (await editor.copy() !== 'hind it.\nGr') fail(`a selection over two paragraphs is copied as ${JSON.stringify(await editor.copy())}`);
  await editor.select_all();
  const everything = await editor.copy();
  if (!everything.startsWith('Greetings\nHello, dear reader!\nA second line & an <end>.') || !everything.endsWith('behind it.\nGrüße – ä ö ü ß €\none\ntwo') || everything.split('\n').length !== 6)
    fail(`everything is copied as ${JSON.stringify(everything)}`);
  // cut: it goes, and is the answer
  await editor.select_word(box.page, editor.geometry.left(find('second').element, find('second').own + 2).x + 10, box.top + 1);
  if (await editor.cut() !== 'second' || !(await core.xml()).includes('<br/>A  line') || await editor.selected()) fail('a word is not cut');
  // ... and put in again where it was: the same document
  if (!await editor.paste('second') || await core.xml() !== original) fail('what was cut and put in again is not the document it was');
  await editor.undo();
  await editor.undo();
  await pristine('cut and paste taken back');
  if (await editor.cut() !== '' || await core.can_undo()) fail('something is cut with nothing selected');
  // lines put in are paragraphs; in a head, which takes no second, words
  await put(find('second'), 3);
  if (!await editor.paste('X\r\nY') || !(await core.xml()).includes('<br/>A secX</p><p>Yond line')) fail('two lines put in are not two paragraphs');
  w = find('Yond');
  if (await see() !== where(editor.geometry.right(w.element, w.own))) fail(`after two lines were put in the caret is at ${await see()}, not behind the last character put in`);
  if (!await editor.undo() || await editor.undo()) fail('lines put in are not one group');
  await pristine('two lines put in, taken back');
  await put(find('Greetings'), 3);
  if (!await editor.paste('X\nY') || !(await core.xml()).includes('<head>GreX Yetings</head>')) fail('two lines put into a head are not two words');
  await editor.undo();
  await pristine('two lines put into a head, taken back');

  // marks: laid over what is selected, taken from it, and switched for
  // what is typed next
  w = find('second');
  g = editor.geometry;
  box = g.box(g.left(w.element, w.own).line);
  const second_at = [box.page, g.left(w.element, w.own + 2).x + 10, box.top + 1];
  await editor.select_word(...second_at);
  if ((await editor.marks_now()).bold) fail('"second" is bold before it is made bold');
  if (!await editor.toggle('bold') || !(await core.xml()).includes('<br/>A <b>second</b> line')) fail('a word is not made bold');
  if (await editor.copy() !== 'second' || !(await editor.marks_now()).bold || (await editor.marks_now()).italic) fail('a word made bold is not selected any more, or not said to be bold');
  if (!await editor.toggle('bold') || await core.xml() !== original || await editor.copy() !== 'second') fail('bold taken from the word does not leave the document it was');
  if (!await editor.undo() || !await editor.undo() || await editor.undo()) fail('bold laid on and taken off is not two groups');
  await pristine('bold on and off, both back');
  // over a line break, which the mark does not take: a piece before it and one behind
  await put(find('Hello,'), 1);
  await editor.click(...second_at, true);
  if (!await editor.toggle('bold') || !(await core.xml()).includes('H<b>ello, dear <i>reader</i>!</b><br/><b>A se</b>cond line')) fail(`bold over a line break makes ${(await core.xml()).slice(36, 120)}`);
  if (!(await editor.marks_now()).bold || await editor.copy() !== 'ello, dear reader!\nA se') fail('bold over a line break: not said to be bold, or the selection is another');
  await editor.undo();
  await pristine('bold over a line break taken back');
  // from a part of what is bold
  w = find('dear');
  await editor.select_word(box.page, g.left(w.element, w.own + 1).x + 10, g.box(g.left(w.element, w.own).line).top + 1);
  if (!(await editor.marks_now()).bold || !await editor.toggle('bold') || !(await core.xml()).includes('Hello, dear<b> <i>reader</i></b>!')) fail('bold is not taken from a word of what is bold');
  await editor.undo();
  await pristine('bold taken from a word, and back');
  // a head takes none
  w = find('Greetings');
  await editor.select_word(0, g.left(w.element, w.own + 2).x + 10, g.box(g.left(w.element, w.own).line).top + 1);
  if (await editor.toggle('bold') || await core.can_undo()) fail('a head is made bold');
  await pristine('bold refused');
  if (await editor.toggle('underline')) fail('a mark the documents do not have is switched');
  // with nothing selected: the document stays, what is typed next is bold
  await put(find('second'), 3);
  if (!await editor.toggle('bold') || await core.can_undo() || !(await editor.marks_now()).bold) fail('bold switched with nothing selected changes the document, or is not said to be on');
  if (!await editor.insert('X') || !await editor.insert('Y') || !(await core.xml()).includes('A sec<b>XY</b>ond')) fail(`what is typed behind Ctrl+B is not bold: ${(await core.xml()).slice(85, 125)}`);
  w = find('XY');
  if (await see() !== where(editor.geometry.right(w.element, w.own + 1)) || !(await editor.marks_now()).bold) fail('typed bold, the caret is not behind it in the bold');
  if (!await editor.undo() || await editor.undo()) fail('bold typing is not one group');
  await pristine('bold typing taken back');
  // ... and in what is bold, not bold
  await put(find('dear'), 2);
  if (!(await editor.marks_now()).bold || !await editor.toggle('bold') || (await editor.marks_now()).bold) fail('bold is not switched off in what is bold');
  if (!await editor.insert('Z') || !await editor.insert('W') || !(await core.xml()).includes('<b>de</b>ZW<b>ar <i>reader</i></b>')) fail(`what is typed behind Ctrl+B in bold is bold: ${(await core.xml()).slice(40, 100)}`);
  await editor.undo();
  await pristine('typing without bold taken back');
  // a movement forgets the switch
  await put(find('second'), 3);
  await editor.toggle('bold');
  await editor.step(1);
  if ((await editor.marks_now()).bold || !await editor.insert('n') || (await core.xml()).includes('<b>n</b>')) fail('bold switched and the caret moved, what is typed is bold');
  await editor.undo();
  await pristine('typing behind a forgotten switch taken back');

  // attributes of paragraphs: set on the paragraphs the selection touches,
  // and the page shows it
  const MARGIN = 34015, RIGHT = 340157 - 34015, STEP = 22677;
  const begins = (text) => { const t = find(text), q = editor.geometry; return q.line_start(q.left(t.element, t.own).line).x; };
  const ends = (text) => { const t = find(text), q = editor.geometry; return q.line_end(q.left(t.element, t.own).line).x; };
  await put(find('Grüße'), 2);
  if (await editor.attribute_now('align') !== null || begins('Grüße') !== MARGIN) fail('the paragraph has an alignment before it is given one');
  if (!await editor.set_attribute('align', 'right') || await editor.attribute_now('align') !== 'right' || Math.abs(ends('€') - RIGHT) > 2) fail(`a paragraph set to the right ends at ${ends('€')}, not at ${RIGHT}`);
  if (!await editor.set_attribute('align', 'center') || Math.abs((begins('Grüße') - MARGIN) - (RIGHT - ends('€'))) > 2 || begins('Grüße') === MARGIN) fail(`a paragraph centred begins at ${begins('Grüße')} and ends at ${ends('€')}`);
  if (!await editor.set_attribute('align', null) || await core.xml() !== original) fail('the alignment taken away does not leave the document it was');
  if (!await editor.step_attribute('indent', 1) || await editor.attribute_now('indent') !== '1' || begins('Grüße') !== MARGIN + STEP) fail(`a paragraph one step in begins at ${begins('Grüße')}, not at ${MARGIN + STEP}`);
  if (!await editor.step_attribute('indent', 1) || begins('Grüße') !== MARGIN + 2 * STEP) fail(`a paragraph two steps in begins at ${begins('Grüße')}`);
  if (!await editor.step_attribute('indent', -1) || !await editor.step_attribute('indent', -1) || await editor.step_attribute('indent', -1) || await core.xml() !== original) fail('two steps out again do not leave the document it was, or a third is taken');
  while (await editor.undo());
  await pristine('alignment and indent, all back');
  // (the caret in an element inside the paragraph: it is the paragraph's)
  await put(find('dear'), 2);
  if (!await editor.set_attribute('align', 'center') || await editor.attribute_now('align') !== 'center' || !(await core.xml()).includes('<p id="p1" align="center">')) fail('a paragraph is not centred from inside an element in it, or not said to be');
  await editor.undo();
  await pristine('centred from inside an element, taken back');
  // two paragraphs at once; a head has no alignment; the selection stays
  await put(find('behind'), 2);
  w = find('Grüße');
  await editor.click(0, editor.geometry.left(w.element, w.own + 2).x + 10, editor.geometry.box(editor.geometry.left(w.element, w.own).line).top + 1, true);
  if (!await editor.set_attribute('align', 'justify') || !(await core.xml()).includes('<p id="p1" align="justify">') || !(await core.xml()).includes('align="justify">Grüße')) fail('two paragraphs selected are not both justified');
  // (to a fiftieth of a point: the spaces of a justified line are rounded)
  if (Math.abs(ends('second') - RIGHT) > 20) fail(`a justified line ends at ${ends('second')}, not at ${RIGHT}`);
  if (await editor.copy() !== 'hind it.\nGr') fail('the selection is another after an attribute was set');
  await editor.undo();
  await pristine('two paragraphs justified, taken back');
  await put(find('Greetings'), 2);
  if (await editor.set_attribute('align', 'center') || await core.can_undo() || await editor.set_attribute('colour', 'red')) fail('a head is given an alignment, or an attribute the documents do not have is set');

  // lists: the paragraph of the caret becomes an item of a list, of one
  // kind and of the other, and the page shows it
  const has = async (piece) => (await core.xml()).includes(piece);
  await put(find('Grüße'), 2);
  if ((await editor.lists_now()).bullets || !await editor.toggle_list('bullets') || !await has('</p><ul><li>Grüße – ä ö ü ß €</li></ul><list>')) fail('a paragraph is not made the item of a list');
  w = find('Grüße');
  g = editor.geometry;
  if (!(await editor.lists_now()).bullets || (await editor.lists_now()).numbers) fail('the item of a list of bullets is not said to be one, or one of numbers');
  // (further in, and behind its mark, which is no text of the document)
  if (g.left(w.element, w.own).x <= MARGIN + STEP) fail(`an item is not set as one: its text begins at ${g.left(w.element, w.own).x}, not behind a mark at ${MARGIN + STEP}`);
  if (await see() !== where(g.left(w.element, w.own + 2))) fail(`a paragraph made an item, the caret is at ${await see()}, not where it was in the text`);
  const bullet_x = g.left(w.element, w.own).x;
  if (!await editor.toggle_list('numbers') || !await has('</p><ol><li>Grüße – ä ö ü ß €</li></ol><list>') || !(await editor.lists_now()).numbers || (await editor.lists_now()).bullets) fail('an item of bullets is not made one of numbers');
  w = find('Grüße');
  if (editor.geometry.left(w.element, w.own).x === bullet_x) fail('a number is as wide as a bullet: the page did not change with the kind of the list');
  // the Enter key at its end: a second item; in that, which has no content: the list ends, and what is typed is a paragraph
  await editor.line_edge(true);
  if (!await editor.enter() || !await has('€</li><li/></ol>')) fail('the Enter key at the end of an item did not make a second');
  // (the backspace key behind a character in an item takes the character, and the item stays one)
  if (!await editor.insert('y') || !await editor.erase(-1) || !await has('€</li><li/></ol>')) fail('a character typed into an item and taken by the backspace key does not leave the item');
  if (!await editor.enter() || !await has('€</li></ol><p/><list>') || (await editor.lists_now()).numbers) fail('the Enter key in an item without content did not end the list');
  if (!await editor.insert('x') || !await has('</ol><p>x</p><list>')) fail('behind a list that was ended no paragraph is typed');
  // the backspace key at the beginning of an item: a paragraph first, then one with the paragraph before
  await put(find('Grüße'));
  if (!await editor.erase(-1) || !await has('it.</p><p>Grüße – ä ö ü ß €</p><p>x</p>')) fail('the backspace key at the beginning of an item did not make it a paragraph');
  w = find('Grüße');
  if (await see() !== where(editor.geometry.left(w.element, w.own))) fail(`an item made a paragraph by the backspace key, the caret is at ${await see()}`);
  if (!await editor.erase(-1) || !await has('it.Grüße')) fail('the backspace key at the beginning of the paragraph that was an item did not join it to the one before');
  while (await editor.undo());
  await pristine('lists, all back');
  // (a list taken back, the caret is in the paragraph again: what is typed next is typed there)
  await put(find('Grüße'), 2);
  await editor.line_edge(true);
  if (!await editor.toggle_list('bullets') || !await editor.undo() || !await editor.insert('!') || !await has('€!</p><list>')) fail(`a list switched on at the end of a paragraph and taken back, what is typed makes ${(await core.xml()).match(/€.*<list>/)}`);
  await editor.undo();
  await pristine('a list taken back and typed behind');
  // switched twice it is the paragraph again (without the attributes it had)
  await put(find('Grüße'), 2);
  if (!await editor.toggle_list('bullets') || !await editor.toggle_list('bullets') || !await has('it.</p><p>Grüße – ä ö ü ß €</p><list>')) fail('a list switched on and off does not leave a paragraph');
  if (!await editor.undo() || !await editor.undo() || await editor.undo()) fail('a list switched on and off is not two groups');
  await pristine('a list on and off, taken back');
  // what the document does not take is not done: the first paragraph of a letter is no item
  await put(find('second'), 2);
  if (await editor.toggle_list('numbers') || await core.can_undo() || await editor.toggle_list('letters')) fail('the first paragraph of a letter is made an item, or a list the documents do not have is switched');
  await pristine('a list the document does not take');

  // tables: one comes in behind the paragraph of the caret, the caret in
  // its first cell; the Tab key goes from cell to cell
  await put(find('Grüße'), 2);
  if (await editor.in_table() || await editor.insert_row(1) || await editor.delete_column() || await editor.tab(1) || await core.can_undo()) fail('outside of a table the commands of one are taken');
  if (!await editor.insert_table(2, 3) || !await has('€</p><table><row><cell/><cell/><cell/></row><row><cell/><cell/><cell/></row></table><list>')) fail('a table is not put in behind the paragraph of the caret');
  // (rows without content have the height of a line all the same: the stylesheet sees to it)
  if (editor.geometry.rows.length !== 2 || editor.geometry.rows[0].top >= editor.geometry.rows[1].top || editor.geometry.rows[0].cells.length !== 3) fail(`a table of two rows and three columns without content is set as ${editor.geometry.rows.length} rows of paragraphs side by side`);
  if (!await editor.in_table() || !await editor.insert('alpha') || !await editor.tab(1) || !await editor.insert('beta') || !await editor.tab(1) || !await editor.tab(1) || !await editor.insert('delta')) fail('typing and the Tab key in a new table are not taken');
  if (!await has('<row><cell>alpha</cell><cell>beta</cell><cell/></row><row><cell>delta</cell><cell/><cell/></row>')) fail(`typed with the Tab key between, the table is ${(await core.xml()).match(/<table.*<\/table>/)}`);
  // the cells of a row stand side by side, the rows under one another
  let alpha = find('alpha'), beta = find('beta'), delta = find('delta');
  g = editor.geometry;
  const top_of = (t) => g.box(g.left(t.element, t.own).line).top, x_of = (t, n = 0) => g.left(t.element, t.own + n).x;
  if (top_of(alpha) !== top_of(beta) || x_of(beta) <= g.right(alpha.element, alpha.own + 4).x || top_of(delta) <= top_of(alpha) || x_of(delta) !== x_of(alpha)) fail('the cells of a table do not stand in rows and columns');
  const column = x_of(beta) - x_of(alpha);
  // a click into a cell is in that cell: one with text, and one without
  await put(beta, 1);
  if (await see() !== where(g.left(beta.element, beta.own + 1))) fail(`a click into the second cell of a row puts the caret at ${await see()}`);
  await editor.click(0, x_of(beta) + column + 3000, top_of(alpha) + 2000);
  if (!await editor.insert('gamma') || !await has('<cell>beta</cell><cell>gamma</cell></row>')) fail('a click into a cell without content is not in that cell');
  // a line down stays in the column, and a line up comes back
  await put(find('beta'), 1);
  if (!await editor.line(1) || !await editor.insert('epsi') || !await has('<row><cell>delta</cell><cell>epsi</cell><cell/></row>')) fail('a line down from a cell does not go to the cell under it');
  if (!await editor.line(-1) || !await editor.insert('X') || !/<cell>alpha<\/cell><cell>[a-zX]*X[a-zX]*<\/cell><cell>gamma/.test(await core.xml())) fail('a line up from a cell does not go to the cell over it');
  await editor.undo();
  // (out of the table: from its first row up into the paragraph before it, from its last down into what follows)
  await put(find('gamma'), 1);
  if (!await editor.line(-1) || await editor.in_table() || !await editor.line(1) || !await editor.in_table() || !await editor.line(1) || !await editor.line(1) || await editor.in_table()) fail('lines up and down do not leave a table at its first and last row, or do not enter it');
  // the Enter key in a cell breaks a line, and makes no cell; the cell
  // beside it is still hit at the height of that second line
  await put(find('alpha'), 2);
  if (!await editor.enter() || !await has('<row><cell>al<br/>pha</cell><cell>beta</cell><cell>gamma</cell></row>')) fail('the Enter key in a cell did not break a line in it');
  // (a line up in a cell of two lines stays in the cell)
  if (!await editor.line(-1) || !await editor.insert('Q') || !await has('<cell>Qal<br/>pha</cell>')) fail('a line up from the second line of a cell does not go to its first');
  await editor.undo();
  g = editor.geometry;
  const pha = find('pha');
  beta = find('beta');
  if (top_of(pha) <= top_of(beta)) fail('a line break in a cell made no second line');
  await editor.click(0, x_of(beta, 2) + 10, top_of(pha) + 2000);
  if (await see() !== where(g.left(beta.element, beta.own + 2))) fail(`a click beside the second line of a cell, in the column of its neighbour, puts the caret at ${await see()}`);
  await editor.undo();
  // a cell stays: the backspace key at its beginning and the delete key at its end take nothing
  await put(find('beta'));
  const kept_table = await core.xml();
  if (await editor.erase(-1) || await core.xml() !== kept_table) fail('the backspace key at the beginning of a cell is taken');
  await editor.line_edge(true);
  if (await editor.erase(1) || await core.xml() !== kept_table) fail('the delete key at the end of a cell is taken');
  // columns and rows come in and go
  await put(find('alpha'), 2);
  if (!await editor.insert_column(1) || !await has('<row><cell>alpha</cell><cell/><cell>beta</cell><cell>gamma</cell></row><row><cell>delta</cell><cell/><cell>epsi</cell><cell/></row>')) fail('a column is not put in behind the column of the caret');
  if (!await editor.tab(1) || !await editor.delete_column() || await core.xml() !== kept_table || !await editor.in_table()) fail('a column put in and taken out does not leave the table it was');
  if (!await editor.insert('Y') || !await has('<cell>Ybeta</cell>')) fail('a column taken out, the caret is not in the cell behind it');
  await editor.undo();
  if (!await editor.insert_row(1) || !await has('<cell>gamma</cell></row><row><cell/><cell/><cell/></row><row><cell>delta</cell>')) fail('a row is not put in under the row of the caret');
  if (!await editor.insert_row(-1) || !await has('<table><row><cell/><cell/><cell/></row><row><cell>alpha</cell>')) fail('a row is not put in over the row of the caret');
  if (!await editor.line(-1) || !await editor.delete_row() || !await editor.line(1) || !await editor.delete_row() || await core.xml() !== kept_table) fail('two rows put in and taken out do not leave the table it was');
  if (!await editor.insert('Z') || !await has('<cell>delta</cell><cell>Zepsi</cell>')) fail('a row taken out, the caret is not in the cell under it');
  await editor.undo();
  // its borders, switched on and off: lines on the page
  const ruled = () => editor.description.pages[0].ops.filter(op => op[0] === 'line').length;
  if (await editor.border_now() || ruled() !== 0) fail('a table has borders before it is given them');
  if (!await editor.toggle_border() || !await has('<table border="yes">') || !await editor.border_now() || ruled() === 0) fail('the borders of a table are not switched on, or not drawn');
  if (!await editor.toggle_border() || await core.xml() !== kept_table || await editor.border_now() || ruled() !== 0) fail('the borders of a table are not switched off');
  // the Tab key behind the last cell: a row comes in; Shift+Tab goes back
  await put(find('epsi'), 1);
  if (!await editor.tab(1) || !await editor.tab(1) || !await has('<cell>epsi</cell><cell/></row><row><cell/><cell/><cell/></row></table>')) fail('the Tab key behind the last cell of a table made no row');
  if (!await editor.tab(-1) || !await editor.tab(-1) || await editor.copy() !== 'epsi') fail(`Shift+Tab twice from a new row selects "${await editor.copy()}", not the cell before the last of the row over it`);
  // the rows go one by one, and the table with the last of them
  if (!await editor.delete_row() || !await editor.delete_row() || !await editor.in_table() || !await editor.delete_row() || await editor.in_table() || !await has('€</p><list>')) fail('a table does not go with its last row');
  while (await editor.undo());
  await pristine('a table, all back');

  // beside the page: the structure of the document and where the caret is in it
  await put(find('reader'), 2);
  const outline = await editor.outline(), path = await editor.path();
  if (outline.map(e => e.name).join(' ') !== 'letter head p b i br p list item item b' || outline.map(e => e.depth).join('') !== '01123211223') fail(`the outline is ${outline.map(e => e.name + e.depth).join(' ')}`);
  if (path.map(p => p.name).join(' ') !== 'letter p b i' || path[3].node !== outline[4].node) fail(`the caret in "reader" is in ${path.map(p => p.name).join(' ')}`);
  // ... the attributes an element is declared to have, set as far as the DTD takes them
  const p1 = path[1].node, declared = await editor.attributes_of(p1);
  if (declared.map(a => a.name).join(' ') !== 'id role align indent' || declared[0].value !== 'p1' || !declared[0].id || declared[2].value !== null
    || declared[2].tokens.join(' ') !== 'left center right justify' || declared[1].tokens !== null || declared[1].required) fail(`a paragraph is said to have ${JSON.stringify(declared)}`);
  if (!await editor.set_attribute_of(p1, 'align', 'right') || !await has('<p id="p1" align="right">') || Math.abs(ends('behind') - RIGHT) > 2) fail('an attribute set beside the page is not set, or the page does not show it');
  if (await editor.set_attribute_of(p1, 'align', 'middle') || await editor.set_attribute_of(p1, 'align', 'right') || await editor.set_attribute_of(p1, 'colour', 'red') || await editor.set_attribute_of(0, 'align', 'left')) fail('a value the declaration has not, a value that is there already, an attribute it has not or of no element is set');
  if (!await editor.set_attribute_of(p1, 'align', null) || await core.xml() !== original) fail('an attribute taken away beside the page does not leave the document it was');
  const first_item = outline[8].node;
  if (!(await editor.attributes_of(first_item))[0].required || await editor.set_attribute_of(first_item, 'mark', null) || !await editor.set_attribute_of(first_item, 'mark', 'a') || !await has('<item mark="a">one</item>')) fail('a required attribute is taken away, or not set to another value');
  while (await editor.undo());
  await pristine('attributes set beside the page, all back');
  // ... a click on an element of the structure: the caret goes into it
  w = find('Greetings');
  if (!await editor.go_to(outline[1].node) || await see() !== where(editor.geometry.left(w.element, w.own)) || (await editor.path()).map(p => p.name).join(' ') !== 'letter head') fail(`the caret sent into the head is at ${await see()}`);
  w = find('one');
  if (!await editor.go_to(outline[7].node) || await see() !== where(editor.geometry.left(w.element, w.own)) || (await editor.path()).map(p => p.name).join(' ') !== 'letter list item') fail(`the caret sent into the list is at ${await see()}, in ${(await editor.path()).map(p => p.name).join(' ')}`);
  if (await editor.go_to(0) || await editor.go_to(-1)) fail('the caret is sent into what is no element');
  // ... and the document as it is written, with the element of the caret in it
  await put(find('two'), 1);
  let written = await editor.source();
  if (written.xml !== original || written.xml.slice(written.from, written.to) !== '<b>two</b>' || written.from !== original.indexOf('<b>two</b>')) fail(`the element of the caret in the source is ${JSON.stringify(written.xml.slice(written.from, written.to))} at ${written.from}`);
  await put(find('Grüße'), 2);
  written = await editor.source();
  if (written.xml.slice(written.from, written.to) !== '<p role="a &quot;b&quot;">Grüße – ä ö ü ß €</p>') fail(`the paragraph of the caret in the source is ${JSON.stringify(written.xml.slice(written.from, written.to))}`);

  // the clipboard with marks. HTML read: marks from elements and from styles, paragraphs, lists,
  // what a word processor makes of a list, an empty line, entities, a table as a paragraph a row
  const read = (html) => from_html(html).map(p => (p.list ? p.list + ':' : '') + p.runs.map(r => (r.br ? '/' : (r.marks.length > 0 ? '[' + r.marks.map(m => m[0]).join('') + ']' : '') + r.text)).join('|')).join(' ## ');
  const reads = [
    ['<p>one <b>two <i>three</i></b> four</p>', 'one |[b]two |[bi]three| four'],
    ['<strong>s</strong><em>e</em><u>u</u> plain', '[b]s|[i]e|[u]u| plain'],
    ['<b style="font-weight:normal"><span style="font-weight:700">bold</span> plain <span style="font-style:italic;text-decoration:underline">iu</span></b>', '[b]bold| plain |[iu]iu'],
    ['<ul><li>a</li><li><p>b</p></li></ul><ol><li>c</li></ol><p>d</p>', 'bullets:a ## bullets:b ## numbers:c ## d'],
    ["<p style='mso-list:l0 level1 lfo1'><![if !supportLists]><span style='mso-list:Ignore'>1.<span>&nbsp;&nbsp;</span></span><![endif]>first</p><p style='mso-list:l1 level1 lfo2'><![if !supportLists]><span style='font-family:Symbol;mso-list:Ignore'>\u00b7<span>&nbsp;</span></span><![endif]>dot</p>", 'numbers:first ## bullets:dot'],
    ['<p>a</p><p><o:p>&nbsp;</o:p></p><p>Gr&uuml;&szlig;e &amp; &#8364; &#x20AC;<br>zweite</p>', 'a ##  ## Grüße & € €|/|zweite'],
    ['<html><head><title>t</title><style>p { color: red }</style></head><body><!--StartFragment-->in<!--EndFragment--> out</body></html>', 'in'],
    ['<table><tr><td>a</td><td><b>b</b></td></tr><tr><td>c</td></tr></table>\n tail <span style="display:none">gone</span>', 'a |[b]b ## c ## tail'],
    ['  just\n   text  ', 'just text'],
    ['<script>x</script><!-- nothing -->', ''],
  ];
  for (const [html, expected] of reads) if (read(html) !== expected) fail(`HTML ${JSON.stringify(html.slice(0, 60))} is read as ${JSON.stringify(read(html))}, not ${JSON.stringify(expected)}`);
  // ... and written: what was read is read again from what is written of it
  const round = '<p>one <b>two </b><b><i>three</i></b> &lt;&amp;&gt;</p><ul><li>a</li><li>b</li></ul><ol><li>c<br>d</li></ol><p><u>e</u></p>';
  if (to_html(from_html(round)) !== round) fail(`HTML written of what was read is ${to_html(from_html(round))}`);
  // what is selected, as HTML: the marks the editor has names for, a paragraph for whatever makes one
  w = find('Hello');
  g = editor.geometry;
  await editor.select_paragraph(0, g.left(w.element, w.own + 2).x + 10, g.box(g.left(w.element, w.own).line).top + 2000);
  let copied = await editor.copy_html();
  if (!copied.startsWith('<p>Hello, <b>dear </b><b><i>reader</i></b>!<br>A second line &amp; an &lt;end&gt;. It goes') || !copied.endsWith('behind it.</p>')) fail(`a paragraph is copied as ${copied.slice(0, 120)}`);
  await editor.select_all();
  copied = await editor.copy_html();
  if (!copied.startsWith('<p>Greetings</p><p>Hello, <b>dear </b>') || !copied.endsWith('behind it.</p><p>Grüße – ä ö ü ß €</p><p>one</p><p><b>two</b></p>')) fail(`everything is copied as ${copied.slice(0, 60)} ... ${copied.slice(-90)}`);
  await put(find('Grüße'), 2);
  if (await editor.copy_html() !== '' || (await editor.copy_rich()).length !== 0) fail('with nothing selected there is HTML to copy');
  // HTML put in: text with its marks, where the caret is; a mark the documents have no element for is left out
  if (!await editor.paste_html('<b>fett</b> und <i>kursiv <u>x</u></i>') || !await has('>Gr<b>fett</b> und <i>kursiv x</i>üße – ')) fail(`HTML put into a paragraph makes ${(await core.xml()).match(/<p role.*?<\/p>/)}`);
  if (await editor.selected() || !await editor.insert('!') || !await has('<i>kursiv x!</i>üße')) fail('behind what was put in, the caret is not at its end');
  if (!await editor.undo() || !await editor.undo() || await editor.undo()) fail('HTML put in is not taken back as one');
  await pristine('HTML put in, taken back');
  // into the bold: what comes plain stays plain, what comes bold is one with it
  await put(find('dear'), 2);
  if (!await editor.paste_html('<span style="font-weight:normal">x</span><b>y</b>') || !await has('<b>de</b>x<b>yar <i>reader</i></b>')) fail(`HTML put into a mark makes ${(await core.xml()).match(/<p id.*?!/)}`);
  await editor.undo();
  await pristine('HTML put into a mark, taken back');
  // paragraphs and lists: the first goes on in the paragraph of the caret, the items are items, what follows is a paragraph again
  await put(find('Grüße'), 2);
  await editor.line_edge(true);
  if (!await editor.paste_html('<p>eins</p><ul><li>zwei</li><li><b>drei</b></li></ul><p>vier</p>')) fail('paragraphs and a list are not put in');
  if (!await has('€eins</p><ul><li>zwei</li><li><b>drei</b></li></ul><p>vier</p><list>')) fail(`paragraphs and a list put in make ${(await core.xml()).match(/€.*<list>/)}`);
  if ((await editor.lists_now()).bullets || !await editor.insert('!') || !await has('<p>vier!</p>')) fail('behind paragraphs put in, the caret is not at the end of the last');
  await editor.undo();
  if (!await editor.undo() || await editor.undo()) fail('paragraphs and a list put in are not taken back as one');
  await pristine('paragraphs and a list put in, taken back');
  // into a paragraph without content a list comes as a list, its first item too
  await put(find('Grüße'), 2);
  await editor.line_edge(true);
  await editor.enter();
  if (!await editor.paste_html('<ol><li>a</li><li>b</li></ol>') || !await has('€</p><ol><li>a</li><li>b</li></ol><list>')) fail(`a list put into a paragraph without content makes ${(await core.xml()).match(/€.*<list>/)}`);
  // ... and what is selected of it is copied as the list it is
  await editor.select_all();
  if (!(await editor.copy_html()).includes('ß €</p><ol><li>a</li><li>b</li></ol><p>one</p>')) fail(`a list is copied as ${(await editor.copy_html()).slice(-80)}`);
  while (await editor.undo());
  await pristine('a list put into a paragraph without content, taken back');
  // (into a paragraph with content the first item goes on in it; into one all of whose content is selected, it is an item)
  await put(find('Grüße'), 2);
  await editor.line_edge(true);
  if (!await editor.paste_html('<ul><li>x</li><li>y</li></ul>') || !await has('€x</p><ul><li>y</li></ul><list>')) fail(`a list put in at the end of a paragraph makes ${(await core.xml()).match(/€.*<list>/)}`);
  await editor.undo();
  w = find('Grüße');
  await editor.select_paragraph(0, editor.geometry.left(w.element, w.own + 2).x + 10, editor.geometry.box(editor.geometry.left(w.element, w.own).line).top + 2000);
  if (!await editor.paste_html('<ul><li>x</li><li>y</li></ul>') || !await has('it.</p><ul><li>x</li><li>y</li></ul><list>')) fail(`a list put in over all of a paragraph makes ${(await core.xml()).match(/it\.<\/p>.*<list>/)}`);
  await editor.undo();
  await pristine('a list put in at the end of a paragraph and over one, taken back');
  // (text with a backslash and a line feed in it is copied as it is)
  const odd = await core.element_node(find('Grüße').element);
  await core.group();
  await core.replace_text(odd, 0, 0, 'q\\r\nz', true);
  await editor.set();
  w = find('Grüße');
  await editor.select_paragraph(0, editor.geometry.left(w.element, w.own + 2).x + 10, editor.geometry.box(editor.geometry.left(w.element, w.own).line).top + 2000);
  if ((await editor.copy_rich())[0]?.runs[0]?.text !== 'q\\r\nzGrüße – ä ö ü ß €') fail(`text with a backslash and a line feed is copied as ${JSON.stringify((await editor.copy_rich())[0]?.runs[0]?.text)}`);
  await core.undo();
  await editor.set();
  await pristine('text with a backslash, taken back');
  // where the document takes no second paragraph and no line break: a space
  await put(find('Greetings'), 2);
  if (!await editor.paste_html('<p>x</p><p>y</p>') || !await has('<head>Grx yeetings</head>')) fail(`two paragraphs put into the head make ${(await core.xml()).match(/<head>.*<\/head>/)}`);
  await editor.undo();
  // in the place of what is selected; and nothing where the HTML has nothing
  w = find('second');
  await editor.select_word(0, editor.geometry.left(w.element, w.own + 2).x + 10, editor.geometry.box(editor.geometry.left(w.element, w.own).line).top + 2000);
  if (!await editor.paste_html('<i>2nd</i>') || !await has('<br/>A <i>2nd</i> line')) fail('HTML does not take the place of what is selected');
  await editor.undo();
  if (await editor.paste_html('<style>p {}</style>') || await editor.paste_html('') || await core.can_undo()) fail('HTML with nothing in it is put in');
  await pristine('HTML in the place of a word, taken back');

  // finding: the next place and the one before, round the end, with and without capitals, over a mark
  await put(find('Greetings'));
  if (await editor.find('nowhere') !== 0 || await editor.find('') !== 0 || await editor.selected()) fail('a text that is nowhere is found, or the selection is another');
  if (await editor.find('LINE') !== 1 || await editor.copy() !== 'line') fail(`"LINE" finds "${await editor.copy()}"`);
  w = find('line');
  g = editor.geometry;
  let marked_boxes = await editor.selection_boxes();
  if (marked_boxes.length !== 1 || marked_boxes[0].x !== g.left(w.element, w.own).x || marked_boxes[0].x + marked_boxes[0].width !== g.right(w.element, w.own + 3).x) fail('what is found is not what is shown selected');
  if (await editor.find('LINE') !== 1 || await editor.copy() !== 'line' || (await editor.selection_boxes())[0].x === marked_boxes[0].x) fail('the next "line" (in "lines") is not found');
  if (await editor.find('LINE') !== 2 || (await editor.selection_boxes())[0].x !== marked_boxes[0].x) fail('behind the last place the search does not go round to the first');
  if (await editor.find('LINE', { backward: true }) !== 2 || (await editor.selection_boxes())[0].x === marked_boxes[0].x) fail('before the first place the search does not go round to the last');
  if (await editor.find('LINE', { exact: true }) !== 0 || await editor.copy() !== 'line') fail('with its capitals "LINE" is found');
  if (await editor.find('dear reader!') !== 2 || await editor.copy() !== 'dear reader!') fail(`a text over the end of a mark is found as "${await editor.copy()}"`);
  if (await editor.find('behind it.Grüße') !== 0) fail('a text is found over two paragraphs');
  // replacing: the place selected, then the next is found; found bold, it stays bold
  // (what is selected and is not the text stays what it is)
  w = find('second');
  await editor.select_word(0, editor.geometry.left(w.element, w.own + 2).x + 10, editor.geometry.box(editor.geometry.left(w.element, w.own).line).top + 2000);
  let step = await editor.replace('DEAR', 'kind');
  if (step.replaced || step.found !== 2 || await editor.copy() !== 'dear' || await core.can_undo() || !await has('A second line')) fail('the first step of replacing does more than find');
  step = await editor.replace('DEAR', 'kind');
  if (!step.replaced || step.found !== 0 || !await has('Hello, <b>kind <i>reader</i></b>!')) fail(`"dear" replaced makes ${(await core.xml()).match(/Hello.*?!/)}`);
  w = find('kind');
  if (await see() !== where(editor.geometry.right(w.element, w.own + 3))) fail(`after a replacement with no further place the caret is at ${await see()}`);
  if (!await editor.undo() || await editor.undo()) fail('a replacement is not taken back as one');
  await pristine('a replacement, taken back');
  // all of them, taken back as one; none where there is none
  // (what was typed before is not taken back with them)
  await put(find('Greetings'));
  await editor.insert('q');
  const many = await editor.replace_all('e', 'E', { exact: true });
  if (many !== 21 || !await has('<head>qGrEEtings</head>') || !await has('<i>rEadEr</i>') || !await has('GrüßE') || !await has('<item mark="1">onE</item>')) fail(`all "e" replaced: ${many} of them, ${(await core.xml()).slice(0, 110)}`);
  w = find('onE');
  if (await see() !== where(editor.geometry.right(w.element, w.own + 2))) fail(`after all places were replaced the caret is at ${await see()}, not behind the last`);
  if (!await editor.undo() || !await has('<head>qGreetings</head>') || !await editor.undo() || await editor.undo()) fail('all places replaced are not taken back as one, apart from what was typed before');
  await pristine('all places replaced, taken back');
  if (await editor.replace_all('nowhere', 'x') !== 0 || await editor.replace_all('', 'x') !== 0 || await core.can_undo()) fail('a text that is nowhere is replaced');

  // THE ROUND: a document worked on with everything there is -- an item of a list, a table, marks,
  // attributes, HTML put in, text replaced -- is written, read again by another core, and is the
  // same document there, which sets the same pages; and all of it taken back is the first document.
  await put(find('Grüße'), 2);
  await editor.line_edge(true);
  const worked_on = [
    () => editor.enter(), () => editor.insert('fresh & <new> "text"'), () => editor.toggle_list('numbers'), () => editor.enter(), () => editor.insert('zweiter'),
    () => editor.insert_table(2, 2), () => editor.insert('a cell'), () => editor.tab(1), () => editor.insert('ü€'), () => editor.toggle_border(), () => editor.insert_row(1),
    async () => { const t = find('while'); return editor.select_word(0, editor.geometry.left(t.element, t.own + 2).x + 10, editor.geometry.box(editor.geometry.left(t.element, t.own).line).top + 2000); },
    () => editor.toggle('italic'), () => editor.set_attribute('align', 'justify'), () => editor.step_attribute('indent', 1),
    async () => { await put(find('word'), 2); return editor.paste_html('<i>x</i>y<p>z <b>bold</b></p>'); },
    async () => await editor.replace_all('it', 'IT') > 0,
    async () => editor.set_attribute_of((await editor.path())[0].node, 'lang', 'en'),
  ];
  for (const [index, work] of worked_on.entries()) if (!await work()) fail(`the round: step ${index + 1} of the work is not taken`);
  const worked = await core.xml();
  for (const piece of ['<letter lang="en" id="l1">', 'align="justify" indent="1"', '<i>while</i>,', 'wo<i>x</i>y</p><p align="justify" indent="1">z <b>bold</b>rd', '<ol><li>fresh &amp; &lt;new&gt; "text"</li><li>zweITer</li></ol>',
    '<table border="yes"><row><cell>a cell</cell><cell>ü€</cell></row><row><cell/><cell/></row><row><cell/><cell/></row></table>'])
    if (!worked.includes(piece)) fail(`the round: the work did not leave ${piece} in ${worked}`);
  const round_files = new core_wasi.MemoryFiles({ '/work/xml.dcl': declaration, '/work/letter.dtd': dtd, '/work/round.xml': prolog + worked + '\n', '/work/untouched.xml': prolog + begin + '\n' });
  const second = new Core(await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm'))), { cwd: '/work', files: round_files });
  // (the letter nobody touched is written as it was read -- but for the line ends between the
  // elements of the letter, which are no part of it -- and what is written is read as the same)
  if (begin !== letter.split('\n').slice(2).join('')) fail(`the round: the letter as opened is written as another than it was read: ${begin}`);
  if ((await second.open('untouched.xml', { declaration: 'xml.dcl' })).status !== 0 || await second.xml() !== begin) fail('the round: the letter written untouched is read as another');
  const again = new Editor({ core: second, engine, prolog, stylesheet: 'letter.dsl', declaration: 'xml.dcl', ...handles });
  const reopened = await again.open('round.xml');
  if (reopened.status !== 0) fail(`the round: the document written after the work is not read again (${reopened.status}) ${reopened.messages ?? ''}`);
  else {
    if (await second.xml() !== worked) fail('the round: read again, the document is another than the one written');
    if (JSON.stringify(again.description) !== JSON.stringify(editor.description)) fail('the round: read again, the document sets other pages');
    // (and it is worked on there as here: a row of its table goes, the list goes on)
    await again.go_to((await again.outline()).find(e => e.name === 'cell').node);
    if (!await again.delete_row() || !(await second.xml()).includes('<table border="yes"><row><cell/><cell/></row><row><cell/><cell/></row></table>')) fail('the round: the table read again is not worked on');
  }
  await second.close();
  while (await editor.undo());
  await pristine('the round, all back');

  // SPELLING: with a dictionary the letter as it is opened has no misspelled word; one that is
  // typed is marked when the caret has left it, where it stands on the page; the word at a point
  // is selected and comes with what might be meant; a suggestion takes its place, as one thing to
  // take back; a word of the user's is right from then on.
  if ((await editor.misspellings()).length !== 0) fail('spelling: words are misspelled before a dictionary is read');
  core_files.write('/work/letter.aff', readFileSync(join(data, 'letter.aff')));
  core_files.write('/work/letter.dic', readFileSync(join(data, 'letter.dic')));
  if (await editor.dictionary('letter.aff', 'letter.dic') !== 0) fail('spelling: the dictionary of the letter is not read');
  else {
    const unknown = await core.spell_unknown();
    if (unknown.length !== 0) fail(`spelling: the dictionary of the letter asks what is not understood: ${unknown.join(' ')}`);
    const texts = async () => { const all = []; for (const m of await core.spell_wrong()) { await core.keep(0, m.from.holder, m.from.at, true); await core.keep(1, m.to.holder, m.to.at, false); all.push(await editor.copy()); } return all.join(' '); };
    if ((await editor.misspellings()).length !== 0) fail(`spelling: the letter as opened has misspelled words: ${await texts()}`);
    await put(find('while'), 0);
    for (const character of 'wrnog') await editor.insert(character);
    // (the word being typed is none yet for the page, but one for the core)
    if ((await editor.misspellings()).length !== 0) fail('spelling: a word is marked while it is typed');
    if ((await core.spell_wrong()).length !== 1) fail('spelling: the core does not name the word that is being typed');
    await editor.insert(' ');
    let wrong = await editor.misspellings();
    const typed = find('wrnog'), left = editor.geometry.left(typed.element, typed.own), right = editor.geometry.right(typed.element, typed.own + 4);
    if (wrong.length !== 1 || wrong[0].boxes.length !== 1) fail(`spelling: ${wrong.length} words are marked after one misspelled word was typed`);
    else {
      const box = wrong[0].boxes[0], line = editor.geometry.box(left.line);
      if (box.x !== left.x || box.x + box.width !== right.x || box.top !== line.top || box.height !== line.height || box.page !== line.page) fail(`spelling: the misspelled word is marked at ${JSON.stringify(box)}, it stands from ${left.x} to ${right.x} in ${JSON.stringify(line)}`);
      // (a step of the caret away and back to its end: it stays marked, nobody is typing)
      await editor.step(-1);
      await editor.step(1);
      if ((await editor.misspellings()).length !== 1) fail('spelling: the mark goes when the caret comes back to the end of the word');
      if (await editor.misspelled_at(box.page, box.x + box.width + 4000, box.top + box.height / 2) !== null) fail('spelling: a misspelled word is found beside it');
      const at = await editor.misspelled_at(box.page, box.x + box.width / 2, box.top + box.height / 2);
      if (!at || at.word !== 'wrnog' || at.suggestions[0] !== 'wrong') fail(`spelling: at the misspelled word is ${JSON.stringify(at)}`);
      if (await editor.copy() !== 'wrnog') fail(`spelling: the misspelled word asked for is not selected ("${await editor.copy()}")`);
      if (!await editor.correct('wrong') || !(await core.xml()).includes('for a wrong while') || (await editor.misspellings()).length !== 0) fail('spelling: the suggestion does not take the place of the word');
      if (await editor.correct('again')) fail('spelling: a correction is taken without a word selected');
      if (!await editor.undo() || !(await core.xml()).includes('for a wrnog while') || (await editor.misspellings()).length !== 1) fail('spelling: the correction is not taken back as one');
      if (!await editor.learn('wrnog') || (await editor.misspellings()).length !== 0 || !await core.spell_check('wrnog') || await core.spell_check('wrnox')) fail('spelling: a word of the user\'s is not right from then on');
    }
    // a word through the elements that begin and end in it is one word, and a locked element is not looked at
    await put(find('reader'), 3);
    await editor.insert('x');
    await editor.step(1);
    wrong = await editor.misspellings();
    if (wrong.length !== 1 || await texts() !== 'reaxder') fail(`spelling: misspelled after a letter typed into a word: ${await texts()}`);
    while (await editor.undo());
    await pristine('spelling, all back');
    if ((await editor.misspellings()).length !== 0) fail(`spelling: misspelled words after everything was taken back: ${await texts()}`);
  }

  // an element that comes and goes as a whole (the i, from here on): a
  // click takes all of it, the caret crosses it in one step
  await core.protect(2, 'i');
  w = find('reader');
  g = editor.geometry;
  box = g.box(g.left(w.element, w.own).line);
  const r_left = g.left(w.element, w.own), r_right = g.right(w.element, w.own + 5);
  const dear = find('dear'), d_end = g.right(dear.element, dear.own + 3);
  const reader = w, reader_box = box, on_g = g;
  const on = (n) => [reader_box.page, on_g.left(reader.element, reader.own + n).x + 10, reader_box.top + reader_box.height / 2];
  const whole = `${box.page}:${box.top}:${r_left.x}+${r_right.x - r_left.x}`;
  const shown = async () => (await editor.selection_boxes()).map(b => `${b.page}:${b.top}:${b.x}+${b.width}`).join(' ');
  if (!await editor.click(...on(1)) || await shown() !== whole || await editor.copy() !== 'reader') fail(`a click on what goes as a whole selects "${await shown()}", not all of it (${whole})`);
  if (!await editor.step(1) || await editor.selected() || await see() !== where(r_right)) fail(`a step right from it selected goes to ${await see()}, not behind it`);
  if (!await editor.step(-1) || await see() !== where(r_left)) fail(`a step left from behind it goes to ${await see()}, not before it`);
  if (!await editor.step(-1) || await see() !== where(d_end)) fail(`a step left from before it goes to ${await see()}`);
  if (!await editor.step(1) || !await editor.step(1) || await see() !== where(r_right)) fail(`two steps right from before the space before it end at ${await see()}, not behind it`);
  if (!await editor.step(-1, { extend: true }) || await shown() !== whole) fail(`it selected with a step shows as "${await shown()}"`);
  // a double click is the same; a line step that would end in it ends beside it
  if (!await editor.select_word(...on(4)) || await shown() !== whole) fail(`a double click on it selects "${await shown()}"`);
  w = find('second');
  await editor.click(box.page, g.left(find('reader').element, find('reader').own + 1).x + 10, g.box(g.left(w.element, w.own).line).top + 1);
  if (!await editor.line(-1) || await editor.selected() || (await see() !== where(r_left) && await see() !== where(r_right))) fail(`a line up into it ends at ${await see()}, neither before it nor behind it`);
  // with the Shift key a click in it reaches to its nearer end
  await put(find('Hello,'), 1);
  await editor.click(...on(1), true);
  if (await editor.copy() !== 'ello, dear ') fail(`a selection to its first half is ${JSON.stringify(await editor.copy())}`);
  await editor.click(...on(4), true);
  if (await editor.copy() !== 'ello, dear reader') fail(`a selection to its second half is ${JSON.stringify(await editor.copy())}`);
  // typing takes its place; the backspace key behind it takes it
  await editor.click(...on(2));
  if (!await editor.insert('X') || !(await core.xml()).includes('<b>dear X</b>!')) fail('typing does not take the place of what goes as a whole');
  await editor.undo();
  await pristine('typed over what goes as a whole, taken back');
  await editor.click(...on(2));
  await editor.step(1);
  if (!await editor.erase(-1) || !(await core.xml()).includes('<b>dear </b>!') || await see() !== where(editor.geometry.right(find('dear').element, find('dear').own + 4))) fail('the backspace key behind what goes as a whole does not take it');
  await editor.undo();
  await pristine('what goes as a whole taken by the backspace key, and back');
  // sent into it from the structure, it is selected as a whole
  const whole_i = (await editor.outline())[4].node;
  if (!await editor.go_to(whole_i) || await editor.copy() !== 'reader') fail(`sent into what goes as a whole, "${await editor.copy()}" is selected`);

  // ISLANDS (the list and the head, from here on): in one, "everything" is the island, and the
  // beginning and the end of the document are its own; outside of one they are the document's
  await core.island('list');
  await core.island('head');
  await put(find('two'), 1);
  if (!await editor.select_all() || await editor.copy() !== 'one\ntwo') fail(`everything in an island is ${JSON.stringify(await editor.copy())}`);
  await put(find('two'), 1);
  if (!await editor.document_edge(false) || await editor.selected() || await see() !== where(editor.geometry.left(find('one').element, find('one').own))) fail(`the beginning of an island is at ${await see()}`);
  if (!await editor.document_edge(true, { extend: true }) || await editor.copy() !== 'one\ntwo') fail(`from the beginning of an island to its end is ${JSON.stringify(await editor.copy())}`);
  await put(find('Greetings'), 3);
  if (!await editor.select_all() || await editor.copy() !== 'Greetings') fail(`everything in an island that is a paragraph is ${JSON.stringify(await editor.copy())}`);
  if (!await editor.insert('Hi') || !(await core.xml()).includes('<head>Hi</head>')) fail('typing does not take the place of everything in an island');
  await editor.undo();
  await put(find('Hello,'), 1);
  if (!await editor.select_all() || !(await editor.copy()).startsWith('Greetings\nHello, dear reader') || !(await editor.copy()).endsWith('one\ntwo')) fail(`everything outside of an island is ${JSON.stringify(await editor.copy())}`);
  await pristine('islands, all back');
}

// ---- the editor: marks with a value ----
// (a document of its own: a mark that has a size and a colour as attributes)
{
  const note_dtd = '<!ELEMENT note (p+)>\n<!ELEMENT p (#PCDATA|b|span)*>\n<!ELEMENT b (#PCDATA|span)*>\n<!ELEMENT span (#PCDATA|b|span)*>\n'
    + '<!ATTLIST span size CDATA #IMPLIED red CDATA #IMPLIED green CDATA #IMPLIED blue CDATA #IMPLIED>\n';
  const note = '<?xml version="1.0"?>\n<!DOCTYPE note SYSTEM "note.dtd">\n<note><p>one two three</p><p>four</p></note>\n';
  const note_dsl = `<!DOCTYPE style-sheet PUBLIC "-//James Clark//DTD DSSSL Style Sheet//EN">
<style-sheet>
<style-specification>
<style-specification-body>
(element note
  (make simple-page-sequence
    page-width: 120mm page-height: 90mm
    left-margin: 12mm right-margin: 12mm top-margin: 12mm bottom-margin: 12mm
    font-family-name: "Helvetica" font-size: 10pt line-spacing: 13pt
    (process-children)))
(element p (make paragraph space-after: 5pt (process-children)))
(element b (make sequence font-weight: 'bold (process-children)))
(element span
  (make sequence
    font-size: (let ((s (attribute-string "size"))) (if s (* (string->number s) 1pt) (inherited-font-size)))
    (process-children)))
</style-specification-body>
</style-specification>
</style-sheet>
`;
  const note_core = new Core(await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm'))),
    { cwd: '/work', files: new core_wasi.MemoryFiles({ '/work/xml.dcl': declaration, '/work/note.dtd': note_dtd, '/work/note.xml': note }) });
  const note_engine = new Engine(await WebAssembly.compile(readFileSync(join(engine_dir, 'engine.wasm'))),
    { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work',
      files: new engine_wasi.MemoryFiles({ '/work/xml.dcl': declaration, '/work/note.dtd': note_dtd, '/work/note.dsl': note_dsl }) });
  const valued = new Editor({ core: note_core, engine: note_engine, prolog: prolog_of(note), stylesheet: 'note.dsl', declaration: 'xml.dcl', paragraph: 'p', marks: { bold: 'b' },
    values: { size: { element: 'span', attributes: ['size'] }, colour: { element: 'span', attributes: ['red', 'green', 'blue'] } } });
  if ((await valued.open('note.xml')).status !== 0) fail('the editor does not open the note');
  const original = await note_core.xml();
  const p1 = await note_core.element_node(1);
  const select = async (from, to) => { await note_core.keep(0, p1, from); await note_core.keep(1, p1, to); };
  const first_line = () => valued.description.pages[0].lines[0];
  const narrow = first_line()[2];

  // a size over a word: an element with the attribute, the word set larger, the selection as it was
  await select(4, 7);
  if (await valued.value_now('size') !== null) fail(`a word without the mark has the value ${JSON.stringify(await valued.value_now('size'))}`);
  if (!await valued.set_value('size', '20') || !(await note_core.xml()).includes('<p>one <span size="20">two</span> three</p>')) fail(`a size over a word makes ${await note_core.xml()}`);
  if (JSON.stringify(await valued.value_now('size')) !== '["20"]' || await valued.copy() !== 'two') fail(`the word with a size has ${JSON.stringify(await valued.value_now('size'))}, selected is ${JSON.stringify(await valued.copy())}`);
  if (!(first_line()[2] > narrow)) fail(`the line with a word of 20pt is ${first_line()[2]} wide, without it ${narrow}`);
  // the same value again changes nothing
  if (await valued.set_value('size', '20')) fail('the value a word has, set again, is taken as a change');
  // a mark of three attributes is set as one, and taken back as one
  if (!await valued.set_value('colour', ['1', '0', '0']) || !(await note_core.xml()).includes('<span size="20" red="1" green="0" blue="0">two</span>')) fail(`a colour over the word makes ${await note_core.xml()}`);
  if (JSON.stringify(await valued.value_now('colour')) !== '["1","0","0"]') fail(`the colour of the word is ${JSON.stringify(await valued.value_now('colour'))}`);
  if (await valued.set_value('colour', ['1'])) fail('a colour of one value is taken');
  if (!await valued.undo() || !(await note_core.xml()).includes('<p>one <span size="20">two</span> three</p>')) fail(`the colour taken back leaves ${await note_core.xml()}`);
  // over more than the word: not the same all over; then one value for all of it, in one element
  await select(0, 5);
  if (await valued.value_now('size') !== undefined) fail(`text with and without a size has the value ${JSON.stringify(await valued.value_now('size'))}`);
  if (!await valued.set_value('size', '20') || !(await note_core.xml()).includes('<p><span size="20">one two</span> three</p>')) fail(`the size over the text before the word too makes ${await note_core.xml()}`);
  // the mark taken from all of it: the element is gone
  if (!await valued.set_value('size', null) || await note_core.xml() !== original) fail(`the size taken away leaves ${await note_core.xml()}`);
  if (first_line()[2] !== narrow) fail('the line without the size is not the line it was');
  while (await note_core.can_undo()) await valued.undo();
  if (await note_core.xml() !== original) fail('the sizes taken back do not leave the note it was');

  // with nothing selected: what is typed next has the value, and goes on with it
  await select(13, 13);
  if (!await valued.set_value('size', '8') || await note_core.xml() !== original) fail('a size set with nothing selected changes the document');
  if (JSON.stringify(await valued.value_now('size')) !== '["8"]') fail(`the size waiting for what is typed is ${JSON.stringify(await valued.value_now('size'))}`);
  if (!await valued.insert('!') || !(await note_core.xml()).includes('three<span size="8">!</span></p>')) fail(`typed with a size waiting: ${await note_core.xml()}`);
  if (!await valued.insert('?') || !(await note_core.xml()).includes('three<span size="8">!?</span></p>')) fail(`typed on behind it: ${await note_core.xml()}`);
  if (JSON.stringify(await valued.value_now('size')) !== '["8"]') fail(`the size at the caret behind what was typed is ${JSON.stringify(await valued.value_now('size'))}`);
  while (await note_core.can_undo()) await valued.undo();
  if (await note_core.xml() !== original) fail('what was typed with a size, taken back, does not leave the note it was');
}

// ---- the editor: an element that comes and goes as a whole is filled, and dissolved ----
// (a document of its own: a field in a paragraph the user may write in, and one in a part that is locked)
{
  const form_dtd = '<!ELEMENT form (fixed, p+)>\n<!ELEMENT fixed (#PCDATA|field|br)*>\n<!ELEMENT p (#PCDATA|field|note|br)*>\n'
    + '<!ELEMENT field (#PCDATA|br)*>\n<!ATTLIST field name CDATA #REQUIRED open (yes) #IMPLIED>\n<!ELEMENT br EMPTY>\n'
    + '<!ELEMENT note (#PCDATA|br)*>\n<!ATTLIST note about CDATA #IMPLIED kind (a|b) #IMPLIED>\n';
  const form = '<?xml version="1.0"?>\n<!DOCTYPE form SYSTEM "form.dtd">\n'
    + '<form><fixed>To <field name="who">someone</field>.</fixed><p>Dear <field name="name">reader</field>, hello.</p><p>bye</p></form>\n';
  const form_dsl = `<!DOCTYPE style-sheet PUBLIC "-//James Clark//DTD DSSSL Style Sheet//EN">
<style-sheet>
<style-specification>
<style-specification-body>
(element form
  (make simple-page-sequence
    page-width: 120mm page-height: 90mm
    left-margin: 12mm right-margin: 12mm top-margin: 12mm bottom-margin: 12mm
    font-family-name: "Helvetica" font-size: 10pt line-spacing: 13pt
    (process-children)))
(element fixed (make paragraph space-after: 5pt (process-children)))
(element p (make paragraph space-after: 5pt (process-children)))
(element br (make paragraph-break))
</style-specification-body>
</style-specification>
</style-sheet>
`;
  const { ATOMIC } = await load(core_dir, 'core.mjs');
  const form_core = new Core(await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm'))),
    { cwd: '/work', files: new core_wasi.MemoryFiles({ '/work/xml.dcl': declaration, '/work/form.dtd': form_dtd, '/work/form.xml': form }) });
  const form_engine = new Engine(await WebAssembly.compile(readFileSync(join(engine_dir, 'engine.wasm'))),
    { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work',
      files: new engine_wasi.MemoryFiles({ '/work/xml.dcl': declaration, '/work/form.dtd': form_dtd, '/work/form.dsl': form_dsl }) });
  const filled = new Editor({ core: form_core, engine: form_engine, prolog: prolog_of(form), stylesheet: 'form.dsl', declaration: 'xml.dcl', paragraph: 'p',
    line_break: 'br', dissolving: ['field'] });
  if ((await filled.open('form.xml')).status !== 0) fail('the editor does not open the form');
  if (!await form_core.protect(LOCKED, 'fixed') || !await form_core.protect(ATOMIC, 'field')) fail('the rules of the form are not taken');
  const original = await form_core.xml();
  const fields = [];
  for (let i = 0, n = await form_core.elements(); i < n; i++) {
    const node = await form_core.element_node(i);
    if (await form_core.name(node) === 'field') fields.push(node);
  }
  const [locked_field, open_field] = fields;
  const text_of = description => description.pages[0].ops.filter(op => op[0] === 'text').map(op => op[6]).join('|');
  const before = text_of(filled.description);

  // a field in a paragraph: filled, the page says it, the field is selected, and it is one thing to take back
  if (!await filled.fill(open_field, 'Ada') || !(await form_core.xml()).includes('<p>Dear <field name="name">Ada</field>, hello.</p>')) fail(`a field filled makes ${await form_core.xml()}`);
  if (!text_of(filled.description).includes('Ada') || text_of(filled.description).includes('reader')) fail(`the page of a filled field says ${text_of(filled.description)}`);
  if (await filled.copy() !== 'Ada') fail(`after filling, "${await filled.copy()}" is selected`);
  if (await filled.fill(open_field, 'Ada')) fail('filling a field with what it says is taken');
  // two lines: a line break in the field
  if (!await filled.fill(open_field, 'Ada\nLovelace') || !(await form_core.xml()).includes('<field name="name">Ada<br/>Lovelace</field>')) fail(`a field filled with two lines makes ${await form_core.xml()}`);
  if (await filled.fill(open_field, 'Ada\nLovelace')) fail('filling a field with the two lines it says is taken');
  if (!await filled.undo() || !(await form_core.xml()).includes('<field name="name">Ada</field>')) fail(`the second filling taken back leaves ${await form_core.xml()}`);
  if (!await filled.undo() || await form_core.xml() !== original) fail(`the filling taken back leaves ${await form_core.xml()}`);
  // with it an attribute set, and taken again: one thing to take back each; an attribute alone is a change too, one the document does not take is none
  if (!await filled.fill(open_field, 'Ada', { open: 'yes' }) || !(await form_core.xml()).includes('<field name="name" open="yes">Ada</field>')) fail(`a field filled with an attribute makes ${await form_core.xml()}`);
  if (await filled.fill(open_field, 'Ada', { open: 'yes' })) fail('filling a field with what it says and has is taken');
  if (!await filled.fill(open_field, 'Ada', { open: null }) || !(await form_core.xml()).includes('<field name="name">Ada</field>')) fail(`an attribute taken from a field leaves ${await form_core.xml()}`);
  if (await filled.fill(open_field, 'Bea', { open: 'no' }) || !(await form_core.xml()).includes('<field name="name">Ada</field>')) fail(`a value the declaration has not is taken: ${await form_core.xml()}`);
  if (!await filled.undo() || !await filled.undo() || await form_core.xml() !== original) fail(`the fillings with an attribute taken back leave ${await form_core.xml()}`);
  // filled with nothing: the field stays, without content
  if (!await filled.fill(open_field, '') || !(await form_core.xml()).includes('<p>Dear <field name="name"/>, hello.</p>')) fail(`a field filled with nothing makes ${await form_core.xml()}`);
  await filled.undo();

  // a field in the part that is locked: the user changes nothing there, the host fills it
  if (!await filled.go_to(locked_field) || await filled.copy() !== 'someone') fail(`the field in the locked part is not selected: "${await filled.copy()}"`);
  if (await filled.insert('x') || await filled.erase(-1) || await form_core.xml() !== original) fail('the user changes a field in a locked part');
  if (!await filled.fill(locked_field, 'Bob') || !(await form_core.xml()).includes('<fixed>To <field name="who">Bob</field>.</fixed>')) fail(`a field in a locked part filled makes ${await form_core.xml()}`);
  if (await filled.dissolve(locked_field) || !(await form_core.xml()).includes('<field name="who">Bob</field>')) fail('a field in a locked part is dissolved');
  if (!await filled.undo() || await form_core.xml() !== original) fail(`the filling in the locked part taken back leaves ${await form_core.xml()}`);

  // dissolved: its text is text of the paragraph, the caret behind it, and it is typed into
  if (!await filled.dissolve(open_field) || !(await form_core.xml()).includes('<p>Dear reader, hello.</p>')) fail(`a field dissolved makes ${await form_core.xml()}`);
  if (await filled.selected() || !await filled.insert('s') || !(await form_core.xml()).includes('<p>Dear readers, hello.</p>')) fail(`typed behind what a field left: ${await form_core.xml()}`);
  while (await form_core.can_undo()) await filled.undo();
  if (await form_core.xml() !== original) fail('the dissolving taken back does not leave the form it was');
  // with a line break in it: the break stays a break
  await filled.fill(open_field, 'a\nb');
  if (!await filled.dissolve(open_field) || !(await form_core.xml()).includes('<p>Dear a<br/>b, hello.</p>')) fail(`a field of two lines dissolved makes ${await form_core.xml()}`);
  while (await form_core.can_undo()) await filled.undo();

  // the backspace key behind a field dissolves it (it is named in `dissolving`); once more it takes a character
  const p1 = await form_core.parent(open_field), behind = await form_core.offset(open_field) + 1;
  await form_core.keep(0, p1, behind); await form_core.keep(1, p1, behind);
  if (!await filled.erase(-1) || !(await form_core.xml()).includes('<p>Dear reader, hello.</p>')) fail(`the backspace key behind a field makes ${await form_core.xml()}`);
  if (!await filled.erase(-1) || !(await form_core.xml()).includes('<p>Dear reade, hello.</p>')) fail(`the backspace key once more makes ${await form_core.xml()}`);
  while (await form_core.can_undo()) await filled.undo();
  if (await form_core.xml() !== original || text_of(filled.description) !== before) fail('the form is not the form it was');

  // where a click would select a field: on it, and not beside it
  const g = filled.geometry, index = await form_core.element_index(open_field);
  const left = g.left(index, 0), right = g.right(index, 5), box = g.box(left.line);
  if (await filled.atom_at(box.page, (left.x + right.x) / 2, box.top + box.height / 2) !== open_field) fail('a point on a field is not on it');
  const hello = g.left(await form_core.element_index(p1), 8), hello_box = g.box(hello.line);
  if (await filled.atom_at(hello_box.page, hello.x + 1, hello_box.top + hello_box.height / 2) !== -1) fail('a point on the text behind a field is on it');

  // an element placed at the caret: with its text and its attribute, the caret behind it, one thing to take back
  // (one that comes and goes as a whole: what is typed behind it is not in it)
  if (!await form_core.protect(ATOMIC, 'note')) fail('the rule for the note is not taken');
  const p2 = await form_core.next(p1);
  await form_core.keep(0, p2, 3); await form_core.keep(1, p2, 3);
  if (!await filled.place('note', 'Eve', { about: 'new' }) || !(await form_core.xml()).includes('<p>bye<note about="new">Eve</note></p>')) fail(`an element placed makes ${await form_core.xml()}`);
  if (!text_of(filled.description).includes('Eve')) fail(`the page of a placed element says ${text_of(filled.description)}`);
  if (await filled.selected() || !await filled.insert('!') || !(await form_core.xml()).includes('<note about="new">Eve</note>!</p>')) fail(`typed behind a placed element: ${await form_core.xml()}`);
  if (!await filled.undo() || !await filled.undo() || await form_core.xml() !== original) fail(`the placing taken back leaves ${await form_core.xml()}`);
  // in the place of what is selected, and with two lines
  await form_core.keep(0, p2, 0); await form_core.keep(1, p2, 3);
  if (!await filled.place('note', 'a\nb', { about: 'two' }) || !(await form_core.xml()).includes('<p><note about="two">a<br/>b</note></p>')) fail(`an element placed over a selection makes ${await form_core.xml()}`);
  if (!await filled.undo() || await form_core.xml() !== original) fail(`the placing over a selection taken back leaves ${await form_core.xml()}`);
  // not what the document does not take: a value it has not, an element it has no place for, a part that is locked
  await form_core.keep(0, p2, 3); await form_core.keep(1, p2, 3);
  if (await filled.place('note', 'x', { kind: 'no' }) || await form_core.xml() !== original) fail(`an element placed with a value the declaration has not: ${await form_core.xml()}`);
  // (one that is not valid without an attribute comes in WITH it)
  if (!await filled.place('field', 'x', { name: 'n' }) || !(await form_core.xml()).includes('<field name="n">x</field>')) fail(`an element that must have an attribute is not placed with it: ${await form_core.xml()}`);
  if (!await filled.undo() || await form_core.xml() !== original) fail('an element placed with its attribute is not taken back as one');
  await form_core.keep(0, p2, 3); await form_core.keep(1, p2, 3);
  if (await filled.place('fixed', 'x') || await form_core.xml() !== original) fail(`an element placed where the declaration has none: ${await form_core.xml()}`);
  const fixed = await form_core.parent(locked_field);
  await form_core.keep(0, fixed, 1); await form_core.keep(1, fixed, 1);
  if (await filled.place('note', 'x') || await form_core.xml() !== original) fail(`an element placed in a locked part: ${await form_core.xml()}`);
  if (text_of(filled.description) !== before) fail('after the placings the page is not the page it was');
}

if (failures.length > 0) {
  for (const f of failures) console.log('dazy-web: FAIL ' + f);
  process.exit(1);
}
console.log(`dazy-web: PASS (the page held against the document ${times_held} times: ${total_runs} runs, ${total_characters} characters at their place, ${total_edges} edges that are their places; ` +
  `${steps_walked} steps of the caret through the document and back; ${KEYS} keystrokes, each ${median(core_ms).toFixed(2)} ms in the core and ${median(all_ms).toFixed(2)} ms with its page; ` +
  `the core's memory ${grown} bytes, the engine's ${engine.memory_bytes()})`);
