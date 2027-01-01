// tests/help.mjs -- the handbooks in the application: The dazy Book as
// pages beside the page (app/build.sh lays them under page/help/), what
// the page knows of them (app/page/help.mjs), and the program that hands
// them out (app/serve.scaly), started here with what it keeps for the
// user in a directory of this test.
//
//   node help.mjs <app-dir> <work-dir>
//     <app-dir>: what app/build.sh wrote (dazy-serve, page/);
//     <work-dir>: an empty directory to work in
//
// What needs the handbooks is SKIPPED by name where the build has none
// (app/build.sh says why, in one line); the rest runs all the same.
//
// Checked: the table of "where one is -> which page" (PLACES) -- every
// place the page can say has a line, and every line names a page the
// books have: an element that makes a page (a book, a part, a chapter,
// an appendix), with the section it names in that chapter's file. That
// is held against the books as they lie in this tree, so that a chapter
// given another ID fails here and not at a click; and the User's Guide,
// which says the same table to its reader, refers to every line of it.
// The same of every set in another language that lies beside the English
// one (book/dazy-book.<language>.xml): the IDs are the same, so the table
// holds for it as it is -- a set laid with fewer books has no page for a
// place, which is said and no fault. Which place it is, of what a page
// knows of itself -- where the keys are, where the pointer, what is
// shown --; which language, of those a browser asks for. The pages of
// the build: the first one, a page for each line of the table with its
// section on it, the style sheet, the script of the search and what it
// looks through, in every language the build says; and where the pages
// lead to PDFs, those of another language lead to the files that say the
// language before their ending. The program: it hands them out as what
// they are (a page, a style sheet, a script), in every language, a path
// that climbs out of them is not answered, and a file of that name in the
// directory that is OPEN is another one, reached as ever. A program whose
// page has no handbooks: no entry -- the page's module says there are
// none, and the element of the entry is hidden until it says otherwise. A
// page with the handbooks in a second language: asked for in it, they are
// that language's, under the same names, and a place whose page that
// language has not leads to the English page. And the program keeps
// nothing more for the user.
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync, realpathSync, readdirSync, copyFileSync } from 'node:fs';
import * as paths from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import process from 'node:process';

// (a path is said with `/` between its names on every system, as the
// program says it: on Windows node would say `\`)
const windows = process.platform === 'win32';
const slashed = path => (windows ? path.replace(/\\/g, '/') : path);
const join = (...names) => slashed(paths.join(...names)), resolve = (...names) => slashed(paths.resolve(...names));

const [app_dir, work_dir] = process.argv.slice(2, 4).map(p => p && resolve(p));
if (!work_dir) {
  console.log('usage: node help.mjs <app-dir> <work-dir>');
  process.exit(2);
}
const serve = join(app_dir, 'dazy-serve'), page = join(app_dir, 'page'), built = join(page, 'help');
if (!existsSync(join(page, 'help.mjs'))) {
  console.log('dazy-help: SKIP (the application has no help.mjs: one built before the handbooks came into its page)');
  process.exit(0);
}
const load = name => import(pathToFileURL(join(page, name)).href);
const { Help, PLACES, place_of, language_of } = await load('help.mjs');

const failures = [], skipped = [];
let failed = 0, checks = 0;
const check = (ok, text) => { checks++; if (!ok) { failed++; if (failures.length < 12) failures.push(text); } };
const parted = place => { const [name, section = ''] = PLACES[place].split('#'); return { name, section }; };

// ---- the table, by itself ----
// what a page can say of where it is
const SAID = ['start', 'document', 'structure', 'index', 'sheet', 'find'];
check(SAID.every(place => typeof PLACES[place] === 'string') && Object.keys(PLACES).every(place => SAID.includes(place) && /^[a-z][a-z0-9-]*(#[a-z][a-z0-9.-]*)?$/.test(PLACES[place])),
  `the table has a line for every place a page can say, each an ID and perhaps a section: ${JSON.stringify(PLACES)}`);
check(place_of({ open: false, keys: 'sheet', shown: ['index'] }) === 'start' && place_of() === 'document' && place_of({ shown: ['structure'] }) === 'document',
  'nothing open is the start; a document with the keys in its text, and the structure shown as it is from the beginning, is the document');
check(['sheet', 'index', 'structure', 'find'].every(part => place_of({ keys: part, over: 'index', shown: ['index', 'sheet', 'structure'] }) === part) && place_of({ keys: 'top' }) === 'document',
  'where the keys are is where one is: the stylesheet, the index, the structure, the bar to find with');
check(['sheet', 'index', 'structure', 'find'].every(part => place_of({ over: part, shown: ['index', 'sheet', 'structure'] }) === part) && place_of({ over: 'top', shown: ['structure'] }) === 'document' && place_of({ open: false, over: 'structure' }) === 'start',
  'with the keys in the text, the part the pointer rests on');
check(place_of({ shown: ['structure', 'sheet'] }) === 'sheet' && place_of({ shown: ['sheet', 'index'] }) === 'index' && place_of({ keys: 'sheet', shown: ['index'] }) === 'sheet',
  'with the keys in the text a panel that was asked for says it, the index before the stylesheet');
check(language_of(['de-DE', 'en'], ['en', 'de']) === 'de' && language_of(['en-US', 'de'], ['en', 'de']) === 'en' && language_of(['fr', 'de'], ['en', 'de']) === 'de'
  && language_of(['fr'], ['en', 'de']) === 'en' && language_of(['de'], ['en']) === 'en' && language_of([], ['en', 'de']) === 'en' && language_of(undefined, ['en']) === 'en',
  'the language is the first a browser asks for that is there, English where it comes before, and where none is');
{
  const help = new Help('http://127.0.0.1:1');
  check(help.address('document') === 'http://127.0.0.1:1/help/index.html' && help.address('nowhere') === help.address('document') && new Help().address('index') === `help/${parted('index').name}.html`
    && help.address('sheet') === `http://127.0.0.1:1/help/${PLACES.sheet.replace('#', '.html#')}`, `an address is the page of the place, with its section: ${help.address('sheet')}`);
}

// ---- the table against the books of this tree ----
// (an element that makes a page of its own: the stylesheets write one for
// a book, a part, a chapter, an appendix; `index` is the first page)
// (The set in English, and every set in another language beside it: the
// IDs of two sets are the same -- book/tools/languages.py holds that --,
// so the one table is held against each. A set in another language may be
// laid with fewer books: a place whose chapter that set does not name at
// all opens in English, which is said here and held further down; where
// the set names the chapter, it is held as the English one is.)
const book = join(paths.dirname(fileURLToPath(import.meta.url)), '..', 'book');
// for each language of the tree, the places its set has a page for
const in_tree = new Map();
if (existsSync(join(book, 'dazy-book.xml'))) {
  const sets = [['en', 'dazy-book.xml'], ...readdirSync(book).map(name => /^dazy-book\.([a-z]+)\.xml$/.exec(name)).filter(found => found && found[1] !== 'en').map(found => [found[1], found[0]]).sort()];
  for (const [language, document] of sets) {
    const set = readFileSync(join(book, document), 'utf8'), other = language === 'en' ? '' : `${language}: `;
    const files = new Map([...set.matchAll(/<!ENTITY\s+([\w.-]+)\s+SYSTEM\s+"([^"]+)"/g)].map(found => [found[1], found[2]]));
    const has = [], has_not = [];
    for (const place of Object.keys(PLACES)) {
      const { name, section } = parted(place);
      if (name === 'index') { check(section === '', `${other}${place}: the first page has no section to name`); has.push(place); continue; }
      const in_set = new RegExp(`<(book|part)\\b[^>]*\\bxml:id="${name}"`).test(set);
      if (language !== 'en' && !in_set && !files.has(name)) { has_not.push(place); continue; }
      has.push(place);
      const file = files.has(name) && existsSync(join(book, files.get(name))) ? readFileSync(join(book, files.get(name)), 'utf8') : null;
      const in_file = file !== null && new RegExp(`^\\s*(<\\?xml[^>]*\\?>\\s*)?<(chapter|appendix|preface)\\b[^>]*\\bxml:id="${name}"`).test(file);
      check(in_set || in_file, `${other}${place}: "${name}" is a book, a part, a chapter or an appendix of the books (PLACES of app/page/help.mjs, held against book/${document})`);
      if (section) check(in_file && new RegExp(`<[a-z][\\w.]*\\b[^>]*\\bxml:id="${section.replace(/[.]/g, '\\.')}"`).test(file), `${other}${place}: "${section}" is the ID of something in the chapter ${name} (${files.get(name) ?? 'no file'})`);
    }
    in_tree.set(language, has);
    if (has_not.length) skipped.push(`${language}: the set of the tree names no chapter for ${has_not.join(', ')} (book/${document}): help opens in English there`);
    // (and the User's Guide says the same table to its reader: the section
    // on help refers to what every line of it leads to)
    const chapter = files.get(parted('start').name) ?? '';
    if (language !== 'en' && !chapter) continue;
    const start = chapter && existsSync(join(book, chapter)) ? readFileSync(join(book, chapter), 'utf8') : '';
    const said = /<section xml:id="start-help">[\s\S]*?\n  <\/section>/.exec(start)?.[0] ?? '';
    const lacks = Object.keys(PLACES).filter(place => !['start', 'document'].includes(place)).map(place => parted(place).section || parted(place).name).filter(id => !new RegExp(`<xref\\s+linkend="${id}"`).test(said));
    check(said !== '' && lacks.length === 0 && parted('start').name === 'start', `${other}the User's Guide says where help opens as the table has it (book/${chapter || 'chapters/start.xml'}, the section start-help): ${lacks.length ? 'no reference to ' + lacks.join(', ') : 'every line'}`);
  }
} else skipped.push('the table held against the books (no book/ beside the tests)');

// ---- the pages of the build ----
// (a build without them says no language in help.json)
let languages = [];
try { languages = JSON.parse(readFileSync(join(built, 'help.json'), 'utf8')).languages; } catch { /* said below */ }
check(Array.isArray(languages), `the build says the languages of its handbooks, or that it has none: page/help/help.json, ${JSON.stringify(languages)}`);
const there = Array.isArray(languages) && languages.length > 0;
const lying = (language, name) => { const path = join(built, language === 'en' ? '' : language, name); return existsSync(path) ? readFileSync(path, 'utf8') : null; };
// (the PDFs a page leads to: every address in it that ends so)
const BOOKS = ['install', 'user', 'developer'];
const pdfs_of = text => [...(text ?? '').matchAll(/href="([^"]*\.pdf)"/g)].map(found => found[1]).filter((one, at, all) => all.indexOf(one) === at).sort();
if (there) {
  check(languages[0] === 'en' && languages.every(one => /^[a-z]+$/.test(one)) && new Set(languages).size === languages.length, `English first, and each language once: ${JSON.stringify(languages)}`);
  // (every set of the tree is in the build, or the build has no handbooks at all)
  if (in_tree.size > 0 && !process.env.DAZY_APP) check([...in_tree.keys()].join() === languages.join(), `the build has the handbooks in the languages the tree has a set in: ${languages.join()} of ${[...in_tree.keys()].join()}`);
  const english = pdfs_of(lying('en', 'index.html'));
  if (english.length > 0) check(english.length === BOOKS.length && BOOKS.every(id => english.some(one => one.endsWith(`-${id}.pdf`))), `en: the first page leads to a PDF for each of the three books: ${english.join(' ')}`);
  for (const language of languages) {
    const first = lying(language, 'index.html');
    // (a set in another language may be laid with fewer books: those it has)
    const books = BOOKS.filter(id => language === 'en' || lying(language, `book-${id}.html`) !== null);
    check(first !== null && books.length > 0 && books.every(id => first.includes(`href="book-${id}.html"`) && lying(language, `book-${id}.html`) !== null), `${language}: a first page that leads to ${language === 'en' ? 'the three books' : `its books (${books.join(', ') || 'none'})`}`);
    check(['dazy.css', 'dazy-search.js', 'dazy-index.js'].every(name => (lying(language, name) ?? '').length > 0), `${language}: the style sheet, the script of the search and what it looks through`);
    const without = [];
    for (const place of Object.keys(PLACES)) {
      const { name, section } = parted(place), text = lying(language, `${name}.html`);
      // (in another language a page may lack, where the tree's set in it
      // does not name the chapter -- or where no tree says what it names)
      if (text === null && language !== 'en' && !(in_tree.get(language) ?? []).includes(place)) { without.push(place); continue; }
      check(text !== null && (!section || text.includes(` id="${section}"`)), `${language}: the page of "${place}" is there${section ? `, and "${section}" on it` : ''}: ${name}.html`);
    }
    if (without.length) skipped.push(`${language}: the build has no page for ${without.join(', ')}: help opens in English there`);
    // (no PDF is in a build: a page leads to those of a release, or to none)
    check(readdirSync(join(built, language === 'en' ? '' : language)).every(name => !/\.pdf$/i.test(name)), `${language}: no PDF among the pages`);
    // (where the build was told where the PDFs are: the first page leads
    // to one for each book and each book's page to its own, the English
    // pages to <address>-<book>.pdf and those of another language to
    // <address>-<book>.<language>.pdf -- the same address, the same book)
    if (english.length > 0) {
      const ending = language === 'en' ? '.pdf' : `.${language}.pdf`, led = pdfs_of(first);
      const wanted = BOOKS.map(id => english.find(one => one.endsWith(`-${id}.pdf`))?.replace(/\.pdf$/, ending));
      check(books.every(id => led.includes(wanted[BOOKS.indexOf(id)])) && led.every(one => wanted.includes(one)),
        `${language}: the first page leads to the PDFs of its language, <address>-<book>${ending}: ${led.join(' ') || 'to none'}`);
      check(books.every(id => pdfs_of(lying(language, `book-${id}.html`)).join() === wanted[BOOKS.indexOf(id)]), `${language}: and the first page of each book to its own`);
    } else check(pdfs_of(first).length === 0, `${language}: no page names a PDF where the English first page names none`);
  }
  if (english.length === 0) skipped.push('where the pages lead to PDFs (this build was told of none: DAZY_HELP_PDFS)');
} else {
  skipped.push('the pages of the handbooks, and the program handing them out (the build has none: app/build.sh says why)');
  check(!existsSync(join(built, 'index.html')), 'a build that says no language has no first page either');
}

// ---- the program ----
mkdirSync(work_dir, { recursive: true });
const work = slashed(realpathSync.native(work_dir));
const texts = join(work, 'texts'), kept = join(work, 'config'), bare = join(work, 'bare page'), two = join(work, 'page in two');
for (const dir of [join(texts, 'help'), kept, bare, join(two, 'help', 'de')]) mkdirSync(dir, { recursive: true });
// (a file of the directory that is open, named as the first page of the handbooks is)
writeFileSync(join(texts, 'help', 'index.html'), '<p>a page of the directory</p>\n');
// (a page without handbooks, and one that has them in two languages: the
// elements of the real one, the module, and pages of a line each)
for (const dir of [bare, two]) for (const name of ['index.html', 'help.mjs']) copyFileSync(join(page, name), join(dir, name));
mkdirSync(join(bare, 'help'));
writeFileSync(join(bare, 'help', 'help.json'), '{"languages": []}\n');
writeFileSync(join(two, 'help', 'help.json'), '{"languages": ["en", "de"]}\n');
// (the second language is laid with one page less than the table names:
// the page of the last place, which is no other place's)
const LACKS = 'find';
for (const place of Object.keys(PLACES)) {
  writeFileSync(join(two, 'help', `${parted(place).name}.html`), `<p>en ${place}</p>\n`);
  if (place !== LACKS) writeFileSync(join(two, 'help', 'de', `${parted(place).name}.html`), `<p>de ${place}</p>\n`);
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
    const found = /^dazy: (http:\S+)$/m.exec(said.replace(/\r/g, ''));
    if (found) { clearTimeout(late); done(found[1].replace(/\/$/, '')); }
  });
  child.on('error', error => { clearTimeout(late); fail(error); });
  child.on('exit', () => { clearTimeout(late); fail(new Error(`the program ended: ${said}`)); });
});
const asked = async (address, path) => {
  const answer = await fetch(address + path, { cache: 'no-store' });
  return { status: answer.status, type: (answer.headers.get('content-type') ?? '').split(';')[0].trim(), text: await answer.text() };
};

try {
  const address = await started(page, [texts]), address_bare = await started(bare, [texts]), address_two = await started(two, [texts]);

  // ---- the handbooks handed out ----
  const help = new Help(address);
  if (there) {
    check(await help.begin(['en']) && help.languages.join() === languages.join() && help.language === 'en', `the page's module finds the handbooks of the program: ${help.languages.join()}`);
    const first = await asked(address, '/help/index.html');
    check(first.status === 200 && first.type === 'text/html' && first.text === lying('en', 'index.html'), `the first page is handed out as a page (${first.status}, ${first.type})`);
    const chapter = await asked(address, `/help/${parted('start').name}.html`);
    check(chapter.status === 200 && chapter.type === 'text/html' && chapter.text === lying('en', `${parted('start').name}.html`), `and a chapter (${chapter.status}, ${chapter.type})`);
    const sheet = await asked(address, '/help/dazy.css'), script = await asked(address, '/help/dazy-search.js'), data = await asked(address, '/help/dazy-index.js');
    check(sheet.status === 200 && sheet.type === 'text/css' && script.status === 200 && /javascript/.test(script.type) && data.status === 200 && /javascript/.test(data.type) && data.text === lying('en', 'dazy-index.js'),
      `the style sheet as one, the script of the search and what it looks through as scripts: ${sheet.type}, ${script.type}, ${data.type}`);
    let led = true;
    for (const place of Object.keys(PLACES)) led &&= (await fetch(help.address(place), { method: 'HEAD' })).status === 200;
    check(led, 'every address the table leads to is answered');
    // (and in every other language of the build: asked for in it, a place
    // leads to that language's page under the same name, and to the
    // English page where that language has none -- no address to nothing)
    for (const language of languages.filter(one => one !== 'en')) {
      const other = new Help(address);
      check(await other.begin([`${language}-XX`, 'en']) && other.language === language, `${language}: a browser that asks for it first reads the handbooks in it`);
      let right = true, answered = true;
      for (const place of Object.keys(PLACES)) {
        const { name, section } = parted(place), has = lying(language, `${name}.html`) !== null;
        right &&= other.address(place) === `${address}/help/${has ? `${language}/` : ''}${name}.html${section ? `#${section}` : ''}`;
        const answer = await asked(address, other.address(place).slice(address.length).split('#')[0]);
        answered &&= answer.status === 200 && answer.type === 'text/html' && answer.text === lying(has ? language : 'en', `${name}.html`);
      }
      check(right, `${language}: every place leads to help/${language}/ under the name the English page has -- ${other.address('sheet')}`);
      check(answered, `${language}: and every such address is answered with that page`);
      const sheet = await asked(address, `/help/${language}/dazy.css`), data = await asked(address, `/help/${language}/dazy-index.js`);
      check(sheet.status === 200 && sheet.type === 'text/css' && data.status === 200 && /javascript/.test(data.type) && data.text === lying(language, 'dazy-index.js'), `${language}: its style sheet and what its search looks through are its own (${sheet.status}, ${data.status})`);
    }
    for (const path of ['/help/..%2Fcore.wasm', '/help/%2E%2E/%2E%2E/dazy-serve', '/help/nothing.html']) {
      const status = (await asked(address, path)).status;
      check(status === 404, `${path} is not answered (${status})`);
    }
  }
  // (the directory that is open is not the page: its own file of that name is reached as its files are)
  const own = await asked(address, '/file/help/index.html');
  check(own.status === 200 && own.text.includes('a page of the directory') && (!there || !(await asked(address, '/help/index.html')).text.includes('a page of the directory')),
    'a file help/index.html of the directory that is open is the directory\'s, under /file/ as ever');

  // ---- a page without handbooks: no entry ----
  const none = new Help(address_bare), older = new Help(`${address_bare}/older`), nowhere = new Help('http://127.0.0.1:1');
  check(await none.begin(['en']) === false && none.languages.length === 0 && (await asked(address_bare, '/help/index.html')).status === 404,
    'a page without handbooks: the program hands none out, and the page\'s module says there are none');
  check((await asked(address_bare, '/older/help/help.json')).status === 404 && await older.begin(['en']) === false && await nowhere.begin(['en']) === false && nowhere.address('start') === `http://127.0.0.1:1/help/${parted('start').name}.html`,
    'nor are there any where the page says nothing of them, or nobody answers');
  const elements = readFileSync(join(page, 'index.html'), 'utf8'), module = readFileSync(join(page, 'local.mjs'), 'utf8');
  const asks = module.indexOf('if (!there) return;'), shows = module.indexOf('entry.hidden = false');
  check(/<a id="help" hidden [^>]*target="_blank"/.test(elements) && asks >= 0 && shows > asks,
    'the entry of the bar is hidden as the page is written, and shown only where the module found the handbooks');

  // ---- the first row of the bar is pictures: each says its name ----
  const row = elements.slice(elements.indexOf('<div id="top">'), elements.indexOf('<span id="bar">'));
  const pictures = [...row.matchAll(/<(button|a) id="([^"]*)"([^>]*)><svg (?:(?!<\/svg>)[^])*<\/svg><\/\1>/g)];
  const unnamed = pictures.filter(([, , , said]) => { const name = /aria-label="([^"]+)"/.exec(said)?.[1]; return !name || !said.includes(`title="${name} — `); }).map(([, , id]) => id);
  check(pictures.length === 11 && unnamed.length === 0,
    `every picture of the bar has its name as its label and at the beginning of its tip (${pictures.length} pictures, without: ${unnamed.join(' ')})`);

  // ---- in a second language ----
  const both = new Help(address_two);
  check(await both.begin(['de-CH', 'en']) && both.language === 'de' && both.address('index') === `${address_two}/help/de/${parted('index').name}.html` && (await asked(address_two, '/help/de/index.html')).text === '<p>de document</p>\n',
    `asked for in a language the handbooks are there in, they are that language's, under the same names: ${both.address('index')}`);
  check(await both.begin(['en', 'de']) && both.language === 'en' && both.address('start') === `${address_two}/help/${parted('start').name}.html` && await both.begin(['it']) && both.language === 'en',
    'and English where that is asked for first, or a language there is none in');
  let all = true;
  await both.begin(['de']);
  for (const place of Object.keys(PLACES).filter(one => one !== LACKS)) {
    all &&= both.address(place).startsWith(`${address_two}/help/de/`)
      && (await asked(address_two, both.address(place).slice(address_two.length).split('#')[0])).text === `<p>de ${Object.keys(PLACES).filter(other => parted(other).name === parted(place).name).pop()}</p>\n`;
  }
  check(all, 'every place of the table that has a page there leads to it');
  // (a set laid with fewer books: the place whose page the language has
  // not leads to the English page, not to an address nobody answers)
  check(Object.keys(PLACES).every(place => place === LACKS || parted(place).name !== parted(LACKS).name) && (await asked(address_two, `/help/de/${parted(LACKS).name}.html`)).status === 404
    && both.address(LACKS) === `${address_two}/help/${parted(LACKS).name}.html` && (await asked(address_two, both.address(LACKS).slice(address_two.length))).text === `<p>en ${LACKS}</p>\n`,
    `a place whose page the second language has not leads to the English page: ${both.address(LACKS)}`);
  check(await both.begin(['en']) && Object.keys(PLACES).every(place => both.address(place) === `${address_two}/help/${PLACES[place].replace('#', '.html#')}${PLACES[place].includes('#') ? '' : '.html'}`),
    'and read in English again, every place leads to the English page');

  // ---- what the program keeps for the user is what it kept ----
  check(readdirSync(join(kept, 'dazy')).sort().join() === 'directories', `kept for the user: ${readdirSync(join(kept, 'dazy')).sort().join()}`);
} catch (error) {
  failed++;
  failures.push(String(error && error.stack || error));
} finally {
  for (const child of running) { child.removeAllListeners('exit'); child.kill(); }
}

for (const what of skipped) console.log(`dazy-help: SKIPPED -- ${what}`);
if (failed > 0) {
  console.log(`dazy-help: FAIL -- ${failed} of ${checks}`);
  for (const text of failures) console.log(text);
  process.exit(1);
}
console.log(`dazy-help: PASS (${checks} checks: the table of where one is, held against the books; ${there ? `the handbooks of the build (${languages.join(', ')}) -- a page for every line of the table, handed out by the program as pages, a style sheet and scripts` : 'NO handbooks in this build'}; a page without them has no entry; in a second language under the same names, and in English where that language has no page)`);
