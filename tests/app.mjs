// tests/app.mjs -- a text of this machine, edited where it lies: the
// program that serves a directory (app/serve.scaly) and what the page does
// with it (app/page/desk.mjs), without a browser.
//
//   node app.mjs <page-dir> <address> <directory>
//     the server at <address> serves <directory>, a copy of tests/data to
//     which a letter of three files is added here; what must be true
//   node app.mjs <page-dir> <address>
//     any directory: the document the server was started with is opened and
//     set, a character is typed into a line of its middle page and the
//     document is saved; what that took is said (and `git diff` in the
//     directory says what was written)
//
// Checked: what the server refuses (a name that begins with a dot, a path
// that climbs out, a file that is not there, a writing without the page's
// field or from another origin, a request that names another host); the
// files of the directory read into a core and an engine, the document set;
// a character typed and saved is that character in its file on disk and
// nothing else; nothing changed, nothing is written; a file another hand
// wrote in the meantime is not written over; keys behind which more wait
// set no page, and the page is set for whoever reads it; in a document of
// three files a change is written into the file it was made in.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { request } from 'node:http';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import process from 'node:process';

const [page_dir, address, directory] = process.argv.slice(2);
if (!address) {
  console.log('usage: node app.mjs <page-dir> <address> [directory]');
  process.exit(2);
}
const base = address.replace(/\/$/, '');
const load = name => import(pathToFileURL(join(resolve(page_dir), name)).href);
const { Core } = await load('core.mjs');
const { Engine } = await load('engine.mjs');
const wasi = await load('wasi.mjs');
const { Editor, prolog_of } = await load('editor.mjs');
const { Desk, Texts } = await load('desk.mjs');
const core_module = await WebAssembly.compile(readFileSync(join(page_dir, 'core.wasm')));
const engine_module = await WebAssembly.compile(readFileSync(join(page_dir, 'engine.wasm')));

const failures = [];
let failed = 0, checks = 0;
const check = (ok, text) => { checks++; if (!ok) { failed++; if (failures.length < 12) failures.push(text); } };
const ms = t => Math.round(performance.now() - t);

// a document of the directory, open and set
async function open(desk, name, stylesheet, declaration) {
  let t = performance.now();
  const { files } = await desk.files();
  const read_ms = ms(t);
  if (!files['/work/' + name]) throw new Error(`${name} is not in the directory`);
  const core = new Core(core_module, { cwd: '/work', files: new wasi.MemoryFiles(files) });
  const engine = new Engine(engine_module, { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work', files: new wasi.MemoryFiles(files) });
  const editor = new Editor({ core, engine, prolog: prolog_of(new TextDecoder().decode(files['/work/' + name])), stylesheet, declaration });
  t = performance.now();
  const opened = await editor.open(name);
  if (opened.status !== 0) throw new Error(`${name} is not opened (${opened.status})\n${opened.messages}`);
  const texts = new Texts(core, desk);
  await texts.begin();
  return { core, editor, texts, read_ms, open_ms: ms(t), files: Object.keys(files).length };
}

// the caret into the middle of a line of text, the `nth` such line of a page
async function into(editor, page, nth = 0) {
  const lines = editor.geometry.lines.filter(l => l.page === page && l.runs.length > 0 && l.width > 20000);
  const line = lines[Math.min(nth, lines.length - 1)];
  if (!line) return false;
  await editor.click(page, line.x + line.width / 2, line.top + line.height / 2);
  return true;
}

const desk = new Desk(base);
const config = await desk.config();

if (!directory) {
  const d = await open(desk, config.document, config.stylesheet, config.declaration);
  const pages = d.editor.description.pages.length;
  if (!d.texts.held) {
    console.log(`dazy-app: FAIL -- the files of ${config.document} are not held (${d.texts.why.why}, ${d.texts.why.path ?? ''} byte ${d.texts.why.at})`);
    process.exit(1);
  }
  await into(d.editor, pages >> 1, 3);
  let t = performance.now();
  await d.editor.insert('q');
  const type_ms = ms(t);
  t = performance.now();
  await d.editor.set();
  const set_ms = ms(t);
  t = performance.now();
  const saved = await d.texts.save();
  console.log(`dazy-app: ${config.document}, ${pages} pages: ${d.files} files read in ${d.read_ms} ms, opened and set in ${d.open_ms} ms; a character typed on page ${(pages >> 1) + 1} in ${type_ms} ms, the pages set again in ${set_ms} ms; saved in ${ms(t)} ms: written ${saved.written.join(', ') || 'nothing'}${saved.moved.length ? ', NOT (changed there) ' + saved.moved.join(', ') : ''}${saved.failed.length ? ', FAILED ' + saved.failed.join(', ') : ''}`);
  process.exit(saved.written.length === 1 && saved.moved.length + saved.failed.length === 0 ? 0 : 1);
}

// ---- what the server refuses ----
const status = async (path, init) => (await fetch(base + path, init)).status;
writeFileSync(join(directory, '.hidden'), 'not the page\'s\n');
mkdirSync(join(directory, '.git'), { recursive: true });
writeFileSync(join(directory, '.git', 'config'), '[core]\n');
const tree = await desk.tree();
check(tree.some(([path, size]) => path === 'letter.xml' && size === readFileSync(join(directory, 'letter.xml')).length), 'the tree has letter.xml with its size');
check(!tree.some(([path]) => path.split('/').some(part => part.startsWith('.'))), 'the tree names nothing that begins with a dot');
check(await status('/file/letter.xml') === 200, 'a file of the directory is read');
check(await status('/file/.hidden') === 404 && await status('/file/.git/config') === 404, 'a name that begins with a dot is not read');
check(await status('/file/sub/%2e%2e/%2e%2e/etc/passwd') === 404 && await status('/file/%2Fetc%2Fpasswd') === 404, 'a path that climbs out of the directory is not read');
check(await status('/file/letter.xml', { method: 'PUT', body: 'x' }) === 403, 'a writing without the field of the page is refused');
check(await status('/file/letter.xml', { method: 'PUT', headers: { 'X-Dazy': '1', Origin: 'http://elsewhere.example' }, body: 'x' }) === 403, 'a writing from another origin is refused');
check(await status('/file/new.xml', { method: 'PUT', headers: { 'X-Dazy': '1' }, body: 'x' }) === 404, 'a file that is not there is not made');
check(await status('/file/.hidden', { method: 'PUT', headers: { 'X-Dazy': '1' }, body: 'x' }) === 404, 'a name that begins with a dot is not written');
check(readFileSync(join(directory, '.hidden'), 'utf8') === 'not the page\'s\n' && readFileSync(join(directory, 'letter.xml'), 'utf8').startsWith('<?xml'), 'and none of that wrote');
// a request that names this machine by another name (a page whose own name was made to resolve here)
const elsewhere = await new Promise(done => {
  const url = new URL(base);
  const r = request({ host: url.hostname, port: url.port, path: '/tree', headers: { Host: `elsewhere.example:${url.port}` } }, answer => { answer.resume(); done(answer.statusCode); });
  r.on('error', () => done(-1));
  r.end();
});
check(elsewhere === 403, `a request that names another host is not answered (${elsewhere})`);

// ---- a dictionary the program was started with ----
{
  check(JSON.stringify(config.dictionaries) === '["en"]', `the languages there are dictionaries for are said: ${JSON.stringify(config.dictionaries)}`);
  const { rules, words } = await desk.dictionary('en');
  check(new TextDecoder().decode(words).startsWith('47\n') && new TextDecoder().decode(rules).includes('SFX S Y 3'), 'its two files are read, from where the machine keeps them');
  check(await status('/dictionary/fr.aff') === 404 && await status('/dictionary/en.xml') === 404 && await status('/dictionary/en') === 404 && await status('/dictionary/..%2Fletter.aff') === 404,
    'no other language, no other file');
  check(await status('/dictionary/en.aff', { method: 'PUT', headers: { 'X-Dazy': '1' }, body: 'x' }) !== 204, 'a dictionary is not written');
}

// ---- the letter: typed, saved ----
const on_disk = name => readFileSync(join(directory, name), 'utf8');
const letter_before = on_disk('letter.xml');
const d = await open(desk, 'letter.xml', 'letter.dsl', 'xml.dcl');
check(d.texts.held && d.texts.paths.join() === 'letter.xml', `the letter's file is held (${d.texts.paths.join()})`);
check((await d.texts.changed()).length === 0, 'nothing changed, nothing to write');
let saved = await d.texts.save();
check(saved.written.length === 0, 'nothing changed, nothing is written');
await d.editor.click(0, 0, 0);
await d.editor.insert('Dear ');
check((await d.texts.changed()).join() === 'letter.xml', 'typed: the file is another');
check(on_disk('letter.xml') === letter_before, 'typed and not saved: the file lies as it lay');
saved = await d.texts.save();
check(saved.written.join() === 'letter.xml' && saved.moved.length + saved.failed.length === 0, `saved: ${JSON.stringify(saved)}`);
const letter_after = on_disk('letter.xml');
check(letter_after.length === letter_before.length + 5 && letter_after.includes('Dear ') && letter_after.split('\n').length === letter_before.split('\n').length
  && letter_after.split('\n').filter((line, i) => line !== letter_before.split('\n')[i]).length === 1, 'the file on disk is the file it was, with what was typed in one line');
check((await d.texts.save()).written.length === 0 && (await d.texts.changed()).length === 0, 'saved: nothing more to write');
// another hand writes the file; what is typed then is not written over it
writeFileSync(join(directory, 'letter.xml'), letter_after.replace('Greetings', 'Salutations'));
await d.editor.insert('all, ');
saved = await d.texts.save();
check(saved.moved.join() === 'letter.xml' && saved.written.length === 0, `a file another hand wrote is not written over: ${JSON.stringify(saved)}`);
check(on_disk('letter.xml').includes('Salutations') && !on_disk('letter.xml').includes('all, '), 'and lies as that hand left it');

// ---- a hand that types on: the page waits, and is set for whoever reads it ----
{
  const h = await open(new Desk(base), 'book.xml', 'book.dsl', 'xml.dcl');
  await into(h.editor, 1, 1);
  let settings = 0;
  const set = h.editor.set.bind(h.editor);
  h.editor.set = async () => { settings++; return set(); };
  const before = h.editor.description;
  h.editor.hurry = () => true;
  for (const ch of 'abc') await h.editor.insert(ch);
  check(settings === 0 && h.editor.stale && h.editor.description === before, `three keys while more wait: no page is set (${settings})`);
  check((await h.texts.changed()).length === 1, 'and the document has them');
  h.editor.hurry = () => false;
  const caret = await h.editor.caret();
  check(settings === 1 && !h.editor.stale && h.editor.description !== before && caret !== null, `the caret asked for: the page is set, once (${settings})`);
  await h.editor.insert('d');
  check(settings === 2, 'a key nothing waits behind sets the page');
}

// ---- a step of the caret is what a reader sees as one thing ----
{
  // the first paragraph of the book's first chapter is broken into lines in its file, and indented
  const w = await open(new Desk(base), 'book.xml', 'book.dsl', 'xml.dcl');
  const core = w.core, editor = w.editor;
  let p = -1;
  for (let e = 0, n = await core.elements(); e < n && p < 0; e++) {
    const node = await core.element_node(e);
    if (await core.name(node) === 'p') p = node;
  }
  const text = await core.own_text(p);
  const end = text.indexOf('\r\n'), next = end + 2 + text.slice(end + 2).search(/\S/);
  check(end > 0 && next > end + 2, `the paragraph has a line end and an indentation in it (${end}, ${next})`);
  const at = async () => (await core.kept(1)).at;
  await core.keep(0, p, end, true); await core.keep(1, p, end, true);
  await editor.step(1);
  check(await at() === next, `a step forward at the end of a line of the file goes behind its indentation (${await at()} for ${next})`);
  await editor.step(-1);
  check(await at() === end, `and a step back before the end of the line (${await at()} for ${end})`);
  await editor.step(-1);
  check(await at() === end - 1, 'a step back from there is a character');
  await editor.step(1);
  // the Delete key there takes the line end with its indentation: the two words stand together
  await editor.erase(1);
  const now = await core.own_text(p);
  check(now === text.slice(0, end) + text.slice(next), `the Delete key before the end of a line takes the white space to the next word: ${JSON.stringify(now.slice(end - 8, end + 8))}`);
  await editor.undo();
  check(await core.own_text(p) === text, 'taken back');
  // the Backspace key behind the indentation takes the same
  await core.keep(0, p, next, true); await core.keep(1, p, next, true);
  await editor.erase(-1);
  check(await core.own_text(p) === text.slice(0, end) + text.slice(next), 'and so does the Backspace key behind the indentation');
  await editor.undo();
  // in text that keeps its lines a line end is one step, a blank is one, and the Enter key is a line end
  const v = new Editor({ core, engine: editor.engine, prolog: editor.prolog, stylesheet: 'book.dsl', declaration: 'xml.dcl', verbatim: ['p'] });
  await v.set();
  await core.keep(0, p, end, true); await core.keep(1, p, end, true);
  await v.step(1);
  check(await at() === end + 2, `where lines are kept, a step forward at a line end crosses its two characters (${await at()})`);
  await v.step(1);
  check(await at() === end + 3, 'and the next a blank');
  await v.step(-1); await v.step(-1);
  check(await at() === end, 'and back');
  await v.enter();
  check(await core.own_text(p) === text.slice(0, end) + '\r\n' + text.slice(end) && await at() === end + 2, 'the Enter key there is the end of a line');
  check(new TextDecoder().decode(await core.file_bytes(0)).includes('the heading of the\n\n  second'), 'written as a file has it');
}

// ---- a letter of three files ----
mkdirSync(join(directory, 'parts'), { recursive: true });
const three = `<?xml version="1.0"?>
<!DOCTYPE letter SYSTEM "letter.dtd" [
<!ENTITY first SYSTEM "parts/first.xml">
<!ENTITY second SYSTEM "parts/second.xml">
]>
<letter>
  <head>Three files</head>
  &first;
  <!-- between the two -->
  &second;
</letter>
`;
const first = '<!-- the first part -->\n<p>The first part of the letter, in a file of its own.</p>\n';
const second = '<p>The second part of the letter, in another file.</p>\n';
writeFileSync(join(directory, 'three.xml'), three);
writeFileSync(join(directory, 'parts', 'first.xml'), first);
writeFileSync(join(directory, 'parts', 'second.xml'), second);
const t3 = await open(new Desk(base), 'three.xml', 'letter.dsl', 'xml.dcl');
check(t3.texts.held && t3.texts.paths.join() === 'three.xml,parts/first.xml,parts/second.xml', `three files are held (${t3.texts.paths.join()})`);
// the last line of the page is of the second part
const last = t3.editor.geometry.lines.filter(l => l.runs.length > 0).pop();
await t3.editor.click(last.page, last.x + 1000, last.top + last.height / 2);
await t3.editor.insert('X');
saved = await t3.texts.save();
check(saved.written.join() === 'parts/second.xml', `a change in the second part is written into its file (${JSON.stringify(saved)})`);
check(on_disk('three.xml') === three && on_disk('parts/first.xml') === first, 'the two other files lie as they lay');
check(on_disk('parts/second.xml').length === second.length + 1 && on_disk('parts/second.xml').replace('X', '') === second, `and the second has the character: ${JSON.stringify(on_disk('parts/second.xml'))}`);

if (failed) { console.log(`dazy-app: FAIL -- ${failed} of ${checks}\n${failures.join('\n')}`); process.exit(1); }
console.log(`dazy-app: PASS (${checks} checks: what the server refuses; a letter read from the directory through it, set, typed into and saved where it lies; a file another hand wrote left alone; keys that do not wait for their pages; a letter of three files saved into the file that changed)`);
