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
const editor = new Editor({ core, engine, prolog, stylesheet: 'letter.dsl', declaration: 'xml.dcl' });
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
  // at the end of the i the delete key has no character of that text to take
  const i_node = await core.element_node(word.element);
  await core.keep(1, i_node, await core.units(i_node), true);
  if (await editor.erase(1)) fail('the delete key took something behind the end of the i (that is a later step of the plan)');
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

if (failures.length > 0) {
  for (const f of failures) console.log('dazy-web: FAIL ' + f);
  process.exit(1);
}
console.log(`dazy-web: PASS (the page held against the document ${times_held} times: ${total_runs} runs, ${total_characters} characters at their place, ${total_edges} edges that are their places; ` +
  `${KEYS} keystrokes, each ${median(core_ms).toFixed(2)} ms in the core and ${median(all_ms).toFixed(2)} ms with its page; ` +
  `the core's memory ${grown} bytes, the engine's ${engine.memory_bytes()})`);
