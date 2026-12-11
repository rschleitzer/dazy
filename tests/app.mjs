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
// three files a change is written into the file it was made in; the PDF
// the engine writes of the document as it stands has the pages shown and
// is written beside the document, in pieces, and for no document that is
// not there; two texts made of one are brought together line by line
// (merge.mjs); a chapter of a book becomes a file of its own: nothing is
// written until the book is saved, then the new file is made and the
// book's file refers to it, and the book opens from the directory as the
// same pages; a change in the chapter is written into its file; the file
// taken back into the book's leaves the book's file as it was and the
// chapter's lying where it lay; the server makes no file where one is;
// a file written in the directory is seen and taken in -- as
// it lies there, with what was typed here in another file or in other
// lines of the same, not at all where both changed a line or where it is
// no document --, a part in a new file with the document that names it,
// and a stylesheet without the document being opened anew.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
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
const { Desk, Texts, Watch } = await load('desk.mjs');
const { merge3, common } = await load('merge.mjs');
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
  const core_files = new wasi.MemoryFiles(files), engine_files = new wasi.MemoryFiles(files);
  const core = new Core(core_module, { cwd: '/work', files: core_files });
  const engine = new Engine(engine_module, { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work', files: engine_files });
  const editor = new Editor({ core, engine, prolog: prolog_of(new TextDecoder().decode(files['/work/' + name])), stylesheet, declaration });
  t = performance.now();
  const opened = await editor.open(name);
  if (opened.status !== 0) throw new Error(`${name} is not opened (${opened.status})\n${opened.messages}`);
  // (as the page: a file that was written is laid before the libraries)
  const texts = new Texts(core, desk, { wrote: (path, bytes) => {
    files['/work/' + path] = bytes;
    core_files.write('/work/' + path, bytes);
    engine_files.write('/work/' + path, bytes);
  } });
  await texts.begin();
  editor.on_files = () => texts.renew();
  // what the page does with files that changed in the directory (local.mjs)
  const lay = async (next, whole) => {
    for (const [path, bytes] of Object.entries(next)) {
      files['/work/' + path] = bytes;
      core_files.write('/work/' + path, bytes);
      engine_files.write('/work/' + path, bytes);
    }
    try {
      if (whole) {
        editor.prolog = prolog_of(new TextDecoder().decode(files['/work/' + name]));
        if ((await editor.open(name)).status !== 0) return false;
      } else await editor.set();
    } catch { return false; }
    return true;
  };
  const had = path => files['/work/' + path] ?? null;
  return { core, editor, texts, lay, had, read_ms, open_ms: ms(t), files: Object.keys(files).length };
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

// ---- the PDF, written by the engine that sets the pages, beside the text ----
{
  const p = await open(new Desk(base), 'letter.xml', 'letter.dsl', 'xml.dcl');
  const line = p.editor.geometry.lines.find(l => l.runs.length > 0);
  await p.editor.click(line.page, line.x + 1000, line.top + line.height / 2);
  await p.editor.insert('P');
  const bytes = await p.editor.pdf();
  const head = bytes ? new TextDecoder('latin1').decode(bytes.subarray(0, 8)) : '';
  check(head.startsWith('%PDF-'), `the engine writes the PDF of the document as it stands (${bytes ? bytes.length : 0} bytes, ${JSON.stringify(head)})`);
  const pages_in = (new TextDecoder('latin1').decode(bytes).match(/\/Type\s*\/Page\b(?!s)/g) ?? []).length;
  check(pages_in === p.editor.description.pages.length, `it has the pages that are shown: ${pages_in} of ${p.editor.description.pages.length}`);
  check(p.editor.geometry.lines.some(l => l.runs.length > 0) && await p.core.can_undo(), 'and the document is edited on as before');
  const put = (path, body, more = {}) => status(path, { method: 'PUT', headers: { 'X-Dazy': '1', ...more }, body });
  check(await status('/pdf/letter.xml', { method: 'PUT', body: bytes }) === 403 && await put('/pdf/letter.xml', bytes, { Origin: 'http://elsewhere.example' }) === 403, 'a PDF without the field of the page, or from another origin, is not written');
  const refused = [await put('/pdf/nothing.xml', bytes), await put('/pdf/.hidden', bytes), await put('/pdf/parts%2F..%2F..%2Fletter.xml', bytes), await put('/pdf/%2Fetc%2Fhosts', bytes), await put('/pdf/parts', bytes)];
  check(refused.every(s => s === 404), `nor one of a document that is not there, not the page's, out of the directory, or a directory (${refused.join()})`);
  check(!existsSync(join(directory, 'nothing.pdf')) && !existsSync(join(directory, 'letter.pdf')), 'and none of that made a file');
  // in pieces, as a book's comes: each goes on where the file ends
  check(await new Desk(base).write_pdf('letter.xml', bytes, 1000), 'the PDF is written beside its document');
  const lies = readFileSync(join(directory, 'letter.pdf'));
  check(lies.length === bytes.length && lies.every((b, i) => b === bytes[i]), `letter.pdf is those bytes (${lies.length} of ${bytes.length})`);
  check(await put('/pdf/letter.xml?at=7', 'x') === 409 && readFileSync(join(directory, 'letter.pdf')).length === bytes.length, 'a piece that does not go on where the file ends is refused');
  check(await new Desk(base).write_pdf('parts/second.xml', bytes) && existsSync(join(directory, 'parts', 'second.pdf')), 'a document in a directory below has its PDF there');
  check(on_disk('letter.xml') === readFileSync(join(directory, 'letter.xml'), 'utf8') && (await p.texts.changed()).join() === 'letter.xml', 'the text is not saved by it');
  // how many times the document refused something says whether a reason is of this command
  const before = await p.core.refusals();
  await p.editor.insert('Q');
  check(await p.core.refusals() === before, 'a command that is taken counts no refusal');
  check(!await p.core.replace_text(await p.core.element_node(0), 0, 0, 'x') && await p.core.refusals() === before + 1, 'one the document type does not take counts one');
}

// ---- two hands on one text, brought together line by line ----
{
  const t = (...all) => all.map(line => line + '\n').join('');
  const is = (got, text, conflicts, what) => check(got.text === text && got.conflicts === conflicts, `${what}: ${JSON.stringify(got)}`);
  check(JSON.stringify(common(['a', 'b', 'c', 'd'], ['a', 'x', 'c', 'd', 'e'])) === '[[0,0],[2,2],[3,3]]', 'the lines two texts have in common');
  is(merge3(t('a', 'b', 'c'), t('a', 'b', 'c'), t('a', 'B', 'c', 'd')), t('a', 'B', 'c', 'd'), 0, 'what one hand left alone is as the other has it');
  is(merge3(t('a', 'b', 'c', 'd', 'e'), t('A', 'b', 'c', 'd', 'e'), t('a', 'b', 'c', 'd', 'E')), t('A', 'b', 'c', 'd', 'E'), 0, 'what each changed is kept');
  is(merge3(t('a', 'b', 'c', 'd'), t('a', '1', 'b', 'c', 'd'), t('a', 'b', 'c', '2', 'd')), t('a', '1', 'b', 'c', '2', 'd'), 0, 'lines that came in on both sides');
  is(merge3(t('a', 'b', 'c', 'd', 'e'), t('a', 'c', 'd', 'e'), t('a', 'b', 'c', 'd', 'E', 'f')), t('a', 'c', 'd', 'E', 'f'), 0, 'a line gone here, one changed there');
  is(merge3(t('a', 'b'), t('a', 'x'), t('a', 'x')), t('a', 'x'), 0, 'both made the same of it');
  is(merge3(t('a', 'b', 'c'), t('a', 'x', 'c'), t('a', 'y', 'c')), t('a', 'x', 'c'), 1, 'a line both changed, each its own way, is a conflict');
  let wrong = 0;
  for (let round = 0; round < 200; round++) {
    let seed = round * 7919 + 13;
    const draw = below => { seed = (seed * 48271) % 2147483647; return seed % below; };
    const was = Array.from({ length: 30 + draw(30) }, (_, i) => `line ${i} ${draw(5)}`), mine = was.slice(), theirs = was.slice(), both = was.slice();
    const third = Math.floor(was.length / 3);
    for (let k = 0; k < 3; k++) { const i = draw(third - 1); mine[i] = `mine ${round} ${k}`; both[i] = mine[i]; }
    for (let k = 0; k < 3; k++) { const i = was.length - 1 - draw(third - 1); theirs[i] = `theirs ${round} ${k}`; both[i] = theirs[i]; }
    const got = merge3(t(...was), t(...mine), t(...theirs));
    if (got.conflicts !== 0 || got.text !== t(...both)) wrong++;
  }
  check(wrong === 0, `changes drawn by chance in different parts of a text come together: ${wrong} of 200 did not`);
}

// ---- a file that changed under the editor is noticed and taken in ----
{
  const desk3 = new Desk(base);
  const d = await open(desk3, 'three.xml', 'letter.dsl', 'xml.dcl');
  const watch = new Watch(desk3, await desk3.tree());
  const write = (path, text) => writeFileSync(join(directory, path), text);
  const taken = async () => { const seen = await watch.look(); return { seen, ...await d.texts.take_in(seen.changed, d.lay, d.had) }; };
  const into_line = async nth => { const lines = d.editor.geometry.lines.filter(l => l.runs.length > 0); const l = lines[nth < 0 ? lines.length + nth : nth]; await d.editor.click(l.page, l.x + 1000, l.top + l.height / 2); };
  check((await watch.look()).changed.length === 0, 'nothing written, nothing seen');
  // another hand writes a part that was not changed here: taken as it lies there
  write('parts/first.xml', on_disk('parts/first.xml').replace('The first part', 'The first part, written again,'));
  let got = await taken();
  check(got.seen.changed.join() === 'parts/first.xml', `the file that was written is seen (${got.seen.changed.join()})`);
  check(got.taken.join() === 'parts/first.xml' && got.merged.length === 0 && got.opened, `and taken in: ${JSON.stringify(got)}`);
  check((await d.core.xml()).includes('The first part, written again, of the letter') && (await d.texts.changed()).length === 0, 'the document has it, and there is nothing to save');
  check(d.editor.description.pages.length > 0 && d.editor.geometry.lines.some(l => l.runs.length > 0), 'and its pages are set');
  // typed here in one file, written there in another: both are in the document
  await into_line(-1);
  await d.editor.insert('Y');
  write('parts/first.xml', on_disk('parts/first.xml').replace('written again', 'written twice'));
  got = await taken();
  check(got.taken.join() === 'parts/first.xml' && got.opened, `a second writing is taken in: ${JSON.stringify(got)}`);
  let xml = await d.core.xml();
  check(xml.includes('written twice') && xml.includes('Y'), 'what was typed here in another file is carried over');
  check((await d.texts.changed()).join() === 'parts/second.xml', `and is still to be saved: ${(await d.texts.changed()).join()}`);
  saved = await d.texts.save();
  check(saved.written.join() === 'parts/second.xml' && on_disk('parts/second.xml').includes('Y') && on_disk('parts/first.xml').includes('written twice'), `saved: ${JSON.stringify(saved)}`);
  await watch.look();
  // both hands in one file, in different lines: brought together
  await into_line(0);
  await d.editor.insert('Z');
  write('three.xml', on_disk('three.xml').replace('between the two', 'between them'));
  got = await taken();
  check(got.taken.join() === 'three.xml' && got.merged.join() === 'three.xml', `one file changed here and there is brought together: ${JSON.stringify(got)}`);
  const mine = new TextDecoder().decode(await d.core.file_bytes(0));
  check(mine.includes('between them') && /<head>[^<]*Z[^<]*<\/head>/.test(mine), `it has what both hands did: ${JSON.stringify(mine.slice(140, 260))}`);
  check((await d.texts.changed()).join() === 'three.xml', 'and is a document that is changed');
  saved = await d.texts.save();
  check(saved.written.join() === 'three.xml' && on_disk('three.xml') === mine, `saved over what lay there: ${JSON.stringify(saved)}`);
  await watch.look();
  // both in the same line: a conflict -- nothing is taken in, and nothing written over
  await into_line(0);
  await d.editor.insert('Q');
  xml = await d.core.xml();
  write('three.xml', on_disk('three.xml').replace('<head>', '<head>Theirs: '));
  const theirs = on_disk('three.xml');
  got = await taken();
  check(got.conflicts.join() === 'three.xml' && got.taken.length === 0 && !got.opened, `a line both changed is a conflict: ${JSON.stringify(got)}`);
  check(await d.core.xml() === xml && await d.core.can_undo(), 'the document stays as it is, with what can be taken back');
  saved = await d.texts.save();
  check(saved.moved.join() === 'three.xml' && on_disk('three.xml') === theirs, `and what lies there is not written over: ${JSON.stringify(saved)}`);
  // what lies there is no document: not taken in, the document as it was
  const e = await open(new Desk(base), 'three.xml', 'letter.dsl', 'xml.dcl');
  const watch_e = new Watch(desk3, await desk3.tree());
  { const l = e.editor.geometry.lines.find(l => l.runs.length > 0); await e.editor.click(l.page, l.x + 1000, l.top + l.height / 2); }
  await e.editor.insert('K');
  xml = await e.core.xml();
  write('parts/second.xml', '<p>no end');
  let seen = await watch_e.look();
  got = await e.texts.take_in(seen.changed, e.lay, e.had);
  check(got.failed.join() === 'parts/second.xml' && got.taken.length === 0, `what is no document is not taken in: ${JSON.stringify(got)}`);
  check(await e.core.xml() === xml && (await e.texts.changed()).length === 1, 'the document is as it was, with what was typed');
  write('parts/second.xml', second);
  seen = await watch_e.look();
  got = await e.texts.take_in(seen.changed, e.lay, e.had);
  // a part that is new, in a file of its own, and the document that now names it
  write('parts/third.xml', '<p>A third part, written by another hand into a file that was not there.</p>\n');
  write('three.xml', on_disk('three.xml').replace(']>', '<!ENTITY third SYSTEM "parts/third.xml">\n]>').replace('&second;', '&second;\n  &third;'));
  seen = await watch_e.look();
  got = await e.texts.take_in(seen.changed, e.lay, e.had);
  check(got.taken.slice().sort().join() === 'parts/third.xml,three.xml' && got.opened && got.failed.length === 0, `a part in a new file comes in with the document that names it: ${JSON.stringify(got)}`);
  check(e.texts.paths.join() === 'three.xml,parts/first.xml,parts/second.xml,parts/third.xml' && (await e.core.xml()).includes('A third part') && (await e.core.xml()).includes('K'), `and is one of its files, beside what was typed (${e.texts.paths.join()})`);
  saved = await e.texts.save();
  check(saved.written.length === 1 && saved.moved.length + saved.failed.length === 0 && on_disk('parts/third.xml').startsWith('<p>A third part'), `what was typed is saved into its file, the new part lies as it was written: ${JSON.stringify(saved)}`);
  await watch_e.look();
  // a stylesheet written: the pages are set again, the document stays open
  await e.editor.insert('L');
  const before = JSON.stringify(e.editor.description);
  write('letter.dsl', on_disk('letter.dsl').replace('font-size: 10pt', 'font-size: 11pt'));
  seen = await watch_e.look();
  got = await e.texts.take_in(seen.changed, e.lay, e.had);
  check(got.taken.join() === 'letter.dsl' && !got.opened && await e.core.can_undo(), `a stylesheet that was written is taken in without opening the document anew: ${JSON.stringify(got)}`);
  check(JSON.stringify(e.editor.description) !== before, 'and the pages are set by it');
}

// ---- a chapter of a book becomes a file of its own, and is none again ----
{
  const put = (path, body, headers = { 'X-Dazy': '1' }) => status(path, { method: 'PUT', headers, body });
  check(await put('/new/made.xml', 'x', {}) === 403 && await put('/new/made.xml', 'x', { 'X-Dazy': '1', Origin: 'http://elsewhere.example' }) === 403, 'a file is not made without the field of the page, or from another origin');
  check(await put('/new/letter.xml', 'x') === 409 && on_disk('letter.xml').startsWith('<?xml'), 'no file is made where one is');
  const not_made = [await put('/new/.made', 'x'), await put('/new/sub/.made/a.xml', 'x'), await put('/new/sub%2F..%2F..%2Fmade.xml', 'x'), await put('/new/%2Ftmp%2Fmade.xml', 'x'), await put('/new/parts', 'x')];
  check(not_made.join() === '404,404,404,404,409', `nor one whose name begins with a dot, out of the directory, or where a directory is (${not_made.join()})`);
  check(!existsSync(join(directory, 'made.xml')) && !existsSync(join(directory, '.made')) && !existsSync(join(directory, 'sub')), 'and none of that made a file');
  const book_before = on_disk('docbook.xml');
  const b = await open(new Desk(base), 'docbook.xml', 'docbook.dsl', 'xml.dcl');
  const pages = JSON.stringify(b.editor.description.pages.map(page => page.length ?? 0)), count = b.editor.description.pages.length;
  const rows = async () => b.core.children((await b.core.children(0))[0].node);
  const chapter = (await rows()).find(row => row.name === 'chapter');
  check(chapter.file === -1 && (await rows()).every(row => row.file === -1), 'a book of one file: no element is a file of its own');
  check(await b.editor.file_split(chapter.node, 'chapters/first.xml') === 0, 'a chapter becomes a file of its own');
  const now = (await rows()).find(row => row.node === chapter.node);
  check(now.file === 1 && now.file_name === 'chapters/first.xml', `and the structure says so: ${JSON.stringify(now)}`);
  check(b.texts.paths.join() === 'docbook.xml,chapters/first.xml' && (await b.texts.changed()).join() === 'docbook.xml,chapters/first.xml', `the book has two files to write (${(await b.texts.changed()).join()})`);
  check(on_disk('docbook.xml') === book_before && !existsSync(join(directory, 'chapters')), 'and nothing is written until it is saved');
  check(!b.editor.stale && !await b.core.can_undo(), 'no page is set anew for it, and it is no step that is taken back');
  saved = await b.texts.save();
  check(saved.written.join() === 'chapters/first.xml,docbook.xml' && saved.moved.length + saved.failed.length === 0, `saved: the new file, then the book's (${JSON.stringify(saved)})`);
  const book_split = on_disk('docbook.xml');
  check(book_split.includes('<!DOCTYPE book SYSTEM "docbook.dtd" [\n  <!ENTITY first SYSTEM "chapters/first.xml">\n]>') && book_split.includes('\n  &first;\n') && !book_split.includes('<chapter id="first">'),
    `the book's file declares the chapter's and refers to it: ${JSON.stringify(book_split.slice(0, 260))}`);
  check(on_disk('chapters/first.xml').startsWith('<chapter id="first">\n') && on_disk('chapters/first.xml').endsWith('</chapter>\n'), 'the chapter is in its file');
  check((await b.texts.changed()).length === 0 && (await b.texts.save()).written.length === 0, 'saved: nothing more to write');
  // the book as it lies there now, opened by another page
  const again = await open(new Desk(base), 'docbook.xml', 'docbook.dsl', 'xml.dcl');
  check(again.texts.held && again.texts.paths.join() === 'docbook.xml,chapters/first.xml' && again.editor.description.pages.length === count
    && JSON.stringify(again.editor.description.pages.map(page => page.length ?? 0)) === pages && await again.core.xml() === await b.core.xml(),
    `the book opens from its two files as the same document and the same pages (${again.texts.paths.join()}, ${again.editor.description.pages.length} of ${count})`);
  // a character typed in the chapter is written into the chapter's file
  const title = (await b.core.children(chapter.node))[0];
  await b.editor.go_to(title.node);
  await b.editor.insert('Q');
  saved = await b.texts.save();
  check(saved.written.join() === 'chapters/first.xml' && on_disk('docbook.xml') === book_split, `a change in the chapter is written into its file (${JSON.stringify(saved)})`);
  await b.editor.undo();
  await b.texts.save();
  // a file of that name is there now: a second chapter does not become it
  const second = (await rows()).filter(row => row.name === 'chapter')[1];
  check(await b.editor.file_split(second.node, 'chapters/first.xml') === 5 && await b.editor.file_split(second.node, '../second.xml') === 4 && await b.editor.file_split(chapter.node, 'x.xml') === 3,
    'a file that is there is not written over, a name out of the directory is none, and a file is not made a file');
  // ... and the chapter no file of its own any more
  check(await b.editor.file_join(chapter.node) === 0 && b.texts.paths.join() === 'docbook.xml' && (await b.texts.changed()).join() === 'docbook.xml', 'the chapter is taken back into the book\'s file');
  saved = await b.texts.save();
  check(saved.written.join() === 'docbook.xml' && on_disk('docbook.xml') === book_before, `saved: the book's file is what it was before (${JSON.stringify(saved)})`);
  check(existsSync(join(directory, 'chapters', 'first.xml')), 'and the chapter\'s file lies where it lay: it is no part of the book');
}

if (failed) { console.log(`dazy-app: FAIL -- ${failed} of ${checks}\n${failures.join('\n')}`); process.exit(1); }
console.log(`dazy-app: PASS (${checks} checks: what the server refuses; a letter read from the directory through it, set, typed into and saved where it lies; a file another hand wrote left alone; keys that do not wait for their pages; a letter of three files saved into the file that changed; the PDF written beside the text; a chapter made a file of its own and taken back; files that changed in the directory taken in, with what was changed here, and left alone where both changed the same lines)`);
