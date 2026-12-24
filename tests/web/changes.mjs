// tests/web/changes.mjs -- a hand that does not rest: changes that are more
// than text, one behind the other, with an engine that keeps what it made
// (dazzle's Session) and the whole document never asked for between them
// -- the Enter key and the key that takes back, in turn, as a hand holds
// them down. Every one of them is set; the document is what it was at the
// end; and the pages, once the whole document is set, are those of the
// file.
//
//   node changes.mjs <core-dir> <engine-dir> <data-dir> <handles.json> <a .dtd> [<how many>]
//
// The document is held against the document type named (DocBook as it is
// declared: some four hundred elements) -- what an engine reads of it for
// a change, and keeps, is what this is about: one that read the document
// type again for every change and reserved for the next setting all that
// had grown set nothing any more after some fifty of them.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import process from 'node:process';

const [core_dir, engine_dir, root, handles_path, dtd] = process.argv.slice(2, 7).map(p => p && resolve(p));
const many = Number(process.argv[7] ?? 120);
if (!dtd) {
  console.log('usage: node changes.mjs <core-dir> <engine-dir> <data-dir> <handles.json> <a .dtd> [<how many>]');
  process.exit(2);
}
const load = (dir, name) => import(pathToFileURL(join(dir, name)).href);
const { Core } = await load(core_dir, 'core.mjs');
const core_wasi = await load(core_dir, 'wasi.mjs');
const { Engine, Session } = await load(engine_dir, 'engine.mjs');
const engine_wasi = await load(engine_dir, 'wasi.mjs');
const { Editor, prolog_of } = await load(core_dir, 'editor.mjs');

const failures = [];
let checks = 0;
const check = (held, text) => { checks++; if (!held && failures.length < 8) failures.push(text); };

const files = {};
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.')) continue;
    const path = join(dir, name), s = statSync(path);
    if (s.isDirectory()) walk(path);
    else files['/work/' + relative(root, path)] = readFileSync(path);
  }
})(root);
// (the fixture's document as DocBook writes it: see docbook.mjs)
files['/work/docbook.dtd'] = readFileSync(dtd);
files['/work/docbook.xml'] = new TextEncoder().encode(new TextDecoder().decode(files['/work/docbook.xml'])
  .replaceAll(' id="', ' xml:id="').replaceAll(' lang="', ' xml:lang="').replaceAll('<math>', '<mathphrase>').replaceAll('</math>', '</mathphrase>'));
const handles = JSON.parse(readFileSync(handles_path, 'utf8'));
const source = new TextDecoder().decode(files['/work/docbook.xml']);
const env = { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' };
const core = new Core(await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm'))), { cwd: '/work', files: new core_wasi.MemoryFiles(files) });
const engine_module = await WebAssembly.compile(readFileSync(join(engine_dir, 'engine.wasm')));
const session = new Session(engine_module, { env, cwd: '/work', files: new engine_wasi.MemoryFiles(files) });
const editor = new Editor({ core, engine: session, prolog: prolog_of(source), stylesheet: 'docbook.dsl', declaration: 'xml.dcl', ...handles });
const opened = await editor.open('docbook.xml');
if (opened.status !== 0) {
  console.log(`dazy-changes: FAIL -- docbook.xml is not opened: status ${opened.status}\n${opened.messages}`);
  process.exit(1);
}
const text = new TextDecoder();
const original = text.decode(await core.file_bytes(0));

// the caret behind the last character of a paragraph
let para = -1;
for (let e = 0, n = await core.elements(); e < n && para < 0; e++) {
  const node = await core.element_node(e);
  if (await core.own_text(node) === 'Before the list.') para = node;
}
await core.keep(0, para, 16, true);
await core.keep(1, para, 16, true);

// The keys. The editor sets each with what the engine kept; it asks for
// the whole document only where the engine says it must (`settings`).
const began = Date.now(), settings_before = editor.settings;
const bytes = () => session.library?.instance ? session.library.memory_bytes() : 0;
let most = 0, done = 0, stopped = '';
for (; done < many; done++) {
  try {
    const taken = done % 2 === 0 ? await editor.enter() : await editor.undo();
    if (!taken) { stopped = `change ${done + 1} is not taken`; break; }
  } catch (error) {
    stopped = `change ${done + 1}: ${String(error.message).split('\n')[0]}`;
    break;
  }
  most = Math.max(most, bytes());
}
const took = Date.now() - began, settings = editor.settings - settings_before;
check(stopped === '', `${many} changes that are more than text, one behind the other: ${stopped}`);
if (stopped === '') {
  check(editor.changes >= many - settings, `the changes were set with what the engine kept: ${editor.changes} of ${many}, and the whole document ${settings} times`);
  check(text.decode(await core.file_bytes(0)) === original, 'the Enter key and the key that takes back, in turn: the file is what it was');
  // the pages, once the whole document is set, are those of the file
  await editor.settle();
  const whole_files = new engine_wasi.MemoryFiles(files);
  const whole = new Engine(engine_module, { env, cwd: '/work', files: whole_files });
  const { status, stderr } = await whole.run(['-t', 'canvas', '--origins', '-o', 'whole.json', '-d', 'docbook.dsl', 'xml.dcl', 'docbook.xml']);
  check(status === 0 && !stderr, `the engine sets the file: status ${status} ${stderr}`);
  check(status === 0 && JSON.stringify({ ...editor.description, version: 1 }) === JSON.stringify(JSON.parse(whole_files.text('/work/whole.json'))),
    'the pages behind the changes are the pages of the file');
}

if (failures.length > 0) {
  console.log(`dazy-changes: FAIL (${failures.length} of ${checks} checks)`);
  for (const failure of failures) console.log('  ' + failure);
  process.exit(1);
}
console.log(`dazy-changes: PASS (${checks} checks: ${many} changes that are more than text, one behind the other and none waited for, beside a document type of ${(text.decode(files['/work/docbook.dtd']).match(/<!ELEMENT /g) ?? []).length} elements -- each set with what the engine kept, the whole document asked for ${settings} times, at most ${Math.round(most / (1 << 20))} MB of the engine's memory, ${Math.round(took / many)} ms each)`);
