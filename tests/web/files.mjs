// tests/web/files.mjs -- a document is written as the files it was read
// from.
//
//   node files.mjs <core-dir> <data-dir>
//     the letter and the book of tests/data, and a document made of three
//     files, with what must be true of them
//   node files.mjs <core-dir> <root-dir> <document> [declaration]
//     any document: <root-dir> is laid before the core as its files,
//     <document> is a path in it and <declaration> the SGML declaration
//     read before it (without one a catalog of the directory names it)
//
// A tree written as it stands is one line: no line of the file, no
// indentation, no comment, no reference to a character or to an entity, no
// document type declaration. A text that lives in files is written as
// those files. Checked, of every document:
//  - the files it was read from are held (why not, and where a file and
//    the document parted, is said);
//  - not changed, every file of it is written as it was read, byte for
//    byte;
//  - a character typed into a text changes ONE line of ONE file, and taken
//    back every file is as it was read -- for texts all through the
//    document;
// and of the document of three files: a character typed in a file of an
// entity is in that file; a reference to an entity whose text changed is
// that text; an element taken out takes its line with it; an element that
// comes in begins a line as its neighbours do; a file that is one element
// is said to be that, an element becomes a file of its own and is none
// again, and every file is then as it was read. And of a text that is cut
// in pieces and put together: each character is written as it was read, in
// whichever piece it stands.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import process from 'node:process';

const args = process.argv.slice(2);
if (args.length < 2) {
  console.log('usage: node files.mjs <core-dir> <data-dir> | <root-dir> <document> [declaration]');
  process.exit(2);
}
const core_dir = resolve(args[0]), root = resolve(args[1]);
const own = args.length === 2;
const load = name => import(pathToFileURL(join(core_dir, name)).href);
const { Core, KIND } = await load('core.mjs');
const wasi = await load('wasi.mjs');
const module = await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm')));

const failures = [];
let failed = 0;
const fail = text => { failed++; if (failures.length < 12) failures.push(text); };
const WHY = ['', 'a file is not read', 'markup does not end', 'a tag where the document has no such element', 'characters the document has not',
  'an entity that is not known or holds markup', 'the files end and the document does not', 'a file is read twice'];

// the files of the directory, but what is no text of a document
const disk = {};
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.')) continue;
    const path = join(dir, name), s = statSync(path);
    if (s.isDirectory()) walk(path);
    else if (s.size < 4e6 && !/\.(pdf|rtf|fot|esis|png|jpg|gif)$/.test(name)) disk['/work/' + relative(root, path)] = readFileSync(path);
  }
})(root);

// the lines in which two texts differ, if they have as many
function lines_apart(a, b) {
  const x = a.split('\n'), y = b.split('\n');
  if (x.length !== y.length) return { count: Math.abs(x.length - y.length) + 1, first: -1 };
  let count = 0, first = -1;
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) { count++; if (first < 0) first = i; }
  return { count, first };
}

// A document opened; what it was read from, as text, by the path the core
// names it with.
async function open(files, document, declaration) {
  const held = new wasi.MemoryFiles(files);
  const core = new Core(module, { cwd: '/work', files: held });
  const t = performance.now();
  const opened = await core.open(document, { declaration });
  const ms = Math.round(performance.now() - t);
  if (opened.status !== 0) { fail(`${document} is not opened: status ${opened.status}\n${opened.messages}`); return null; }
  const source = await core.source();
  if (!source.held) {
    const path = await core.file_path(source.file);
    const text = held.text(path.startsWith('/') ? path : '/work/' + path) || '';
    const line = text.slice(0, source.at).split('\n').length;
    fail(`${document}: its files are not held -- ${WHY[source.why]} (${path || document}, line ${line}: ${JSON.stringify(text.slice(source.at, source.at + 60))})`);
    return null;
  }
  const count = await core.file_count();
  const paths = [], read = [];
  for (let i = 0; i < count; i++) {
    const path = await core.file_path(i);
    paths.push(path);
    read.push(held.text(path.startsWith('/') ? path : '/work/' + path));
  }
  return { core, count, paths, read, ms };
}

// every file as the core writes it now
async function written(d) {
  const out = [];
  for (let i = 0; i < d.count; i++) out.push(await d.core.file(i));
  return out;
}

// not changed: every file as it was read
async function as_read(d, what) {
  const now = await written(d);
  for (let i = 0; i < d.count; i++) {
    if (now[i] !== d.read[i]) {
      const at = lines_apart(now[i], d.read[i]);
      fail(`${what}: ${d.paths[i]} is not written as it was read (${at.count} lines, the first ${at.first + 1}: ${JSON.stringify((now[i].split('\n')[at.first] || '').slice(0, 100))} for ${JSON.stringify((d.read[i].split('\n')[at.first] || '').slice(0, 100))})`);
      return false;
    }
    if (await d.core.file_changed(i)) { fail(`${what}: ${d.paths[i]} is said to be changed`); return false; }
  }
  return true;
}

// the texts of the document: [holder, offset of the text in it, its length]
async function texts(core) {
  const out = [];
  const n = await core.elements();
  for (let e = 0; e < n; e++) {
    const holder = await core.element_node(e);
    for (let c = await core.first(holder); c >= 0; c = await core.next(c)) {
      if (await core.kind(c) === KIND.TEXT) out.push([holder, await core.offset(c), await core.characters(c)]);
    }
  }
  return out;
}

// A character typed into the middle of some texts, each time: one line of
// one file is another, and taken back all is as it was read.
async function typing(d, what, tries) {
  const all = await texts(d.core);
  let typed = 0, refused = 0;
  const step = Math.max(1, Math.floor(all.length / tries));
  for (let k = Math.floor(step / 2); k < all.length; k += step) {
    const [holder, offset, length] = all[k];
    await d.core.group();
    if (!await d.core.replace_text(holder, offset + (length >> 1), offset + (length >> 1), 'q')) { refused++; continue; }
    typed++;
    const now = await written(d);
    let files = 0, lines = 0;
    for (let i = 0; i < d.count; i++) {
      if (now[i] === d.read[i]) continue;
      files++;
      lines += lines_apart(now[i], d.read[i]).count;
      if (now[i].length !== d.read[i].length + 1) fail(`${what}: a character typed made ${d.paths[i]} ${now[i].length - d.read[i].length} longer`);
    }
    if (files !== 1 || lines !== 1) fail(`${what}: a character typed into text ${k} changed ${lines} lines in ${files} files`);
    await d.core.undo();
    if (!await as_read(d, `${what}, a character typed into text ${k} and taken back`)) break;
    if (failed > 8) break;
  }
  return { texts: all.length, typed, refused };
}

if (!own) {
  const [, , document, declaration = ''] = args;
  const d = await open(disk, document, declaration);
  let said = '';
  if (d) {
    const memory = d.core.memory_bytes();
    let t = performance.now();
    await as_read(d, document);
    const write_ms = Math.round(performance.now() - t);
    const bytes = d.read.reduce((n, r) => n + Buffer.byteLength(r), 0);
    t = performance.now();
    const typed = await typing(d, document, 40);
    said = `${d.count} file${d.count === 1 ? '' : 's'} of ${(bytes / 1e3).toFixed(0)} KB written as read (opened in ${d.ms} ms with ${Math.round(memory / 1e6)} MB, written and held against the files in ${write_ms} ms); a character typed into ${typed.typed} of ${typed.texts} texts is one line of one file`;
  }
  if (failed) { console.log(`dazy-files: FAIL -- ${failed}\n${failures.join('\n')}`); process.exit(1); }
  console.log(`dazy-files: PASS (${document}: ${said})`);
  process.exit(0);
}

// ---- the documents of tests/data ----
let total = 0;
for (const document of ['letter.xml', 'book.xml']) {
  const d = await open(disk, document, 'xml.dcl');
  if (!d) continue;
  await as_read(d, document);
  total += (await typing(d, document, 30)).typed;
}

// ---- a document of three files ----
const letter = `<?xml version="1.0"?>
<!DOCTYPE letter SYSTEM "letter.dtd" [
<!-- the parts, each a file -->
<!ENTITY first SYSTEM "parts/first.xml">
<!ENTITY second SYSTEM "parts/second.xml">
<!ENTITY who "dazy">
]>
<!-- a letter of three files -->
<letter id='l3'>
  <head>Three files &amp; one letter</head>

  &first;
  <!-- between the two -->
  &second;
  <list>
    <item mark="1">one</item>
    <item mark="2">two, <![CDATA[a < b]]></item>
  </list>
</letter>
`;
const first = `<!-- the first part -->
<p id="p1">The first, by &who;&#8212;and
  on a second line.</p>
<p>More of it.</p>
`;
const second = `<p
   role="end">The second,
by &who;.</p>
`;
const three = { ...disk, '/work/three.xml': letter, '/work/parts/first.xml': first, '/work/parts/second.xml': second };
const d = await open(three, 'three.xml', 'xml.dcl');
if (d) {
  const core = d.core;
  if (d.count !== 3) fail(`three files, and the core has ${d.count}: ${d.paths.join(', ')}`);
  await as_read(d, 'three.xml');
  total += (await typing(d, 'three.xml', 100)).typed;

  const file = name => d.paths.findIndex(p => p.endsWith(name));
  const element = async (name, nth = 0) => {
    const n = await core.elements();
    for (let e = 0, k = 0; e < n; e++) {
      const node = await core.element_node(e);
      if (await core.name(node) === name && k++ === nth) return node;
    }
    return -1;
  };
  // one change, and what the files are then; taken back
  async function changed(what, change, expected) {
    await core.group();
    if (!await change()) { fail(`${what}: refused`); return; }
    const now = await written(d);
    for (let i = 0; i < d.count; i++) {
      const key = Object.keys(expected).find(k => d.paths[i].endsWith(k));
      const want = key ? expected[key] : d.read[i];
      if (now[i] !== want) fail(`${what}: ${d.paths[i]} is\n${now[i]}\nand not\n${want}`);
    }
    await core.undo();
    await as_read(d, what + ', taken back');
  }
  const p1 = await element('p', 0), p2 = await element('p', 1), p3 = await element('p', 2), list = await element('list');
  // "The first, by dazy—and\r\n  on a second line."
  await changed('a character typed in the file of an entity', () => core.replace_text(p1, 4, 4, 'very '),
    { 'parts/first.xml': first.replace('The first', 'The very first') });
  await changed('the text of an entity changed', () => core.replace_text(p1, 14, 15, 'D'),
    { 'parts/first.xml': first.replace('&who;', 'Dazy') });
  await changed('a character beside a reference to a character', () => core.replace_text(p1, 19, 22, 'but'),
    { 'parts/first.xml': first.replace('&#8212;and', '&#8212;but') });
  await changed('a paragraph taken out of a file', async () => core.replace_text(await core.parent(p2), await core.offset(p2), await core.offset(p2) + 1, ''),
    { 'parts/first.xml': first.replace('\n<p>More of it.</p>', '') });
  await changed('an attribute of a tag over two lines', () => core.set_attribute(p3, 'role', 'close'),
    { 'parts/second.xml': second.replace('role="end"', 'role="close"') });
  await changed('an attribute more in a tag over two lines', () => core.set_attribute(p3, 'id', 'last'),
    { 'parts/second.xml': second.replace('role="end"', 'role="end" id="last"') });
  await changed('an attribute less: the white space before it goes with it', () => core.remove_attribute(p3, 'role'),
    { 'parts/second.xml': second.replace('<p\n   role="end">', '<p>') });
  await changed('an attribute in quotes of the other kind', async () => core.set_attribute(await element('letter'), 'id', 'l4'),
    { 'three.xml': letter.replace("id='l3'", "id='l4'") });
  await changed('a paragraph split in the file of an entity', () => core.split(p2, 4),
    { 'parts/first.xml': first.replace('<p>More of it.</p>', '<p>More</p>\n<p> of it.</p>') });
  await changed('an item taken out', () => core.replace_text(list, 0, 1, ''),
    { 'three.xml': letter.replace('    <item mark="1">one</item>\n', '') });
  await changed('a character in a marked section', async () => core.replace_text(await element('item', 1), 5, 6, 'c'),
    { 'three.xml': letter.replace('<![CDATA[a < b]]>', 'c &lt; b') });
  if (file('first.xml') < 0 || file('second.xml') < 0) fail(`the files of the entities are ${d.paths.join(', ')}`);

  // a file that is one element is that element's: the second part is one
  // paragraph; the first holds two, and is no element's
  if (await core.file_of(p3) !== file('second.xml') || await core.file_of(p1) !== -1 || await core.file_of(p2) !== -1 || await core.file_of(list) !== -1)
    fail(`the files the elements are: ${await core.file_of(p1)}, ${await core.file_of(p2)}, ${await core.file_of(p3)}, ${await core.file_of(list)}`);
  const rows = await core.children(await element('letter'));
  // (the rows say both: the file an element is, and the one that begins with it and holds more)
  if (rows.map(row => row.file_name + (row.file >= 0 && !row.file_whole ? '+' : '')).join('|') !== '|parts/first.xml+||parts/second.xml|') fail(`the rows say the files: ${JSON.stringify(rows.map(row => [row.name, row.file, row.file_name, row.file_whole]))}`);
  if (await core.file_begins(p1) !== file('first.xml') || await core.file_begins(p2) !== -1) fail('the file that begins with an element');
  // the list becomes a file of its own, and is none again
  const xml = await core.xml();
  const refused = [await core.file_split(await element('letter'), 'x.xml'), await core.file_split(p3, 'x.xml'), await core.file_split(list, '../x.xml'), await core.file_split(list, 'parts/first.xml')];
  if (refused.join() !== '1,3,4,5') fail(`what does not become a file says why: ${refused.join()}`);
  if (await core.file_split(list, 'parts/the list.xml') !== 0) fail('the list does not become a file');
  else {
    const names = [], now = [];
    for (let i = 0, n = await core.file_count(); i < n; i++) { names.push(await core.file_name(i)); now.push(await core.file(i)); }
    if (names.join() !== 'three.xml,parts/first.xml,parts/second.xml,parts/the list.xml') fail(`the files of the letter are ${names.join()}`);
    const expected = letter.replace('<!ENTITY who "dazy">\n', '<!ENTITY who "dazy">\n<!ENTITY the-list SYSTEM "parts/the list.xml">\n').replace(/<list>[^]*<\/list>/, '&the-list;');
    if (now[0] !== expected) fail(`the letter with its list in a file is\n${now[0]}\nand not\n${expected}`);
    if (now[3] !== '<list>\n    <item mark="1">one</item>\n    <item mark="2">two, <![CDATA[a < b]]></item>\n  </list>\n') fail(`the file of the list is\n${now[3]}`);
    if (now[1] !== first || now[2] !== second) fail('the other files are not what they were');
    if (await core.xml() !== xml || !(await core.source()).held || await core.file_of(list) !== 3) fail('the document is not the same, or its files are not held');
    await core.group();
    await core.replace_text(await element('item', 0), 0, 0, 'N');
    if ((await core.file(3)).includes('<item mark="1">None</item>') === false || await core.file(0) !== expected) fail('a character typed in the list is not in its file alone');
    await core.undo();
    if (await core.file_join(3) !== 0) fail('the file of the list does not stop being one');
    await as_read(d, 'the list a file of its own and none again');
  }
}

// ---- a file whose lines end in two characters: a line end that comes in is one of the file's ----
{
  const ends = text => { const two = (text.match(/\r\n/g) ?? []).length; return { two, one: (text.match(/\n/g) ?? []).length - two }; };
  for (const [what, lines] of [['lines that end in two characters', '\r\n'], ['lines that end in one', '\n']]) {
    const part = first.replace(/\n/g, lines);
    const d2 = await open({ ...three, '/work/parts/first.xml': part }, 'three.xml', 'xml.dcl');
    if (!d2) continue;
    await as_read(d2, `three.xml, the file of its first part with ${what}`);
    const at = d2.paths.findIndex(path => path.endsWith('first.xml'));
    let p = -1;
    for (let e = 0, n = await d2.core.elements(); e < n && p < 0; e++) { const node = await d2.core.element_node(e); if (await d2.core.name(node) === 'p') p = node; }
    // (as the Enter key in text that keeps its lines lays one: the two characters a line end is in the tree)
    await d2.core.group();
    if (!await d2.core.replace_text(p, 3, 3, '\r\n')) fail(`a line end into a file with ${what}: refused`);
    const now = (await written(d2))[at], was = ends(part), has = ends(now);
    const wanted = lines === '\r\n' ? { two: was.two + 1, one: 0 } : { two: 0, one: was.one + 1 };
    if (has.two !== wanted.two || has.one !== wanted.one) fail(`a line end that comes into a file with ${what} is not one of the file's: ${has.two} of two characters and ${has.one} of one, where ${wanted.two} and ${wanted.one} are wanted -- ${JSON.stringify(now.slice(0, 60))}`);
    if (now !== part.replace('The first', 'The' + lines + ' first')) fail(`a line end that comes into a file with ${what} changes more than its place: ${JSON.stringify(now.slice(0, 80))}`);
    await d2.core.undo();
    await as_read(d2, `a line end into a file with ${what}, taken back`);
    // ... and in a text that was not read at all: an element that comes in with two lines
    await d2.core.group();
    if (!await d2.core.insert_element(p, 3, 'b') || !await d2.core.replace_text((await d2.core.unit(p, 3)).node, 0, 0, 'two\r\nlines')) fail(`an element of two lines into a file with ${what}: refused`);
    const with_two = (await written(d2))[at];
    const two_has = ends(with_two);
    if (!with_two.includes('The<b>two' + lines + 'lines</b> first') || (lines === '\r\n' ? two_has.one !== 0 || two_has.two !== was.two + 1 : two_has.two !== 0 || two_has.one !== was.one + 1)) fail(`the lines of an element that comes into a file with ${what} do not end as the file's: ${JSON.stringify(with_two.slice(0, 90))}`);
    await d2.core.undo();
    await as_read(d2, `an element of two lines into a file with ${what}, taken back`);
  }
}

// ---- a text in pieces: what is written as one thing stays that, in whichever piece it stands ----
// A step cuts a text where it changes something, and puts texts together
// where nothing stands between them any more: the characters behind an
// element that came in, those before which one was typed, the second
// paragraph of a split, two paragraphs that became one. Each is written
// with the bytes it was read from, and a comment in a text stays behind
// the character it stood behind.
let pieces = 0;
{
  const parted = `<!-- the first part -->
<p id="p1">The first, by &who;&#8212;and
  on a second <b>line &#8212; bold &who;</b>, &#8212; its end.</p>
<p>More of it, &#8212;<!-- a note --> by &who;<![CDATA[ & c]]>.</p>
<p>&who; is the last.</p>
`;
  const files = { ...disk, '/work/three.xml': letter, '/work/parts/first.xml': parted, '/work/parts/second.xml': second };
  const d3 = await open(files, 'three.xml', 'xml.dcl');
  if (d3) {
    const core = d3.core, at = d3.paths.findIndex(path => path.endsWith('first.xml'));
    await as_read(d3, 'a text in pieces');
    const named = async (name, nth) => {
      for (let e = 0, k = 0, n = await core.elements(); e < n; e++) { const node = await core.element_node(e); if (await core.name(node) === name && k++ === nth) return node; }
      return -1;
    };
    const p = [await named('p', 0), await named('p', 1), await named('p', 2)], bold = await named('b', 0);
    // each: what is done, and the file then
    const rounds = [
      ['an element that comes into a text', [() => core.insert_element(p[0], 3, 'b')], parted.replace('The first', 'The<b/> first')],
      ['a character typed at the beginning of a text', [() => core.replace_text(p[0], 0, 0, 'q')], parted.replace('The first', 'qThe first')],
      ['the beginning of a text erased', [() => core.replace_text(p[0], 0, 4, '')], parted.replace('The first', 'first')],
      ['an element laid around words', [() => core.wrap(p[0], 4, 9, 'b')], parted.replace('The first', 'The <b>first</b>')],
      ['an element laid around references', [() => core.wrap(p[0], 14, 19, 'b')], parted.replace('&who;&#8212;and', '<b>&who;&#8212;</b>and')],
      ['an element laid around half of what a reference says', [() => core.wrap(p[0], 14, 16, 'b')], parted.replace('&who;&#8212;and', '<b>da</b>zy&#8212;and')],
      ['an element laid around words and taken away', [() => core.wrap(p[0], 4, 9, 'i'), async () => core.unwrap(await named('i', 0))], parted],
      ['an element of the file taken away around its text', [() => core.unwrap(bold)], parted.replace('<b>', '').replace('</b>', '')],
      ['a paragraph split', [() => core.split(p[0], 11)], parted.replace('The first, by', 'The first, </p>\n<p>by')],
      ['a paragraph split and joined', [() => core.split(p[0], 11), () => core.join(p[0])], parted],
      ['two paragraphs made one', [() => core.join(p[1])], parted.replace('.</p>\n<p>&who;', '.&who;')],
      ['an element beside a comment in the text', [() => core.insert_element(p[1], 3, 'b')], parted.replace('More', 'Mor<b/>e')],
      ['the character before a comment erased, behind an element', [() => core.insert_element(p[1], 3, 'b'), () => core.replace_text(p[1], 13, 14, '')], parted.replace('More', 'Mor<b/>e').replace('&#8212;<!--', '<!--')],
      ['an element where a comment stands', [() => core.insert_element(p[1], 13, 'b')], parted.replace('&#8212;<!-- a note -->', '&#8212;<!-- a note --><b/>')],
      ['an element into a marked section', [() => core.insert_element(p[1], 23, 'b')], parted.replace('<![CDATA[ & c]]>', ' &amp;<b/> c')],
    ];
    for (const [what, steps, expected] of rounds) {
      await core.group();
      let done = true;
      for (const step of steps) if (!await step()) { fail(`${what}: refused`); done = false; break; }
      const now = await written(d3);
      if (done && now[at] !== expected) fail(`${what}: the file is\n${now[at]}\nand not\n${expected}`);
      await core.undo();
      if (!await as_read(d3, `${what}, taken back`)) break;
      pieces++;
    }
  }
  // Steps drawn by chance, one upon the other: what is written is read as
  // the document it was written from; every character that was read as a
  // reference is one still (none of them is ever typed); no comment is
  // there twice; all taken back, every file is as it was read; and taken
  // again, as it was written.
  let seed = 20;
  const chance = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; };
  for (let round = 0; round < 12; round++) {
    const d4 = await open(files, 'three.xml', 'xml.dcl');
    if (!d4) break;
    const core = d4.core;
    await core.group();
    let taken = 0;
    for (let k = 0; k < 14; k++) {
      const holders = [];
      for (let e = 0, n = await core.elements(); e < n; e++) { const node = await core.element_node(e); if (['p', 'b', 'i'].includes(await core.name(node))) holders.push(node); }
      const h = holders[chance(holders.length)], units = await core.units(h), from = chance(units + 1), to = Math.min(units, from + chance(6));
      const what = chance(8);
      const done = what === 0 ? await core.replace_text(h, from, from, 'q')
        : what === 1 ? await core.replace_text(h, from, to, '')
        : what === 2 ? await core.replace_text(h, from, to, 'xy')
        : what === 3 ? await core.insert_element(h, from, 'b')
        : what === 4 ? await core.wrap(h, from, to, chance(2) ? 'b' : 'i')
        : what === 5 ? await core.unwrap(h)
        : what === 6 ? await core.split(h, from)
        : await core.join(h);
      if (done) taken++;
    }
    const now = await written(d4), all = now.join('\n'), xml = await core.xml();
    const laid = { ...files };
    for (let i = 0; i < d4.count; i++) laid[d4.paths[i].startsWith('/') ? d4.paths[i] : '/work/' + d4.paths[i]] = now[i];
    const again = await open(laid, 'three.xml', 'xml.dcl');
    if (!again) { fail(`round ${round} of steps drawn by chance: what is written is not read\n${all}`); break; }
    if (await again.core.xml() !== xml) { fail(`round ${round} of steps drawn by chance: the files are read as another document\n${all}`); break; }
    if (all.includes('\u2014')) { fail(`round ${round} of steps drawn by chance: a reference is written as its character\n${all}`); break; }
    if ((all.match(/<!-- a note -->/g) ?? []).length > 1) { fail(`round ${round} of steps drawn by chance: a comment is there twice\n${all}`); break; }
    await core.undo();
    if (!await as_read(d4, `round ${round}: ${taken} steps drawn by chance, taken back`)) break;
    await core.redo();
    if ((await written(d4)).join('\n') !== all) { fail(`round ${round} of steps drawn by chance: taken back and taken again, the files are others`); break; }
    pieces += taken;
  }
}

if (failed) { console.log(`dazy-files: FAIL -- ${failed}\n${failures.join('\n')}`); process.exit(1); }
console.log(`dazy-files: PASS (the letter, the book and a letter of three files written as they were read; a character typed ${total} times, each one line of one file; eleven changes, each what it is in the files; an element a file of its own, and none again; a line end that comes into a file ends as the lines of that file end, in two characters or in one; a text cut in pieces and put together keeps its references and comments: ${pieces} steps)`);
