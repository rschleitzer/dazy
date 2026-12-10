// tests/web/keys.mjs -- keys typed with an engine that keeps what it made
// (dazzle's Session: the stylesheet read once, the pages one by one, a key
// set from the pages kept), held against the same keys with an engine that
// sets the whole document every time.
//
//   node keys.mjs <core-dir> <engine-dir> <data-dir> <handles.json> [keys]
//
// Two editors over tests/data/docbook.xml, one with each engine, are given
// the same commands drawn by chance: a click somewhere in the text, a
// character, a word, a character erased before the caret and behind it,
// a step of the caret, steps taken back and taken again, and now and then
// the Enter key and a mark. Checked after every one:
//  - the two documents are the same;
//  - where the pages of the one that keeps are not those of keys set from
//    what was kept, they are the pages of the other, every one, and the
//    carets stand at the same place;
//  - where they are (`loose`), the whole document set (`settle`) makes
//    them the pages of the other -- and how often they were that before is
//    counted and said.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import process from 'node:process';

const [core_dir, engine_dir, root, handles_path] = process.argv.slice(2, 6).map(p => resolve(p));
const count = Number(process.argv[6] ?? 400);
if (!handles_path) {
  console.log('usage: node keys.mjs <core-dir> <engine-dir> <data-dir> <handles.json> [keys]');
  process.exit(2);
}
const load = (dir, name) => import(pathToFileURL(join(dir, name)).href);
const { Core } = await load(core_dir, 'core.mjs');
const core_wasi = await load(core_dir, 'wasi.mjs');
const { Engine, Session } = await load(engine_dir, 'engine.mjs');
const engine_wasi = await load(engine_dir, 'wasi.mjs');
const { Editor, prolog_of } = await load(core_dir, 'editor.mjs');
const { Geometry } = await load(core_dir, 'geometry.mjs');

const files = {};
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else files['/work/' + relative(root, path)] = readFileSync(path);
  }
})(root);
const handles = JSON.parse(readFileSync(handles_path, 'utf8'));
const source = new TextDecoder().decode(files['/work/docbook.xml']);
const core_module = await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm')));
const engine_module = await WebAssembly.compile(readFileSync(join(engine_dir, 'engine.wasm')));
const given = { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work' };
async function editor_with(engine) {
  const core = new Core(core_module, { cwd: '/work', files: new core_wasi.MemoryFiles(files) });
  const editor = new Editor({ core, engine, prolog: prolog_of(source), stylesheet: 'docbook.dsl', declaration: 'xml.dcl', ...handles });
  const opened = await editor.open('docbook.xml');
  if (opened.status !== 0) throw new Error(`docbook.xml is not opened: status ${opened.status}\n${opened.messages}`);
  return editor;
}
const keeps = await editor_with(new Session(engine_module, { ...given, files: new engine_wasi.MemoryFiles(files) }));
const plain = await editor_with(new Engine(engine_module, { ...given, files: new engine_wasi.MemoryFiles(files) }));

const failures = [];
let failed = 0, checks = 0;
const check = (ok, text) => { checks++; if (!ok) { failed++; if (failures.length < 10) failures.push(text); } };
let seed = 20261210;
const draw = below => { seed = (seed * 48271) % 2147483647; return seed % below; };
const pages_of = editor => editor.description.pages.map(page => JSON.stringify(page));
const other_pages = () => { const a = pages_of(keeps), b = pages_of(plain), out = []; for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) out.push(i + 1); return out; };
const LETTERS = 'etaoinshrdlu', WORDS = [' and more', 'here ', ' of it', 'x', ' a word '];
let loose_same = 0, loose_other = 0, done = {};
// A geometry, written out: what it says of the lines, the places and the
// paragraphs. The editor's is made of what its pages gave when they were
// first seen; one made of every page anew must say the same.
const said = g => JSON.stringify({
  lines: g.lines.map(l => [l.page, l.line, l.x, l.top, l.width, l.height, l.baseline, l.paragraph, l.empty ?? null, l.at ?? null, l.made ?? false,
    l.runs.map(r => [r.element, r.own, r.count, r.line, r.xs]), l.others]),
  runs: [...g.runs].sort((a, b) => a[0] - b[0]).map(([e, runs]) => [e, runs.map(r => [r.own, r.count, r.line])]),
  marks: [...g.marks].sort((a, b) => a[0] - b[0]), within: [...g.within].sort((a, b) => a[0] - b[0]), empties: [...g.empties].sort((a, b) => a[0] - b[0]),
  blocks: [...g.block_lines].sort((a, b) => a[0] - b[0]), rows: g.rows.map(r => [r.page, r.top, r.cells, r.first, r.last, r.bottom]), moded: [...g.moded].sort((a, b) => a - b), found: g.found,
});
let kept_pages = 0, worked_pages = 0;

for (let k = 0; k < count && failed === 0; k++) {
  const what = draw(52);
  let name, command;
  if (what < 6) {
    const lines = plain.geometry.lines.map((l, i) => i).filter(i => plain.geometry.lines[i].runs.length > 0);
    const line = plain.geometry.lines[lines[draw(lines.length)]];
    const x = line.x + Math.floor(line.width * draw(100) / 100), y = line.top + line.height / 2;
    name = 'a click'; command = e => e.click(line.page, x, y);
  } else if (what < 20) { const ch = LETTERS[draw(LETTERS.length)]; name = 'a character'; command = e => e.insert(ch); }
  else if (what < 24) { const word = WORDS[draw(WORDS.length)]; name = 'a word'; command = e => e.insert(word); }
  else if (what < 29) { name = 'erased before'; command = e => e.erase(-1); }
  else if (what < 32) { name = 'erased behind'; command = e => e.erase(1); }
  else if (what < 36) { const d = draw(2) ? 1 : -1; name = 'a step'; command = e => e.step(d); }
  else if (what < 37) { name = 'the Enter key'; command = e => e.enter(); }
  else if (what < 38) { name = 'a mark'; command = async e => { await e.step(1, { word: true, extend: true }); return e.toggle('italic'); }; }
  else if (what < 39) { name = 'taken back'; command = e => e.undo(); }
  else if (what < 40) { name = 'a word erased'; command = e => e.erase(-1, { word: true }); }
  else if (what < 43) { name = 'typed and taken back'; command = async e => { await e.insert('q'); return e.undo(); }; }
  else if (what < 45) { name = 'taken back and again'; command = async e => { if (!await e.undo()) return false; return e.redo(); }; }
  else if (what < 46) { name = 'taken back twice'; command = async e => { await e.undo(); return e.undo(); }; }
  // (the caret between elements: out of what it is in, and there over a
  // whole element -- what is typed, erased or entered next is done there)
  else if (what < 50) { const d = draw(2) ? 1 : -1; name = 'out of an element or over one'; command = async e => (await e.between() ? e.paragraph(d) : e.leave(d)); }
  // (around elements: the element behind a caret between elements, or the
  // paragraph of a caret in text, goes into the first element the
  // document takes around it -- or the tags go, of the element behind the
  // caret or of what the paragraph is in, where the document takes that)
  else {
    const tags = draw(3) === 0;
    name = tags ? 'tags taken away' : 'an element laid around one';
    command = async e => {
      const between = await e.between();
      if (between) {
        if (tags) { const behind = await e.core.unit(between.holder, between.at); return behind.kind === 1 ? e.unwrap_element(behind.node) : false; }
        if (!await e.paragraph(1, { extend: true })) return false;
      } else {
        const block = await e.block_here();
        if (block < 0) return false;
        if (tags) return e.unwrap_element(await e.core.parent(block));
        if (!await e.select_element(block)) return false;
      }
      const first = (await e.wrappers()).find(w => w.made && w.required.length === 0);
      return first ? e.wrap_in(first.name) : false;
    };
  }
  done[name] = (done[name] ?? 0) + 1;
  const at = `key ${k + 1}, ${name}`;
  const a = await command(keeps), b = await command(plain);
  check(a === b, `${at}: taken by one editor and not by the other (${a}, ${b})`);
  await keeps.fresh();
  await plain.fresh();
  check(await keeps.core.xml() === await plain.core.xml(), `${at}: the documents are not the same`);
  // (asked of the editor's first: one made beside it takes nothing of it)
  const has = said(keeps.geometry);
  kept_pages += keeps.geometry.kept;
  worked_pages += keeps.geometry.worked;
  check(has === said(new Geometry(keeps.description, { ...keeps.blocks_told, fresh: true })), `${at}: the places kept with the pages are not those of every page worked out anew`);
  // (and where the two editors have the same pages, the same places: what
  // one kept of the pages and of the paragraphs is what the other, which
  // reads every page anew, has)
  if (other_pages().length === 0) check(has === said(plain.geometry), `${at}: the places are not those of the editor whose engine sets the whole document`);
  if (keeps.loose) {
    if (other_pages().length === 0) loose_same++; else loose_other++;
    // every few keys, and before a click: the whole document, as when a hand rests
    if (draw(4) === 0) await keeps.settle();
  }
  if (!keeps.loose) {
    const other = other_pages();
    check(other.length === 0, `${at}: pages ${other.join(' ')} are not those of the whole document`);
    check(JSON.stringify(await keeps.caret()) === JSON.stringify(await plain.caret()), `${at}: the carets stand apart (${JSON.stringify(await keeps.caret())}, ${JSON.stringify(await plain.caret())})`);
  }
}
await keeps.settle();
check(other_pages().length === 0, 'at the end: the pages are not those of the whole document');

if (failed) { console.log(`dazy-keys: FAIL -- ${failed} of ${checks}\n${failures.join('\n')}`); process.exit(1); }
console.log(`dazy-keys: PASS (${checks} checks; ${count} commands -- ${Object.entries(done).map(([n, c]) => `${c} ${n}`).join(', ')} -- given to an editor whose engine keeps and to one whose engine sets the whole document: ${keeps.keys} keys set from the pages kept and ${keeps.changes} changes that were more than text with what the engine kept, the document set whole ${keeps.settings} times against ${plain.settings}; the pages of keys were those of the whole document ${loose_same} times of ${loose_same + loose_other} before it was set, and after it every time; the places of ${kept_pages} pages taken as they were kept and of ${worked_pages} worked out, each time what every page worked out anew says)`);
