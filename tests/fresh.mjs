// tests/fresh.mjs -- from an installed dazy to a sentence in a file: what
// somebody does who has just installed the editor, on a machine that has
// built nothing.
//
//   node fresh.mjs <command> <app-dir> <work-dir>
//     <command>: what starts the editor -- the `dazy` an installer wrote
//     (bin/dazy; on Windows bin\dazy.cmd), or the starter of an archive;
//     <app-dir>: the application it starts (dazy-serve, page/, VERSION);
//     <work-dir>: an empty directory to work in
//
// Nothing is built and no Scaly is needed: node alone. The release
// workflow runs it on every system it makes an archive for, behind the
// installer; tools/release.sh's archive is held by it on the machine that
// built it.
//
// Checked: the program says what it is (--version: the first line of the
// file VERSION); started as a user starts it -- `dazy <directory>`, an
// empty directory, no port named --, it says an address; there the page,
// its modules, the outfit for DocBook with its stamp, the handbooks --
// their first page, a page for every place the page's "help" leads to,
// the search's script, and, where the first page names PDFs, those of
// this very release; and the same of the handbooks in every other
// language the application has them in, their first page leading to the
// PDFs of that language --, the fonts of the machine (how many it has is
// said, not asked for), what there is to open
// -- the directory, by the path the system names it with --; a request
// whose path this system would read otherwise than it is written is not
// answered; "begin a book here": the outfit laid into the directory and
// book.xml made; the book opened by the core and set by the engine with
// its copy; a sentence typed into its paragraph, saved, and in the file;
// the PDF of the book written beside it; and what the program kept for the
// user lies where this system keeps such things (the directory named for
// the test), the file with its secret for the user alone.
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, mkdirSync, existsSync, realpathSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import process from 'node:process';

const [command, app_dir, work_dir] = process.argv.slice(2, 5).map(p => p && resolve(p));
if (!work_dir) {
  console.log('usage: node fresh.mjs <command> <app-dir> <work-dir>');
  process.exit(2);
}
const windows = process.platform === 'win32';
const page = join(app_dir, 'page');
const failures = [];
let failed = 0, checks = 0;
const check = (ok, text) => { checks++; if (!ok) { failed++; if (failures.length < 12) failures.push(text); } };
// a path as the program says it: `/` between its names on every system
const said_as = path => (windows ? path.replace(/\\/g, '/') : path);
const same_path = (a, b) => (windows ? said_as(a).toLowerCase() === said_as(b).toLowerCase() : a === b);

mkdirSync(work_dir, { recursive: true });
const work = realpathSync.native(work_dir);
const book = join(work, 'my book'), kept = join(work, 'kept');
for (const dir of [book, kept]) mkdirSync(dir, { recursive: true });
// what the program keeps for the user: on Windows under %APPDATA%, elsewhere
// under $XDG_CONFIG_HOME -- each named for this test, never the user's own
const env = { ...process.env };
delete env.DAZY_DIALOG;
delete env.XDG_CONFIG_HOME;
if (windows) env.APPDATA = kept; else env.XDG_CONFIG_HOME = kept;

// ---- what it is
const program = join(app_dir, windows ? 'dazy-serve.exe' : 'dazy-serve');
const version_file = existsSync(join(app_dir, 'VERSION')) ? readFileSync(join(app_dir, 'VERSION'), 'utf8').split(/\r?\n/)[0] : null;
{
  const asked = spawnSync(program, ['--version'], { encoding: 'utf8', timeout: 20000 });
  const line = (asked.stdout ?? '').trim();
  check(asked.status === 0 && /^dazy/.test(line) && (version_file === null || line === version_file), `the program says what it is: status ${asked.status}, ${JSON.stringify(line)}${asked.error ? ' ' + asked.error.message : ''} (VERSION: ${JSON.stringify(version_file)})`);
}

// ---- started as a user starts it
// (the languages the handbooks are in, for the last line)
let help_said = '';
let child = null, said = '';
const started = () => new Promise((done, fail) => {
  // (a .cmd is started by the system's shell)
  child = windows ? spawn(`"${command}" "${book}"`, { env, shell: true, stdio: ['ignore', 'pipe', 'pipe'] })
    : spawn(command, [book], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  const late = setTimeout(() => fail(new Error(`the program did not say its address: ${said}`)), 20000);
  const read = data => {
    said += data;
    const found = /^dazy: (http:\S+)\s*$/m.exec(said.replace(/\r/g, ''));
    if (found) { clearTimeout(late); done(found[1].replace(/\/$/, '')); }
  };
  child.stdout.on('data', read);
  child.stderr.on('data', read);
  child.on('error', error => { clearTimeout(late); fail(error); });
  child.on('exit', code => { clearTimeout(late); fail(new Error(`the program ended (${code}): ${said}`)); });
});
const stop = () => {
  if (!child) return;
  child.removeAllListeners('exit');
  // (on Windows the shell's child is the program: both go)
  if (windows) spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F']);
  else child.kill();
  child = null;
};

try {
  const address = await started();
  check(/^http:\/\/127\.0\.0\.1:\d+$/.test(address), `started at an empty directory, it says an address of this machine: ${address}`);
  const text = async path => { const answer = await fetch(address + path, { cache: 'no-store' }); return { status: answer.status, text: await answer.text() }; };

  // ---- the page, and what it brings
  const index = await text('/');
  check(index.status === 200 && index.text.includes('local.mjs'), `the page is handed out (${index.status})`);
  let modules = true;
  for (const name of ['local.mjs', 'desk.mjs', 'outfit.mjs', 'help.mjs', 'editor.mjs', 'view.mjs', 'core.mjs', 'engine.mjs', 'core.wasm', 'engine.wasm', 'handles/docbook.json', 'handles/docbook.ed'])
    modules &&= (await fetch(`${address}/${name}`, { method: 'HEAD' })).status === 200;
  check(modules, 'with its modules, the core, the engine and the handles');
  const stamp = await text('/outfit/docbook/dazy.outfit');
  const outfit_version = /^version: (\d+)$/m.exec(stamp.text)?.[1];
  check(stamp.status === 200 && stamp.text.startsWith('dazy outfit: DocBook') && outfit_version > 0, `and the outfit for DocBook with its stamp: version ${outfit_version}`);
  // the handbooks: what the page's entry "help" opens (page/help.mjs)
  {
    const { Help, PLACES } = await import(pathToFileURL(join(page, 'help.mjs')).href);
    const help = new Help(address);
    const there = await help.begin(['en']);
    const first = await fetch(help.address('document'));
    const first_text = await first.text();
    check(there && first.status === 200 && /^text\/html/.test(first.headers.get('content-type') ?? '') && ['book-install', 'book-user', 'book-developer'].every(id => first_text.includes(`href="${id}.html"`)),
      `the handbooks are handed out, their first page leading to the three books (${help.languages.join() || 'none'}: ${first.status})`);
    let led = there;
    for (const place of Object.keys(PLACES)) led &&= (await fetch(help.address(place), { method: 'HEAD' })).status === 200;
    for (const name of ['dazy.css', 'dazy-search.js', 'dazy-index.js']) led &&= (await fetch(`${address}/help/${name}`, { method: 'HEAD' })).status === 200;
    check(led, 'with a page for every place the page leads to, their style sheet and their search');
    // (the PDFs a first page names are those of the release this
    // application is of: the three books, where VERSION says a release --
    // a day and a commit, built from the pinned commits --, and none where
    // it is a trial's or there is no VERSION)
    const pdfs_of = page_text => [...page_text.matchAll(/href="([^"]*\.pdf)"/g)].map(found => found[1]);
    const named = pdfs_of(first_text);
    const of_release = /^dazy (\d{4}-\d\d-\d\d) ([0-9a-f]+)( |$)/.exec(version_file ?? '');
    const released = of_release !== null && !/NOT the pinned/.test(readFileSync(join(app_dir, 'VERSION'), 'utf8'));
    const hangs = released ? `https://github.com/rschleitzer/dazy/releases/download/${of_release[1]}-${of_release[2]}/dazy-${of_release[1]}-${of_release[2]}-` : '';
    check(named.length === (released ? 3 : 0) && named.every(one => one.startsWith(hangs)),
      `the PDFs the handbooks lead to are those of this release -- the three books --, and none where this is no release: ${named.length === 0 ? 'none' : named.join(' ')}`);
    // The handbooks in another language, where the application has them
    // (help.json says which): the same pages in a directory of the
    // language's name, opened for a browser that asks for it. Their first
    // page says the language and leads to the books that set holds; and
    // the PDFs it names are those books' in that language, as they hang on
    // this release -- dazy-<release>-user.de.pdf.
    help_said = help.languages.length > 0 ? ` (${help.languages.join(' ')})` : '';
    for (const language of help.languages.filter(one => one !== 'en')) {
      const other = new Help(address);
      await other.begin([language]);
      const at = other.address('document');
      const answer = await fetch(at);
      const page_said = await answer.text();
      const books = ['install', 'user', 'developer'].filter(name => page_said.includes(`href="book-${name}.html"`));
      check(other.language === language && at.startsWith(`${address}/help/${language}/`) && answer.status === 200 && new RegExp(`<html[^>]* lang="${language}"`).test(page_said) && books.length > 0,
        `the handbooks in "${language}" are handed out, their first page saying the language and leading to its books: ${at} (${answer.status}), ${books.join(' ') || 'no book'}`);
      let all = true;
      for (const place of Object.keys(PLACES)) all &&= (await fetch(other.address(place), { method: 'HEAD' })).status === 200;
      for (const name of ['dazy.css', 'dazy-search.js', 'dazy-index.js']) all &&= (await fetch(`${address}/help/${language}/${name}`, { method: 'HEAD' })).status === 200;
      check(all, `with a page for every place the page leads to, their style sheet and their search, in "${language}"`);
      const theirs = pdfs_of(page_said), wanted = released ? books.map(name => `${hangs}${name}.${language}.pdf`) : [];
      check(theirs.length === wanted.length && wanted.every(one => theirs.includes(one)),
        `the PDFs the handbooks in "${language}" lead to are those of this release in that language, and none where this is no release: ${theirs.length === 0 ? 'none' : theirs.join(' ')}`);
    }
  }
  const fonts = JSON.parse((await text('/fonts')).text);
  check(Array.isArray(fonts) && fonts.every(f => typeof f[0] === 'string' && f[1] >= 0), `the font files of this machine are said: ${fonts.length}`);
  if (fonts.length > 0) check((await fetch(`${address}/font/0`)).status === 200, 'and the first of them is read');
  const desk_said = JSON.parse((await text('/desk')).text);
  check(desk_said.started !== '' && desk_said.directories.length === 1 && same_path(desk_said.directories[0].path, book) && desk_said.directories[0].path === said_as(desk_said.directories[0].path),
    `what there is to open is the directory, by the path the system names it with: ${JSON.stringify(desk_said.directories)} for ${book}`);
  check(typeof desk_said.dialog === 'boolean', `whether a directory can be asked for here is said: ${desk_said.dialog}`);
  check((await text('/tree')).text === '[]', 'the directory has nothing');
  // (what Windows reads otherwise than it is written; elsewhere such a path names no file)
  for (const path of ['/..%5C..%5Cx.txt', '/file/a%3Ab', '/file/GIT~1/config', '/core.wasm.']) {
    const status = (await text(path)).status;
    check(windows ? status === 404 : status !== 200, `${path} is not answered (${status})`);
  }

  // ---- "begin a book here"
  const load = name => import(pathToFileURL(join(page, name)).href);
  const { Desk, Texts } = await load('desk.mjs');
  const { Outfit } = await load('outfit.mjs');
  const desk = new Desk(address), outfit = new Outfit(desk);
  const begun = await outfit.begin();
  check(begun.done && existsSync(join(book, 'book.xml')) && existsSync(join(book, 'docbook', 'dazy.dtd')) && existsSync(join(book, 'docbook', 'dsssl', 'dazy.dsl')) && existsSync(join(book, 'docbook', 'dazy.outfit')),
    `a book is begun in the directory, the outfit beside it: ${JSON.stringify({ ...begun, laid: begun.laid?.done })}`);
  const copies = await outfit.copies();
  const near = Outfit.nearest(copies, 'book.xml');
  check(near?.at === 'docbook' && (await outfit.state('docbook')).changed.length === 0, 'and the copy lies there as its stamp says');

  // ---- the book opened, a sentence typed, saved
  if (begun.done && near) {
    const { Core } = await load('core.mjs');
    const { Engine } = await load('engine.mjs');
    const wasi = await load('wasi.mjs');
    const { Editor, prolog_of } = await load('editor.mjs');
    const core_module = await WebAssembly.compile(readFileSync(join(page, 'core.wasm'))), engine_module = await WebAssembly.compile(readFileSync(join(page, 'engine.wasm')));
    const name = 'book.xml';
    const { files } = await desk.files();
    const core_files = new wasi.MemoryFiles(files), engine_files = new wasi.MemoryFiles(files);
    const core = new Core(core_module, { cwd: '/work', files: core_files });
    const engine = new Engine(engine_module, { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work', files: engine_files });
    const editor = new Editor({ core, engine, prolog: prolog_of(new TextDecoder().decode(files['/work/' + name])), stylesheet: `${near.at}/dsssl/dazy.dsl`, declaration: `${near.at}/xml.dcl`, exact: true });
    let opened = { status: -1, messages: '' };
    try { opened = await editor.open(name); } catch (error) { opened = { status: -2, messages: String(error.message) }; }
    const pages = opened.status === 0 ? editor.description.pages.length : 0;
    check(opened.status === 0 && pages >= 1, `the book is opened and set with its copy: status ${opened.status}, ${pages} pages ${String(opened.messages ?? '').split('\n').slice(0, 3).join(' | ')}`);
    if (opened.status === 0) {
      const held = new Texts(core, desk, { wrote: (path, bytes) => { files['/work/' + path] = bytes; core_files.write('/work/' + path, bytes); engine_files.write('/work/' + path, bytes); } });
      check(await held.begin(), 'its file is held');
      let para = -1;
      for (let i = 0, n = await core.elements(); i < n && para < 0; i++) { const node = await core.element_node(i); if (await core.name(node) === 'para') para = node; }
      const sentence = 'The first sentence of a book.';
      await editor.go_to(para);
      await editor.insert(sentence);
      check(await core.own_text(para) === sentence, 'a sentence typed into its paragraph is in the document');
      const saved = await held.save();
      const lying = existsSync(join(book, name)) ? readFileSync(join(book, name), 'utf8') : '';
      check(saved.written.join() === name && lying.includes(`<para>${sentence}</para>`) && lying.includes('<!DOCTYPE book PUBLIC'), `saved, it is in the file: ${JSON.stringify(saved)}`);
      // the PDF beside it
      let pdf = null;
      try { pdf = await editor.pdf(); } catch (error) { failures.push(String(error.message).split('\n')[0]); }
      const written = pdf !== null && await desk.write_pdf(name, pdf);
      const on_disk = existsSync(join(book, 'book.pdf')) ? readFileSync(join(book, 'book.pdf')) : null;
      check(written && on_disk !== null && on_disk.subarray(0, 5).toString() === '%PDF-' && on_disk.length === pdf.length, `the PDF of the book is written beside it: ${on_disk?.length ?? 0} bytes`);
    }
  }

  // ---- what the program kept for the user, where this system keeps it
  const lies = existsSync(join(kept, 'dazy')) ? readdirSync(join(kept, 'dazy')).sort() : [];
  check(lies.join() === 'directories,instance', `kept for the user under ${windows ? '%APPDATA%' : '$XDG_CONFIG_HOME'}: ${lies.join()}`);
  if (lies.includes('directories')) check(same_path(readFileSync(join(kept, 'dazy', 'directories'), 'utf8').split('\n')[0], book), 'the directory is the one opened last');
  if (lies.includes('instance')) {
    const [port, secret] = readFileSync(join(kept, 'dazy', 'instance'), 'utf8').split('\n');
    check(port === new URL(address).port && /^[0-9a-f]{32}$/.test(secret ?? '') && (windows || (statSync(join(kept, 'dazy', 'instance')).mode & 0o777) === 0o600), 'and where it listens, with a secret of this run, for the user alone');
  }
} catch (error) {
  failed++;
  failures.push(String(error && error.stack || error));
} finally {
  stop();
}

if (failed > 0) {
  console.log(`dazy-fresh: FAIL -- ${failed} of ${checks}`);
  for (const text of failures) console.log(text);
  process.exit(1);
}
console.log(`dazy-fresh: PASS (${checks} checks on ${process.platform}-${process.arch}: ${version_file ?? 'an application without VERSION'} -- started at an empty directory; the page, its modules, the outfit, the handbooks${help_said} and the fonts handed out; a book begun, opened, set, a sentence typed, saved and in its file, its PDF beside it; what is kept for the user where this system keeps it)`);
