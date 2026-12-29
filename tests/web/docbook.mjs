// tests/web/docbook.mjs -- the commands of a hand over a document of
// DocBook's shape (tests/data/docbook.xml), with DocBook's handles
// (app/handles/docbook.json) and pages made as the stylesheets for DocBook
// make theirs (tests/data/docbook.dsl).
//
//   node docbook.mjs <core-dir> <engine-dir> <data-dir> <handles.json> [kept] [<a .dtd>]
//
// Every command is worked through the editor, as a key or a button works
// it. After each one the round is gone: the document is valid; it is
// written as its file; the file is opened in a SECOND core, which reads
// the same document; and the engine sets the file as it was written --
// its pages are the pages the editor shows.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import process from 'node:process';

const [core_dir, engine_dir, root, handles_path] = process.argv.slice(2, 6).map(p => resolve(p));
// 'kept': the editor's engine keeps what it made (dazzle's Session) -- the
// stylesheet read once, the pages one by one, a key set from the pages kept
const kept = process.argv.slice(6).includes('kept');
// A document type named: the document is held against THAT one in place of
// the fixture's -- DocBook as it is declared, some hundred elements, where
// the fixture's has the three dozen the document uses. The document is the
// same but for what DocBook writes otherwise (`shaped`).
const real = process.argv.slice(6).find(given => given.endsWith('.dtd'));
const shaped = text => real === undefined ? text
  : text.replaceAll(' id="', ' xml:id="').replaceAll(' lang="', ' xml:lang="').replaceAll('<math>', '<mathphrase>').replaceAll('</math>', '</mathphrase>');
// (the attributes of an element are said in the order they are declared
// in, which is another in every document type: held in the order of
// their names where the document type is not the fixture's)
const ordered = text => real === undefined ? text
  : text.replace(/<([^\s<>\/!?]+)((?:\s+[^\s=<>\/]+="[^"]*")+)(\s*\/?)>/g, (_, name, attributes, end) => `<${name} ${attributes.trim().match(/[^\s=]+="[^"]*"/g).sort().join(' ')}${end}>`);
if (!handles_path) {
  console.log('usage: node docbook.mjs <core-dir> <engine-dir> <data-dir> <handles.json>');
  process.exit(2);
}
const load = (dir, name) => import(pathToFileURL(join(dir, name)).href);
const { Core } = await load(core_dir, 'core.mjs');
const core_wasi = await load(core_dir, 'wasi.mjs');
const { Engine, Session } = await load(engine_dir, 'engine.mjs');
const engine_wasi = await load(engine_dir, 'wasi.mjs');
const { Editor, prolog_of } = await load(core_dir, 'editor.mjs');

const failures = [];
let checks = 0, rounds = 0;
const check = (held, text) => { checks++; if (!held && failures.length < 12) failures.push(text); };

const files = {};
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.')) continue;
    const path = join(dir, name), s = statSync(path);
    if (s.isDirectory()) walk(path);
    else files['/work/' + relative(root, path)] = readFileSync(path);
  }
})(root);
if (real !== undefined) {
  files['/work/docbook.dtd'] = readFileSync(resolve(real));
  files['/work/docbook.xml'] = new TextEncoder().encode(shaped(new TextDecoder().decode(files['/work/docbook.xml'])));
}
const handles = JSON.parse(readFileSync(handles_path, 'utf8'));
const source = new TextDecoder().decode(files['/work/docbook.xml']);
const core_module = await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm')));
const core = new Core(core_module, { cwd: '/work', files: new core_wasi.MemoryFiles(files) });
const engine_files = new engine_wasi.MemoryFiles(files);
const engine = new Engine(await WebAssembly.compile(readFileSync(join(engine_dir, 'engine.wasm'))),
  { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work', files: engine_files });
const editors = kept
  ? new Session(await WebAssembly.compile(readFileSync(join(engine_dir, 'engine.wasm'))), { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work', files: new engine_wasi.MemoryFiles(files) })
  : engine;
const editor = new Editor({ core, engine: editors, prolog: prolog_of(source), stylesheet: 'docbook.dsl', declaration: 'xml.dcl', ...handles });
const opened = await editor.open('docbook.xml');
if (opened.status !== 0) {
  console.log(`dazy-docbook: FAIL -- docbook.xml is not opened: status ${opened.status}\n${opened.messages}`);
  process.exit(1);
}
const ATOMIC = 2;
for (const element of handles.atomic ?? []) await core.protect(ATOMIC, element);

// ---- what is asked ----
const text = new TextDecoder();
const xml = () => core.xml();
const file = async () => text.decode(await core.file_bytes(0));
// the element whose own text is this
async function saying(said) {
  for (let e = 0, n = await core.elements(); e < n; e++) {
    const node = await core.element_node(e);
    if (await core.own_text(node) === said) return node;
  }
  throw new Error(`no element says ${JSON.stringify(said)}`);
}
// the caret into an element, before the character `at` of its own text
async function caret(said, at = 0, to = at) {
  const node = typeof said === 'number' ? said : await saying(said);
  await core.keep(0, node, at, true);
  await core.keep(1, node, to, true);
  return node;
}
// with an engine that keeps: how often the pages of keys set from what it
// kept were those of the whole document, and how often not before it was set
let loose_same = 0, loose_other = 0;
// how often a command left the caret in an element without content
let hollow_seen = 0;
// the pages of a text, as the engine sets it
async function pages_of(name, content) {
  engine_files.write('/work/' + name, content);
  const { status, stderr } = await engine.run(['-t', 'canvas', '--origins', '-o', name + '.json', '-d', 'docbook.dsl', 'xml.dcl', name]);
  if (status !== 0 || stderr) throw new Error(`the engine did not set ${name}: status ${status}\n${stderr.split('\n').slice(0, 6).join('\n')}`);
  return engine_files.text('/work/' + name + '.json');
}
// The round: valid, written, read by a second core as the same document,
// and the file's pages are the pages shown.
async function round(what, at_once = false) {
  rounds++;
  check(await core.valid(), `${what}: the document is not valid`);
  const written = await file();
  const second = new Core(core_module, { cwd: '/work', files: new core_wasi.MemoryFiles({ ...files, '/work/docbook.xml': new TextEncoder().encode(written) }) });
  const again = await second.open('docbook.xml', { declaration: 'xml.dcl' });
  const same = again.status === 0 && await second.xml() === await xml();
  check(same, `${what}: the file written is not read as the document${again.status ? ` (status ${again.status}: ${again.messages})` : ''}`);
  if (!same && failures.length < 3) failures.push(written);
  let shown = JSON.stringify({ ...editor.description, version: 1 });
  const of_file = JSON.stringify(JSON.parse(await pages_of('written.xml', written)));
  // (pages of keys set from what the engine kept: what the stylesheet
  // makes of the text as it is now comes with the whole document set)
  if (editor.loose) {
    if (shown === of_file) loose_same++; else loose_other++;
    // (`at_once`: what this step changed is shown nowhere else, so the
    // pages are to be those of the whole document before it is set)
    if (at_once) check(shown === of_file, `${what}: not on the pages before the whole document is set`);
    await editor.settle();
    shown = JSON.stringify({ ...editor.description, version: 1 });
  }
  check(shown === of_file, `${what}: the pages of the file written are not the pages shown`);
  // (a command that leaves the caret in an element without content: the
  // page shows it there -- an item that just came in, behind its bullet)
  const focus = await core.kept(1);
  if (focus && !await editor.between() && (await core.edge(focus.holder, focus.at, true)).kind === 2 && (await core.edge(focus.holder, focus.at, false)).kind === 2) {
    hollow_seen++;
    check(await editor.caret() !== null, `${what}: the caret is in ${await core.name(focus.holder)}, which has no content, and the page shows none`);
  }
  return written;
}
// a command, and the round behind it
async function worked(what, command, expected, at_once = false) {
  const taken = await command();
  check(taken, `${what}: not taken`);
  const written = await round(what, at_once);
  if (expected !== undefined) {
    const now = await xml();
    check(ordered(now).includes(ordered(shaped(expected))), `${what}: the document has no ${shaped(expected)}`);
  }
  return written;
}
const original = await file();
check(original === source, 'the file is written as it was read');
await round('opened');

// ---- a heading ----
{
  // a heading is a paragraph of the page: the line of its section's paragraph that the title has its place in
  const title = await saying('A section in a section');
  const lines = editor.geometry.block_lines.get(await core.element_index(title)) ?? [];
  check(lines.length === 1, `the heading of a section is a paragraph of ${lines.length} lines`);
  // the Enter key in it: what stands behind the caret is the paragraph under it
  await caret(title, 9);
  const written = await worked('the Enter key in a heading', () => editor.enter(), '<title>A section</title><para> in a section</para><para>Its only paragraph.</para>');
  check(written.includes('<title>A section</title>\n        <para> in a section</para>\n'), 'the paragraph under a heading is a line of its own in the file');
  await worked('taken back', () => editor.undo());
  check(await file() === original, 'the Enter key in a heading, taken back: the file as it was');
}

// ---- lists whose items hold paragraphs ----
{
  await caret('Before the list.', 3);
  check((await editor.lists_now()).bullets === false, 'a plain paragraph is in no list');
  let written = await worked('a paragraph into a list', () => editor.toggle_list('bullets'),
    '<itemizedlist><listitem><para>Before the list.</para></listitem><listitem><para>The first item.</para></listitem>');
  check(written.includes('      <itemizedlist>\n        <listitem>\n          <para>Before the list.</para>\n        </listitem>\n        <listitem>\n          <para>The first item.</para>'),
    'an item that comes in is written as the items beside it are: a line for its tags, its paragraph one step further in');
  check((await editor.lists_now()).bullets === true && (await editor.lists_now()).numbers === false, 'the paragraph is in a list of bullets');
  await worked('and out of it', () => editor.toggle_list('bullets'));
  check(await file() === original, 'a paragraph into a list and out of it: the file as it was');
  // the Enter key in an item: a new item
  await caret('The first item.', 9);
  await worked('the Enter key in an item', () => editor.enter(), '<listitem><para>The first</para></listitem><listitem><para> item.</para></listitem>');
  // ... at the end of an item an empty one, and in that the list ends
  await caret(' item.', 6);
  await worked('the Enter key at the end of an item', () => editor.enter(), '<listitem><para> item.</para></listitem><listitem><para/></listitem>');
  {
    // the item that came in has nothing but its bullet, which the rule of
    // the item sets with its first paragraph in a mode: the caret stands
    // behind the bullet, in the bullet's line, and a click there finds it
    const shown = await editor.caret(), item = (await core.kept(1)).holder;
    const line = shown && editor.geometry.lines.find(l => l.page === shown.page && l.top === shown.top && l.empty !== undefined);
    check(!!line && line.width > 0 && shown.x === line.x + line.width && shown.height === line.height,
      `the caret in an item that came in is behind its bullet, as high as its line: ${JSON.stringify(shown)}`);
    await caret(' item.', 2);
    check(!!line && await editor.click(line.page, line.x + line.width + 20000, line.top + line.height / 2) && (await core.kept(1)).holder === item,
      'a click behind the bullet of an item without content is in its paragraph');
    await caret(item, 0);
  }
  await worked('the Enter key in an item without content', () => editor.enter(), '<listitem><para> item.</para></listitem></itemizedlist><para/><itemizedlist><listitem><para>The second item');
  await worked('typed there', () => editor.insert('Between two lists.'), '</itemizedlist><para>Between two lists.</para><itemizedlist>');
  // the Backspace key at the beginning of an item's first paragraph: a plain paragraph
  await caret('The second item, of two paragraphs.', 0);
  await worked('the Backspace key at the beginning of an item', () => editor.erase(-1),
    '<para>Between two lists.</para><para>The second item, of two paragraphs.</para><para>Its second paragraph.</para><orderedlist>');
  for (let i = 0; i < 5; i++) await editor.undo();
  await round('five commands taken back');
  check(await file() === original, 'taken back: the file as it was');
  // an item into a list in the item before it (the Tab key), and out again
  await caret('The second item, of two paragraphs.', 4);
  check(await editor.in_item(), 'the caret is in an item');
  await worked('an item one deeper', () => editor.item_level(1),
    '<listitem><para>The first item.</para><itemizedlist><listitem><para>The second item, of two paragraphs.</para>');
  await worked('and less deep again', () => editor.item_level(-1));
  check(await xml() === await (async () => { await editor.undo(); await editor.undo(); return xml(); })(), 'deeper and less deep: the document as it was');
  await round('taken back');
  // numbers for bullets
  await caret('The first item.', 0);
  await worked('an item of bullets into a list of numbers', () => editor.toggle_list('numbers'),
    '<orderedlist><listitem><para>The first item.</para></listitem></orderedlist><itemizedlist><listitem><para>The second item');
  await worked('taken back', () => editor.undo());
}

// ---- text that keeps its lines ----
{
  const listing = await saying('(define (twice )\r\n  (* 2 ))   ; two blanks before, three behind');
  // (behind the closing parenthesis of its first line: an element is one place)
  await caret(listing, 17);
  const written = await worked('the Enter key in a listing', () => editor.enter());
  await worked('typed there', () => editor.insert('  ; doubled'));
  check((await file()).includes('<replaceable>x</replaceable>)\n  ; doubled\n  (* 2 <replaceable>x</replaceable>))   ; two blanks'), 'the Enter key in a listing is the end of a line in the file, and blanks are blanks');
  check(written.length === original.length + 1, 'one line end more');
  await editor.undo(); await editor.undo();
  check(await file() === original, 'taken back: the file as it was');
}

// ---- a step of the caret ----
{
  // a paragraph broken into lines and indented in its file: the white space is one step
  const para = await saying('A paragraph with , with\r\n      , with a\r\n       and a reference to .\r\n      It is broken into lines in its file, and indented.');
  await caret(para, 24);
  await editor.step(1);
  check((await core.kept(1)).at === 32, `a step over the end of a line and its indentation ends at ${(await core.kept(1)).at}`);
  await worked('the Backspace key behind the indentation', () => editor.erase(-1));
  check((await core.own_text(para)).startsWith('A paragraph with , with, with a'), 'takes the white space as one');
  await worked('taken back', () => editor.undo());
  check(await file() === original, 'taken back: the file as it was');
  // A line end with nothing behind it (a file that is not indented) is two
  // units of the text, and a step back over it crosses a line feed as a
  // step out of the paragraph does. The Backspace key behind one takes the
  // line end: the first paragraph of an item stays in its list, a heading
  // keeps its section, a term its entry.
  for (const [said, at, name, above] of [['The first item.', 3, 'para', 'listitem'], ['A section in a section', 1, 'title', 'sect2'], ['A term', 1, 'term', 'varlistentry']]) {
    const node = await saying(said);
    await core.group();
    check(await core.replace_text(node, at, at + 1, '\r\n', true), `a line end into "${said}"`);
    await editor.set();
    const broken = await xml();
    await caret(node, at + 2);
    await worked(`the Backspace key behind a line end in "${said}"`, () => editor.erase(-1));
    const still = await core.in_document(node);
    check(still && await core.name(node) === name && await core.name(await core.parent(node)) === above && await core.own_text(node) === said.slice(0, at) + said.slice(at + 1),
      `the Backspace key behind a line end in "${said}" takes the line end and nothing else: ${still ? `${await core.name(node)} in ${await core.name(await core.parent(node))} says ${JSON.stringify(await core.own_text(node))}` : `the ${name} is gone`}`);
    await editor.undo();
    check(await xml() === broken, `... taken back: the line end in "${said}" again`);
    // ... and where the paragraph does begin, the key is what it was
    await caret(node, 0);
    await worked(`the Backspace key at the beginning of "${said}", which has a line end in it`, () => editor.erase(-1));
    check(!await core.in_document(node) || await core.name(await core.parent(node)) !== above, `the Backspace key at the beginning of "${said}" leaves it in its ${above}`);
    await editor.undo(); await editor.undo();
    await round('taken back');
    check(await file() === original, `a line end in "${said}", taken back: the file as it was`);
  }
}

// ---- sections ----
{
  // a paragraph in the middle of a chapter's text: the heading of a first section, to the section that is there
  const para = (await caret('What a note says is a paragraph in it.', 0), await saying('Before the list.'));
  await caret(para, 3);
  check(await editor.in_section(), 'the caret is in a section');
  // in a section: a section on its level, which takes what followed the paragraph -- but not where that leaves the first with its heading alone
  let written = await worked('a paragraph the heading of a section', () => editor.section(),
    '<sect1 id="lists"><title>Lists, whose items hold paragraphs</title><sect2><title>Before the list.</title><itemizedlist>');
  check(written.includes('      <sect2>\n        <title>Before the list.</title>\n        <itemizedlist>\n'), 'a section that comes in is written as the sections beside it are');
  // the Backspace key at the beginning of its heading: a paragraph again
  await caret('Before the list.', 0);
  await worked('the Backspace key at the beginning of a heading', () => editor.erase(-1), '<para>Before the list.</para><itemizedlist>');
  check(await file() === original, 'a heading out of a paragraph and a paragraph out of the heading: the file as it was');
  // the second paragraph of the section in a section: a section behind it, on its level
  await caret('Its only paragraph.', 0);
  await worked('the Enter key at the beginning of a paragraph', () => editor.enter());
  await editor.step(-1);
  await worked('typed in the empty one', () => editor.insert('Its first.'), '<para>Its first.</para><para>Its only paragraph.</para>');
  await caret('Its only paragraph.', 4);
  await worked('a paragraph the heading of a section behind the one it is in', () => editor.section(),
    '<sect2 id="deeper"><title>A section in a section</title><para>Its first.</para></sect2><sect2><title>Its only paragraph.</title><para/></sect2></sect1>');
  // the Enter key at the end of that heading: on into the empty paragraph that came with it -- no second one
  {
    const with_one = await xml();
    await caret('Its only paragraph.', 19);
    check(await editor.enter() && await xml() === with_one && await core.name((await core.kept(1)).holder) === 'para' && (await core.kept(1)).at === 0 && !await editor.selected(),
      'the Enter key at the end of a heading goes into the empty paragraph under it');
  }
  // ... one deeper: the last section in the one before it; and out again
  await worked('a section one deeper', () => editor.section_level(1),
    '<para>Its first.</para><sect3><title>Its only paragraph.</title><para/></sect3></sect2></sect1>');
  await worked('and less deep', () => editor.section_level(-1), '<para>Its first.</para></sect2><sect2><title>Its only paragraph.</title><para/></sect2></sect1>');
  await worked('and once more: a section of the chapter', () => editor.section_level(-1), '</sect2></sect1><sect1><title>Its only paragraph.</title><para/></sect1></chapter>');
  check(!await editor.section_level(-1), 'a section of a chapter is in no section');
  for (let i = 0; i < 6; i++) await editor.undo();
  await round('taken back');
  check(await file() === original, 'sections taken back: the file as it was');
  // a section a reference points to does not go
  await caret('Lists, whose items hold paragraphs', 0);
  check(!await editor.erase(-1) && await file() === original, 'the heading of a section a reference points to stays a heading');
}

// ---- a table as CALS has it ----
{
  await caret('A paragraph.', 2);
  check(await editor.in_table(), 'the caret is in a table');
  // The stylesheet makes the cells in the rule of the row: a cell is a paragraph of the page all the same, and the cells
  // of a row stand side by side
  const cell = await core.element_index(await saying('A paragraph.'));
  check((editor.geometry.block_lines.get(cell) ?? []).length === 1, 'a cell the rule of its row makes is a paragraph of the page');
  const row = editor.geometry.row_of.get(cell);
  check(row !== undefined && row.cells.length === 2 && row.cells[1].element === cell, `the cells of a row are known to stand side by side: ${JSON.stringify(row?.cells)}`);
  check(editor.geometry.rows.length === 3, `the table has ${editor.geometry.rows.length} rows on the page`);
  let written = await worked('a column behind the second', () => editor.insert_column(1),
    '<tgroup cols="3"><colspec colname="c1" colwidth="1*"/><colspec colname="c2" colwidth="2*"/><colspec colwidth="2*"/><thead><row><entry>Element</entry><entry>What it is</entry><entry/></row></thead>');
  check(written.includes('            <entry>What it is</entry>\n            <entry/>\n          </row>'), 'a cell that comes in is a line of its own in the file');
  await worked('and gone', () => editor.undo());
  await worked('a row under the first of the body', () => editor.insert_row(1), '<entry>A paragraph.</entry></row><row><entry/><entry/></row>');
  await worked('the Tab key', () => editor.tab(1));
  // (a row of cells without content: the paragraph the rule of the row set is where its first cell shows)
  check(await editor.caret() !== null, 'the caret shows in the first cell of a row that has nothing in it yet');
  await worked('typed in its first cell', () => editor.insert('row'), '</row><row><entry>row</entry><entry/></row>');
  await worked('the row gone', () => editor.delete_row());
  // the Enter key in a cell: two paragraphs in it; and in one of those, as in any paragraph
  await caret('A paragraph.', 2);
  await worked('the Enter key in a cell', () => editor.enter(), '<entry><para>A </para><para>paragraph.</para></entry>');
  await worked('and in a paragraph of a cell', () => editor.enter(), '<entry><para>A </para><para/><para>paragraph.</para></entry>');
  for (let i = 0; i < 5; i++) await editor.undo();
  await round('taken back');
  check(await file() === original, 'taken back: the file as it was');
  // a table comes in
  await caret('Before the list.', 0);
  written = await worked('a table of two rows and three columns', () => editor.insert_table(2, 3),
    '<para>Before the list.</para><informaltable><tgroup cols="3"><tbody><row><entry/><entry/><entry/></row><row><entry/><entry/><entry/></row></tbody></tgroup></informaltable><itemizedlist>');
  check(written.includes('      <informaltable>\n        <tgroup cols="3">\n          <tbody>\n            <row>\n              <entry/>\n'), 'a table that comes in is written in lines, each element one step further in');
  check(await editor.caret() !== null, 'the caret shows in the first cell of a table that came in');
  await worked('typed in its first cell', () => editor.insert('one'), '<tbody><row><entry>one</entry><entry/>');
  await editor.undo(); await editor.undo();
  check(await file() === original, 'taken back: the file as it was');
}

// ---- marks ----
{
  // bold is emphasis told by its role; italic is emphasis without one --
  // and a text has both, one emphasis in the other, each switched by itself
  const para = await saying('Before the list.');
  const both = '<para><emphasis><emphasis role="strong">Before</emphasis></emphasis> the list.</para>';
  const bold = '<para><emphasis role="strong">Before</emphasis> the list.</para>', italic = '<para><emphasis>Before</emphasis> the list.</para>';
  const marks = async () => { const now = await editor.marks_now(); return `${now.bold ? 'bold' : '-'} ${now.italic ? 'italic' : '-'}`; };
  await caret(para, 0, 6);
  check(await marks() === '- -', 'plain text has no mark');
  await worked('bold', () => editor.toggle('bold'), bold);
  check(await marks() === 'bold -', `emphasis with the role is bold and not italic: ${await marks()}`);
  await worked('italic over it: both', () => editor.toggle('italic'), both);
  check(await marks() === 'bold italic', `an emphasis in an emphasis with the role is bold and italic: ${await marks()}`);
  await worked('bold off, by itself', () => editor.toggle('bold'), italic);
  check(await marks() === '- italic', `emphasis without the role is italic and not bold: ${await marks()}`);
  // (whichever came first: the one without the role is the outer one)
  await worked('bold over italic: the same two elements as italic over bold', () => editor.toggle('bold'), both);
  await worked('italic off, by itself', () => editor.toggle('italic'), bold);
  check(await marks() === 'bold -', `bold stays where italic went: ${await marks()}`);
  await worked('and bold off', () => editor.toggle('bold'), '<para>Before the list.</para>');
  // one thing to take back, each of them
  for (const [was, state] of [[bold, 'bold -'], [both, 'bold italic'], [italic, '- italic'], [both, 'bold italic'], [bold, 'bold -']]) {
    await editor.undo();
    check((await xml()).includes(was) && await marks() === state, `a mark switched is one thing to take back: ${(await xml()).match(/<para>[^/]*Before.*? the list\.<\/para>/)} ${await marks()}, not ${was}`);
  }
  await editor.undo();
  check(await file() === original, 'taken back: the file as it was');
  // a selection that is partly one of them: what has it keeps it, the
  // rest gets it, and the other mark is not touched
  await caret(para, 0, 6);
  await worked('italic', () => editor.toggle('italic'), italic);
  {
    const emphasis = await saying('Before');
    await core.keep(0, emphasis, 3, true);
    await core.keep(1, para, 5, true);
    check(await marks() === '- -', `a selection partly italic is not italic: ${await marks()}`);
    await worked('bold over text that is partly italic', () => editor.toggle('bold'),
      '<para><emphasis>Bef<emphasis role="strong">ore</emphasis></emphasis><emphasis role="strong"> the</emphasis> list.</para>');
    check(await marks() === 'bold -', `all of it is bold, a part italic: ${await marks()}`);
    await worked('italic over it: the part that was not', () => editor.toggle('italic'),
      '<para><emphasis>Bef<emphasis role="strong">ore the</emphasis></emphasis> list.</para>');
    check(await marks() === 'bold italic', `all of it is both: ${await marks()}`);
    await worked('bold off over it', () => editor.toggle('bold'), '<para><emphasis>Before the</emphasis> list.</para>');
    check(await marks() === '- italic', `italic stays: ${await marks()}`);
    await editor.undo();
    // copied, both go out; put in, both come in -- and what comes in with one has one
    const copied = await editor.copy_rich();
    check(JSON.stringify(copied.map(p => p.runs)) === JSON.stringify([[{ text: 'ore the', marks: ['italic', 'bold'] }]]) || JSON.stringify(copied.map(p => p.runs)) === JSON.stringify([[{ text: 'ore the', marks: ['bold', 'italic'] }]]),
      `text that is bold and italic is copied as ${JSON.stringify(copied.map(p => p.runs))}`);
    check(/<b><i>ore the<\/i><\/b>|<i><b>ore the<\/b><\/i>/.test(await editor.copy_html()), `... as HTML: ${await editor.copy_html()}`);
    await caret('Its only paragraph.', 3);
    await worked('HTML that is bold and italic put in', () => editor.paste_html('<b><i>both</i></b><i>slanted</i><b>heavy</b>'),
      '<para>Its<emphasis><emphasis role="strong">both</emphasis>slanted</emphasis><emphasis role="strong">heavy</emphasis> only paragraph.</para>');
    await editor.undo();
    for (let i = 0; i < 3; i++) await editor.undo();
    check(await file() === original, 'taken back: the file as it was');
  }
  await caret(para, 0, 6);
  await worked('italic', () => editor.toggle('italic'), italic);
  check(await marks() === '- italic', 'italic');
  await worked('and off', () => editor.toggle('italic'), '<para>Before the list.</para>');
  // ... and in a heading, which is not made by the rule of its title but
  // by the rule of the section, with the title in a mode: an engine that
  // keeps sets the section again for it, not the title by itself
  await caret('A section in a section', 2, 9);
  await worked('italic in a heading', () => editor.toggle('italic'), '<title>A <emphasis>section</emphasis> in a section</title>', true);
  await worked('and taken back', () => editor.undo(), '<title>A section in a section</title>', true);
  // the emphasis the document has with a role is bold
  const strong = await saying('Strong');
  await caret(strong, 1, 4);
  check(await marks() === 'bold -', 'the emphasis the document has with the role "strong" is bold');
  // one of the many: chosen from the list; and a mark in a mark
  await caret(para, 7, 10);
  await worked('a mark of the many', () => editor.toggle('filename'), '<para>Before <filename>the</filename> list.</para>');
  check((await editor.marks_now()).filename === true, 'the selection has it');
  const name = await saying('the');
  await caret(name, 1, 3);
  await worked('a mark in a mark', () => editor.toggle('replaceable'), '<filename>t<replaceable>he</replaceable></filename>');
  await caret(name, 0, 1);
  check(!await editor.toggle('keycap'), 'a mark the document does not take in another is not laid');
  for (let i = 0; i < 4; i++) await editor.undo();
  check(await file() === original, 'taken back: the file as it was');
}

// ---- lists from the clipboard ----
{
  // what a clipboard calls bullets and numbers are DocBook's lists, whose
  // items hold their paragraphs: the first paragraph put in goes on in
  // the paragraph of the caret, an item behind it is a list, an item
  // behind an item the next item, a list of the other kind a list of its
  // own, and a paragraph behind them a paragraph
  await caret('Before the list.', 16);
  await worked('lists put in behind text', () => editor.paste_html('<p>More.</p><ul><li>one</li><li>two</li></ul><ol><li>three</li></ol><p>plain</p>'),
    '<para>Before the list.More.</para><itemizedlist><listitem><para>one</para></listitem><listitem><para>two</para></listitem></itemizedlist><orderedlist><listitem><para>three</para></listitem></orderedlist><para>plain</para><itemizedlist>');
  check(await editor.undo() && await file() === original, 'taken back in one: the file as it was');
  // ... in an item: an item put in is the next item
  await caret('The first item.', 15);
  await worked('items put in at the end of an item', () => editor.paste_html('<ul><li>And more.</li><li>Another.</li></ul>'),
    '<listitem><para>The first item.And more.</para></listitem><listitem><para>Another.</para></listitem><listitem><para>The second item');
  check(await editor.undo() && await file() === original, 'taken back: the file as it was');
  // ... and a plain paragraph put into an item is a paragraph of that item
  await caret('The first item.', 15);
  await worked('paragraphs put in at the end of an item', () => editor.paste_html('<p>And more.</p><p>Its second.</p>'),
    '<listitem><para>The first item.And more.</para><para>Its second.</para></listitem>');
  check(await editor.undo() && await file() === original, 'taken back: the file as it was');
}

// ---- a reference ----
{
  const targets = editor.targets();
  check(JSON.stringify(targets.map(t => t.id)) === JSON.stringify(['first', 'lists', 'deeper', 'second', 'third', 'picture']), `what a reference may refer to: ${JSON.stringify(targets)}`);
  await caret('Before the list.', 6);
  const written = await worked('a reference placed', () => editor.refer('picture'), '<para>Before<xref linkend="picture"/> the list.</para>');
  check(written.includes('<para>Before<xref linkend="picture"/> the list.</para>'), 'in the file it stands in its line');
  // it shows the title of what it refers to, and goes as a whole
  check(JSON.stringify(editor.description).includes('"pages"') && editor.geometry.lines.some(l => l.paragraph === undefined) === false, 'the page is set with it');
  {
    // It has no character of its own: what the page shows there the
    // stylesheet wrote. A click on that text is beside the reference --
    // and where the editor is told so (`written`) it selects it, as a
    // click on the text of an element that goes as a whole does.
    const behind = await editor.selection();
    let reference = -1;
    for (let e = 0, n = await core.elements(); e < n && reference < 0; e++) if (await core.name(await core.element_node(e)) === 'xref') reference = await core.element_node(e);
    const [box] = await editor.extent(reference);
    check(!!box && box.width > 0, `a reference shows what the stylesheet wrote for it: ${JSON.stringify(box)}`);
    const x = box.x + box.width / 2, y = box.top + box.height / 2;
    check(await editor.click(box.page, x, y) && !await editor.selected() && await editor.atom_at(box.page, x, y) === -1,
      'a click on the text of a reference is a place beside it');
    editor.written = true;
    const picked = await editor.click(box.page, x, y), now = await editor.selection();
    check(picked && await editor.selected() && now.anchor.holder === await core.parent(reference) && now.focus.at === now.anchor.at + 1 && await core.unit(now.anchor.holder, now.anchor.at).then(u => u.node) === reference,
      'told that what is written for an element is that element, a click on the text of a reference selects it');
    check(await editor.atom_at(box.page, x, y) === reference, 'and the element at that point is the reference');
    check(await editor.atom_at(box.page, box.x + box.width + 9000, y) === -1 && await editor.click(box.page, box.x + box.width + 9000, y) && !await editor.selected(),
      'a click behind it is in the text');
    editor.written = false;
    await core.keep(0, behind.anchor.holder, behind.anchor.at, true);
    await core.keep(1, behind.focus.holder, behind.focus.at, true);
  }
  await worked('the Backspace key behind it: it goes as a whole', () => editor.erase(-1), '<para>Before the list.</para>');
  check(!await editor.refer('nowhere'), 'no reference to what is not there');
  await editor.undo(); await editor.undo();
  check(await file() === original, 'taken back: the file as it was');
}

// ---- a list of terms ----
{
  await caret('A term', 6);
  check(await editor.in_entry(), 'the caret is in an entry');
  // the Enter key in a term: on to what is said of it
  await editor.enter();
  const at = await core.kept(1);
  check(await core.own_text(at.holder) === 'What the term means.' && at.at === 0, `the Enter key in a term goes to what is said of it: ${JSON.stringify(at)} in ${await core.name(at.holder)} ${JSON.stringify(await core.own_text(at.holder))}`);
  await worked('an entry behind it', () => editor.entry(), '<para>What the term means.</para></listitem></varlistentry><varlistentry><term/><listitem><para/></listitem></varlistentry>');
  let written = await worked('typed in its term', () => editor.insert('Another term'), '<varlistentry><term>Another term</term><listitem><para/></listitem></varlistentry>');
  check(written.includes('      <varlistentry>\n        <term>Another term</term>\n        <listitem>\n          <para/>\n        </listitem>\n      </varlistentry>\n'), 'an entry that comes in is written as the entries beside it are');
  // the Backspace key at the beginning of a term: its entry goes
  await caret('Another term', 0);
  await worked('the Backspace key at the beginning of a term', () => editor.erase(-1),
    '</variablelist><para>Another term</para><para/><variablelist>');
  for (let i = 0; i < 3; i++) await editor.undo();
  await round('taken back');
  check(await file() === original, 'taken back: the file as it was');
  // a paragraph the term of an entry
  await caret('Before the list.', 0);
  await worked('a paragraph a term', () => editor.entry(), '<variablelist><varlistentry><term>Before the list.</term><listitem><para/></listitem></varlistentry></variablelist>');
  await worked('and a paragraph again', () => editor.leave_entry(), '<para>Before the list.</para><para/><itemizedlist>');
  await editor.undo(); await editor.undo();
  check(await file() === original, 'taken back: the file as it was');
}

// ---- the elements seen: the extent of each, and the catalogue ----
{
  const original = await file();
  // every element: the characters of it that are set lie in its extent,
  // and no character of an element outside it does
  const g = editor.geometry, n = await core.elements();
  let framed = 0, shown = 0;
  for (let e = 0; e < n; e++) {
    const node = await core.element_node(e), span = await core.element_span(node), name = await core.name(node);
    const boxes = await editor.extent(node);
    let set = 0, out = 0, strangers = 0;
    for (const [i, runs] of g.runs) {
      const own = i >= e && i < e + span;
      for (const run of runs) {
        const l = g.lines[run.line];
        if (own) {
          set++;
          if (!boxes.some(b => b.page === l.page && run.xs[0] >= b.x - 1 && run.xs[run.count] <= b.x + b.width + 1 && l.top >= b.top - 1 && l.top + l.height <= b.top + b.height + 1)) out++;
        } else {
          const x = (run.xs[0] + run.xs[run.count]) / 2, y = l.top + l.height / 2;
          if (boxes.some(b => b.page === l.page && x > b.x && x < b.x + b.width && y > b.top && y < b.top + b.height)) strangers++;
        }
      }
    }
    check(out === 0, `the extent of ${name} (${e}): ${out} of its ${set} runs are not in it`);
    check(strangers === 0, `the extent of ${name} (${e}): ${strangers} runs of other elements are in it`);
    check(set === 0 || boxes.length > 0, `${name} (${e}) is set and has no extent`);
    if (boxes.length > 0) shown++;
    if (set > 0) framed++;
  }
  check(framed > 60 && shown >= framed, `few elements have an extent: ${shown} (${framed} with characters) of ${n}`);
  // a reference, whose text the stylesheet writes, has one all the same
  {
    let reference = -1;
    for (let e = 0; e < n && reference < 0; e++) if (await core.name(await core.element_node(e)) === 'xref') reference = await core.element_node(e);
    const boxes = reference < 0 ? [] : await editor.extent(reference);
    check(boxes.length === 1 && boxes[0].width > 0, `a reference has an extent: ${JSON.stringify(boxes)}`);
  }

  // the catalogue: in a paragraph what stands in a line; behind it what
  // stands among paragraphs
  const para = await caret('Before the list.', 6);
  let offered = await editor.catalogue();
  const of = name => offered.find(o => o.name === name);
  // (DocBook's paragraph takes a note, a list, a table: only a paragraph it does not take)
  check(of('emphasis')?.text && of('emphasis')?.made && !of('para') && (real !== undefined || !of('note')), `at the caret in a paragraph: ${offered.map(o => o.name).join(' ')}`);
  // (DocBook itself takes a reference with one of two attributes, which a document type declares as two that may be missing)
  check(of('xref') && (real !== undefined || of('xref').required.join() === 'linkend') && !of('xref').text, `a reference must have what it refers to: ${JSON.stringify(of('xref'))}`);
  const behind = { node: para, side: 'behind' };
  offered = await editor.catalogue(behind);
  check(of('para')?.made && of('note')?.made && of('itemizedlist')?.made && !of('emphasis') && !of('title'), `behind a paragraph: ${offered.map(o => o.name).join(' ')}`);
  // (the fixture's figure and table must hold what the catalogue does not make; DocBook's are made, a figure with its title)
  check(of('figure') && of('informaltable') && (real !== undefined || (!of('figure').made && !of('informaltable').made)), 'a figure and a table are taken there, and not made by the catalogue');
  check((await editor.declared_named('xref')).find(a => a.name === 'linkend')?.refers === true, 'what a reference refers to is declared so');
  // an element comes in with the least it must hold, the caret in it
  let written = await worked('a note behind a paragraph', () => editor.make('note', { where: behind }), '<para>Before the list.</para><note><para/></note>');
  check(await editor.caret() !== null, 'the caret shows in the note');
  written = await worked('typed in it', () => editor.insert('Mind this.'), '<note><para>Mind this.</para></note>');
  check(/\n( +)<para>Before the list\.<\/para>\n\1<note>\n\1  <para>Mind this\.<\/para>\n\1<\/note>\n/.test(written), 'a note that comes in is written in lines, as what stands beside it');
  const note = await core.parent(await saying('Mind this.'));
  check((await editor.extent(note)).length === 1, 'the note has an extent');
  await worked('a list before the note', () => editor.make('orderedlist', { where: { node: note, side: 'before' } }), '<orderedlist><listitem><para/></listitem></orderedlist><note>');
  await worked('typed in its item', () => editor.insert('One.'), '<orderedlist><listitem><para>One.</para></listitem></orderedlist><note>');
  // what takes text is a mark at the caret: over what is typed next ...
  await caret('Before the list.', 6);
  check(await editor.mark_named('keycap'), 'a mark the handles do not name, with nothing selected');
  await worked('typed as that', () => editor.insert('K'), '<para>Before<keycap>K</keycap> the list.</para>');
  // ... and over what is selected
  await caret(para, 0, 6);
  await worked('over what is selected', () => editor.mark_named('subscript'), '<para><subscript>Before</subscript><keycap>K</keycap> the list.</para>');
  // a reference: not without the attribute it must have
  await caret('One.', 4);
  if (real === undefined) check(!await editor.make('xref'), 'a reference without what it refers to is refused');
  check(!await editor.make('xref', { attributes: { linkend: 'nowhere' } }), 'a reference to what is not there is refused');
  await worked('a reference with it', () => editor.make('xref', { attributes: { linkend: 'second' } }), '<para>One.<xref linkend="second"/></para>');
  await worked('typed behind it', () => editor.insert('!'), '<xref linkend="second"/>!</para>');
  // not what the document does not take there
  check(!await editor.make('para'), 'a paragraph in a paragraph is refused');
  check(!await editor.make('chapter', { where: behind }), 'a chapter among paragraphs is refused');
  while (await core.can_undo()) await editor.undo();
  await round('taken back');
  check(await file() === original, 'taken back: the file as it was');
}

// ---- spelling: the language of a part, and what is not looked at ----
{
  const original = await file();
  check(await editor.dictionary('letter.aff', 'letter.dic', 'en') === 0, 'a dictionary for English is read');
  const skipped = new Set(handles.spelling.skip);
  const within = async node => { const names = []; for (let n = node; await core.kind(n) === 1; n = await core.parent(n)) names.push(await core.name(n)); return names; };
  const wrong_words = async () => {
    const out = [];
    for (const m of await editor.misspellings()) {
      await core.keep(0, m.from.holder, m.from.at, true);
      await core.keep(1, m.to.holder, m.to.at, false);
      out.push({ ...m, word: await editor.copy(), within: await within(m.to.holder) });
    }
    return out;
  };
  let wrong = await wrong_words();
  check(wrong.length > 40, `the words the small dictionary has not are named: ${wrong.length}`);
  check(wrong.every(w => w.boxes.length > 0 && w.dictionary === 0), 'each with its boxes on the page and its dictionary');
  const in_skipped = wrong.filter(w => w.within.some(name => skipped.has(name)));
  check(in_skipped.length === 0, `nothing in what is not looked at: ${in_skipped.map(w => `${w.word} in ${w.within[0]}`).join(', ')}`);
  // a paragraph in another language is not looked at ...
  const para = await saying('Before the list.');
  const of_para = list => list.filter(w => w.from.holder === para);
  const before = of_para(wrong).map(w => w.word).join(' ');
  check(before === 'Before list', `the words of a paragraph that are not in the dictionary: ${before}`);
  await worked('a paragraph said to be in another language', () => editor.set_attribute_of(para, real === undefined ? 'lang' : 'xml:lang', 'de'), '<para lang="de">Before the list.</para>');
  wrong = await wrong_words();
  check(of_para(wrong).length === 0, 'a paragraph in a language no dictionary is for is not looked at');
  // ... until there is a dictionary for its language: held against that one
  check(await editor.dictionary('letter.aff', 'letter.dic', 'de-DE') === 0 && await core.spell_count() === 2, 'a second dictionary, for German');
  wrong = await wrong_words();
  check(of_para(wrong).map(w => w.word).join(' ') === before && of_para(wrong).every(w => w.dictionary === 1), 'and its words are held against the dictionary of their language');
  check(wrong.filter(w => w.from.holder !== para).every(w => w.dictionary === 0), 'the rest against the first');
  // a word called right is right in every language
  check(await editor.learn('Before'), 'a word of the user\'s');
  wrong = await wrong_words();
  check(of_para(wrong).map(w => w.word).join(' ') === 'list' && !wrong.some(w => w.word === 'Before'), 'is right wherever it stands');
  await editor.undo();
  await round('taken back');
  check(await file() === original, 'taken back: the file as it was');
}

// ---- between elements: the caret where a tag would stand ----
{
  const tags = b => `${b.before ? `</${b.before}>` : `<${b.within}>`}|${b.behind ? `<${b.behind}>` : `</${b.within}>`}`;
  // from before the first element of the book over one tag at a time, and
  // out of every paragraph behind it: each place between elements has
  // room on a page, a line across it, under the place before it
  const book = await core.element_node(0);
  check(await editor.go_between(book, 0), 'the caret goes before the first element of the book');
  let places = 0, last = null;
  const order = [];
  for (let i = 0; i < 2000; i++) {
    const between = await editor.between();
    if (!between) {
      if (!await editor.leave(1)) break;
      continue;
    }
    places++;
    const shown = await editor.caret();
    check(shown !== null && !!shown.between && shown.height === 0 && shown.width > 0, `the place ${tags(between)} shows on no page`);
    check((await editor.path()).at(-1)?.node === between.holder, `the path at ${tags(between)} does not end with what the caret is in`);
    // (two cells side by side: the place between them is beside the first, not under it)
    const beside = between.within === 'row' && between.before !== '';
    if (shown && last && !beside && (shown.page < last.page || (shown.page === last.page && shown.top < last.top - 1))) order.push(tags(between));
    if (shown && !beside) last = shown;
    // what the document takes there is what it takes before the element behind it
    if (between.behind !== '') {
      const behind = (await core.unit(between.holder, between.at)).node;
      check(JSON.stringify(await editor.catalogue()) === JSON.stringify(await editor.catalogue({ node: behind, side: 'before' })), `the catalogue at ${tags(between)} is not that of the place`);
    }
    if (!await editor.step(1)) break;
  }
  check(places >= 80, `${places} places between elements gone through`);
  check(order.length === 0, `places shown over the place before them: ${order.join(' ')}`);
  const end = await editor.between();
  check(end && end.holder === book && end.behind === '', 'the last of them is the end of the book');

  // out of a paragraph: behind it; and from there before its section
  const para = await caret('Before the list.', 3);
  const sect = await core.parent(para);
  check(await editor.leave(1), 'out of a paragraph');
  let here = await editor.between();
  check(here && here.holder === sect && tags(here) === '</para>|<itemizedlist>', `behind the paragraph: ${here && tags(here)}`);
  check((await editor.standing()).between?.within === 'sect1' && (await editor.reading()).text === '', 'said so to who is told the screen, and no text is read there');
  check(await editor.leave(-1) && tags(await editor.between()) === '</note>|<sect1>', 'and out of the section, before it');
  // the larger step is one over a whole element, a step left or right one over a tag
  check(await editor.paragraph(1) && tags(await editor.between()) === '</sect1>|</chapter>', 'the larger step down goes over the section');
  check(await editor.step(-1) && tags(await editor.between()) === '</sect2>|</sect1>', 'a step left goes into it, over its end tag');
  check(await editor.paragraph(-1) && tags(await editor.between()) === '</itemizedlist>|<sect2>', 'the larger step up over the section in it');
  // a step up or down is one over a tag too, and comes into a paragraph
  // on its last line, or its first, at the x the steps keep
  await caret('Before the list.', 9);
  const kept_x = (await editor.caret()).x;
  check(await editor.leave(1) && await editor.line(-1) && await editor.between() === null && (await core.kept(1)).holder === para, 'a step up from behind a paragraph is into it');
  check((await core.kept(1)).at === 0, `at the x of the place it came from, the beginning of its line: ${(await core.kept(1)).at}`);
  await caret('Before the list.', 9);
  // (a caret put by the test: the x a run of steps kept is of no run now)
  editor.column = null;
  editor.stops = true;
  check(await editor.line(1) && tags(await editor.between()) === '</para>|<itemizedlist>', `with stops a step down out of a paragraph's last line rests behind it: ${tags(await editor.between() ?? { within: 'text', before: '', behind: '' })}`);
  check(await editor.line(-1) && (await core.kept(1)).holder === para && Math.abs((await editor.caret()).x - kept_x) < 1500, 'and a step up from there comes back to where it was, in its line');
  check(await editor.line(-1) && tags(await editor.between()) === '</title>|<para>', 'a step up out of its first line rests before it');
  check(await editor.line(-1) && await core.own_text((await core.kept(1)).holder) === 'Lists, whose items hold paragraphs', 'and the next one is into the heading');
  editor.stops = false;

  // text typed between two elements is no text of the document: refused,
  // and said why (a page narrows what it offers there by it)
  await editor.go_between(sect, await core.offset(para) + 1);
  const refused = await core.refusals();
  check(!await editor.insert('Typed') && await core.refusals() > refused && await file() === original && await editor.between() !== null, 'text typed between a paragraph and a list is refused, and the caret stays');
  // the Enter key begins a paragraph there, and what is typed then is in it
  await worked('the Enter key between two elements', () => editor.enter(), '<para>Before the list.</para><para/><itemizedlist>');
  check(await editor.between() === null, 'the caret is in the paragraph');
  await worked('typed in it', () => editor.insert('Typed there.'), '<para>Typed there.</para><itemizedlist>');
  await editor.undo();
  await editor.undo();
  check(await file() === original, 'taken back: the file as it was');
  // (not where the document takes no paragraph)
  const list = await core.next(para);
  await editor.go_between(list, 1);
  check(!await editor.enter() && await file() === original, 'the Enter key between two items makes nothing');
  // an element of the catalogue comes in there whole, though it takes text
  check((await editor.catalogue()).map(o => o.name).join() === 'listitem', `between two items: ${(await editor.catalogue()).map(o => o.name).join(' ')}`);
  await worked('an item between two items', () => editor.make('listitem'), '</listitem><listitem><para/></listitem><listitem>');
  await editor.undo();

  // the key that erases selects the element beside the caret first, and takes it then
  const second = await saying('Its second paragraph.');
  await editor.go_between(await core.parent(second), await core.offset(second) + 1);
  check(await editor.erase(-1) && await editor.selected() && await file() === original, 'the backspace key behind a paragraph selects it');
  check(await editor.copy() === 'Its second paragraph.', `what is selected: ${JSON.stringify(await editor.copy())}`);
  check((await editor.selection_boxes()).length > 0, 'and the page shows it selected');
  await worked('pressed again', () => editor.erase(-1), '<para>The second item, of two paragraphs.</para><orderedlist>');
  check(tags(await editor.between()) === '</para>|<orderedlist>', 'the caret stands where it stood');
  await editor.undo();
  // (what the document may not lose stays)
  const title = await saying('Lists, whose items hold paragraphs');
  await editor.go_between(sect, 1);
  check(await editor.erase(-1) && !await editor.erase(-1) && await file() === original && await core.in_document(title), 'the heading of a section is selected, and not taken');
  // the key that erases takes an element that says nothing at once: there is nothing to show as selected
  await editor.go_between(sect, await core.offset(para) + 1);
  await editor.make('note');
  await editor.leave(1);
  await editor.leave(1);
  check(tags(await editor.between()) === '</note>|<itemizedlist>', `behind a note without a character: ${tags(await editor.between())}`);
  await worked('the backspace key behind an element that says nothing', () => editor.erase(-1), '<para>Before the list.</para><itemizedlist>');
  check(await file() === original && !await editor.selected() && tags(await editor.between()) === '</para>|<itemizedlist>', 'it is gone, and the caret stands where it stood');
  await editor.undo();
  await editor.go_between(sect, await core.offset(para) + 1);
  check(tags(await editor.between()) === '</para>|<note>', `before it: ${tags(await editor.between())}`);
  await worked('and the key that erases forward before it', () => editor.erase(1), '<para>Before the list.</para><itemizedlist>');
  await editor.undo();
  await editor.undo();
  check(await file() === original, 'taken back: the file as it was');
  // an element taken out as a whole: one that came in without content, and not one the document cannot lose
  await editor.go_between(sect, await core.offset(para) + 1);
  await editor.enter();
  const bare = (await core.kept(1)).holder;
  await worked('an element without content taken out', () => editor.erase_element(bare), '<para>Before the list.</para><itemizedlist>');
  check(await file() === original && tags(await editor.between()) === '</para>|<itemizedlist>', 'the file as it was, the caret where the element stood');
  await caret('Before the list.', 3);
  check(!await editor.erase_element(title) && await core.in_document(title) && !await editor.selected() && (await core.kept(1)).at === 3, 'a heading is not taken out, and the caret stays where it was');
  await editor.undo();
  await editor.undo();
  // an element selected as a whole, and elements one after the other with the Shift key
  const note = await core.parent(await saying('A note'));
  check(await editor.select_element(note) && (await editor.copy()).startsWith('A note') && tags(await editor.between()) === '</para>|<note>', 'a note selected as a whole, the caret before it');
  await editor.go_between(sect, 1);
  check(await editor.line(1, { extend: true }) && await editor.line(1, { extend: true }), 'two steps down with the Shift key');
  check((await editor.copy()).startsWith('Before the list.\nThe first item.'), `select a paragraph and the list behind it: ${JSON.stringify((await editor.copy()).slice(0, 40))}`);
  await worked('and the key that erases takes both', () => editor.erase(-1), '<title>Lists, whose items hold paragraphs</title><sect2');
  await editor.undo();
  await round('taken back');
  check(await file() === original, 'taken back: the file as it was');

  // AROUND ELEMENTS: an element selected as a whole goes into a new
  // element -- what the document takes around it there is asked of the
  // DTD -- and the new one is selected
  check(await editor.elements_selected() === null, 'nothing is selected as a whole');
  check(await editor.select_element(para), 'a paragraph selected as a whole');
  let picked = await editor.elements_selected();
  check(picked && picked.holder === sect && picked.to - picked.from === 1 && picked.first === 'para' && picked.last === 'para', `the paragraph is what is selected: ${JSON.stringify(picked)}`);
  let around = await editor.wrappers();
  // (in the fixture nothing else; DocBook has more that holds a paragraph -- and a section is not among it)
  const note_only = list => real === undefined ? list.map(w => w.name).join() === 'note' : list.some(w => w.name === 'note') && !list.some(w => w.name === 'sect2' || w.name === 'para');
  const laid_by = (list, name) => list.find(w => w.name === name) ?? {};
  check(note_only(around) && laid_by(around, 'note').made && laid_by(around, 'note').before.length === 0 && laid_by(around, 'note').behind.length === 0, `a note can be laid around a paragraph of a section, and nothing else: ${JSON.stringify(around)}`);
  check(!await editor.wrap_in('sect2') && await file() === original, 'a section is not laid around the paragraph alone');
  await worked('a note around the paragraph', () => editor.wrap_in('note'), '<note><para>Before the list.</para></note><itemizedlist>', true);
  picked = await editor.elements_selected();
  check(picked && picked.first === 'note' && picked.to - picked.from === 1 && tags(await editor.between()) === '</title>|<note>', `the note is selected, the caret before it: ${JSON.stringify(picked)}`);
  // ... and its tags go again: what it held stands there, selected
  const laid = await core.parent(para);
  await worked('its tags taken away', () => editor.unwrap_element(laid), '<title>Lists, whose items hold paragraphs</title><para>Before the list.</para><itemizedlist>', true);
  picked = await editor.elements_selected();
  check(picked && picked.first === 'para' && picked.to - picked.from === 1, `the paragraph is selected again: ${JSON.stringify(picked)}`);
  await editor.undo();
  await editor.undo();
  check(await file() === original, 'both taken back: the file as it was');
  // the paragraph and the list behind it: a section, which comes with its
  // title -- and the caret is in the title
  await editor.go_between(sect, 1);
  await editor.line(1, { extend: true });
  await editor.line(1, { extend: true });
  around = await editor.wrappers();
  check((real === undefined ? around.map(w => w.name).join() === 'sect2' : !around.some(w => w.name === 'sect1' || w.name === 'sect3')) && laid_by(around, 'sect2').made && laid_by(around, 'sect2').before.join() === 'title' && laid_by(around, 'sect2').behind.length === 0, `a section can be laid around the paragraph and the list, with a title: ${JSON.stringify(around)}`);
  await worked('a section around both', () => editor.wrap_in('sect2'), '<sect2><title/><para>Before the list.</para><itemizedlist>');
  check(await editor.between() === null && await core.name((await core.kept(1)).holder) === 'title' && !await editor.selected(), 'the caret is in the title that came with it');
  await worked('its heading typed', () => editor.insert('Laid around'), '<sect2><title>Laid around</title><para>Before the list.</para>');
  await editor.undo();
  await worked('the section taken back', () => editor.undo(), '<title>Lists, whose items hold paragraphs</title><para>Before the list.</para><itemizedlist>');
  check(await file() === original, 'taken back: the file as it was');
  // one element named, whatever is selected; and what the document does not take
  around = await editor.wrappers({ node: para });
  check(note_only(around), `the same asked of the paragraph by its node: ${JSON.stringify(around)}`);
  // (but DocBook's `info`, which holds a title in the place of one)
  check((await editor.wrappers({ node: title })).map(w => w.name).join() === (real === undefined ? '' : 'info'), 'nothing is laid around the title of a section');
  const deeper = await core.parent(await saying('A section in a section'));
  const refusals = await core.refusals();
  check(!await editor.unwrap_element(deeper) && await core.refusals() > refusals && await file() === original, 'the tags of a section do not go where its title would stand among paragraphs, and it is said why');

  // with `stops` the arrow keys rest between elements on their way out
  // of a paragraph, and go on over one tag at a time
  editor.stops = true;
  await caret('Before the list.', 16);
  const walked = [];
  for (let i = 0; i < 4; i++) { check(await editor.step(1), 'a step right out of a paragraph'); const b = await editor.between(); walked.push(b ? tags(b) : 'text'); }
  check(walked.join(' ') === '</para>|<itemizedlist> <itemizedlist>|<listitem> <listitem>|<para> text', `the steps from the end of a paragraph into the list behind it: ${walked.join(' ')}`);
  check((await core.kept(1)).at === 0 && await core.own_text((await core.kept(1)).holder) === 'The first item.', 'and the last of them is into the first item');
  check(await editor.step(-1) && tags(await editor.between()) === '<listitem>|<para>', 'a step left out of it rests before it');
  // (a step that extends the selection goes on into the next paragraph, as ever)
  await caret('Before the list.', 16);
  check(await editor.step(1, { extend: true }) && await editor.between() === null && await editor.copy() === '\n', 'with the Shift key the step is over the end of the paragraph');
  // (and the key that erases at the end of a paragraph takes the boundary, not an element)
  await caret('The second item, of two paragraphs.', 35);
  await worked('the key that erases at the end of a paragraph', () => editor.erase(1), '<para>The second item, of two paragraphs.Its second paragraph.</para>');
  await editor.undo();
  check(await file() === original, 'taken back: the file as it was');
  editor.stops = false;

  // the structure, level by level
  const levels = await core.children(0);
  check(levels.length === 1 && levels[0].name === 'book' && levels[0].holds && levels[0].begins === "A book of DocBook's shape", `the document holds its one element: ${JSON.stringify(levels)}`);
  const in_sect = await core.children(sect);
  check(in_sect.map(c => c.name).join() === 'title,para,itemizedlist,sect2' && in_sect[1].text && !in_sect[1].holds && in_sect[2].begins === 'The first item.', `the elements of a section: ${JSON.stringify(in_sect)}`);
}

// ---- DocBook as it is declared: titles that must be there, attributes that must be given ----
if (real !== undefined) {
  const original = await file();
  const chapter_title = await saying('Paragraphs and what is in them'), chapter = await core.parent(chapter_title);
  // a chapter, a figure, an example come in with their title, and the caret is in it
  await worked('a chapter behind a chapter', () => editor.make('chapter', { where: { node: chapter, side: 'behind' } }), '</chapter><chapter><title/></chapter><chapter xml:id="second">');
  check(await core.name((await core.kept(1)).holder) === 'title' && await editor.between() === null, 'the caret is in the title a chapter came with');
  await worked('its title typed', () => editor.insert('New'), '<chapter><title>New</title></chapter>');
  await worked('the Enter key in it: a paragraph under the heading', () => editor.enter(), '<chapter><title>New</title><para/></chapter>');
  await worked('typed there', () => editor.insert('Text.'), '<chapter><title>New</title><para>Text.</para></chapter>');
  const para = await saying('Before the list.');
  for (const name of ['figure', 'example']) {
    await worked(`${name === 'figure' ? 'a figure' : 'an example'} behind a paragraph`, () => editor.make(name, { where: { node: para, side: 'behind' } }), `<para>Before the list.</para><${name}><title/><para/></${name}>`);
    check(await core.name((await core.kept(1)).holder) === 'title', `the caret is in the title of the ${name}`);
    await worked('its title typed', () => editor.insert('Named'), `<${name}><title>Named</title><para/></${name}>`);
    check(await editor.enter() && (await xml()).includes(`<${name}><title>Named</title><para/></${name}>`) && await core.name((await core.kept(1)).holder) === 'para', 'the Enter key there: on into the paragraph that came with it');
    await editor.undo();
    await editor.undo();
  }
  // a title that must be there does not go, and it is said what the element must begin with; one that may be missing goes
  let refusals = await core.refusals();
  check(!await editor.erase_element(chapter_title) && await core.refusals() > refusals, 'the title of a chapter does not go');
  let why = await core.refusal();
  check(why.missed && why.missed.takes.includes('title') && await core.name(why.node) === 'chapter', `and it is said that a chapter takes a title there: ${JSON.stringify(why.missed)}`);
  const figure_title = await saying('A picture with a title');
  check(!await editor.erase_element(figure_title) && !await editor.unwrap_element(figure_title), 'nor the title of a figure, nor its tags');
  await worked('the title of a note goes: it may be missing', async () => editor.erase_element(await saying('A note')), '<note><para>What a note says is a paragraph in it.</para></note>');
  await editor.undo();
  // a second title is not offered and not taken; what DocBook has beside a title is
  let offered = await editor.catalogue({ node: chapter_title, side: 'behind' });
  const of = name => offered.find(o => o.name === name);
  check(!of('title') && of('subtitle') && of('titleabbrev') && of('info'), `behind the title of a chapter: ${offered.slice(0, 6).map(o => o.name).join(' ')}`);
  check(!await editor.make('title', { where: { node: chapter_title, side: 'behind' } }), 'a second title is refused');
  // attributes that must be given: said by the catalogue, and the element does not come in without them
  await caret(para, 6);
  offered = await editor.catalogue();
  check(of('anchor')?.required.join() === 'xml:id' && of('footnoteref')?.required.join() === 'linkend' && of('coref')?.required.join() === 'linkend',
    `what must be given for an anchor, a reference to a footnote, to a callout: ${JSON.stringify([of('anchor'), of('footnoteref'), of('coref')].map(o => o?.required))}`);
  check((await editor.declared_named('entrytbl')).find(a => a.name === 'cols')?.required === true && (await editor.declared_named('co')).find(a => a.name === 'xml:id')?.required === true
    && (await editor.declared_named('production')).find(a => a.name === 'xml:id')?.required === true && (await editor.declared_named('synopfragmentref')).find(a => a.name === 'linkend')?.refers === true,
    'and for a table in a cell, a callout, a production, a reference to a part of a synopsis');
  check(!await editor.make('anchor'), 'an anchor without its ID is refused');
  check(!await editor.make('anchor', { attributes: { 'xml:id': 'lists' } }), 'and with the ID of another element');
  await worked('an anchor with an ID of its own', () => editor.make('anchor', { attributes: { 'xml:id': 'here' } }), '<para>Before<anchor xml:id="here"/> the list.</para>');
  check(!await editor.set_attribute_of((await core.children(para)).find(c => c.name === 'anchor')?.node ?? -1, 'xml:id', null), 'the ID an anchor must have is not taken from it');
  // the list that is counted says how, without a word of the document: the document type's defaults
  {
    let list = -1;
    for (let e = 0, n = await core.elements(); e < n && list < 0; e++) if (await core.name(await core.element_node(e)) === 'orderedlist') list = await core.element_node(e);
    check(await core.attribute(list, 'inheritnum') === null && await core.declared_value(list, 'inheritnum') === 'ignore' && await core.declared_value(list, 'continuation') === 'restarts',
      'a counted list says by itself that its numbers begin anew and do not go on those of the list it is in');
  }
  while (await core.can_undo()) await editor.undo();
  await round('taken back');
  check(await file() === original, 'taken back: the file as it was');
}

if (failures.length > 0) {
  console.log(`dazy-docbook: FAIL (${failures.length} of ${checks} checks)`);
  for (const f of failures) console.log('  ' + f);
  process.exit(1);
}
console.log(`dazy-docbook${kept ? ' (an engine that keeps)' : ''}: PASS (${kept ? `the document set whole ${editor.settings} times and ${editor.keys} keys from the pages kept -- their pages those of the whole document ${loose_same} times of ${loose_same + loose_other} before it was set; ` : ''}${checks} checks; ${rounds} times the document valid, written, read by a second core as the same and its file set as the pages shown, ${hollow_seen} times a caret shown in an element without content: a heading, lists whose items hold paragraphs, text that keeps its lines, sections, a table as CALS has it, marks told by an attribute and marks in marks, a reference, a list of terms, the extent of every element, the catalogue, spelling by the language of a part, the caret between elements, elements laid around elements)`);
