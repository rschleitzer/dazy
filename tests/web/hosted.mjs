// tests/web/hosted.mjs -- the view as a page has it that says NOTHING of
// what a page for a book asks for: a host that made its view before there
// were such options, and changed nothing since.
//
//   node hosted.mjs <core-dir> <engine-dir> <data-dir>
//
// Over elements that are no browser's (elements.mjs), a pages.mjs that
// counts what it is asked to draw, and an observer of what is in sight
// that a browser has and this probe tells -- so that a view which asked it
// without being asked to is seen. The book of tests/data, five pages.
//
// Checked, each against a view that sets the option:
//  - every page is drawn and said beside its canvas, whatever is in
//    sight; with `near` only those the observer says, by the window or by
//    the element the pages scroll in;
//  - a scale set and `stale` said in a command draws every page anew at
//    that scale, and `stale` alone draws them anew;
//  - the screen is brought up to date and `on_change` is told after every
//    command of a run that is not waited for, and the pages are set for
//    each; with `patience` once for the run;
//  - Alt and an arrow (on a Mac Option+Command) is the key it is without
//    the Alt key, and the caret stays in the text; with `leaves` it goes
//    out of what it is in;
//  - the Tab key in a paragraph that is neither a cell nor an item is the
//    browser's (nothing prevents what it does there: it goes on to the
//    next thing of the page that takes keys); with `tab_stays` it is kept
//    from the browser and does nothing -- no command, the document and the
//    caret as they were --, and Shift+Tab is the browser's still. In a
//    cell the key is a command in both, from cell to cell.
import { readFileSync, mkdtempSync, copyFileSync, writeFileSync, rmSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL, fileURLToPath } from 'node:url';
import process from 'node:process';
import { Element } from './elements.mjs';

const [core_dir, engine_dir, data] = process.argv.slice(2).map(p => resolve(p));
if (!data) {
  console.log('usage: node hosted.mjs <core-dir> <engine-dir> <data-dir>');
  process.exit(2);
}
const load = (dir, name) => import(pathToFileURL(join(dir, name)).href);
const { Core } = await load(core_dir, 'core.mjs');
const core_wasi = await load(core_dir, 'wasi.mjs');
const { Engine } = await load(engine_dir, 'engine.mjs');
const { Editor, prolog_of } = await load(core_dir, 'editor.mjs');
const engine_wasi = await load(engine_dir, 'wasi.mjs');

// the view of this repository, beside a pages.mjs that counts what it draws
const here = dirname(fileURLToPath(import.meta.url));
const stage = mkdtempSync(join(tmpdir(), 'dazy-hosted-'));
copyFileSync(join(here, '..', '..', 'web', 'view.mjs'), join(stage, 'view.mjs'));
copyFileSync(join(here, '..', '..', 'web', 'blocks.mjs'), join(stage, 'blocks.mjs'));
writeFileSync(join(stage, 'pages.mjs'), 'export const drawn = [];\nexport const load_fonts = async () => [];\nexport const load_images = async () => [];\nexport const draw_page = (canvas, description, index, { scale }) => { drawn.push([canvas, index, scale]); canvas.width = 100; canvas.height = 100; };\n');
process.on('exit', () => rmSync(stage, { recursive: true, force: true }));
const { View } = await load(stage, 'view.mjs');
const { drawn } = await load(stage, 'pages.mjs');

// what a browser has to say which elements are in sight: here the probe says it
const observers = [];
globalThis.IntersectionObserver = class {
  constructor(told, options = {}) { this.told = told; this.options = options; this.targets = []; observers.push(this); }
  observe(target) { this.targets.push(target); }
  unobserve(target) { this.targets = this.targets.filter(t => t !== target); }
  // (these of its targets are in sight, the others not)
  sees(indices) { this.told(this.targets.map((target, at) => ({ target, isIntersecting: indices.includes(at) }))); }
};

const failures = [];
let checks = 0, failed = 0;
const check = (held, text) => { checks++; if (!held) { failed++; if (failures.length < 12) failures.push(text); } };
const sleep = ms => new Promise(done => setTimeout(done, ms));
const MAC = /Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? '');

const files = {};
for (const name of ['xml.dcl', 'book.xml', 'book.dtd', 'book.dsl']) files['/work/' + name] = readFileSync(join(data, name));
const core_module = await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm')));
const engine_module = await WebAssembly.compile(readFileSync(join(engine_dir, 'engine.wasm')));
const text = new TextDecoder().decode(files['/work/book.xml']);
async function editor_of(options = {}) {
  const core = new Core(core_module, { cwd: '/work', files: new core_wasi.MemoryFiles(files) });
  const engine = new Engine(engine_module, { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work', files: new engine_wasi.MemoryFiles(files) });
  const editor = new Editor({ core, engine, prolog: prolog_of(text), stylesheet: 'book.dsl', declaration: 'xml.dcl', ...options });
  const opened = await editor.open('book.xml');
  if (opened.status !== 0) { console.log(`dazy-hosted: FAIL -- the book is not opened: status ${opened.status}\n${opened.messages}`); process.exit(1); }
  return editor;
}
const settle = async view => { do { await view.busy; } while (view.waiting > 0); };
const key = (view, name, more = {}) => view.input.tell('keydown', { key: name, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...more });
const said_beside = view => view.frames.filter(f => f.said !== undefined && f.said !== null).length;
const since = from => drawn.slice(from).map(([, index, scale]) => `${index}@${scale}`);

// ---- a host's view: every page drawn and said, whatever is in sight ----
const editor = await editor_of();
const pages = editor.description.pages.length;
check(pages >= 4, `the book has several pages: ${pages}`);
const container = new Element('div');
const view = new View(editor, container);
await editor.document_edge(false);
await view.refresh();
check(observers.length === 0, `a view that was not asked to asks no observer what is in sight: ${observers.length}`);
check(view.frames.length === pages && since(0).join() === Array.from({ length: pages }, (_, i) => `${i}@1.5`).join() && view.frames.every(f => f.canvas.width === 100),
  `every page is drawn: ${since(0).join()} of ${pages}`);
await sleep(450); await settle(view);
check(said_beside(view) === pages, `and every page is said beside its canvas: ${said_beside(view)} of ${pages}`);

// ---- a scale set in a command, and `stale` said: every page anew ----
{
  let from = drawn.length;
  await view.run(() => { view.scale = 2; view.stale = true; });
  check(since(from).join() === Array.from({ length: pages }, (_, i) => `${i}@2`).join(), `a scale set and stale said in a command draws every page at that scale: ${since(from).join() || 'nothing drawn'}`);
  from = drawn.length;
  await view.run(() => { view.stale = true; });
  check(since(from).length === pages, `stale alone draws every page anew: ${since(from).length}`);
  from = drawn.length;
  await view.run(() => { view.scale = 1.5; });
  check(since(from).join() === Array.from({ length: pages }, (_, i) => `${i}@1.5`).join(), `a scale that is another is seen without it: ${since(from).join() || 'nothing drawn'}`);
  // (a command that changes nothing of the pages draws none)
  from = drawn.length;
  await view.run(() => editor.step(1));
  check(since(from).length === 0, `a step of the caret draws no page: ${since(from).join()}`);
}

// ---- every command of a run: the screen up to date, on_change told, the pages set ----
{
  let told = 0;
  view.on_change = () => { told++; };
  const settings = editor.settings;
  for (let i = 0; i < 5; i++) key(view, 'ArrowRight');
  await settle(view);
  check(told === 5, `on_change is told after every command of a run of five keys that is not waited for: ${told}`);
  told = 0;
  // (five characters typed one behind the other, none waited for)
  for (const c of 'abcde') view.run(() => editor.insert(c));
  await settle(view);
  check(told === 5 && editor.settings === settings + 5 && !editor.stale, `and the pages are set for each of five characters typed: ${told} told, ${editor.settings - settings} settings`);
  for (let i = 0; i < 5; i++) await editor.undo();
  view.on_change = null;
}
{
  // with patience: once for the run
  const patient = await editor_of(), patient_view = new View(patient, new Element('div'), { patience: 1500 });
  await patient.document_edge(false);
  await patient_view.refresh();
  let told = 0;
  patient_view.on_change = () => { told++; };
  const settings = patient.settings;
  for (const c of 'abcde') patient_view.run(() => patient.insert(c));
  await settle(patient_view);
  check(told >= 1 && told < 5 && patient.settings - settings < 5 && !patient.stale && (await patient.core.xml()).includes('abcde'), `a view with patience brings the screen up to date once for the run: ${told} told, ${patient.settings - settings} settings`);
}

// ---- Alt and an arrow: the key it is without the Alt key ----
{
  const out = MAC ? { altKey: true, metaKey: true } : { altKey: true }, plain = MAC ? { metaKey: true } : {};
  const at = async e => { const { focus } = await e.selection(); return `${focus.holder}:${focus.at}`; };
  // (from the third line of the text on)
  await view.run(async () => { await editor.document_edge(false); for (let i = 0; i < 3; i++) await editor.line(1); });
  const from = await editor.selection();
  check(key(view, 'ArrowDown', out), 'the key is taken');
  await settle(view);
  const with_alt = await at(editor);
  check(await editor.between() === null, `in a view that was not asked to, Alt and the arrow down does not take the caret out of what it is in: ${JSON.stringify(await editor.between())}`);
  await view.run(async () => { await editor.core.keep(0, from.focus.holder, from.focus.at, true); await editor.core.keep(1, from.focus.holder, from.focus.at, true); });
  key(view, 'ArrowDown', plain);
  await settle(view);
  check(await at(editor) === with_alt && with_alt !== `${from.focus.holder}:${from.focus.at}`, `it is the key it is without the Alt key: ${with_alt} against ${await at(editor)}`);
  // a view that was asked to
  const leaving = await editor_of(), leaving_view = new View(leaving, new Element('div'), { leaves: true });
  await leaving.document_edge(false);
  await leaving_view.refresh();
  await leaving_view.run(async () => { for (let i = 0; i < 3; i++) await leaving.line(1); });
  key(leaving_view, 'ArrowDown', out);
  await settle(leaving_view);
  check(await leaving.between() !== null, 'with `leaves` the key takes the caret out of what it is in, to a place between elements');
}

// ---- the Tab key in a paragraph that is neither a cell nor an item ----
{
  // (an editor that knows the book's table, as a page that edits one does)
  const table = { table: 'table', row: 'row', cell: 'cell' };
  const round = async (options, who) => {
    const e = await editor_of({ table }), v = new View(e, new Element('div'), options);
    await e.document_edge(false);
    await v.refresh();
    // (the first paragraph of the first chapter)
    await v.run(async () => { for (let i = 0; i < 3; i++) await e.line(1); });
    const at = async () => { const { focus } = await e.selection(); return `${focus.holder}:${focus.at}`; };
    const from = await at(), xml = await e.core.xml();
    let told = 0;
    v.on_change = () => { told++; };
    check(!v.in_table && !v.in_item && await e.core.name(Number(from.split(':')[0])) === 'p', `${who}: the caret is in a paragraph that is neither a cell nor an item (${await e.core.name(Number(from.split(':')[0]))})`);
    const kept = key(v, 'Tab'), shifted = key(v, 'Tab', { shiftKey: true }), commanded = key(v, 'Tab', MAC ? { metaKey: true } : { ctrlKey: true }), alted = key(v, 'Tab', { altKey: true });
    await settle(v);
    const same = told === 0 && await at() === from && await e.core.xml() === xml && !await e.core.can_undo();
    // in a cell of a row: a command, whatever the view was asked
    let cell = -1;
    for (let i = 0; i < 200 && cell < 0; i++) { const node = await e.core.element_node(i); if (node >= 0 && await e.core.name(node) === 'cell' && await e.core.name(await e.core.parent(node)) === 'row') cell = node; }
    await v.run(() => e.go_to(cell));
    const in_cell = await at(), was_in = v.in_table;
    const taken = key(v, 'Tab');
    await settle(v);
    const moved = was_in && taken && v.in_table && await at() !== in_cell && await e.core.xml() === xml;
    v.on_change = null;
    return { kept, shifted, commanded, alted, same, moved, told };
  };
  const host = await round({}, 'a view that was not asked to'), stays = await round({ tab_stays: true }, 'a view with tab_stays');
  check(!host.kept && !host.shifted && host.same, `in a view that was not asked to, the Tab key in such a paragraph is the browser's -- nothing keeps it from going on to the next thing of the page --, and no command: ${JSON.stringify(host)}`);
  check(stays.kept && stays.same, `with \`tab_stays\` the key is kept from the browser and does nothing: no command is told, the document and the caret are as they were (${JSON.stringify(stays)})`);
  check(!stays.shifted && !stays.commanded && !stays.alted, `and Shift+Tab, and the key with the command key or the Alt key, are the browser's still: ${JSON.stringify(stays)}`);
  check(host.moved && stays.moved, `in a cell the key is a command in both, from cell to cell: ${host.moved} and ${stays.moved}`);
}

// ---- with `near`: only the pages the observer says ----
{
  const before = observers.length;
  const near = await editor_of(), near_view = new View(near, new Element('div'), { near: true });
  await near.document_edge(false);
  let from = drawn.length;
  await near_view.refresh();
  const observer = observers[observers.length - 1];
  check(observers.length === before + 1 && observer.options.root === null && observer.targets.length === pages && since(from).length === 0, `a view asked to draw what is near asks the window's observer, and draws nothing before it is told: ${since(from).join()}`);
  observer.sees([1, 2]);
  await settle(near_view);
  check(since(from).map(d => d.split('@')[0]).sort().join() === '1,2' && near_view.frames[0].canvas.width !== 100, `the pages in sight are drawn, and no other: ${since(from).join()}`);
  from = drawn.length;
  observer.sees([2, 3]);
  await settle(near_view);
  check(since(from).map(d => d.split('@')[0]).join() === '3' && near_view.frames[1].canvas.width === 0, `one that comes into sight is drawn, one that leaves gives its picture back: ${since(from).join()}`);
  // (the element the pages scroll in)
  const scrolls = new Element('div'), inside = new View(await editor_of(), new Element('div'), { near: scrolls });
  await inside.refresh();
  check(observers[observers.length - 1].options.root === scrolls, 'where the pages scroll in an element, that element is what the observer is asked of');
}

if (failed) { console.log(`dazy-hosted: FAIL -- ${failed} of ${checks}\n${failures.join('\n')}`); process.exit(1); }
console.log(`dazy-hosted: PASS (${checks} checks: a view that says nothing of what a page for a book asks for -- every one of ${pages} pages drawn and said beside its canvas whatever is in sight; a scale set and stale said in a command, every page anew; on_change told and the pages set after every command of a run that is not waited for; Alt and an arrow the key it is without it; the Tab key in a paragraph that is neither a cell nor an item the browser's -- and each against a view that sets the option: near, patience, leaves, tab_stays)`);
