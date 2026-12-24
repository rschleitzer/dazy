// docbook/tests/editor.mjs -- the editor over the stylesheets for DocBook
// (docbook/dsssl): a document of DocBook's shape (tests/data/docbook.xml,
// written as DocBook 5 writes it) held against docbook/dazy.dtd, its pages
// made by dazy.dsl, and the commands of DocBook's handles worked on it.
//
//   node editor.mjs <core-dir> <engine-dir> <data-dir> <handles.json> <dazy.dtd> <dsssl-dir> [kept]
//
// After every command: the document is valid; the stylesheet has set it
// (a stylesheet may refuse what the document type takes -- this one must
// not); the caret is on a page; and the pages shown are the pages the
// engine makes of the file as it is written. Then every element the
// catalogue offers behind a paragraph and at the caret in one comes in,
// is set, shows the caret, and goes again. And with the stylesheets'
// switch for index terms on (a stylesheet over the main one that sets
// %show-indexterms%), an index term comes in at the caret and its parts
// are written, clicked into, taken away and made again on the page.
//
// 'kept': the editor's engine keeps what it made, and a key is set from
// the pages kept.
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { deflateSync } from 'node:zlib';
import process from 'node:process';

const given = process.argv.slice(2);
if (given.length < 6) {
  console.log('usage: node editor.mjs <core-dir> <engine-dir> <data-dir> <handles.json> <dazy.dtd> <dsssl-dir> [kept]');
  process.exit(2);
}
const [core_dir, engine_dir, root, handles_path, dtd_path, sheets] = given.slice(0, 6).map(p => resolve(p));
const kept = given.slice(6).includes('kept');
const load = (dir, name) => import(pathToFileURL(join(dir, name)).href);
const { Core } = await load(core_dir, 'core.mjs');
const core_wasi = await load(core_dir, 'wasi.mjs');
const { Engine, Session } = await load(engine_dir, 'engine.mjs');
const engine_wasi = await load(engine_dir, 'wasi.mjs');
const { Editor, prolog_of } = await load(core_dir, 'editor.mjs');

const failures = [];
let checks = 0, rounds = 0;
const LIMIT = Number(process.env.DAZY_FAILURES ?? 16);
const check = (held, text) => { checks++; if (!held && failures.length < LIMIT) failures.push(text); };

// a picture for the figure of the document: 8 by 6 dots of one grey
function png(width, height) {
  const table = new Int32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n; });
  const crc = bytes => { let c = -1; for (const b of bytes) c = table[(c ^ b) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head[8] = 8; head[9] = 0;
  const rows = Buffer.alloc(height * (width + 1), 0x99);
  for (let y = 0; y < height; y++) rows[y * (width + 1)] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}

// the files: the document, written as DocBook 5 writes it; the document
// type under the name the document gives it; the stylesheets
const files = {};
for (const name of ['docbook.xml', 'xml.dcl']) files['/work/' + name] = readFileSync(join(root, name));
for (const name of readdirSync(sheets)) if (name.endsWith('.dsl')) files['/work/dsssl/' + name] = readFileSync(join(sheets, name));
files['/work/docbook.dtd'] = readFileSync(dtd_path);
files['/work/picture.png'] = png(8, 6);
const shaped = text => text.replaceAll(' id="', ' xml:id="').replaceAll(' lang="', ' xml:lang="').replaceAll('<math>', '<mathphrase>').replaceAll('</math>', '</mathphrase>');
files['/work/docbook.xml'] = new TextEncoder().encode(shaped(new TextDecoder().decode(files['/work/docbook.xml'])));
// (the attributes of an element are said in the order they are declared in)
const ordered = text => text.replace(/<([^\s<>\/!?]+)((?:\s+[^\s=<>\/]+="[^"]*")+)(\s*\/?)>/g,
  (_, name, attributes, end) => `<${name} ${attributes.trim().match(/[^\s=]+="[^"]*"/g).sort().join(' ')}${end}>`);

let STYLESHEET = 'dsssl/dazy.dsl';
const handles = JSON.parse(readFileSync(handles_path, 'utf8'));
const source = new TextDecoder().decode(files['/work/docbook.xml']);
const core_module = await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm')));
let core = new Core(core_module, { cwd: '/work', files: new core_wasi.MemoryFiles(files) });
const engine_module = await WebAssembly.compile(readFileSync(join(engine_dir, 'engine.wasm')));
const options = () => ({ env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work', files: new engine_wasi.MemoryFiles(files) });
const plain = options();
const engine = new Engine(engine_module, plain);
const editors = kept ? new Session(engine_module, options()) : engine;
let editor = new Editor({ core, engine: editors, prolog: prolog_of(source), stylesheet: STYLESHEET, declaration: 'xml.dcl', ...handles });
let opened;
try { opened = await editor.open('docbook.xml'); }
catch (error) {
  console.log(`dazy-docbook-sheets: FAIL -- the stylesheets do not set the document as it is: ${String(error.message).split('\n').slice(0, 4).join(' | ')}`);
  process.exit(1);
}
if (opened.status !== 0) {
  console.log(`dazy-docbook-sheets: FAIL -- docbook.xml is not opened: status ${opened.status}\n${opened.messages}`);
  process.exit(1);
}
for (const element of handles.atomic ?? []) await core.protect(2, element);

// ---- what is asked ----
const decoder = new TextDecoder();
const xml = () => core.xml();
const file = async () => decoder.decode(await core.file_bytes(0));
async function saying(said) {
  for (let e = 0, n = await core.elements(); e < n; e++) {
    const node = await core.element_node(e);
    if (await core.own_text(node) === said) return node;
  }
  throw new Error(`no element says ${JSON.stringify(said)}`);
}
async function caret(said, at = 0, to = at) {
  const node = typeof said === 'number' ? said : await saying(said);
  await core.keep(0, node, at, true);
  await core.keep(1, node, to, true);
  return node;
}
// the pages of a text, as the engine sets it by itself
async function pages_of(name, content) {
  plain.files.write('/work/' + name, content);
  const { status, stderr } = await engine.run(['-t', 'canvas', '--origins', '-o', name + '.json', '-d', STYLESHEET, 'xml.dcl', name]);
  if (status !== 0 || stderr) throw new Error(`the engine did not set ${name}: status ${status}\n${stderr.split('\n').slice(0, 6).join('\n')}`);
  return plain.files.text('/work/' + name + '.json');
}
// what the pages show, line by line: the text the stylesheet set
const lines_shown = () => editor.description.pages.flatMap(page => {
  const by_top = new Map();
  for (const op of page.ops) if (op[0] === 'text') by_top.set(op[2], [...(by_top.get(op[2]) ?? []), op]);
  return [...by_top.values()].map(words => words.sort((a, b) => a[1] - b[1]).map(op => op[6]).join(' '));
});
// The round: valid, the caret on a page, and the pages shown those of the
// file as it is written.
async function round(what, { whole = true } = {}) {
  rounds++;
  check(await core.valid(), `${what}: the document is not valid`);
  if (editor.loose) await editor.settle();
  check(await editor.caret() !== null, `${what}: the caret is on no page`);
  if (!whole) return;
  const shown = JSON.stringify({ ...editor.description, version: 1 });
  const of_file = JSON.stringify(JSON.parse(await pages_of('written.xml', await file())));
  check(shown === of_file, `${what}: the pages of the file written are not the pages shown`);
}
// a command, and the round behind it; a stylesheet that does not set what
// came is said as that
async function worked(what, command, expected, more) {
  let taken;
  try { taken = await command(); }
  catch (error) {
    check(false, `${what}: ${String(error.message).split('\n').slice(0, 3).join(' | ')}`);
    return false;
  }
  check(taken, `${what}: not taken`);
  await round(what, more);
  if (expected !== undefined) check(ordered(await xml()).includes(ordered(shaped(expected))), `${what}: the document has no ${shaped(expected)}`);
  return taken;
}
let original = await file();
async function back(what) {
  for (let i = 0; i < 12 && await file() !== original; i++) await editor.undo();
  check(await file() === original, `${what}, taken back: the file is not as it was`);
}
check(original === source, 'the file is written as it was read');
await caret('Before the list.', 3);
await round('opened');

// ---- what the pages say ----
{
  const said = lines_shown();
  const has = text => said.some(line => line.includes(text));
  check(has('Table of Contents'), 'the contents have their heading');
  check(has('Chapter 1. Paragraphs and what is in them'), 'a chapter is numbered and named in its heading');
  check(has('1.1. Lists, whose items hold paragraphs'), 'a section has its number');
  check(has('1.1.1. A section in a section'), 'and a section in it the numbers above it');
  check(has('Figure 3.1. A picture with a title'), 'a figure is numbered in its chapter');
  check(said.some(line => /reference to .*Section 1\.1/.test(line)) || has('Section 1.1'), 'a reference to a section says its number');
  check(has('Figure 3.1.') && said.filter(line => line.includes('Figure 3.1')).length >= 2, 'a reference to a figure says the figure');
  check(has('Chapter 2'), 'a reference to a chapter says the chapter');
  check(editor.description.pages.some(page => page.ops.some(op => op[0] === 'image')), 'the picture is on a page');
}

// ---- headings ----
{
  const title = await saying('A section in a section');
  check((editor.geometry.block_lines.get(await core.element_index(title)) ?? []).length === 1, 'the heading of a section is a paragraph of one line');
  await caret(title, 9);
  await worked('the Enter key in a heading', () => editor.enter(), '<title>A section</title><para> in a section</para><para>Its only paragraph.</para>');
  await back('the Enter key in a heading');
  await caret(title, 2, 9);
  await worked('italic in a heading', () => editor.toggle('italic'), '<title>A <emphasis>section</emphasis> in a section</title>');
  await back('italic in a heading');
  // the title of a chapter, of the book, of a figure, of a note: each a place of its own
  for (const said of ['Paragraphs and what is in them', 'A picture with a title', 'A note', 'A term']) {
    await caret(said, 2);
    await worked(`typed in "${said}"`, () => editor.insert('x'));
    await back(`typed in "${said}"`);
  }
  await caret('Paragraphs and what is in them', 30);
  await worked('the Enter key at the end of the heading of a chapter', () => editor.enter());
  await worked('typed in the paragraph under it', () => editor.insert('New.'), '<title>Paragraphs and what is in them</title><para>New.</para>');
  await back('the Enter key at the end of the heading of a chapter');
}

// ---- lists ----
{
  await caret('Before the list.', 3);
  await worked('a paragraph into a list', () => editor.toggle_list('bullets'), '<itemizedlist><listitem><para>Before the list.</para></listitem><listitem><para>The first item.</para></listitem>');
  await worked('and out of it', () => editor.toggle_list('bullets'));
  await back('a paragraph into a list');
  await caret('The first item.', 9);
  await worked('the Enter key in an item', () => editor.enter(), '<listitem><para>The first</para></listitem><listitem><para> item.</para></listitem>');
  await caret(' item.', 6);
  await worked('the Enter key at the end of an item', () => editor.enter(), '<listitem><para> item.</para></listitem><listitem><para/></listitem>');
  await worked('typed in the item that came', () => editor.insert('Third.'), '<listitem><para>Third.</para></listitem>');
  await worked('the Enter key behind it', () => editor.enter());
  await worked('the Enter key in an item without content', () => editor.enter(), '</itemizedlist><para/><itemizedlist>');
  await worked('typed there', () => editor.insert('Between two lists.'), '</itemizedlist><para>Between two lists.</para><itemizedlist>');
  await back('the Enter key in an item');
  await caret('The second item, of two paragraphs.', 0);
  await worked('an item one deeper', () => editor.item_level(1));
  await worked('and less deep again', () => editor.item_level(-1));
  await back('an item one deeper');
  await caret('The first item.', 0);
  await worked('an item of bullets into a list of numbers', () => editor.toggle_list('numbers'));
  await back('an item of bullets into a list of numbers');
  await caret('A list in an item.', 18);
  await worked('the Enter key in an item of a list in an item', () => editor.enter());
  await back('the Enter key in an item of a list in an item');
  // terms
  await caret('What the term means.', 20);
  await worked('an entry behind it', () => editor.entry(), '<varlistentry><term/><listitem><para/></listitem></varlistentry>');
  await worked('typed in its term', () => editor.insert('Another term'), '<varlistentry><term>Another term</term><listitem><para/></listitem></varlistentry>');
  await back('an entry behind it');
}

// ---- a listing ----
{
  const listing = await core.parent(await saying('x'));
  await caret(listing, (await core.own_text(listing)).indexOf(')') + 1);
  await worked('the Enter key in a listing', () => editor.enter());
  await worked('typed there', () => editor.insert('  ; doubled'));
  await back('the Enter key in a listing');
}

// ---- sections ----
{
  await caret('Before the list.', 3);
  await worked('a paragraph the heading of a section', () => editor.section(), '<sect2><title>Before the list.</title><itemizedlist>');
  check(lines_shown().some(line => line.includes('1.1.1. Before the list.')), 'the section that came has its number');
  check(lines_shown().some(line => line.includes('1.1.2. A section in a section')), 'and the one behind it the next');
  await back('a paragraph the heading of a section');
  await caret('Its only paragraph.', 0);
  await worked('the Enter key at the beginning of a paragraph', () => editor.enter());
  await caret('Its only paragraph.', 4);
  await worked('a paragraph the heading of a section behind the one it is in', () => editor.section());
  await worked('a section one deeper', () => editor.section_level(1));
  await worked('and less deep', () => editor.section_level(-1));
  await back('sections');
}

// ---- a table ----
{
  await caret('A paragraph.', 2);
  await worked('a column behind the second', () => editor.insert_column(1));
  await back('a column');
  await caret('A paragraph.', 2);
  await worked('a row under the first of the body', () => editor.insert_row(1), '<row><entry/><entry/></row>');
  await worked('the Tab key', () => editor.tab(1));
  await worked('typed in its first cell', () => editor.insert('row'), '<row><entry>row</entry><entry/></row>');
  await worked('the row gone', () => editor.delete_row());
  await back('a row');
  await caret('A paragraph.', 2);
  await worked('the Enter key in a cell', () => editor.enter(), '<entry><para>A </para><para>paragraph.</para></entry>');
  await worked('and in a paragraph of a cell', () => editor.enter(), '<entry><para>A </para><para/><para>paragraph.</para></entry>');
  await worked('typed in the paragraph of the cell the caret is in', () => editor.insert('more '), '<para>A </para><para/><para>more paragraph.</para>');
  await back('the Enter key in a cell');
  await caret('Before the list.', 0);
  await worked('a table of two rows and three columns', () => editor.insert_table(2, 3), '<tbody><row><entry/><entry/><entry/></row><row><entry/><entry/><entry/></row></tbody>');
  await worked('typed in its first cell', () => editor.insert('one'), '<tbody><row><entry>one</entry><entry/>');
  await worked('the Tab key to the next', () => editor.tab(1));
  await worked('typed in the second', () => editor.insert('two'), '<entry>one</entry><entry>two</entry>');
  await back('a table');
}

// ---- marks, and every element in a line the handles name ----
{
  const para = await saying('Before the list.');
  await caret(para, 0, 6);
  await worked('bold', () => editor.toggle('bold'), '<para><emphasis role="strong">Before</emphasis> the list.</para>');
  await worked('italic over it', () => editor.toggle('italic'), '<para><emphasis><emphasis role="strong">Before</emphasis></emphasis> the list.</para>');
  await back('bold and italic');
  for (const handle of [...Object.keys(handles.marks ?? {}), ...Object.keys(handles.inline ?? {})]) {
    await caret(para, 7, 10);
    await worked(`"${handle}" over a word`, () => editor.toggle(handle));
    await back(`"${handle}" over a word`);
  }
  // with nothing selected: the element lies empty for what is typed next
  await caret(para, 6);
  await worked('a mark switched on with nothing selected', () => editor.toggle('code'));
  await worked('typed in it', () => editor.insert('x'), '<para>Before<code>x</code> the list.</para>');
  await back('a mark with nothing selected');
}

// ---- references, notes, a language ----
let footed = 'no footnote came in';
{
  const para = await saying('Before the list.');
  await caret(para, 6);
  await worked('a reference placed', () => editor.refer('picture'), '<para>Before<xref linkend="picture"/> the list.</para>');
  check(lines_shown().some(line => line.includes('Before') && line.includes('Figure 3.1')), 'the reference says the figure');
  await back('a reference');
  await caret(para, 6);
  await worked('a reference to a section', () => editor.refer('deeper'));
  check(lines_shown().some(line => line.includes('Before') && line.includes('Section 1.1.1')), 'the reference says the section');
  await back('a reference to a section');
  const behind = { node: para, side: 'behind' };
  await worked('a note behind a paragraph', () => editor.make('note', { where: behind }), '<para>Before the list.</para><note><para/></note>');
  check(lines_shown().some(line => line.trim() === 'Note'), 'the note that came has its word over it');
  await worked('typed in it', () => editor.insert('Mind this.'), '<note><para>Mind this.</para></note>');
  await back('a note');
  // A footnote: called in its line, its text at the foot of the page that
  // calls it. The page says which of its lines are a footnote's (`notes`)
  // -- an engine that sets no footnotes at the foot says none, and then
  // what is held of the foot is passed over BY NAME (see the last line).
  await caret(para, 6);
  if (await worked('a footnote at the caret', () => editor.make('footnote', { where: 'caret' }), '<para>Before<footnote><para/></footnote> the list.</para>')) {
    await worked('typed in it', () => editor.insert('Read at the foot.'), '<footnote><para>Read at the foot.</para></footnote>');
    const noted = editor.description.pages.findIndex(page => (page.notes ?? []).length > 0);
    const words = editor.description.pages.flatMap((page, p) => page.ops.filter(op => op[0] === 'text' && op[6] === 'foot.').map(op => ({ p, op })));
    check(words.length === 1, `the text of the footnote is on the pages ${words.length} times`);
    if (noted < 0) footed = 'NO footnote at the foot of a page was held: this engine sets none there';
    else if (words.length === 1) {
      const { p, op } = words[0], page = editor.description.pages[p];
      const called = page.ops.find(o => o[0] === 'text' && o[6].startsWith('Before'));
      check(p === noted && called !== undefined && op[2] > called[2] && page.ops.every(o => o[0] !== 'text' || o[2] <= op[2] || o[2] > 780000),
        'the footnote is not the last of the text of the page that calls it');
      check((page.calls ?? []).length === 1 && page.calls[0][0] === page.notes[0][0], `the page does not say where its footnote is called: ${JSON.stringify(page.calls)}`);
      // a click in it puts the caret into it, and what is typed is its text
      await caret(para, 2);
      check(await editor.click(p, op[1] + 1000, op[2] - 2000) !== false && await core.name(await core.parent((await core.kept(1)).holder)) === 'footnote',
        `a click on a footnote at the foot of the page puts the caret into ${await core.name((await core.kept(1)).holder)}`);
      await worked('typed into the footnote at the foot', () => editor.insert('x'));
      check(/<footnote><para>[^<]*x[^<]*<\/para><\/footnote>/.test(await xml()), 'what is typed at the foot of the page is not in the footnote');
      footed = 'a footnote came in, was typed into at the foot of its page and clicked into there';
    }
  }
  await back('a footnote');
  const figure = await core.parent(await saying('A picture with a title'));
  await worked('a figure said to be German', () => editor.set_attribute_of(figure, 'xml:lang', 'de'));
  check(lines_shown().some(line => line.includes('Abbildung 3.1. A picture with a title')), 'a figure said to be German has the German word');
  await back('a language');
  await caret(para, 3);
  const section = await core.parent(para);
  await editor.go_between(section, await core.offset(para) + 1);
  await worked('the Enter key between two elements', () => editor.enter(), '<para>Before the list.</para><para/><itemizedlist>');
  await worked('typed in it', () => editor.insert('Typed there.'), '<para>Typed there.</para><itemizedlist>');
  await back('the Enter key between two elements');
}

// ---- the catalogue: whatever the document type takes comes in and is set ----
let came = 0;
const stayed = [];
let indexed = 0;
{
  const para = await saying('Before the list.');
  const fill = required => Object.fromEntries(required.map(name => [name, name === 'linkend' || name === 'endterm' || name === 'startref' || name === 'otherterm' || name === 'zone' || name === 'linkends' || name === 'arearefs' ? 'picture' : name === 'cols' ? '1' : 'x']));
  // behind a paragraph of a section: the blocks; at the caret in a paragraph: what stands in a line
  for (const [where, said] of [[{ node: para, side: 'behind' }, 'behind a paragraph'], ['caret', 'at the caret in a paragraph']]) {
    await caret(para, 6);
    const offered = await editor.catalogue(where);
    for (const element of offered) {
      await caret(para, 6);
      const what = `${element.name} ${said}`;
      let taken = false;
      try {
        taken = element.made ? await editor.make(element.name, { where, attributes: fill(element.required ?? []) })
          : where === 'caret' && element.text ? await editor.mark_named(element.name) : false;
      } catch (error) {
        check(false, `${what}: ${String(error.message).split('\n').slice(0, 3).join(' | ')}`);
      }
      if (!taken) { stayed.push(element.name); await back(what); continue; }
      came++;
      await round(what, { whole: false });
      // (and what is typed into it, where the caret is in a text)
      try { if (!await editor.between() && await editor.insert('Typed.')) await round(`${what}, typed in it`, { whole: false }); }
      catch (error) { check(false, `${what}, typed in it: ${String(error.message).split('\n').slice(0, 3).join(' | ')}`); }
      await back(what);
    }
  }
  check(came >= 150, `${came} elements of the catalogue came in`);
}

// ---- index terms shown: their parts are edited on the page ----
// A second document, set by a stylesheet over the main one that switches
// index terms on. (The handles say an index term goes as a whole: that is
// right while it is nothing on the page, and here it is not said. And the
// editor is the application's, `exact`: the place kept is the place, so
// what is typed at the beginning of an element without content is in it.)
{
  const over = `<!DOCTYPE style-sheet PUBLIC "-//James Clark//DTD DSSSL Style Sheet//EN" [
<!ENTITY dazy.dsl SYSTEM "dazy.dsl" CDATA DSSSL>
]>
<style-sheet>
<style-specification use="dazy">
<style-specification-body>
(define %show-indexterms% #t)
</style-specification-body>
</style-specification>
<external-specification id="dazy" document="dazy.dsl">
</style-sheet>
`;
  files['/work/dsssl/shown.dsl'] = new TextEncoder().encode(over);
  plain.files.write('/work/dsssl/shown.dsl', files['/work/dsssl/shown.dsl']);
  STYLESHEET = 'dsssl/shown.dsl';
  const parted = { ...handles, atomic: (handles.atomic ?? []).filter(element => element !== 'indexterm') };
  core = new Core(core_module, { cwd: '/work', files: new core_wasi.MemoryFiles(files) });
  editor = new Editor({ core, engine: kept ? new Session(engine_module, options()) : engine, prolog: prolog_of(source), stylesheet: STYLESHEET, declaration: 'xml.dcl', exact: true, ...parted });
  let again = null;
  try { again = await editor.open('docbook.xml'); }
  catch (error) { check(false, `index terms shown: the document is not set: ${String(error.message).split('\n').slice(0, 3).join(' | ')}`); }
  if (again && again.status === 0) {
    for (const element of parted.atomic) await core.protect(2, element);
    original = await file();
    const named = async name => {
      for (let e = 0, n = await core.elements(); e < n; e++) {
        const node = await core.element_node(e);
        if (await core.name(node) === name) return node;
      }
      return -1;
    };
    const says = text => lines_shown().some(line => line.replaceAll(' ', '').includes(text.replaceAll(' ', '')));
    const para = await saying('Before the list.');
    await caret(para, 6);
    await worked('an index term at the caret', () => editor.make('indexterm'));
    // (the least an index term must hold is nothing: its first part comes in the same way)
    if (await named('primary') < 0) {
      await editor.go_between(await named('indexterm'), 0);
      await worked('its first part', () => editor.make('primary'), '<para>Before<indexterm><primary/></indexterm> the list.</para>');
    }
    check(says('Before\u2039\u203a the list.'), 'an index term without a text shows between its marks');
    await worked('typed in it', () => editor.insert('tides'), '<para>Before<indexterm><primary>tides</primary></indexterm> the list.</para>');
    check(says('Before\u2039tides\u203a the list.'), `the index term is not in its line: ${JSON.stringify(lines_shown().find(line => line.includes('Before')))}`);
    // out of the part, and the next one behind it
    await worked('out of the part', () => editor.leave(1), undefined, { whole: false });
    await worked('a second part behind it', () => editor.make('secondary'), '<indexterm><primary>tides</primary><secondary/></indexterm>');
    await worked('typed in it', () => editor.insert('spring'), '<indexterm><primary>tides</primary><secondary>spring</secondary></indexterm>');
    check(says('Before\u2039tides, spring\u203a the list.'), 'the second part stands behind a comma');
    // a click on a part puts the caret into it
    const primary = await named('primary');
    await caret(primary, 2);
    const there = await editor.caret();
    await caret(para, 0);
    check(there && await editor.click(there.page, there.x, there.top + there.height / 2) !== false && (await core.kept(1)).holder === primary,
      `a click on a part of an index term puts the caret into ${await core.name((await core.kept(1)).holder)}`);
    await worked('typed where the click was', () => editor.insert('X'));
    check((await xml()).includes('<primary>tiXdes</primary>'), 'what is typed after the click is in the part, where the click was');
    // a part whose text is taken away goes with it, as every element in a
    // line does; the caret stands in the index term, behind the first part,
    // and the page shows that place
    const secondary = await named('secondary');
    await caret(secondary, 0, 6);
    await worked('the text of a part taken away', () => editor.erase(-1), '<indexterm><primary>tiXdes</primary></indexterm>');
    const between = await editor.between();
    check(between && await core.name(between.holder) === 'indexterm' && between.before === 'primary', `the caret stands behind the first part: ${JSON.stringify(between)}`);
    await worked('a part again where it was', () => editor.make('secondary'), '<primary>tiXdes</primary><secondary/>');
    await worked('typed in it', () => editor.insert('neap'), '<secondary>neap</secondary>');
    check(says('\u2039tiXdes, neap\u203a'), 'and it stands behind its comma');
    await back('an index term');
    indexed = 1;
  } else if (again) check(false, `index terms shown: the document is not opened: status ${again.status}`);
}

const name = `dazy-docbook-sheets${kept ? ' (an engine that keeps)' : ''}`;
if (failures.length > 0) {
  console.log(`${name}: FAIL (${failures.length}${failures.length === LIMIT ? ' or more' : ''} of ${checks} checks)`);
  for (const failure of failures) console.log('  ' + failure);
  process.exit(1);
}
console.log(`${name}: ok -- ${checks} checks in ${rounds} rounds: the headings, lists, terms, a listing, sections, a table, the marks and every element in a line the handles name, references, a note, a language; ${footed}; ${came} elements of the catalogue came in behind a paragraph and at the caret in one, each set by the stylesheets with the caret on its page${stayed.length ? ` (${stayed.length} offered and not made by the editor)` : ''}${indexed ? '; with index terms shown, one came in at the caret and its parts were written, clicked into, taken away and made again on the page' : ''}`);
