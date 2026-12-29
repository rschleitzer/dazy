// tests/web/filing.mjs -- the index of a DocBook text as it will be filed
// (web/filing.mjs), held against the stylesheets that file it on the
// pages (docbook/dsssl) and against the tool that says the same
// of the files (tools/index.py).
//
//   node filing.mjs <core-dir> <engine-dir> <docbook-dir> <index.py> [python3]
//
// A book with every case of filing -- signs before a letter, capitals,
// marks, digits, what says it is sorted as something else, two terms
// filed alike, three levels, references, a range -- is set by the engine
// with dazy.dsl, once filed by letters and once with the signs first, and
// the lines of its index, read from the pages, are the lines said here in
// their order. A book that says it is German the same: its letters with
// two dots under their plain letters, the sharp s as two s. Then a book with every case of what is wrong with an
// index: the measures said here are those expected, and tools/index.py
// says the same of the file, line for line (SKIPPED by name without a
// python3). And what answers to something typed. And where the words of
// an entry stand in a text: the forms of a word, a notion and a name, a
// line under a primary, and -- over a book with every case -- the places
// without a term of the entry, the same from tools/index.py --where.
import { readFileSync, readdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import process from 'node:process';

const given = process.argv.slice(2);
if (given.length < 4) {
  console.log('usage: node filing.mjs <core-dir> <engine-dir> <docbook-dir> <index.py> [python3]');
  process.exit(2);
}
const [core_dir, engine_dir, docbook, tool] = given.slice(0, 4).map(p => resolve(p));
const python = given[4] ?? '';
const load = (dir, name) => import(pathToFileURL(join(dir, name)).href);
const { Core } = await load(core_dir, 'core.mjs');
const core_wasi = await load(core_dir, 'wasi.mjs');
const { Engine } = await load(engine_dir, 'engine.mjs');
const engine_wasi = await load(engine_dir, 'wasi.mjs');
const { filing_key, keys_compared, index_of, index_lines, wrong_lines, found, offers, folded, WRONG, forms_of, sought, stands, sentence_of, place_line, where_line } = await load(core_dir, 'filing.mjs');
const { Terms, term_of, runs_of, mark_of, shape_of } = await load(core_dir, 'terms.mjs');

const failures = [];
let checks = 0, failed = 0;
const check = (held, text) => { checks++; if (!held) { failed++; if (failures.length < 14) failures.push(text); } };
const encoder = new TextEncoder();

// ---- a key, by itself ----
{
  const k = (text, by_letters = true) => filing_key(text, by_letters);
  check(k('-a').head === 'A' && k('-a').signs.join() === '13' && k('-a').places.join() === String(k('a').places[0]), `"-a" is filed under A, its sign kept apart: ${JSON.stringify(k('-a'))}`);
  check(k('-a', false).head === '' && k('-a', false).places[0] < 0, 'with the signs first it is headed as a sign');
  check(k('42 fathoms').head === '0' && k('+').head === '' && k('\u00E9t\u00E9').head === 'E' && k('\u00DFa').head === 'S' && k('\u00C4nderung').head === 'A' && k('\u00D6l').head === 'O' && k('\u00DCberschrift').head === 'U', 'a digit, a sign alone, a letter with a mark, the sharp s: their heads');
  // (as a German dictionary files: a letter with two dots as its plain letter, the sharp s as two s)
  check(k('Fu\u00DF').places.join() === k('Fuss').places.join() && keys_compared(k('Fusion'), k('Fu\u00DF')) < 0 && keys_compared(k('Masse'), k('Ma\u00DFe')) < 0 && keys_compared(k('Ma\u00DFe'), k('Mast')) < 0 && keys_compared(k('\u00C4nderung'), k('Anhang')) < 0 && keys_compared(k('Ofen'), k('\u00D6l')) < 0 && keys_compared(k('\u00DCberschrift'), k('Ufer')) < 0,
    `the sharp s is filed as two s, and behind them where nothing else tells apart: ${JSON.stringify(k('Fu\u00DF'))}`);
  check(keys_compared(k('a'), k('\u00E4')) < 0 && keys_compared(k('\u00E4'), k('b')) < 0 && keys_compared(k('a'), k('A')) < 0 && keys_compared(k('A'), k('ab')) < 0, 'the plain letter before the one with a mark, small before capital, both before the next letter');
  check(keys_compared(k('color'), k('color:')) < 0 && keys_compared(k('enter()'), k('Enter')) < 0, 'the signs tell apart what is the same but for them, after the capitals');
  check(k('  a b').places.length === 3 && k('\u03C9').head === '\u03C9' && k('\u03C9').places[0] === 9999, 'a space before the first letter is no place; a letter of no alphabet written here is behind them all');
  check(folded('Footnotes') === folded('footnote') && folded('entries') === folded('entry') && folded('%bf-size%') === folded('bf size') === false && folded('caf\u00E9') === folded('Cafe'), 'what tells two texts apart only by capitals, signs, marks or an ending is taken away');
}

// ---- the stylesheets file as it is said here ----
const term = (text, more = '') => `<indexterm><primary${more}>${text}</primary></indexterm>`;
const two = (a, b, more = '') => `<indexterm${more}><primary>${a}</primary><secondary>${b}</secondary></indexterm>`;
const filed = '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE book SYSTEM "dazy.dtd">\n'
  + '<book xmlns="http://docbook.org/ns/docbook" version="5.2"><title>Filed</title>\n'
  + '<chapter><title>One</title><para>Text' + term('-a') + term('-A') + term('Enter') + term('enter()') + term('color:')
  + term('%bf-size%') + term('--option') + term('Tidenhub', ' sortas="tide"') + term('tide table', ' sortas="tide"')
  + term('42 fathoms') + term('+') + term('*', ' sortas="042"') + two('apple', 'red')
  + term('\u00E4rger') + term('arger') + term('Arger') + term('<option>-V</option>') + term('zebra &amp; co')
  + '<indexterm><primary>moon</primary><see>tides</see></indexterm>'
  + '<indexterm><primary>tides</primary><secondary>neap</secondary><tertiary>low</tertiary></indexterm>'
  + '<indexterm><primary>tides</primary><secondary>neap</secondary><tertiary>high</tertiary></indexterm>'
  + '<indexterm><primary>tides</primary><secondary sortas="aaa">spring</secondary><seealso>moon</seealso></indexterm>'
  + '<indexterm significance="preferred"><primary>tides</primary></indexterm>'
  + '</para></chapter>\n'
  + '<chapter><title>Two</title><para>More' + term('color:') + term('-A') + term('Enter') + term('color') + term('Tidenhub', ' sortas="tide"')
  + two('Apple', 'green') + two('apple', 'green') + two('apple', 'Green')
  + '<indexterm xml:id="r" class="startofrange"><primary>range</primary></indexterm> and on<indexterm class="endofrange" startref="r"/>'
  + '<indexterm><primary>  spaced   out </primary></indexterm>'
  + term('<function>element</function>\n  (flow object class)') + term('<function>element</function>') + term('<keycap>Tab</keycap>') + two('keys', '<keycap>Tab</keycap> in a <tag class="element">table</tag>')
  + '</para></chapter>\n<index/>\n</book>\n';
// a book that says it is German: its index is headed by the word of that
// language, and filed as a German dictionary files
const GERMAN_TERMS = ['Ufer', 'Ma\u00DFe', 'Fu\u00DFnote', '\u00C4pfel', 'Mast', '\u00D6l', 'Anhang', 'Fu\u00DF', 'Z\u00E4hler', 'Masse', '\u00C4nderung', 'Fusion', 'Apfel', 'Ofen', '\u00DCberschrift', 'Stra\u00DFe', '\u00E4rgern'];
const GERMAN_INDEX = ['A', '\u00C4nderung', 'Anhang', 'Apfel', '\u00C4pfel', '\u00E4rgern', 'F', 'Fusion', 'Fu\u00DF', 'Fu\u00DFnote', 'M', 'Masse', 'Ma\u00DFe', 'Mast', 'O', 'Ofen', '\u00D6l', 'S', 'Stra\u00DFe', 'U', '\u00DCberschrift', 'Ufer', 'Z', 'Z\u00E4hler'];
const german = '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE book SYSTEM "dazy.dtd">\n'
  + '<book xmlns="http://docbook.org/ns/docbook" version="5.2" xml:lang="de"><title>Abgelegt</title>\n'
  + '<chapter><title>Eins</title><para>Text' + GERMAN_TERMS.map(text => term(text)).join('') + '</para></chapter>\n<index/>\n</book>\n';

const files = { '/work/dazy.dtd': readFileSync(join(docbook, 'dazy.dtd')), '/work/xml.dcl': readFileSync(join(docbook, 'xml.dcl')), '/work/filed.xml': encoder.encode(filed), '/work/german.xml': encoder.encode(german) };
for (const name of readdirSync(join(docbook, 'dsssl'))) if (name.endsWith('.dsl')) files['/work/dsssl/' + name] = readFileSync(join(docbook, 'dsssl', name));
const core = new Core(await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm'))), { cwd: '/work', files: new core_wasi.MemoryFiles(files) });
const engine_files = new engine_wasi.MemoryFiles(files);
const engine = new Engine(await WebAssembly.compile(readFileSync(join(engine_dir, 'engine.wasm'))), { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work', files: engine_files });
const opened = await core.open('filed.xml', { declaration: 'xml.dcl' });
if (opened.status !== 0) { console.log(`dazy-filing: FAIL -- the book is not opened: status ${opened.status}\n${opened.messages}`); process.exit(1); }
// (the terms as the document's core says them: no editor is needed to read)
const terms = new Terms({ core, verbatim: new Set() });
const read = await terms.read();
check(read.length === 38 && read[0].primary.text === '-a' && read[16].primary.text === '-V' && JSON.stringify(read[16].primary.wraps) === '[["option",{}]]' && read[17].primary.text === 'zebra & co',
  `the terms are read from the document: ${read.length}, ${JSON.stringify(read[16]?.primary)}, ${read[17]?.primary.text}`);
check(read[7].primary.sortas === 'tide' && read[18].see === 'tides' && read[21].seealso.join() === 'moon' && read[22].preferred && read[31].kind === 'startofrange' && read[31].id === 'r' && read[32].kind === 'endofrange' && read[32].startref === 'r' && read[33].primary.text === 'spaced out',
  'what a part is sorted as, what a term refers to, the place to read first, a range and its end, white space');
// a part that is marked up: filed by its text, and its runs say what is marked up with what
{
  const named = read[34].primary, key = read[37].secondary;
  check(named.text === 'element (flow object class)' && named.shape === '<function>element</function> (flow object class)' && JSON.stringify(named.runs) === '[{"text":"element","wraps":[["function",{}]]},{"text":" (flow object class)","wraps":[]}]' && named.wraps === null && mark_of(named) === 'function',
    `a name with what says which is meant behind it: ${JSON.stringify(named)}`);
  check(read[35].primary.shape === '<function>element</function>' && mark_of(read[35].primary) === 'function' && mark_of(read[0].primary) === '' && read[0].primary.shape === '-a' && JSON.stringify(read[16].primary.runs) === '[{"text":"-V","wraps":[["option",{}]]}]',
    'a name in its element, a part without markup');
  check(key.text === 'Tab in a table' && key.shape === '<keycap>Tab</keycap> in a <tag>table</tag>' && key.runs.length === 3 && key.runs[2].wraps[0][1].class === 'element' && mark_of(key) === null, `a part written in several runs: ${JSON.stringify(key)}`);
  check(shape_of(runs_of('element (flow object class)', 'function')) === named.shape && shape_of(runs_of(' plain  words ')) === 'plain words' && shape_of(runs_of('f (x) y', 'code')) === '<code>f (x) y</code>' && runs_of('', 'code').length === 0,
    'the runs of a name: what stands behind it in parentheses is outside its element');
  const lines = index_of(read).lines, line = lines.find(l => l.texts[0] === 'element (flow object class)');
  check(line.part === named && line.shapes.join() === named.shape && lines.find(l => l.texts.join() === 'keys,Tab in a table').part === key && lines.find(l => l.texts[0] === 'tides').shapes.join() === 'tides', 'a line knows how its terms write it');
}
check(term_of('<indexterm id="x" class="startofrange" zone="a  b"><primary>p</primary></indexterm>', 'id').id === 'x' && term_of('<indexterm zone="a  b"/>').zone.join() === 'a,b', 'a term of an older DocBook is named by id; a zone is its names');

// the lines of the index as the pages have them, column by column, without their blanks
const set = (...defined) => set_of('filed.xml', 'Index', defined);
async function set_of(document, heading, defined) {
  const { status, stderr } = await engine.run(['-t', 'canvas', '--origins', '-o', 'filed.json', ...(defined.length ? ['-V', defined.map(d => `(define ${d})`).join(' ')] : []), '-d', 'dsssl/dazy.dsl', 'xml.dcl', document]);
  if (status !== 0 || stderr) { console.log(`dazy-filing: FAIL -- the engine did not set the book: status ${status}\n${stderr.split('\n').slice(0, 6).join('\n')}`); process.exit(1); }
  const pages = JSON.parse(engine_files.text('/work/filed.json')).pages, bare = text => text.replace(/[ \u00a0]/g, '');
  const texts = page => page.ops.filter(op => op[0] === 'text');
  const from = pages.findIndex(page => texts(page).some(op => op[6] === heading && op[4] > 15000));
  if (from < 0) return [];
  const out = [], middle = 210 / 25.4 * 72000 / 2;
  for (const page of pages.slice(from)) {
    for (const column of [0, 1]) {
      const by_top = new Map();
      for (const op of texts(page)) if (op[2] > 60000 && op[2] < 780000 && (op[1] >= middle) === (column === 1)) { if (!by_top.has(op[2])) by_top.set(op[2], []); by_top.get(op[2]).push(op); }
      for (const top of [...by_top.keys()].sort((a, b) => a - b)) out.push(bare(by_top.get(top).sort((a, b) => a[1] - b[1]).map(op => op[6]).join('')));
    }
  }
  return out.filter(line => line !== heading);
}
// ... and as they are said here: a heading where a letter begins, and of
// every line its text; what stands behind it on the page is numbers of
// pages and what it refers to
function said(index) {
  const out = [];
  for (const l of index.lines) {
    if (l.head !== null) out.push({ text: l.head, head: true });
    out.push({ text: l.texts[l.level].replace(/ /g, ''), places: l.places, refers: [...l.sees.map(t => `see${t}`), ...l.seealsos.map(t => `seealso${t}`)].map(t => t.replace(/ /g, '')) });
  }
  return out;
}
function held(on_pages, here, how) {
  check(on_pages.length === here.length, `filed ${how}: ${on_pages.length} lines on the pages, ${here.length} said here\n  pages: ${on_pages.join(' | ')}\n  here:  ${here.map(l => l.text).join(' | ')}`);
  let same = on_pages.length === here.length;
  for (let i = 0; same && i < here.length; i++) {
    const line = on_pages[i], want = here[i];
    const rest = line.startsWith(want.text) ? line.slice(want.text.length) : null;
    const tail = want.head ? '' : (want.places > 0 ? '(,\\d+([\u2013-]\\d+)?)+' : '') + want.refers.map(r => ';' + r.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('');
    if (rest === null || !new RegExp(`^${tail}$`).test(rest)) { same = false; check(false, `filed ${how}, line ${i + 1}: the pages say "${line}", here it is "${want.text}" with ${want.places} places${want.refers.length ? ' and ' + want.refers.join(';') : ''}`); }
  }
  check(same, `filed ${how}: the lines of the index on the pages are those said here, in their order`);
}
for (const by_letters of [true, false]) {
  const on_pages = await set(...(by_letters ? [] : ['%index-file-by-letters% #f']));
  held(on_pages, said(index_of(read, { by_letters })), by_letters ? 'by letters' : 'with the signs first');
}
// the German book: the order written out here, said here, and on the pages
const german_core = new Core(await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm'))), { cwd: '/work', files: new core_wasi.MemoryFiles(files) });
{
  const german_opened = await german_core.open('german.xml', { declaration: 'xml.dcl' });
  if (german_opened.status !== 0) { console.log(`dazy-filing: FAIL -- the German book is not opened: status ${german_opened.status}\n${german_opened.messages}`); process.exit(1); }
}
const german_read = await new Terms({ core: german_core, verbatim: new Set() }).read();
{
  const here = said(index_of(german_read));
  check(JSON.stringify(here.map(l => l.text)) === JSON.stringify(GERMAN_INDEX), `a German index: a letter with two dots under its plain letter, the sharp s as two s\n  here:   ${here.map(l => l.text).join(' | ')}\n  wanted: ${GERMAN_INDEX.join(' | ')}`);
  held(await set_of('german.xml', 'Stichwortverzeichnis', []), here, 'as German');
}
{
  const lines = index_lines(index_of(read));
  check(lines.includes('tides  [1]') && lines.includes('        high  [1]') && lines.includes('    spring  [1; see also moon]') && lines.includes('moon  [see tides]') && lines.includes('range  [1]') && lines.includes('spaced out  [1]'),
    `the index as it reads: ${lines.join(' | ')}`);
  // (spring says it is sorted as aaa: before neap)
  check(lines.indexOf('    spring  [1; see also moon]') < lines.indexOf('    neap'), 'a secondary that says what it is sorted as stands there');
}

// ---- what is wrong with an index ----
const p = (text, n = 1, more = '') => `<indexterm${more}><primary>${text}</primary></indexterm>`.repeat(n);
const measured = '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE book SYSTEM "dazy.dtd" [\n<!ENTITY part SYSTEM "measured-part.xml">\n]>\n'
  + '<book xmlns="http://docbook.org/ns/docbook" version="5.2"><title>Measured</title>\n'
  + '<chapter><title>One</title><para>Text' + p('seven', 7) + p('six', 6)
  + two('lonely', 'only one') + two('home', 'one') + two('home', 'two') + p('home', 2)
  + two('defined', 'one') + two('defined', 'two') + p('defined', 1, ' significance="preferred"')
  + '<indexterm><primary>word</primary><see>other word</see></indexterm>' + p('word') + p('other word')
  + '<indexterm><primary>lost</primary><see>nothing there</see></indexterm>'
  + '<indexterm><primary>found</primary><seealso>home, two</seealso><seealso>nowhere at all</seealso></indexterm>'
  + p('Footnotes') + p('footnote') + p('caret') + p('caret()') + p('cafe') + p('caf&#233;')
  + two('pages', 'Number') + two('pages', 'numbers') + two('pages', 'other')
  + [1, 2, 3, 4, 5, 6, 7, 8].map(n => two('crowd', `s${n}`)).join('')
  + '<!-- <indexterm><primary>in a comment</primary></indexterm> -->'
  + '<indexterm xml:id="open" class="startofrange"><primary>open range</primary></indexterm>'
  + '<indexterm xml:id="shut" class="startofrange"><primary>shut range</primary></indexterm> and on<indexterm class="endofrange" startref="shut"/>'
  + 'abcdefg'.split('').map(id => `<anchor xml:id="${id}"/>`).join('') + '<indexterm zone="a b c d e f g"><primary>zoned</primary></indexterm>'
  // (marked up: once with and once without; in two elements; alike but for an attribute -- which is no difference)
  + p('<function>styled</function>') + p('styled') + p('<option>two ways</option>') + p('<literal>two ways</literal>') + two('home', '<code>one</code>')
  + p('<tag class="attribute">role</tag>') + p('<tag class="element">role</tag>') + p('<function>sorted</function> (procedure)') + p('<function>sorted</function>\n (procedure)')
  + '</para></chapter>\n&part;\n</book>\n';
const measured_part = '<chapter xmlns="http://docbook.org/ns/docbook" version="5.2"><title>Two</title><para>More' + p('seven') + two('lonely', 'only one') + p('in a part') + '</para></chapter>\n';
const WANT = [
  'alike\tcafe: caf\u00E9',
  'alike\tcaf\u00E9: cafe',
  'alike\tcaret: caret()',
  'alike\tcaret(): caret',
  'crowded\tcrowd: 8 secondaries',
  'alike\tfootnote: Footnotes',
  'alike\tFootnotes: footnote',
  'nowhere\tfound: see also nowhere at all',
  'beside\thome: 2 of its own, 2 secondaries',
  'marked\thome, one: one and <code>one</code>',
  'alone\tlonely, only one',
  'nowhere\tlost: see nothing there',
  'range\topen range: the range open never ends',
  'alike\tpages, Number: numbers',
  'alike\tpages, numbers: Number',
  'many\tseven: 8 places',
  'marked\tstyled: <function>styled</function> and styled',
  'marked\ttwo ways: <option>two ways</option> and <literal>two ways</literal>',
  'both\tword: see other word',
  'many\tzoned: 7 places',
];
{
  const second = new Core(await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm'))), { cwd: '/work', files: new core_wasi.MemoryFiles({ ...files, '/work/measured.xml': encoder.encode(measured), '/work/measured-part.xml': encoder.encode(measured_part) }) });
  const second_opened = await second.open('measured.xml', { declaration: 'xml.dcl' });
  if (second_opened.status !== 0) { console.log(`dazy-filing: FAIL -- the measured book is not opened: status ${second_opened.status}\n${second_opened.messages}`); process.exit(1); }
  const index = index_of(await new Terms({ core: second, verbatim: new Set() }).read());
  const wrong = wrong_lines(index);
  check(JSON.stringify(wrong) === JSON.stringify(WANT), `what is wrong with the measured index:\n  said:   ${wrong.join(' | ')}\n  wanted: ${WANT.join(' | ')}`);
  check(index.lines.find(l => l.texts[0] === 'six').wrong.length === 0 && index.lines.find(l => l.texts[0] === 'defined').wrong.length === 0 && index.lines.find(l => l.texts[0] === 'shut range').ranges === 1,
    'six places, one preferred place beside secondaries, a range that ends: nothing wrong');
  check(index.lines.find(l => l.texts.join() === 'lonely,only one').wrong.join() === 'alone' && index.counts.primaries === index.lines.filter(l => l.level === 0).length && new Set(index.wrong.map(w => w.kind)).size === Object.keys(WRONG).length,
    'the lines know what is wrong with them, and every kind has its case here');
  // (an end of a range without its beginning is not a document: said of terms as they are given)
  const stray = index_of([{ primary: { text: 'a' }, kind: 'startofrange', id: '' }, { primary: null, kind: 'endofrange', startref: 'gone' }]);
  check(wrong_lines(stray).join(' | ') === 'range\ta: a range without a name never ends | range\tthe end of a range gone that never begins', `ranges without their other end: ${wrong_lines(stray).join(' | ')}`);

  // the tool says the same of the files
  const ready = python && spawnSync(python, ['-c', 'import sys; sys.exit(0 if sys.version_info >= (3, 6) else 1)']).status === 0;
  if (!ready) console.log('dazy-filing: tools/index.py against the panel\'s measures SKIPPED (no python3)');
  else {
    const work = mkdtempSync(join(tmpdir(), 'dazy-filing-'));
    try {
      writeFileSync(join(work, 'measured.xml'), measured);
      writeFileSync(join(work, 'measured-part.xml'), measured_part);
      writeFileSync(join(work, 'filed.xml'), filed);
      writeFileSync(join(work, 'german.xml'), german);
      const run = (...args) => { const done = spawnSync(python, ['-I', tool, ...args], { encoding: 'utf8' }); return done.status === 0 ? done.stdout.replace(/\n$/, '').split('\n') : [`status ${done.status}: ${done.stderr}`]; };
      const by_tool = run('--wrong', join(work, 'measured.xml'));
      check(JSON.stringify(by_tool) === JSON.stringify(wrong), `tools/index.py says what is wrong as it is said here:\n  tool: ${by_tool.join(' | ')}\n  here: ${wrong.join(' | ')}`);
      // (a directory: the part is read where the book names it, once)
      check(JSON.stringify(run('--index', work).slice(0, index.lines.length)) !== '' && JSON.stringify(run('--wrong', join(work, 'measured.xml'), join(work, 'measured-part.xml'))) === JSON.stringify(wrong), 'a file a document names as its entity is read there, once');
      {
        const here = index_lines(index_of(german_read)), there = run('--index', join(work, 'german.xml'));
        check(JSON.stringify(here) === JSON.stringify(there) && there.length === GERMAN_TERMS.length, `tools/index.py files a German index as it is filed here:\n  tool: ${there.join(' | ')}\n  here: ${here.join(' | ')}`);
      }
      for (const by_letters of [true, false]) {
        const here = index_lines(index_of(read, { by_letters })), there = run('--index', ...(by_letters ? [] : ['--by-signs']), join(work, 'filed.xml'));
        check(JSON.stringify(here) === JSON.stringify(there), `tools/index.py files as it is filed here (${by_letters ? 'by letters' : 'with the signs first'}):\n  tool: ${there.join(' | ')}\n  here: ${here.join(' | ')}`);
      }
      const whole = run('--full', join(work, 'measured.xml')).join('\n');
      check(whole.includes('files 2, index terms 59, lines 38 (primaries 25), places 62, see and see also 4') && whole.includes('a secondary alone under its primary: 1\n  lonely, only one') && whole.includes('\nS\nseven  [8]   <-- many')
        && whole.includes('do not write them alike (with markup and without, or in another element): 3\n  home, one: one and <code>one</code>') && whole.includes('\n`sorted` (procedure)  [2]\n') && whole.includes('\n`styled`  [2]   <-- marked\n') && whole.includes('\n    `one`  [2]   <-- marked\n') && whole.includes('\nrole  [2]') === false && whole.includes('\n`role`  [2]\n'), `what the tool says to a reader: ${whole.slice(0, 400)}`);
    } finally { rmSync(work, { recursive: true, force: true }); }
  }

  // ---- what answers to something typed ----
  const names = hits => hits.map(h => index.lines[h.line].texts.join(', '));
  check(names(found(index, 'foot')).join(' | ') === 'footnote | Footnotes' && found(index, '').length === index.lines.length, `the lines that begin with what is typed: ${names(found(index, 'foot')).join(' | ')}`);
  const on = names(found(index, 'on'));
  check(on.join(' | ') === 'defined, one | home, one | lonely, only one | lonely | zoned', `a word that begins with it before a line that holds it: ${on.join(' | ')}`);
  check(names(found(index, 'CARET(')).join(' | ') === 'caret | caret()' && names(found(index, 'Caf\u00E9')).length === 2, 'compared as the filing compares: capitals, signs and marks are none');
  const offered = offers(index, 'ho');
  check(offered.length === 1 && offered[0].text === 'home' && offered[0].places === 5 && offered[0].part.text === 'home', `the entries offered for a primary, each with its places: ${JSON.stringify(offered.map(o => [o.text, o.places]))}`);
  // (an entry is offered as a term marks it up, though the first term of it does not)
  check(offers(index, 'sty')[0].part.shape === '<function>styled</function>' && offers(index, 'one', { level: 1, within: ['home'] })[0].part.shape === '<code>one</code>' && offers(index, 'role')[0].part.runs[0].wraps[0][0] === 'tag', 'an entry is offered with its markup');
  const under = offers(index, '', { level: 1, within: ['pages'] });
  check(under.map(o => o.text).join() === 'Number,numbers,other' && offers(index, 'o', { level: 1, within: ['pages'] })[0].text === 'other' && offers(index, 'x', { level: 1, within: ['nothing'] }).length === 0, `and for a secondary, those under its primary: ${under.map(o => o.text).join()}`);
}

// ---- where the words of an entry stand ----
{
  const forms = (word, german = false) => forms_of(word, german);
  check(['tide', 'tides', 'tided', 'tiding'].every(f => forms('tides').includes(f)) && !forms('note').includes('not') && !forms('notes').includes('not'), `the forms of an English word, from its plural too: ${forms('tides').join(' ')}`);
  check(['entry', 'entries'].every(f => forms('entries').includes(f)) && ['class', 'classes'].every(f => forms('classes').includes(f)) && ['set', 'sets', 'setting'].every(f => forms('set').includes(f)) && ['copy', 'copies', 'copied', 'copying'].every(f => forms('copy').includes(f)) && !forms('point').includes('pointer'),
    `a y, an s before the ending, a consonant doubled: ${forms('set').join(' ')}`);
  check(['absatz', 'absatze', 'absatzen', 'absatzes'].every(f => forms('Abs\u00E4tze', true).includes(f)) && ['buch', 'bucher', 'buchern', 'buches'].every(f => forms('B\u00FCcher', true).includes(f)) && forms('utf8').join() === 'utf8' && forms('to').join() === 'to',
    `the forms of a German word; a word with a digit and a short one have none but themselves: ${forms('Abs\u00E4tze', true).join(' ')}`);
  const one = (term, german = false) => { const index = index_of([{ ...term, kind: '', zone: [], seealso: [] }]); return sought(index, index.lines.length - 1, { german }); };
  const said = (what, text, marked) => stands(what, text, marked).map(hit => place_line(sentence_of(text, hit)));
  const text = 'A tide rises. The Tides\u2019 height is said in tables; tide-tables are printed. Nobody noted the tidemark.\n   High  tides come twice (see the tide table).';
  check(said(one({ primary: { text: 'tides' } }), text).join(' | ') === 'A *tide* rises. | The *Tides*\u2019 height is said in tables; tide-tables are printed. | The Tides\u2019 height is said in tables; *tide*-tables are printed. | High *tides* come twice (see the tide table). | High tides come twice (see the *tide* table).',
    `a notion: whole words in their forms, small or capital, not inside a longer word: ${said(one({ primary: { text: 'tides' } }), text).join(' | ')}`);
  check(said(one({ primary: { text: 'tide table (printed)' } }), text).join(' | ') === 'The Tides\u2019 height is said in tables; *tide-tables* are printed. | High tides come twice (see the *tide table*).',
    `several words one behind the other, a hyphen or white space between them; what stands in parentheses is not looked for: ${said(one({ primary: { text: 'tide table (printed)' } }), text).join(' | ')}`);
  check(said(one({ primary: { text: 'tides' }, secondary: { text: 'in the tables' } }), text).join(' | ') === 'The *Tides*\u2019 height is said in *tables*; tide-tables are printed. | High *tides* come twice (see the tide *table*).' && said(one({ primary: { text: 'tides' }, secondary: { text: 'twice a day' } }), text).length === 0,
    `a line under a primary: one place a sentence, where the words of the line that say something stand too: ${said(one({ primary: { text: 'tides' }, secondary: { text: 'in the tables' } }), text).join(' | ')}`);
  const name = one({ primary: { text: 'tide (procedure)', runs: [{ text: 'tide', wraps: [['function', {}]] }, { text: ' (procedure)', wraps: [] }] } });
  check(name.parts[0].kind === 'name' && name.parts[0].mark === 'function' && said(name, 'A Tide, the tide, tide-table and high-tide.').join() === 'A Tide, the *tide*, tide-table and high-tide.' && said(name, 'the tide', () => false).length === 0
    && said(one({ primary: { text: 'tide' } }), 'the tide', (at, element) => element === '').length === 0 && said(one({ primary: { text: 'tide' } }), 'the tide', () => false).length === 1,
    `a name: exactly as it is written, not in a longer name, and only where the text marks it up -- where a notion is not looked for: ${said(name, 'A Tide, the tide, tide-table and high-tide.').join()}`);
  check(said(one({ primary: { text: 'Seite' } }, true), 'Seit gestern. Die Seiten der Seite; seit gestern.').join(' | ') === '*Seit* gestern. | Die *Seiten* der Seite; seit gestern. | Die Seiten der *Seite*; seit gestern.' && one({ primary: { text: '+' } }) === null,
    `German: a word the entry writes with a capital only with one; signs alone are nothing to look for: ${said(one({ primary: { text: 'Seite' } }, true), 'Seit gestern. Die Seiten der Seite; seit gestern.').join(' | ')}`);
  const long = `${'word '.repeat(40)}and then the tide ${'goes on '.repeat(40)}for long.`;
  check(/^\u2026(word )+and then the \*tide\* (goes on )+goes on\u2026$/.test(said(one({ primary: { text: 'tide' } }), long)[0]) && said(one({ primary: { text: 'tide' } }), long)[0].length < 240, `a long sentence is cut before and behind: ${said(one({ primary: { text: 'tide' } }), long)[0]}`);

  // a book with every case: the places of an entry, as the panel has them and as the tool says them
  const walked = '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE book SYSTEM "dazy.dtd">\n'
    + '<book xmlns="http://docbook.org/ns/docbook" version="5.2" xml:lang="en"><info><title>Walked</title><abstract><para>Of tides, in what is said about the book.</para></abstract></info>\n'
    + '<chapter><title>Tides and tide tables</title>\n'
    + '<para>A tide rises. The tides of the harbour are <emphasis>high</emphasis>\n      twice a day; a tide falls.</para>\n'
    + '<para>Indexed here: the <indexterm><primary>tides</primary></indexterm>tide is said.</para>\n'
    + '<para>The <function>tide</function> procedure is no tide, and <literal>tide</literal> is not the procedure.<footnote><para>A tide in a footnote.</para></footnote></para>\n'
    + '<para>Spring tides are the highest tides. In spring the days grow.<indexterm><primary>tides</primary><secondary>in spring</secondary></indexterm></para>\n'
    + '<programlisting>tide = tide + 1</programlisting>\n'
    + '<para><indexterm><primary><function>tide</function> (procedure)</primary></indexterm>Nothing of it here. A listing in a line, <literallayout>tides kept</literallayout>, is none of the text.</para>\n'
    + '<section xml:id="tables"><title>Tables</title><para>A tide table says the tides.</para>\n'
    + '<itemizedlist><listitem><para>The tides of spring, tide by tide.</para></listitem><listitem><para>No word of it.</para></listitem></itemizedlist></section>\n'
    + '<section><title>Ranges</title><para><indexterm xml:id="r" class="startofrange"><primary>ebb</primary></indexterm>The ebb begins.</para><para>The ebb goes on.</para>'
    + '<para>And the ebb ends.<indexterm class="endofrange" startref="r"/></para><para>An ebb behind the range, and the tides.</para></section>\n'
    + '<section><title>Zones</title><para><indexterm zone="tables"><primary>tables</primary></indexterm>Nothing of it.</para><para>A table outside its zone.</para></section>\n'
    + '</chapter>\n</book>\n';
  const third = new Core(await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm'))), { cwd: '/work', files: new core_wasi.MemoryFiles({ ...files, '/work/walked.xml': encoder.encode(walked) }) });
  const third_opened = await third.open('walked.xml', { declaration: 'xml.dcl' });
  if (third_opened.status !== 0) { console.log(`dazy-filing: FAIL -- the walked book is not opened: status ${third_opened.status}\n${third_opened.messages}`); process.exit(1); }
  const terms = new Terms({ core: third, verbatim: new Set(['programlisting', 'screen', 'literallayout', 'synopsis']) }), index = await terms.index();
  const WANT_WHERE = {
    tides: ['Tides and tide tables\tA *tide* rises.\t+2', 'Tides and tide tables\tThe tide procedure is no *tide*, and tide is not the procedure.', 'Tides and tide tables\tA *tide* in a footnote.', 'Tables\tA *tide* table says the tides.\t+1', 'Tables\tThe *tides* of spring, tide by tide.\t+2', 'Ranges\tAn ebb behind the range, and the *tides*.'],
    'tides, in spring': ['Tables\tThe *tides* of *spring*, tide by tide.'],
    'tide (procedure)': ['Tides and tide tables\tThe *tide* procedure is no tide, and tide is not the procedure.'],
    ebb: ['Ranges\tAn *ebb* behind the range, and the tides.'],
    tables: ['Zones\tA *table* outside its zone.'],
  };
  const here = {};
  for (const [name, want] of Object.entries(WANT_WHERE)) {
    const got = await terms.unindexed(index, index.lines.findIndex(l => l.texts.join(', ') === name));
    here[name] = got ? got.places.map(where_line) : [`not read: ${terms.why}`];
    check(JSON.stringify(here[name]) === JSON.stringify(want), `where "${name}" stands and is not indexed:\n  said:   ${here[name].join(' | ')}\n  wanted: ${want.join(' | ')}`);
  }
  {
    // (the place of a name is the name, and its term goes before the element it is in)
    const got = await terms.unindexed(index, index.lines.findIndex(l => l.texts[0] === 'tide (procedure)')), place = got.places[0];
    check(await third.name(place.from.holder) === 'function' && place.from.at === 0 && place.to.at === 4 && await third.name(place.at.holder) === 'para' && (await third.unit(place.at.holder, place.at.at)).node === place.from.holder,
      'a name found: its letters are what is selected, and a term is laid before its element');
    // (a place in a paragraph broken into lines in its file: counted in the units of the document)
    const tides = await terms.unindexed(index, index.lines.findIndex(l => l.texts.join() === 'tides')), first = tides.places[0];
    await third.keep(0, first.from.holder, first.from.at, true); await third.keep(1, first.to.holder, first.to.at, true);
    check(await third.selected_text() === 'tide' && tides.stood === 8 && tides.indexed === 2, `the places are places of the document; in how many paragraphs it stands, and how many have it: ${await third.selected_text()}, ${tides.stood}, ${tides.indexed}`);
  }
  const ready = python && spawnSync(python, ['-c', 'import sys; sys.exit(0 if sys.version_info >= (3, 6) else 1)']).status === 0;
  if (!ready) console.log('dazy-filing: tools/index.py --where against the panel\'s places SKIPPED (no python3)');
  else {
    const work = mkdtempSync(join(tmpdir(), 'dazy-filing-'));
    try {
      writeFileSync(join(work, 'walked.xml'), walked);
      for (const name of Object.keys(WANT_WHERE)) {
        const done = spawnSync(python, ['-I', tool, '--where', name, join(work, 'walked.xml')], { encoding: 'utf8' });
        const there = done.status !== 0 ? [`status ${done.status}: ${done.stderr}`] : done.stdout === '' ? [] : done.stdout.replace(/\n$/, '').split('\n');
        check(JSON.stringify(there) === JSON.stringify(here[name]), `tools/index.py --where says the places of "${name}" as they are said here:\n  tool: ${there.join(' | ')}\n  here: ${here[name].join(' | ')}`);
      }
      const none = spawnSync(python, ['-I', tool, '--where', 'no such entry', join(work, 'walked.xml')], { encoding: 'utf8' });
      check(none.status === 1 && none.stdout === '' && none.stderr.includes('has no line "no such entry"'), `an entry the index has not is said to be none: ${none.status} ${none.stderr}`);
    } finally { rmSync(work, { recursive: true, force: true }); }
  }
}

if (failed) { console.log(`dazy-filing: FAIL -- ${failed} of ${checks}\n${failures.join('\n')}`); process.exit(1); }
console.log(`dazy-filing: PASS (${checks} checks: the index said without a page is the index the stylesheets set, line for line, filed by letters and with the signs first, and a German book's as a German dictionary files; nine kinds of what is wrong with an index, the markup of a line that its terms do not write alike among them, the same from tools/index.py; what answers to something typed; the forms of a word, a notion, a name and a line under a primary found in a text, and the places of an entry without a term of it in a book with every case -- ranges, a zone, a footnote, a listing, what is said about the book --, the same from tools/index.py --where)`);
