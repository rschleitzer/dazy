// tests/outfit.mjs -- the outfit for DocBook in a directory that is open:
// what the page says of a copy and what it writes (app/page/outfit.mjs),
// against the program that serves (app/serve.scaly), started here with
// what it keeps for the user in a directory of this test.
//
//   node outfit.mjs <app-dir> <work-dir>
//     <app-dir>: what app/build.sh wrote (dazy-serve, page/ with
//     page/outfit/docbook); <work-dir>: an empty directory to work in
//
// SKIPPED by name where the build has no outfit (app/build.sh says why).
//
// Checked: a stamp read, and what is none; the SHA-256 of a text, a line
// end of two characters counted as one; the copy a document is set with
// by where the two lie. In a directory without anything: no copy; the
// page's outfit laid there on demand -- every file as the build has it,
// the stamp last --, then unchanged and no newer one to say; laid again,
// nothing is written. A file of the copy changed: named, and the copy is
// not written over. A page with a NEWER outfit (a second program, its
// page a directory of this test: a file changed, one more, one less, the
// next version): it says so of an unchanged copy and of one half written;
// laid on demand, the files are the newer ones, the one that went stays
// and is named; the older page then says the copy is newer and writes
// nothing. A directory with
// another file of such a name and no stamp is not written into. An empty
// book begun in a directory of its own: the outfit beside it, a document
// that names its document type there -- opened by the core, set by the
// engine with the copy's stylesheet and declaration, a character typed
// into its title and saved --, not where a file of that name lies, and
// with the copy that is there where one is; a book two directories down
// names the document type from where it lies. The files the stylesheet is made of are told from the
// stylesheets. And the program still keeps nothing for the user but what
// it kept.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, existsSync, cpSync, realpathSync, readdirSync, rmSync, appendFileSync } from 'node:fs';
import * as paths from 'node:path';
import { pathToFileURL } from 'node:url';
import process from 'node:process';

// (a path is said with `/` between its names on every system, as the
// program says it: on Windows node would say `\`)
const windows = process.platform === 'win32';
const slashed = path => (windows ? path.replace(/\\/g, '/') : path);
const join = (...names) => slashed(paths.join(...names)), resolve = (...names) => slashed(paths.resolve(...names));

const [app_dir, work_dir] = process.argv.slice(2, 4).map(p => p && resolve(p));
if (!work_dir) {
  console.log('usage: node outfit.mjs <app-dir> <work-dir>');
  process.exit(2);
}
const serve = join(app_dir, 'dazy-serve'), page = join(app_dir, 'page'), built = join(page, 'outfit', 'docbook');
if (!existsSync(join(built, 'dazy.outfit'))) {
  console.log('dazy-outfit: SKIP (the build has no outfit for DocBook: python3 docbook/outfit.py --check says why)');
  process.exit(0);
}
const load = name => import(pathToFileURL(join(page, name)).href);
const { Desk, Texts } = await load('desk.mjs');
const { Outfit, STAMP, stamp_of, digest_of } = await load('outfit.mjs');

const failures = [];
let failed = 0, checks = 0;
const check = (ok, text) => { checks++; if (!ok) { failed++; if (failures.length < 12) failures.push(text); } };

// ---- without a server ----
const stamp_text = readFileSync(join(built, STAMP), 'utf8');
const built_stamp = stamp_of(stamp_text);
const names = Object.keys(built_stamp?.files ?? {}).sort();
check(built_stamp !== null && built_stamp.version > 0 && /^\d{4}-\d\d-\d\d$/.test(built_stamp.date) && names.includes('dazy.dtd') && names.includes('dsssl/dazy.dsl') && names.includes('xml.dcl') && names.includes('docbook.ed'),
  `the stamp of the build is read: version ${built_stamp?.version}, ${names.length} files`);
check(stamp_of('') === null && stamp_of('something else\nversion: 3\n') === null && stamp_of('dazy outfit: DocBook\nno version\n') === null && stamp_of(stamp_text.replace(/\n/g, '\r\n'))?.version === built_stamp.version,
  'what is no stamp is none, and one with other line ends is one');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
{
  const text = new TextEncoder().encode('a line\nanother\n'), other = new TextEncoder().encode('a line\r\nanother\r\n'), lone = new TextEncoder().encode('a\rb\n');
  check(await digest_of(text) === sha(text) && await digest_of(other) === sha(text) && await digest_of(lone) === sha(lone), 'the SHA-256 of a text, a line end of two characters counted as one');
  let all = true;
  for (const name of names) all &&= await digest_of(readFileSync(join(built, name))) === built_stamp.files[name];
  check(all, 'every file of the build\'s outfit is what its stamp says');
}
{
  const at = list => list.map(a => ({ at: a }));
  const near = (list, document) => Outfit.nearest(at(list), document)?.at ?? null;
  check(near([], 'book.xml') === null && near(['docbook'], 'book.xml') === 'docbook' && near(['docbook'], 'chapters/one.xml') === 'docbook' && near(['docbook'], '') === 'docbook',
    'the copy beside a document, or beside a directory it is in, is the one it is set with');
  check(near(['docbook', 'ml/docbook'], 'ml/book.xml') === 'ml/docbook' && near(['docbook', 'ml/docbook'], 'spec.xml') === 'docbook' && near(['ml/docbook'], 'spec.xml') === null,
    'of several the nearest, and none that lies beside another directory');
  check(near(['docbook', 'outfit'], 'book.xml') === null && near(['docbook', 'ml/docbook'], '') === null, 'of two as near, none; without a document only the one there is');
}

// ---- the program started at a directory of this test ----
mkdirSync(work_dir, { recursive: true });
const work = slashed(realpathSync.native(work_dir));
const texts = join(work, 'texts'), book_dir = join(work, 'a book'), kept = join(work, 'config');
for (const dir of [texts, book_dir, kept]) mkdirSync(dir, { recursive: true });
// (a page with a NEWER outfit: the build's, a file changed, one more, one less, the next version)
const page2 = join(work, 'page2'), newer = join(page2, 'outfit', 'docbook');
cpSync(built, newer, { recursive: true });
appendFileSync(join(newer, 'dsssl', 'param.dsl'), ';; newer\n');
writeFileSync(join(newer, 'dsssl', 'more.dsl'), ';; one more\n');
rmSync(join(newer, 'dsssl', 'standard.dsl'));
{
  const now = [...names.filter(name => name !== 'dsssl/standard.dsl'), 'dsssl/more.dsl'].sort();
  writeFileSync(join(newer, STAMP), `dazy outfit: DocBook\nversion: ${built_stamp.version + 1}\ndate: 2027-01-01\n\n# a newer one, made by the test\n\n${now.map(name => `${sha(readFileSync(join(newer, name)))}  ${name}`).join('\n')}\n`);
}
const running = [];
const started = (page_dir, args) => new Promise((done, fail) => {
  const given = { ...process.env, XDG_CONFIG_HOME: kept };
  delete given.DAZY_DIALOG;
  const child = spawn(serve, ['--page', page_dir, '--no-fonts', '--port', '0', ...args], { env: given, stdio: ['ignore', 'pipe', 'pipe'] });
  running.push(child);
  let said = '';
  const late = setTimeout(() => fail(new Error(`the program did not say its address: ${said}`)), 10000);
  child.stdout.on('data', data => {
    said += data;
    const found = /^dazy: (http:\S+)$/m.exec(said);
    if (found) { clearTimeout(late); done(found[1].replace(/\/$/, '')); }
  });
  child.on('exit', () => { clearTimeout(late); fail(new Error(`the program ended: ${said}`)); });
});
const on_disk = path => (existsSync(join(texts, path)) ? readFileSync(join(texts, path)) : null);
const lying_as_built = (at, from = built, list = names) => list.every(name => on_disk(`${at}/${name}`)?.equals(readFileSync(join(from, name))));

try {
  const address = await started(page, [texts]), address2 = await started(page2, [texts]);
  const desk = new Desk(address), outfit = new Outfit(desk), outfit2 = new Outfit(new Desk(address2));
  const own = await outfit.own();
  check(own !== null && own.version === built_stamp.version && Object.keys(own.files).length === names.length, `the page has an outfit of its own: version ${own?.version}`);
  check((await outfit2.own())?.version === built_stamp.version + 1, 'and the other page a newer one');

  // ---- a directory without anything ----
  check((await outfit.copies()).length === 0 && await outfit.state('one/docbook') === null, 'a directory without a copy has none');
  let laid = await outfit.lay('one/docbook');
  check(laid.done && laid.version === own.version && laid.written.length === names.length + 1 && laid.written[laid.written.length - 1] === STAMP && laid.left.length === 0,
    `the page's outfit is laid into the directory: ${JSON.stringify({ ...laid, written: laid.written?.length })}`);
  check(lying_as_built('one/docbook') && on_disk(`one/docbook/${STAMP}`)?.equals(readFileSync(join(built, STAMP))), 'every file lies there as the build has it, and the stamp');
  let copies = await outfit.copies();
  check(copies.length === 1 && copies[0].at === 'one/docbook' && copies[0].version === own.version, `the copy is found by its stamp: ${JSON.stringify(copies.map(c => [c.at, c.version]))}`);
  let state = await outfit.state('one/docbook');
  check(state.version === own.version && state.changed.length === 0 && !state.newer && !state.older && state.has === own.version, `it is unchanged, and the page has no newer one: ${JSON.stringify(state)}`);
  laid = await outfit.lay('one/docbook');
  check(laid.done && laid.written.length === 0, `laid again, nothing is written: ${JSON.stringify(laid)}`);
  // (the files the stylesheet is made of are no stylesheets to choose from)
  const parts = await outfit.parts(copies);
  check(parts.has('one/docbook/dsssl/param.dsl') && parts.has('one/docbook/dsssl/others.dsl') && !parts.has('one/docbook/dsssl/dazy.dsl') && !parts.has('one/docbook/dsssl/scaly.dsl') && !parts.has('one/docbook/dazy.dtd')
    && parts.has('one/docbook/dsssl/html.dsl') && parts.has('one/docbook/dsssl/html-pages.dsl') && parts.has('one/docbook/dsssl/filing.dsl'),
    `the files a stylesheet is made of are told from the stylesheets (${parts.size} of them)`);

  // ---- the page that has a newer outfit ----
  state = await outfit2.state('one/docbook');
  check(state.newer && !state.older && state.changed.length === 0 && state.has === own.version + 1 && state.version === own.version, `the page with a newer outfit says so of the copy: ${JSON.stringify(state)}`);
  // (what the page read before is held against the stamp just as well)
  const read = {};
  for (const name of [...names, STAMP]) read[`one/docbook/${name}`] = on_disk(`one/docbook/${name}`);
  state = await outfit2.state('one/docbook', path => read[path] ?? null);
  check(state.newer && state.changed.length === 0, 'and of the files as the page has read them');

  // ---- a copy that was changed ----
  const param = on_disk('one/docbook/dsssl/param.dsl');
  writeFileSync(join(texts, 'one/docbook/dsssl/param.dsl'), Buffer.concat([param, Buffer.from(';; the book\'s own\n')]));
  rmSync(join(texts, 'one/docbook/dsssl/scaly.dsl'));
  state = await outfit2.state('one/docbook');
  check(state.changed.join() === 'dsssl/param.dsl,dsssl/scaly.dsl' && state.newer, `a file changed and one gone are named: ${state.changed.join()}`);
  laid = await outfit2.lay('one/docbook');
  check(!laid.done && laid.why === 'changed' && laid.names.join() === 'dsssl/param.dsl,dsssl/scaly.dsl' && on_disk('one/docbook/dsssl/param.dsl').toString().endsWith('the book\'s own\n') && !existsSync(join(texts, 'one/docbook/dsssl/more.dsl'))
    && on_disk(`one/docbook/${STAMP}`).equals(readFileSync(join(built, STAMP))), `a changed copy is not written over: ${JSON.stringify(laid)}`);
  laid = await outfit.lay('one/docbook');
  check(!laid.done && laid.why === 'changed', 'not by the page whose outfit it has, either');
  writeFileSync(join(texts, 'one/docbook/dsssl/param.dsl'), param);
  writeFileSync(join(texts, 'one/docbook/dsssl/scaly.dsl'), readFileSync(join(built, 'dsssl/scaly.dsl')));
  // (other line ends are no change)
  writeFileSync(join(texts, 'one/docbook/dsssl/lib.dsl'), readFileSync(join(built, 'dsssl/lib.dsl'), 'utf8').replace(/\n/g, '\r\n'));
  state = await outfit2.state('one/docbook');
  check(state.changed.length === 0, `a file with other line ends is no change: ${state.changed.join()}`);
  // (a copy half written -- a file the newer one's already, the stamp the old -- is not a changed one)
  writeFileSync(join(texts, 'one/docbook/dsssl/param.dsl'), readFileSync(join(newer, 'dsssl/param.dsl')));
  state = await outfit2.state('one/docbook');
  check(state.changed.length === 0 && state.newer && (await outfit.state('one/docbook')).changed.join() === 'dsssl/param.dsl', 'a copy half written is no changed one for the page that was writing it');

  // ---- the newer outfit taken, on demand ----
  laid = await outfit2.lay('one/docbook');
  check(laid.done && laid.version === own.version + 1 && laid.written.join() === `dsssl/lib.dsl,dsssl/more.dsl,${STAMP}` && laid.left.join() === 'dsssl/standard.dsl',
    `the newer outfit is taken: ${JSON.stringify(laid)}`);
  const now = [...names.filter(name => name !== 'dsssl/standard.dsl'), 'dsssl/more.dsl'];
  check(lying_as_built('one/docbook', newer, now) && on_disk(`one/docbook/${STAMP}`).equals(readFileSync(join(newer, STAMP))) && existsSync(join(texts, 'one/docbook/dsssl/standard.dsl')),
    'its files lie there, with its stamp; the file it has no longer stays');
  state = await outfit2.state('one/docbook');
  check(state.version === own.version + 1 && state.changed.length === 0 && !state.newer, `and nothing more is said of it: ${JSON.stringify(state)}`);
  state = await outfit.state('one/docbook');
  check(state.older && !state.newer && state.version === own.version + 1, `the page with the older outfit says the copy is newer: ${JSON.stringify(state)}`);
  laid = await outfit.lay('one/docbook');
  check(!laid.done && laid.why === 'newer' && on_disk(`one/docbook/${STAMP}`).equals(readFileSync(join(newer, STAMP))), `and writes nothing: ${JSON.stringify(laid)}`);

  // ---- a directory with a file of its own ----
  mkdirSync(join(texts, 'two/docbook'), { recursive: true });
  writeFileSync(join(texts, 'two/docbook/dazy.dtd'), 'another document type\n');
  laid = await outfit.lay('two/docbook');
  check(!laid.done && laid.why === 'others' && laid.names.join() === 'dazy.dtd' && on_disk('two/docbook/dazy.dtd').toString() === 'another document type\n' && !existsSync(join(texts, 'two/docbook/xml.dcl')),
    `a directory without a stamp that has another file of such a name is not written into: ${JSON.stringify(laid)}`);

  // ---- an empty book begun, in a directory of its own ----
  const address3 = await started(page, [book_dir]), desk3 = new Desk(address3), outfit3 = new Outfit(desk3);
  const in_book = path => (existsSync(join(book_dir, path)) ? readFileSync(join(book_dir, path)) : null);
  let begun = await outfit3.begin();
  check(begun.done && begun.name === 'book.xml' && begun.at === 'docbook' && begun.laid?.done && names.every(name => in_book(`docbook/${name}`)?.equals(readFileSync(join(built, name)))) && in_book('book.xml') !== null,
    `an empty book is begun in a directory without anything, the outfit beside it: ${JSON.stringify({ ...begun, laid: begun.laid?.done })}`);
  const book = in_book('book.xml')?.toString() ?? '';
  const public_id = /^PUBLIC\s+"([^"]+)"/m.exec(readFileSync(join(built, 'catalog'), 'utf8'))?.[1];
  check(book.includes(`<!DOCTYPE book PUBLIC "${public_id}" "docbook/dazy.dtd">`) && book.includes('<book xmlns="http://docbook.org/ns/docbook"'), 'the document names its document type in the copy');
  begun = await outfit3.begin();
  check(!begun.done && begun.why === 'there' && in_book('book.xml').toString() === book, 'not where a file of that name lies');
  copies = await outfit3.copies();
  const near = Outfit.nearest(copies, 'book.xml');
  check(copies.length === 1 && near?.at === 'docbook' && (await outfit3.state('docbook')).changed.length === 0, 'and the copy is the one the book is set with');
  // (with the copy that is there -- the newer one --, and from two directories down)
  begun = await outfit.begin('one/docbook', 'one/parts/deep/book.xml');
  check(begun.done && begun.laid === null && (on_disk('one/parts/deep/book.xml')?.toString() ?? '').includes(`"${public_id}" "../../docbook/dazy.dtd">`)
    && on_disk(`one/docbook/${STAMP}`).equals(readFileSync(join(newer, STAMP))), `a book begun where a copy is gets that copy, and names it from where it lies: ${JSON.stringify(begun)}`);

  // ... and it is a document: opened, set with the copy, typed into, saved
  if (near) {
    const { Core } = await load('core.mjs');
    const { Engine } = await load('engine.mjs');
    const wasi = await load('wasi.mjs');
    const { Editor, prolog_of } = await load('editor.mjs');
    const core_module = await WebAssembly.compile(readFileSync(join(page, 'core.wasm'))), engine_module = await WebAssembly.compile(readFileSync(join(page, 'engine.wasm')));
    const name = 'book.xml';
    const { files } = await desk3.files();
    const core_files = new wasi.MemoryFiles(files), engine_files = new wasi.MemoryFiles(files);
    const core = new Core(core_module, { cwd: '/work', files: core_files });
    const engine = new Engine(engine_module, { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work', files: engine_files });
    // (the stylesheet and the declaration by where the copy lies, as the page takes them)
    const editor = new Editor({ core, engine, prolog: prolog_of(new TextDecoder().decode(files['/work/' + name])), stylesheet: `${near.at}/dsssl/dazy.dsl`, declaration: `${near.at}/xml.dcl`, exact: true });
    let opened = { status: -1, messages: '' };
    try { opened = await editor.open(name); } catch (error) { opened = { status: -2, messages: String(error.message) }; }
    const pages = opened.status === 0 ? editor.description.pages.length : 0;
    check(opened.status === 0 && pages >= 1, `the empty book is opened and set with its copy: status ${opened.status}, ${pages} pages ${String(opened.messages ?? '').split('\n').slice(0, 4).join(' | ')}`);
    if (opened.status === 0) {
      const held = new Texts(core, desk3, { wrote: (path, bytes) => { files['/work/' + path] = bytes; core_files.write('/work/' + path, bytes); engine_files.write('/work/' + path, bytes); } });
      check(await held.begin() && held.paths.join() === name, `its file is held (${held.paths.join()})`);
      // the title of the book: the first element of that name
      let title = -1;
      for (let i = 0, n = await core.elements(); i < n && title < 0; i++) { const node = await core.element_node(i); if (await core.name(node) === 'title') title = node; }
      await editor.go_to(title);
      await editor.insert('Harbours');
      check(await core.own_text(title) === 'Harbours' && editor.description.pages.length >= 1, 'a title typed into the empty book is in it, and the pages are set');
      const saved = await held.save();
      const text = in_book(name).toString();
      check(saved.written.join() === name && text.includes('<title>Harbours</title>') && text.includes('<!DOCTYPE book PUBLIC'), `and saved into its file: ${JSON.stringify(saved)}`);
    }
  }

  // ---- what the program keeps for the user is what it kept ----
  check(readdirSync(join(kept, 'dazy')).sort().join() === 'directories', `kept for the user: ${readdirSync(join(kept, 'dazy')).sort().join()}`);
} catch (error) {
  failed++;
  failures.push(String(error && error.stack || error));
} finally {
  for (const child of running) { child.removeAllListeners('exit'); child.kill(); }
}

if (failed > 0) {
  console.log(`dazy-outfit: FAIL -- ${failed} of ${checks}`);
  for (const text of failures) console.log(text);
  process.exit(1);
}
console.log(`dazy-outfit: PASS (${checks} checks: the outfit for DocBook, version ${built_stamp.version}, laid into a directory on demand and unchanged there; a copy that was changed named and not written over; a page with a newer outfit says so and writes it when asked, an older one writes nothing; an empty book begun beside its copy, opened, set with it, typed into and saved)`);
