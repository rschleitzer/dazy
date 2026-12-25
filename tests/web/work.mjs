// tests/web/work.mjs -- what a key in a long book makes the PAGE do, by
// count: the engine sets a key from what it kept in a few milliseconds,
// and a page that then reads every page, writes every file or looks
// through every frame is slow all the same -- a time says nothing of it on
// another machine, a count does.
//
//   node work.mjs <core-dir> <engine-dir> <data-dir> <handles.json> [copies]
//
// The chapters of tests/data/docbook.xml, so many times over (16), each
// chapter A FILE OF ITS OWN, are a book of some sixty pages in fifty
// files. It is held as the application holds a book: by an engine that
// keeps what it made (dazzle's Session), a view that draws the pages near
// what is seen (`near`; the observer is told here which they are), and
// the texts of app/page/desk.mjs, which say after every command which
// files would be written. Counted for a command in the middle of it -- a
// character, the Enter key, the key behind it, the Backspace key that
// makes two paragraphs one, a step taken back:
//  - the pages the engine says, the pages the geometry works out and
//    those whose lines it fills with their runs anew: a few;
//  - the files the core writes to say which are other than they lie
//    there: ONE, the chapter's (Core.touched), none for a step of the
//    caret, and none for a key in a chapter that is changed already where
//    the texts are asked as after every key (`soon`);
//  - how often all the pages are looked through for a paragraph that
//    went: never;
//  - the canvases drawn: no more than the pages the engine said;
//  - the pages read for what they say to a screen reader: those near what
//    is seen and the two beside them -- and all of them by a view that
//    was not asked to draw only what is near.
// And held: what the texts say with what they kept is what they say with
// every file written -- after each of some hundred commands drawn by
// chance, among them a chapter that is a file taken out and brought back,
// and in a document one of whose files holds more than one element, where
// no step says which file it is written into.
import { readFileSync, mkdtempSync, copyFileSync, writeFileSync, rmSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL, fileURLToPath } from 'node:url';
import process from 'node:process';
import { Element } from './elements.mjs';

const [core_dir, engine_dir, root, handles_path] = process.argv.slice(2, 6).map(p => resolve(p));
const copies = Number(process.argv[6] ?? 16);
if (!handles_path) {
  console.log('usage: node work.mjs <core-dir> <engine-dir> <data-dir> <handles.json> [copies]');
  process.exit(2);
}
const load = (dir, name) => import(pathToFileURL(join(dir, name)).href);
const here = dirname(fileURLToPath(import.meta.url));
const { Core } = await load(core_dir, 'core.mjs');
const core_wasi = await load(core_dir, 'wasi.mjs');
const { Session } = await load(engine_dir, 'engine.mjs');
const engine_wasi = await load(engine_dir, 'wasi.mjs');
const { Editor, prolog_of } = await load(core_dir, 'editor.mjs');
const { Texts, same_bytes, rest_of } = await load(join(here, '..', '..', 'app', 'page'), 'desk.mjs');

// the view of this repository, beside a pages.mjs that counts what it draws
const stage = mkdtempSync(join(tmpdir(), 'dazy-work-'));
for (const name of ['view.mjs', 'blocks.mjs']) copyFileSync(join(here, '..', '..', 'web', name), join(stage, name));
writeFileSync(join(stage, 'pages.mjs'), 'export const drawn = [];\nexport const load_fonts = async () => [];\nexport const load_images = async () => [];\nexport const draw_page = (canvas, description, index) => { drawn.push(index); canvas.width = 100; canvas.height = 100; };\n');
process.on('exit', () => rmSync(stage, { recursive: true, force: true }));
const { View } = await load(stage, 'view.mjs');
const { drawn } = await load(stage, 'pages.mjs');
const observers = [];
globalThis.IntersectionObserver = class {
  constructor(told) { this.told = told; this.targets = []; observers.push(this); }
  observe(target) { this.targets.push(target); }
  unobserve(target) { this.targets = this.targets.filter(t => t !== target); }
  sees(indices) { this.told(this.targets.map((target, at) => ({ target, isIntersecting: indices.includes(at) }))); }
};

const failures = [];
let failed = 0, checks = 0;
const check = (ok, text) => { checks++; if (!ok) { failed++; if (failures.length < 12) failures.push(text); } };
const core_module = await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm')));
const engine_module = await WebAssembly.compile(readFileSync(join(engine_dir, 'engine.wasm')));
const handles = JSON.parse(readFileSync(handles_path, 'utf8'));

// the book: the chapters of the fixture again and again with IDs of their
// own, each a file, and the document's own file with a reference to each
const fixture = readFileSync(join(root, 'docbook.xml'), 'utf8');
const from = fixture.indexOf('<chapter'), to = fixture.lastIndexOf('</book>');
const files = {}, entities = [], references = [];
for (let k = 0; k < copies; k++)
  fixture.slice(from, to).replace(/\b(id|linkend)="([^"]+)"/g, (_, name, value) => `${name}="${value}-${k}"`).match(/<chapter[^]*?<\/chapter>\s*/g).forEach((chapter, j) => {
    files[`/work/chapters/c${k}-${j}.xml`] = chapter;
    entities.push(`<!ENTITY c${k}-${j} SYSTEM "chapters/c${k}-${j}.xml">`);
    references.push(`  &c${k}-${j};`);
  });
const source = fixture.slice(0, from).replace('<!DOCTYPE book SYSTEM "docbook.dtd">', `<!DOCTYPE book SYSTEM "docbook.dtd" [\n${entities.join('\n')}\n]>`) + references.join('\n') + '\n' + fixture.slice(to);
files['/work/work.xml'] = source;
for (const name of ['docbook.dtd', 'docbook.dsl', 'xml.dcl']) files['/work/' + name] = readFileSync(join(root, name));

// a document held as the application holds one; what the engine says is counted
async function held(document, text, options = {}) {
  const core = new Core(core_module, { cwd: '/work', files: new core_wasi.MemoryFiles(files) });
  const engine = new Session(engine_module, { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work', files: new engine_wasi.MemoryFiles(files) });
  const said = { last: null };
  for (const name of ['set', 'type', 'change']) {
    const asked = engine[name].bind(engine);
    engine[name] = async (...given) => { const set = await asked(...given); said.last = { name, pages: set && set.changed ? set.changed.length : -1, whole: set && set.status === 'whole' }; return set; };
  }
  const editor = new Editor({ core, engine, prolog: prolog_of(text), declaration: 'xml.dcl', ...options });
  const opened = await editor.open(document);
  if (opened.status !== 0) { console.log(`dazy-work: FAIL -- ${document} is not opened: status ${opened.status}\n${opened.messages}`); process.exit(1); }
  const texts = new Texts(core, null);
  await texts.begin();
  return { core, engine, editor, texts, said };
}
// which files would be written, with every file written to say so
async function truly(texts) {
  const out = [];
  for (let i = 0; i < texts.paths.length; i++) {
    const now = await texts.core.file_bytes(i);
    if (texts.lying[i] !== null && same_bytes(now, texts.lying[i])) continue;
    if (await texts.core.file_live(i)) out.push(texts.paths[i]);
  }
  return out;
}

// (`exact`, as the application has it: a place before a phrase is the paragraph's)
const { core, editor, texts, said } = await held('work.xml', source, { stylesheet: 'docbook.dsl', exact: true, ...handles });
const pages = editor.description.pages.length, count = texts.paths.length;
check(texts.held && count === entities.length + 1 && pages >= 40, `a book of ${pages} pages in ${count} files, held`);
const view = new View(editor, new Element('div'), { near: true, blocks_wait: 0 });
await view.refresh();
const observer = observers[0];
const settle = async () => { do { await view.busy; } while (view.waiting > 0); };

// a paragraph in the middle of the book, and the pages near it in sight
let para = -1;
for (let e = 0, n = await core.elements(), seen = 0; e < n && para < 0; e++) {
  const node = await core.element_node(e);
  if (await core.own_text(node) === 'Before the list.' && seen++ === copies >> 1) para = node;
}
await view.run(async () => { await core.keep(0, para, 6, true); await core.keep(1, para, 6, true); });
const at = (await editor.caret()).page;
const near = [at - 1, at, at + 1];
observer.sees(near);
await settle();
check(para >= 0 && at > 5 && at < pages - 5 && view.frames.filter(f => f.drawn).length === 3, `the caret on page ${at + 1} of ${pages}, and the three pages near it drawn: ${view.frames.filter(f => f.drawn).length}`);
check((await texts.changed()).length === 0, 'nothing would be written of a book that was opened');

// ---- the work of a command, by count ----
const few = 6, lines = [];
async function work(what, command, { files_at_most = 1, pages_at_most = few } = {}) {
  await texts.changed();
  const before = { written: texts.written, looked: editor.looked, drawn: drawn.length, blocks: view.blocks_worked, settings: editor.settings };
  said.last = null;
  let done;
  await view.run(async () => { done = await command(); });
  await settle();
  const other = await texts.changed();
  const now = { written: texts.written - before.written, looked: editor.looked - before.looked, drawn: drawn.length - before.drawn, blocks: view.blocks_worked - before.blocks };
  const engine_pages = said.last ? said.last.pages : 0, worked = editor.geometry.worked;
  check(done !== false, `${what}: not done`);
  check(editor.settings === before.settings, `${what}: the whole book is not set for it`);
  check(engine_pages <= pages_at_most, `${what}: the engine says ${engine_pages} of ${pages} pages`);
  check(worked <= Math.max(engine_pages, 0) + 2, `${what}: the geometry works out ${worked} pages anew, ${editor.geometry.kept} kept, for ${engine_pages} the engine said`);
  check(editor.geometry.filled <= Math.max(engine_pages, 0) + 2, `${what}: the lines of ${editor.geometry.filled} pages filled with their runs anew, for ${engine_pages} the engine said`);
  check(now.written <= files_at_most, `${what}: ${now.written} of ${count} files written to say which are another`);
  check(now.looked === 0, `${what}: all the pages looked through ${now.looked} times for a paragraph that went`);
  check(now.drawn <= Math.max(engine_pages, 0), `${what}: ${now.drawn} canvases drawn for ${engine_pages} pages said`);
  check(now.blocks <= 5, `${what}: ${now.blocks} pages read for what they say`);
  check(JSON.stringify(other) === JSON.stringify(await truly(texts)), `${what}: what would be written is ${other.join(', ') || 'nothing'}, and with every file written ${(await truly(texts)).join(', ') || 'nothing'}`);
  lines.push(`${what} ${Math.max(engine_pages, 0)}/${worked}/${now.written}/${now.drawn}/${now.blocks}`);
  return other;
}
const chapter = texts.paths[await core.file_of(await (async () => { let node = para; while (await core.file_of(node) < 0) node = await core.parent(node); return node; })())];
let other = await work('a character', () => editor.insert('x'));
check(other.length === 1 && other[0] === chapter, `a character typed is one file to write, its chapter's (${chapter}): ${other.join(', ')}`);
await work('a second', () => editor.insert('y'));
await work('a step of the caret', () => editor.step(-1), { files_at_most: 0, pages_at_most: 0 });
await work('the Enter key', () => editor.enter());
await work('the key behind it', () => editor.insert('z'));
await work('the Backspace key', () => editor.erase(-1));
other = await work('two paragraphs made one', () => editor.erase(-1));
check(other.length === 1 && other[0] === chapter, `still one file to write: ${other.join(', ')}`);
await work('taken back', () => editor.undo());
await work('a mark', async () => { await core.keep(0, para, 0, true); await core.keep(1, para, 6, true); return editor.mark_named('emphasis'); });
// (a character where its element has no text of its own beside the caret
// -- before the phrase the paragraph now begins with: the engine does not
// set such a key from its pages, and it is set as a change, not as the
// whole book)
const asked = [];
{
  const engine = editor.engine, type = engine.type, change = engine.change;
  engine.type = async (...given) => { const set = await type(...given); asked.push(set.status === 'whole' ? 'type refused' : 'type'); return set; };
  engine.change = async (...given) => { const set = await change(...given); asked.push(set.status === 'whole' ? 'change refused' : 'change'); return set; };
  await work('the first character of a run that was empty', async () => { await core.keep(0, para, 0, true); await core.keep(1, para, 0, true); return editor.insert('v'); });
  engine.type = type; engine.change = change;
}
check((await core.xml(para)).startsWith('<para>v<emphasis>') && asked.join() !== 'type', `the first character before a phrase a paragraph begins with is the paragraph's (${(await core.xml(para)).slice(0, 30)}) and set from what the engine kept: ${asked.join(', ')}`);
for (let i = 0; i < 12 && await core.can_undo(); i++) await view.run(() => editor.undo());
await settle();
check((await texts.changed()).length === 0 && (await truly(texts)).length === 0, `all of it taken back, nothing would be written: ${(await texts.changed()).join(', ')}`);

// ---- asked after every key (`soon`): a file that is changed already is not written again ----
{
  await view.run(async () => { await core.keep(0, para, 6, true); await core.keep(1, para, 6, true); });
  await view.run(() => editor.insert('a'));
  await texts.changed();
  let before = texts.written;
  await view.run(() => editor.insert('b'));
  let soon = await texts.changed({ soon: true });
  check(texts.written === before && soon.length === 1 && soon[0] === chapter && texts.unsure(), `a key in a chapter that is changed already: no file written to say so (${texts.written - before}), and it is said changed: ${soon.join(', ')}`);
  // ... and more than there is where the keys made the file what it was: said when it is asked for sure
  await view.run(() => editor.erase(-1));
  await view.run(() => editor.erase(-1));
  soon = await texts.changed({ soon: true });
  before = texts.written;
  const sure = await texts.changed();
  check(soon.length === 1 && sure.length === 0 && texts.written - before === 1 && !texts.unsure() && (await truly(texts)).length === 0,
    `both keys erased again: still said changed after the key (${soon.join(', ')}), and not when asked for sure, with the one file written (${sure.join(', ') || 'nothing'}, ${texts.written - before} written)`);
  // ... never fewer: a first key in a file that was not changed is its file at once
  await view.run(() => editor.insert('c'));
  soon = await texts.changed({ soon: true });
  check(soon.length === 1 && soon[0] === chapter, `and the first key in a file that is what lies there says it at once: ${soon.join(', ')}`);
  await view.run(() => editor.undo());
  await settle();
  check((await texts.changed()).length === 0, 'taken back, nothing would be written');
}

// ---- a view that was not asked to draw only what is near reads every page ----
{
  const all = await held('work.xml', source, { stylesheet: 'docbook.dsl', ...handles });
  const plain = new View(all.editor, new Element('div'), { blocks_wait: 0 });
  await plain.refresh();
  const before = plain.blocks_worked;
  await plain.run(async () => { await all.core.keep(0, para, 6, true); await all.core.keep(1, para, 6, true); await all.editor.insert('x'); });
  do { await plain.busy; } while (plain.waiting > 0);
  check(plain.blocks_worked - before === pages && plain.frames.every(f => f.drawn), `a view without the option reads all ${pages} pages for what they say, as it did: ${plain.blocks_worked - before}`);
}

// ---- what the texts keep is what they say with every file written ----
// (a generator of its own: the same commands on every machine)
let seed = 20261225;
const chance = n => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return (seed >>> 12) % n; };
const paragraphs = [];
for (let e = 0, n = await core.elements(); e < n; e++) { const node = await core.element_node(e); if (await core.name(node) === 'para' && (await core.own_text(node)).length > 3) paragraphs.push(node); }
const chapters = (await core.children(await core.element_node(0))).filter(row => row.name === 'chapter').map(row => row.node);
check(paragraphs.length > 100 && chapters.length === count - 1, `${paragraphs.length} paragraphs with text, ${chapters.length} chapters`);
let rounds = 0, kinds = {}, happened = {}, wrong = 0, most = 0, said_all = 0;
async function round(t, c, e, what, command) {
  let done = false;
  try { done = await command(); } catch (error) { if (!/^the engine did not set/.test(error?.message ?? '')) throw error; }
  const before = t.written;
  const kept = await t.changed(), whole = await truly(t);
  if (t.written - before > 1) said_all++;
  most = Math.max(most, whole.length);
  kinds[what] = (kinds[what] ?? 0) + 1; if (done !== false) happened[what] = (happened[what] ?? 0) + 1;
  rounds++;
  if (JSON.stringify(kept) !== JSON.stringify(whole)) { wrong++; check(false, `round ${rounds}, ${what}${done === false ? ' (refused)' : ''}: kept ${kept.join(', ') || 'nothing'}, and with every file written ${whole.join(', ') || 'nothing'}`); }
}
const somewhere = async (c, list) => { const node = list[chance(list.length)]; if (await c.parent(node) < 0) return false; const units = await c.units(node); const to = units > 0 ? chance(units + 1) : 0; if (!await c.keep(0, node, to, true)) return false; await c.keep(1, node, to, true); return true; };
for (let i = 0; i < 110; i++) {
  const which = chance(20);
  if (which < 6) await round(texts, core, editor, 'a character', async () => await somewhere(core, paragraphs) && editor.insert('q'));
  else if (which < 8) await round(texts, core, editor, 'the Enter key', async () => await somewhere(core, paragraphs) && editor.enter());
  else if (which < 10) await round(texts, core, editor, 'erased', async () => await somewhere(core, paragraphs) && editor.erase(-1));
  else if (which < 12) await round(texts, core, editor, 'two paragraphs made one', async () => { const node = paragraphs[chance(paragraphs.length)]; if (await core.parent(node) < 0 || !await core.keep(0, node, 0, true)) return false; await core.keep(1, node, 0, true); return editor.erase(-1); });
  else if (which < 14) await round(texts, core, editor, 'a mark', async () => { const node = paragraphs[chance(paragraphs.length)]; if (await core.parent(node) < 0 || await core.units(node) < 4) return false; await core.keep(0, node, 0, true); await core.keep(1, node, 3, true); return editor.mark_named('emphasis'); });
  else if (which < 17) await round(texts, core, editor, 'taken back', () => editor.undo());
  else if (which < 18) await round(texts, core, editor, 'taken again', async () => await editor.undo() && editor.redo());
  else if (which < 19) await round(texts, core, editor, 'a chapter that is a file taken out', async () => {
    // (one that nothing refers to: the document type keeps the others)
    for (let tried = 0; tried < 8; tried++) { const node = chapters[chance(chapters.length)]; if (await core.parent(node) >= 0 && await editor.erase_element(node)) return true; }
    return false;
  });
  else await round(texts, core, editor, 'an attribute', async () => { const node = paragraphs[chance(paragraphs.length)]; return await core.parent(node) >= 0 && core.set_attribute(node, 'lang', 'l' + i); });
}
const done_all = ['a character', 'the Enter key', 'erased', 'two paragraphs made one', 'a mark', 'taken back', 'taken again', 'a chapter that is a file taken out', 'an attribute'].every(what => (happened[what] ?? 0) >= 1);
check(wrong === 0 && rounds === 110 && most >= 2 && done_all && (happened['a chapter that is a file taken out'] ?? 0) >= 2 && said_all >= 2 && said_all < rounds / 2,
  `after each of ${rounds} commands the files kept as another are those found with every file written (${wrong} not; up to ${most} files other, ${said_all} commands after which more than one file was written to say so; done: ${Object.entries(happened).map(([what, n]) => `${what} ${n}`).join(', ')})`);
// ... and saved in the texts' memory: what lies there is what was written, and nothing is another
for (let i = 0; i < texts.paths.length; i++) if (await core.file_live(i)) texts.lying[i] = await core.file_bytes(i);
check((await texts.changed()).length === 0, `with what is written lying there nothing is another: ${(await texts.changed()).join(', ')}`);
await editor.insert('w').catch(() => false);
check(JSON.stringify(await texts.changed()) === JSON.stringify(await truly(texts)), 'and a key behind that is its file again');

// ---- a file that holds more than one element: no step says which file ----
{
  const letter = `<?xml version="1.0"?>\n<!DOCTYPE letter SYSTEM "letter.dtd" [\n<!ENTITY first SYSTEM "parts/first.xml">\n<!ENTITY second SYSTEM "parts/second.xml">\n]>\n<letter id='l3'>\n  <head>Three files</head>\n  &first;\n  &second;\n</letter>\n`;
  files['/work/three.xml'] = letter;
  files['/work/parts/first.xml'] = '<p id="p1">The first of two in one file.</p>\n<p>More of it.</p>\n';
  files['/work/parts/second.xml'] = '<p>The second, a file of its own.</p>\n';
  for (const name of ['letter.dtd', 'letter.dsl']) files['/work/' + name] = readFileSync(join(root, name));
  const three = await held('three.xml', letter, { stylesheet: 'letter.dsl', paragraph: 'p' });
  check(three.texts.held && three.texts.paths.length === 3, `a letter of three files, one of them two paragraphs: ${three.texts.paths.join(', ')}`);
  const ps = [];
  for (let e = 0, n = await three.core.elements(); e < n; e++) { const node = await three.core.element_node(e); if (await three.core.name(node) === 'p') ps.push(node); }
  let not = 0;
  const said_of = [];
  for (const [i, node] of ps.entries()) {
    await three.core.keep(0, node, 3, true); await three.core.keep(1, node, 3, true);
    const before = three.texts.written;
    await three.editor.insert('x');
    const kept = await three.texts.changed(), whole = await truly(three.texts);
    if (JSON.stringify(kept) !== JSON.stringify(whole)) not++;
    said_of.push(`${three.texts.written - before} written, ${kept.join('+')}`);
    if (i === 1) { await three.editor.enter(); if (JSON.stringify(await three.texts.changed()) !== JSON.stringify(await truly(three.texts))) not++; }
  }
  check(not === 0 && three.texts.written >= 9, `a key in each of its paragraphs: what is kept is what is found with every file written, and every file is written to find it (${said_of.join('; ')})`);
}

// ---- how long the hand must have rested before the whole document is set ----
check(rest_of(null, false) === 700 && rest_of(30, false) === 700 && rest_of(30, true) === 700 && rest_of(1600, false) === 6400 && rest_of(1600, true) === 3200 && rest_of(9000, false) === 10000,
  `the rest before the whole document is set: ${[rest_of(null, false), rest_of(30, false), rest_of(1600, false), rest_of(1600, true), rest_of(9000, false)].join(', ')} ms`);
check(typeof editor.whole_ms === 'number' && editor.whole_ms >= 0, `the editor says what its last whole setting took: ${editor.whole_ms}`);

if (failed) { console.log(`dazy-work: FAIL -- ${failed} of ${checks}\n${failures.join('\n')}`); process.exit(1); }
console.log(`dazy-work: PASS (${checks} checks: a book of ${pages} pages in ${count} files, held as the application holds one; for a command in its middle the pages the engine says / the geometry works out / the files written to say which are another / the canvases drawn / the pages read for a screen reader -- ${lines.join(', ')}; never all the pages looked through; ${rounds} commands drawn by chance, the files kept as another those found with every file written; a file of two elements, where every file is written; the rest before a whole setting by what it costs)`);
