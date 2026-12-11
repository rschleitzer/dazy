// tests/web/far.mjs -- a key far into a long book costs what its page
// costs, not what the book costs.
//
//   node far.mjs <core-dir> <engine-dir> <data-dir> <handles.json> [copies]
//
// The chapters of tests/data/docbook.xml, so many times over (40), are a
// book of some hundred pages, set by an engine that keeps what it made
// (dazzle's Session). A command in the middle of it -- a character, the
// Enter key in a section and in a chapter, the first character of a new
// paragraph and that character erased, a mark in a paragraph and one in
// the heading of a section, an element laid around a paragraph, steps
// taken back -- is set from what the
// engine kept, and the engine says the pages that are other: a few. Checked
// is HOW MANY it says, which is the same on every machine: an engine that
// processes the book for such a key says all of them, and a change that
// makes it do so is seen here -- the time, which is said beside it, would
// show it three times slower and say nothing.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import process from 'node:process';

const [core_dir, engine_dir, root, handles_path] = process.argv.slice(2, 6).map(p => resolve(p));
const copies = Number(process.argv[6] ?? 40);
if (!handles_path) {
  console.log('usage: node far.mjs <core-dir> <engine-dir> <data-dir> <handles.json> [copies]');
  process.exit(2);
}
const load = (dir, name) => import(pathToFileURL(join(dir, name)).href);
const { Core } = await load(core_dir, 'core.mjs');
const core_wasi = await load(core_dir, 'wasi.mjs');
const { Session } = await load(engine_dir, 'engine.mjs');
const engine_wasi = await load(engine_dir, 'wasi.mjs');
const { Editor, prolog_of } = await load(core_dir, 'editor.mjs');

// the book: the chapters of the fixture again and again, each with IDs of its own
const fixture = readFileSync(join(root, 'docbook.xml'), 'utf8');
const from = fixture.indexOf('<chapter'), to = fixture.lastIndexOf('</book>');
let chapters = '';
for (let k = 0; k < copies; k++) chapters += fixture.slice(from, to).replace(/\b(id|linkend)="([^"]+)"/g, (_, name, value) => `${name}="${value}-${k}"`);
const source = fixture.slice(0, from) + chapters + fixture.slice(to);
const files = { '/work/far.xml': source };
for (const name of ['docbook.dtd', 'docbook.dsl', 'xml.dcl']) files['/work/' + name] = readFileSync(join(root, name));
const handles = JSON.parse(readFileSync(handles_path, 'utf8'));
const core = new Core(await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm'))), { cwd: '/work', files: new core_wasi.MemoryFiles(files) });
const engine = new Session(await WebAssembly.compile(readFileSync(join(engine_dir, 'engine.wasm'))),
  { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work', files: new engine_wasi.MemoryFiles(files) });
// what the engine is asked, and how many pages it says
let last = null;
for (const name of ['set', 'type', 'change']) {
  const asked = engine[name].bind(engine);
  engine[name] = async (...given) => {
    const set = await asked(...given);
    last = { name, said: set && set.changed ? set.changed.length : -1, count: set ? set.count : -1 };
    return set;
  };
}
const editor = new Editor({ core, engine, prolog: prolog_of(source), stylesheet: 'docbook.dsl', declaration: 'xml.dcl', ...handles });
let t = performance.now();
const opened = await editor.open('far.xml');
if (opened.status !== 0) { console.log(`dazy-far: FAIL -- the book is not opened: status ${opened.status}\n${opened.messages}`); process.exit(1); }
const open_ms = Math.round(performance.now() - t), pages = editor.description.pages.length;

const failures = [];
let failed = 0, checks = 0;
const check = (ok, text) => { checks++; if (!ok) { failed++; if (failures.length < 10) failures.push(text); } };
// a paragraph and the heading of a section in the middle of the book, and
// a paragraph of the chapter itself -- which the rule of the book
// processes once more, in a mode, for the table of contents
const middle = copies >> 1;
let para = -1, title = -1, first = -1;
for (let e = 0, n = await core.elements(), seen = 0; e < n && para < 0; e++) {
  const node = await core.element_node(e);
  if (await core.own_text(node) !== 'Before the list.' || seen++ !== middle) continue;
  para = node;
  const section = await core.parent(node);
  title = (await core.children(section))[0].node;
  first = (await core.children(await core.parent(section))).find(row => row.name === 'para').node;
}
check(pages >= 100 && para >= 0 && await core.name(title) === 'title' && await core.name(await core.parent(first)) === 'chapter', `a book of ${pages} pages with a paragraph in its middle`);
// A FEW: what a key changes is its page and what stands on the pages
// around it; the book is twenty times that
const few = Math.max(8, Math.ceil(pages / 12));
const said = [];
async function key(what, command, into = para, at = 6) {
  // (null: where the command before left the caret)
  if (into !== null) {
    await core.keep(0, into, at, true);
    await core.keep(1, into, at, true);
  }
  last = null;
  const t0 = performance.now();
  const done = await command();
  const ms = Math.round(performance.now() - t0);
  check(done !== false, `${what}: not done`);
  check(last !== null && last.name !== 'set', `${what}: set from what the engine kept (${last ? last.name : 'the engine was not asked'})`);
  check(last !== null && last.said >= 1 && last.said <= few, `${what}: the engine says ${last ? last.said : 0} of ${pages} pages -- a few are ${few}`);
  said.push(`${what} ${last ? last.said : '?'} (${ms} ms)`);
}
await key('a character', () => editor.insert('x'));
await key('the Enter key', () => editor.enter());
await key('taken back', () => editor.undo());
// (a paragraph without content is another thing to a stylesheet than one
// with a text: set anew, but not the book)
await key('the Enter key at the end of the paragraph', () => editor.enter(), para, 16);
await key('the first character of the new paragraph', () => editor.insert('y'), null);
await key('that character erased', () => editor.erase(-1), null);
await key('taken back', async () => { await editor.undo(); await editor.undo(); return editor.undo(); }, null);
await key('a mark in a paragraph', async () => { await core.keep(0, para, 0, true); await core.keep(1, para, 6, true); return editor.mark_named('emphasis'); });
await key('a mark in the heading of a section', async () => { await core.keep(0, title, 0, true); await core.keep(1, title, 5, true); return editor.mark_named('emphasis'); }, title, 0);
await key('the Enter key in a paragraph of a chapter', () => editor.enter(), first, 4);
await key('taken back', () => editor.undo(), first, 4);
await key('a note around the paragraph', () => editor.wrap_in('note', { around: { node: para } }));
await key('its tags taken away', async () => editor.unwrap_element(await core.parent(para)));
// ... and the whole book set is what those keys made of it
t = performance.now();
const loose = editor.loose, before = JSON.stringify(editor.description.pages.length);
await editor.settle();
check(loose && !editor.loose && JSON.stringify(editor.description.pages.length) === before, 'the book set whole behind them has as many pages');
const whole_ms = Math.round(performance.now() - t);

if (failed) { console.log(`dazy-far: FAIL -- ${failed} of ${checks}\n${failures.join('\n')}`); process.exit(1); }
console.log(`dazy-far: PASS (${checks} checks; a book of ${pages} pages, opened and set in ${open_ms} ms, set whole in ${whole_ms} ms; the pages the engine says for a key in its middle: ${said.join(', ')})`);
