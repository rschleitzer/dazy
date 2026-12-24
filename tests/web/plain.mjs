// tests/web/plain.mjs -- a stylesheet made from the document type
// (web/plain.mjs): out of what a document type declares and what it says
// its elements are for, the text of a stylesheet the engine sets its
// documents with -- and the pages can be edited.
//
//   node plain.mjs <core-dir> <engine-dir> <data-dir> <memo-dir> <memo.ed> <docbook.ed> <docbook.json> <docbook's .dtd> [<every-dir>]
//
// Six document types: the letter of the fixtures, which says nothing, and
// the same with hints; the memo of the book's examples (<memo-dir>:
// memo.dtd, memo.xml; its hints <memo.ed>); a report written here that
// uses every role of a paragraph and of a line, with its hints and
// without; a manual written here that is a document as a whole -- a title
// page, what is said about it, chapters and sections with their numbers,
// the contents, the titles at the head of the pages, footnotes at the foot
// of their pages, a reference, terms, remarks, a table with its columns,
// its head and its foot --, with the parameters of the stylesheet switched
// and with what `unruled` says a stylesheet lacks; and DocBook as
// docbook/dazy.dtd declares it, with DocBook's hints laid under. Held of
// each: the stylesheet is ASCII with nothing in it that is markup to the
// parser of a stylesheet, and has a rule for every element declared; the
// engine sets the document without a message; the language server for
// DSSSL finds no problem in it (where the engine's directory has one);
// every element that takes text has a place on the pages, without content
// and with a text in it; and an editor types, splits and joins on those
// pages -- with an engine that sets the whole document and with one that
// keeps what it made --, each command valid, its caret on a page, and the
// pages shown those of the file as it is written.
//
// <every-dir>: a document for every element of DocBook, as
// docbook/tests/every-element.py writes them. With it each of them is set
// without a message, and the elements that take text are asked for their
// places; without it that part is SKIPPED, by name.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { deflateSync } from 'node:zlib';

const given = process.argv.slice(2);
if (given.length < 8) {
  console.log('usage: node plain.mjs <core-dir> <engine-dir> <data-dir> <memo-dir> <memo.ed> <docbook.ed> <docbook.json> <docbook\'s .dtd> [<every-dir>]');
  process.exit(2);
}
const [core_dir, engine_dir, root, memo_dir, memo_ed, docbook_ed, docbook_handles, docbook_dtd] = given.slice(0, 8).map(p => resolve(p));
const every_dir = given[8] ? resolve(given[8]) : null;
const load = (dir, name) => import(pathToFileURL(join(dir, name)).href);
const { Core } = await load(core_dir, 'core.mjs');
const core_wasi = await load(core_dir, 'wasi.mjs');
const { Engine, Session } = await load(engine_dir, 'engine.mjs');
const engine_wasi = await load(engine_dir, 'wasi.mjs');
const { Editor, prolog_of } = await load(core_dir, 'editor.mjs');
const { lines_of } = await load(core_dir, 'hints.mjs');
const { plain_of, plain_sheet, unruled } = await load(core_dir, 'plain.mjs');
const with_server = existsSync(join(engine_dir, 'dssslls.wasm')) && existsSync(join(engine_dir, 'dssslls.mjs'));
const { Server } = with_server ? await load(engine_dir, 'dssslls.mjs') : {};
const { Sheets } = with_server ? await load(core_dir, 'sheets.mjs') : {};

const failures = [];
let checks = 0, failed = 0;
const check = (held, text, detail) => { checks++; if (!held) { failed++; if (failures.length < 16) failures.push(text + (detail !== undefined ? ': ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 400) : '')); } };
const decode = bytes => new TextDecoder().decode(bytes), encode = text => new TextEncoder().encode(text);

const data = {};
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.')) continue;
    const path = join(dir, name), s = statSync(path);
    if (s.isDirectory()) walk(path);
    else data['/work/' + relative(root, path)] = readFileSync(path);
  }
})(root);
const core_module = await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm')));
const engine_module = await WebAssembly.compile(readFileSync(join(engine_dir, 'engine.wasm')));
const server_module = with_server ? await WebAssembly.compile(readFileSync(join(engine_dir, 'dssslls.wasm'))) : null;
const engine_given = files => ({ env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work', files: new engine_wasi.MemoryFiles(files) });

// a picture: so many dots of one grey
function png(width, height) {
  const table = new Int32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n; });
  const crc = bytes => { let c = -1; for (const b of bytes) c = table[(c ^ b) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const chunk = (type, body) => {
    const all = Buffer.concat([Buffer.from(type), body]), out = Buffer.alloc(all.length + 8);
    out.writeUInt32BE(body.length, 0); all.copy(out, 4); out.writeUInt32BE(crc(all), all.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head[8] = 8; head[9] = 0;
  const rows = Buffer.alloc(height * (width + 1), 0x99);
  for (let y = 0; y < height; y++) rows[y * (width + 1)] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}

// ---- what is asked of a stylesheet that was made ----

// the names of the elements of a document, in its order
const elements_of = text => [...text.replace(/<\?[\s\S]*?\?>/g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<!DOCTYPE[^>[]*(\[[\s\S]*?\])?\s*>/, '')
  .matchAll(/<([^\s<>/!?]+)(?:\s[^<>]*?)?\/?>/g)].map(found => found[1]);
// the pages of a text, as the engine sets it by itself: the description, or what it said
async function set_by(engine, sheet, name, content, declaration = 'xml.dcl', sheet_text = null) {
  if (sheet_text !== null) engine.files.write('/work/' + sheet, encode(sheet_text));
  engine.files.write('/work/' + name, typeof content === 'string' ? encode(content) : content);
  const { status, stderr } = await engine.run(['-t', 'canvas', '--origins', '-o', name + '.json', '-d', sheet, declaration, name]);
  if (status !== 0 || stderr) return { said: `status ${status}: ${stderr.split('\n').find(line => line.trim()) ?? ''}` };
  return { description: JSON.parse(engine.files.text('/work/' + name + '.json')) };
}
// Has every element of a name a place in a document -- a mark as the
// document is, and with a text in each of them the characters of that
// text on a page as its own? '' where it has, else what is missing.
async function place_of(engine, sheet, name, text) {
  const indexes = new Set(elements_of(text).flatMap((n, i) => (n === name ? [i] : [])));
  if (indexes.size === 0) return 'no element of that name in the document';
  const as_it_is = await set_by(engine, sheet, 'place-empty.xml', text);
  if (!as_it_is.description) return `not set: ${as_it_is.said}`;
  const marked = new Set(as_it_is.description.pages.flatMap(page => (page.marks ?? []).map(mark => mark[0])));
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const filled = await set_by(engine, sheet, 'place-filled.xml', text.replace(new RegExp(`<${escaped}((?:\\s[^<>]*?)?)(/?)>`, 'g'), (_, more, closed) => `<${name}${more}>Xyz${closed ? `</${name}>` : ''}`));
  if (!filled.description) return `with a text in it not set: ${filled.said}`;
  const shown = new Map();
  for (const page of filled.description.pages) for (const line of page.lines ?? []) for (const run of line[5]) {
    if (!indexes.has(run[5])) continue;
    const had = shown.get(run[5]) ?? new Set();
    for (let k = 0; k < run[4]; k++) had.add(run[6] + k);
    shown.set(run[5], had);
  }
  const missing = [];
  if (![...indexes].every(i => marked.has(i))) missing.push('no mark where it is empty');
  if (![...indexes].every(i => [0, 1, 2].every(k => shown.get(i)?.has(k)))) missing.push('its text on no page');
  return missing.join(', ');
}
// what the language server says of a stylesheet: its problems, null without a server
async function problems_of(files, sheet, document) {
  if (!with_server) return null;
  const server = new Server(server_module, { files: new engine_wasi.MemoryFiles(files), cwd: '/work' });
  const sheets = new Sheets(server, { read: path => (files['/work/' + path] ? decode(files['/work/' + path]) : null) });
  await sheets.begin(sheet, { document, declaration: 'xml.dcl' });
  await sheets.files();
  return sheets.problems(sheet);
}
// what a page says: its texts, and the operations of a kind
const texts_of = description => description.pages.flatMap(page => page.ops.filter(op => op[0] === 'text').map(op => op[6]));
const ops_of = (description, kind) => description.pages.flatMap(page => page.ops.filter(op => op[0] === kind));

// A document type with a document of it: the stylesheet made, laid among
// the files as `sheet`, and held -- that it is what a stylesheet must be,
// that the engine sets the document, that the server finds nothing.
// Answers { files, made, engine, description }.
let servers = 0;
async function made_for(label, files, document, sheet, { under = null, left = 0 } = {}) {
  const core = new Core(core_module, { cwd: '/work', files: new core_wasi.MemoryFiles(files) });
  const opened = await core.open(document, { declaration: 'xml.dcl' });
  if (opened.status !== 0) {
    console.log(`dazy-plain: FAIL -- ${label}: ${document} is not opened: status ${opened.status}\n${opened.messages}`);
    process.exit(1);
  }
  const made = await plain_of(core, { under });
  const declared = await core.elements_declared();
  const text = made.text, inner = text.slice(text.indexOf('<style-specification-body>') + 26, text.indexOf('</style-specification-body>'));
  check(/^<!DOCTYPE style-sheet PUBLIC "-\/\/James Clark\/\/DTD DSSSL Style Sheet\/\/EN">\n<!--\n/.test(text) && text.endsWith('</style-sheet>\n'), `${label}: a stylesheet as the engine reads one`);
  // eslint-disable-next-line no-control-regex
  check(!/[^\x0A\x20-\x7E]/.test(text), `${label}: its text is ASCII`, (/[^\x0A\x20-\x7E]/.exec(text) ?? [''])[0]);
  // (a less-than sign before a name, a slash, an exclamation or a question mark; an ampersand before a name or a number sign)
  check(!/<[A-Za-z/!?]|&[A-Za-z#]/.test(inner) && !/--/.test(text.slice(text.indexOf('<!--') + 4, text.indexOf('-->'))), `${label}: nothing in it is markup to the parser of a stylesheet`, (/.*(<[A-Za-z/!?]|&[A-Za-z#]).*/.exec(inner) ?? [''])[0]);
  check(!text.split('\n').some(line => line.length > 120), `${label}: no line of it is longer than 120 characters`, text.split('\n').find(line => line.length > 120));
  const ruled = new Set([...inner.matchAll(/^\(element (?:\(\S+ (\S+)\)|(\S+))/gm)].map(found => found[1] ?? found[2]));
  check(declared.every(e => ruled.has(e.name)) && ruled.size === declared.length, `${label}: every element declared has a rule, and nothing else has`, declared.filter(e => !ruled.has(e.name)).map(e => e.name));
  const counted = made.made.roles + made.made.text + made.made.elements + made.made.nothing;
  check(counted === declared.length, `${label}: each is set by a role or by what it holds`, made.made);
  check(made.left.length === left, `${label}: what nothing is made of is said`, made.left);
  check(made.text === (await plain_of(core, { under })).text, `${label}: made again it is the same text`);
  files['/work/' + sheet] = encode(text);
  const engine = new Engine(engine_module, engine_given(files));
  const set = await set_by(engine, sheet, 'made-' + document.replace(/\//g, '-'), files['/work/' + document]);
  check(!!set.description, `${label}: the engine sets ${document} with it, without a message`, set.said);
  const problems = await problems_of(files, sheet, document);
  if (problems !== null) { servers++; check(problems.length === 0, `${label}: the language server finds no problem in it`, problems.slice(0, 3)); }
  return { files, made, engine, description: set.description ?? { pages: [] }, declared };
}
// The elements a stylesheet that was made leaves out: those said to be
// about the document (the role meta), and what stands in such alone.
function hidden_of({ made, declared }) {
  const hidden = new Set((made.hints?.roles ?? []).filter(r => r.role === 'meta' && r.attribute === null && r.context === null).map(r => r.element));
  for (let more = true; more;) {
    more = false;
    for (const e of declared) {
      if (hidden.has(e.name)) continue;
      const holders = declared.filter(h => h.content === 'any' || h.holds.includes(e.name));
      if (holders.length > 0 && holders.every(h => hidden.has(h.name))) { hidden.add(e.name); more = true; }
    }
  }
  return hidden;
}
// the elements of a document type that take text have their places, in a document that has them all
async function placed(label, { engine, declared }, sheet, text, except = new Set()) {
  const names = declared.filter(e => ['mixed', 'text', 'any'].includes(e.content) && !except.has(e.name)).map(e => e.name);
  const without = [];
  for (const name of names) { const missing = await place_of(engine, sheet, name, text); if (missing) without.push(`${name}: ${missing}`); }
  check(without.length === 0, `${label}: every element that takes text has a place, without content and with a text in it (${names.length})`, without);
  return names.length;
}

// An editor on the pages of a stylesheet that was made: what `rounds`
// does with it is held after every command -- valid, the caret on a page,
// the pages shown those of the file as it is written -- and taken back.
let commands = 0;
async function edited(label, { files, engine }, document, sheet, handles, kept, rounds) {
  const core = new Core(core_module, { cwd: '/work', files: new core_wasi.MemoryFiles(files) });
  const editor = new Editor({ core, engine: kept ? new Session(engine_module, engine_given(files)) : engine, prolog: prolog_of(decode(files['/work/' + document])), stylesheet: sheet, declaration: 'xml.dcl', ...handles });
  const name = `${label}${kept ? ' (an engine that keeps)' : ''}`;
  let opened;
  try { opened = await editor.open(document); } catch (error) { check(false, `${name}: the editor opens ${document}`, String(error.message).split('\n').slice(0, 3).join(' | ')); return; }
  if (opened.status !== 0) { check(false, `${name}: the editor opens ${document}`, opened); return; }
  const file = async () => decode(await core.file_bytes(0));
  const original = await file();
  const saying = async (said, nth = 0) => {
    for (let e = 0, n = await core.elements(); e < n; e++) {
      const node = await core.element_node(e);
      if (await core.own_text(node) === said && nth-- === 0) return node;
    }
    throw new Error(`no element says ${JSON.stringify(said)}`);
  };
  const caret = async (said, at = 0, to = at) => {
    const node = typeof said === 'number' ? said : await saying(said);
    await core.keep(0, node, at, true);
    await core.keep(1, node, to, true);
    return node;
  };
  const worked = async (what, command, expected) => {
    commands++;
    let taken = false;
    try { taken = await command(); } catch (error) { check(false, `${name}: ${what}`, String(error.message).split('\n').slice(0, 3).join(' | ')); return false; }
    check(taken, `${name}: ${what}: taken`);
    check(await core.valid(), `${name}: ${what}: the document is valid`);
    if (editor.loose) await editor.settle();
    check(await editor.caret() !== null, `${name}: ${what}: the caret is on a page`);
    const of_file = await set_by(engine, sheet, 'written.xml', await file());
    check(!!of_file.description && JSON.stringify({ ...editor.description, version: 1 }) === JSON.stringify({ ...of_file.description, version: 1 }), `${name}: ${what}: the pages shown are those of the file as it is written`, of_file.said);
    if (expected !== undefined) check((await core.xml()).includes(expected), `${name}: ${what}: the document has ${expected}`, (await core.xml()).slice(0, 300));
    return taken;
  };
  const back = async what => {
    for (let i = 0; i < 16 && await file() !== original; i++) await editor.undo();
    check(await file() === original, `${name}: ${what}, taken back: the file is as it was`);
  };
  try { await rounds({ editor, core, caret, worked, back, saying, shown: () => texts_of(editor.description) }); }
  catch (error) { check(false, `${name}: its rounds`, String(error.stack ?? error.message).split('\n').slice(0, 4).join(' | ')); }
}

// ---- the letter: a document type that says nothing -------------------------------------
const letter_all = `<?xml version="1.0"?>
<!DOCTYPE letter SYSTEM "letter.dtd">
<letter><head>All of a letter</head>
<p>A paragraph with <b>bold <i>and italic</i></b> and <i>italic</i>.<br/>Its second line.</p>
<ul><li>an item</li><li>another</li></ul>
<ol><li>the first</li><li>the second</li></ol>
<table><row><cell>one</cell><cell>two</cell></row><row><cell/><cell>four</cell></row></table>
<p/>
<list><item mark="a">marked</item></list></letter>
`;
{
  const label = 'a document type that says nothing (the letter)';
  const files = { ...data };
  const it = await made_for(label, files, 'letter.xml', 'made.dsl');
  check(it.made.hints === null && it.made.made.roles === 0 && it.made.doctype === 'letter', `${label}: no role sets an element`, it.made.made);
  check(/^\(element p \(text-paragraph\)\)$/m.test(it.made.text) && /^\(element b \(text-piece\)\)$/m.test(it.made.text) && /^\(element ul \(process-children\)\)$/m.test(it.made.text) && /^\(element br \(name-shown\)\)$/m.test(it.made.text),
    `${label}: text among paragraphs a paragraph, text in a line a piece of it, elements what they hold, nothing its name`);
  check(!it.made.text.includes('mark-here') && !it.made.text.includes('(define (heading') && !it.made.text.includes('table-row'), `${label}: what no rule needs is not in the stylesheet`);
  check(texts_of(it.description).includes('[br]'), `${label}: an element that holds nothing shows its name`, texts_of(it.description).slice(0, 12));
  await placed(label, it, 'made.dsl', letter_all);
  for (const kept of [false, true]) {
    await edited(label, it, 'letter.xml', 'made.dsl', {}, kept, async ({ editor, caret, worked, back }) => {
      await caret('Grüße – ä ö ü ß €', 5);
      await worked('a character typed', () => editor.insert('x'), 'Grüßex – ä');
      await worked('the Enter key in a paragraph', () => editor.enter(), '>Grüßex</p><p');
      await worked('typed at the beginning of the second', () => editor.insert('y'), '>y – ä ö ü ß €</p>');
      await back('typing and the Enter key');
      const p = await caret('Grüße – ä ö ü ß €', 5);
      await worked('the Enter key', () => editor.enter());
      await worked('the Backspace key at the beginning of the paragraph that came', () => editor.erase(-1), '>Grüße – ä ö ü ß €</p>');
      await back('split and joined');
      await caret(p, 17);
      await worked('the Enter key at the end of a paragraph', () => editor.enter(), '€</p><p');
      await worked('typed in the paragraph that came', () => editor.insert('New.'), '>New.</p>');
      await back('a paragraph that came');
    });
  }
}

// ---- the letter with hints ---------------------------------------------------------------
{
  const label = 'the letter with hints';
  const files = { ...data };
  files['/work/hinted.dtd'] = encode(decode(files['/work/letter.dtd']) + `<?ed-version 1?>
<?ed element="head" role="heading" level="1" tip="What the letter is about"?>
<?ed element="p" role="paragraph"?>
<?ed element="b" role="bold"?>
<?ed element="i" role="italic"?>
<?ed element="br" role="break"?>
<?ed element="ul" role="list-unordered"?>
<?ed element="ol" role="list-ordered"?>
<?ed element="li" role="list-item"?>
<?ed element="table" role="table"?>
<?ed element="row" role="row"?>
<?ed element="cell" role="cell"?>
<?ed element="p" attr="role" value="motto" role="quote"?>
`);
  files['/work/hinted.xml'] = encode(decode(files['/work/letter.xml']).replace('"letter.dtd"', '"hinted.dtd"'));
  const it = await made_for(label, files, 'hinted.xml', 'made.dsl');
  const text = it.made.text;
  check(it.made.hints.errors.length === 0 && it.made.made.roles === 11, `${label}: eleven elements are set by their roles`, [it.made.made, it.made.hints.errors]);
  check(/^\(element head \(heading 1\)\)$/m.test(text) && /^\(element li \(text-item\)\)$/m.test(text) && /^\(element table \(the-table\)\)$/m.test(text) && /^\(element row \(the-row\)\)$/m.test(text)
    && /^\(element cell \(the-text-cell\)\)$/m.test(text) && /^\(element br \(make paragraph-break\)\)$/m.test(text), `${label}: a heading, an item that holds text, the table with its row and cell, the break`);
  check(/\(element p\n {2}\(cond \(\(member \(attribute-string "role"\) '\("motto"\)\)\n/.test(text) && text.includes("font-weight: 'bold") && text.includes("font-posture: 'italic"),
    `${label}: a role told by a value of an attribute is a branch of the element's rule`);
  check(!texts_of(it.description).includes('[br]') && !text.includes('name-shown'), `${label}: the break shows no name`);
  const all = await set_by(it.engine, 'made.dsl', 'all.xml', letter_all.replace('"letter.dtd"', '"hinted.dtd"'));
  check(!!all.description, `${label}: the engine sets a letter with lists and a table`, all.said);
  if (all.description) {
    const said = texts_of(all.description);
    check(said.filter(t => t === '\u2022').length === 2 && said.includes('1.') && said.includes('2.'), `${label}: the items of a list have a bullet, those of the other their number`, said.slice(0, 40));
    check(ops_of(all.description, 'line').length >= 8, `${label}: the cells of the table have their lines`, ops_of(all.description, 'line').length);
    const lines = all.description.pages.flatMap(page => page.lines);
    const tops = name => elements_of(letter_all).flatMap((n, i) => (n === name ? lines.filter(line => line[6] === i).map(line => line[1]) : []));
    check(new Set(tops('cell')).size === 2 && tops('cell').length >= 3, `${label}: the cells of a row stand side by side`, tops('cell'));
  }
  await placed(label, it, 'made.dsl', letter_all.replace('"letter.dtd"', '"hinted.dtd"'));
  for (const kept of [false, true]) {
    await edited(label, it, 'hinted.xml', 'made.dsl', it.made.hints.handles, kept, async ({ editor, caret, worked, back, shown }) => {
      await caret('Grüße – ä ö ü ß €', 0, 5);
      await worked('bold over a word', () => editor.toggle('bold'), '<b>Grüße</b>');
      await back('bold');
      await caret('Grüße – ä ö ü ß €', 2);
      await worked('a paragraph into a list', () => editor.toggle_list('bullets'), '<ul><li>Grüße');
      check(shown().includes('\u2022'), `${label}: the item that came has its bullet`);
      await worked('the Enter key at the end of the item', async () => { await caret('Grüße – ä ö ü ß €', 17); return editor.enter(); }, '</li><li/></ul>');
      check(shown().filter(t => t === '\u2022').length === 2, `${label}: the item without content has its bullet`, shown().filter(t => t === '\u2022').length);
      await worked('typed in it', () => editor.insert('Second.'), '<li>Second.</li>');
      await worked('the list counted', () => editor.toggle_list('numbers'), '<ol><li>');
      await back('a list');
      await caret('Grüße – ä ö ü ß €', 5);
      await worked('a break in the paragraph', () => editor.break_line(), 'Grüße<br/> – ä');
      await back('a break');
      await caret('Grüße – ä ö ü ß €', 17);
      await worked('a table of two rows and two columns', () => editor.insert_table(2, 2), '<table><row><cell/><cell/></row><row><cell/><cell/></row></table>');
      await worked('typed in its first cell', () => editor.insert('one'), '<row><cell>one</cell><cell/></row>');
      await worked('the Tab key, and typed in the second', async () => await editor.tab(1) && editor.insert('two'), '<cell>one</cell><cell>two</cell>');
      await back('a table');
    });
  }
}

// ---- the memo of the book's examples ------------------------------------------------------
const memo_all = `<?xml version="1.0"?>
<!DOCTYPE memo SYSTEM "memo.dtd">
<memo><subject>All of a memo</subject>
<p>A paragraph with <em>stress <code>and code</code></em>, <em kind="strong">weight</em> and <code>code</code>; see <see to="s"/>.</p>
<ul><item><p>An item.</p><p>Its second paragraph.</p></item><item><pre>a listing
first in an item</pre></item><item><ol><item><p>A list first in an item.</p></item></ol></item></ul>
<note><p>A note.</p></note>
<pre>lines
  kept</pre>
<section id="s"><title>A <em>section</em></title><p/>
<section><title>A section in it</title><p>Deeper.</p></section></section></memo>
`;
{
  const label = 'the memo of the book, with its hints';
  for (const name of ['memo.dtd', 'memo.xml']) if (!existsSync(join(memo_dir, name))) { console.log(`dazy-plain: FAIL -- no ${name} in ${memo_dir}`); process.exit(1); }
  const files = { '/work/xml.dcl': data['/work/xml.dcl'], '/work/memo.xml': readFileSync(join(memo_dir, 'memo.xml')) };
  files['/work/memo.dtd'] = encode(readFileSync(join(memo_dir, 'memo.dtd'), 'utf8') + '\n' + readFileSync(memo_ed, 'utf8'));
  const it = await made_for(label, files, 'memo.xml', 'memo.dsl');
  const text = it.made.text;
  check(it.made.hints.own && it.made.hints.errors.length === 0, `${label}: the hints are the document type's own`, it.made.hints.errors);
  check(/^\(element subject \(heading 1\)\)$/m.test(text) && /^\(element \(section title\) \(section-heading \(\+ 1 \(nested "section"\)\)\)\)$/m.test(text) && /^\(element title \(caption\)\)$/m.test(text),
    `${label}: the heading of a section is set by how deep it is nested, one below the subject, with the number of its section`);
  check(/^\(element item \(item\)\)$/m.test(text) && /first-line-start-indent: \(mark-hang\)\n {4}\(mark-here\)\n {4}\(process-children\)\)\)/.test(text) && /\(define %item-paragraphs%\n {2}'\("p" "pre"\)\)/.test(text),
    `${label}: an item that holds paragraphs, and its first paragraph makes its mark`);
  check(/^\(element see \(reference "to"\)\)$/m.test(text), `${label}: an element that holds nothing and refers to another is a reference`);
  const said = texts_of(it.description);
  check(said.filter(t => t === '\u2022').length === 2, `${label}: two items with their bullets`, said);
  check(ops_of(it.description, 'link').some(op => op[5] === '#before') && said.join(' ').includes('again as 1 Before the move left'), `${label}: the reference says the heading of what it refers to, and is a link`, ops_of(it.description, 'link'));
  const sizes = it.description.pages.flatMap(page => page.lines).map(line => line[3]);
  check(Math.max(...sizes) > 19 && new Set(sizes).size >= 3, `${label}: the headings are larger than the text`, [...new Set(sizes)]);
  const all = await set_by(it.engine, 'memo.dsl', 'all.xml', memo_all);
  check(!!all.description, `${label}: the engine sets a memo with all it has`, all.said);
  if (all.description) {
    const shown = texts_of(all.description);
    check(shown.filter(t => t === '\u2022').length === 3 && shown.includes('1.'), `${label}: an item that begins with a listing and one that begins with a list have their marks`, shown.slice(0, 60));
    // (the mark of an item that begins with a list is a line of its own: no line of the document's)
    const lines = all.description.pages.flatMap(page => page.lines);
    check(lines.some(line => line[6] < 0 && line[5].length === 1 && line[5][0][5] < 0), `${label}: the mark of an item that begins with a list is a line the stylesheet writes`);
  }
  await placed(label, it, 'memo.dsl', memo_all);
  for (const kept of [false, true]) {
    await edited(label, it, 'memo.xml', 'memo.dsl', it.made.hints.handles, kept, async ({ editor, caret, worked, back, shown }) => {
      await caret('Before the move', 15);
      await worked('the Enter key at the end of a heading', () => editor.enter(), '<title>Before the move</title><p/>');
      await worked('typed in the paragraph under it', () => editor.insert('New.'), '<title>Before the move</title><p>New.</p>');
      await back('the Enter key at the end of a heading');
      await caret('Texts are copied as they are.', 29);
      await worked('the Enter key at the end of an item', () => editor.enter(), '<item><p>Texts are copied as they are.</p></item><item><p/></item>');
      check(shown().filter(t => t === '\u2022').length === 3, `${label}: the item without content has its bullet`, shown().filter(t => t === '\u2022').length);
      await worked('typed in the item that came', () => editor.insert('Third.'), '<item><p>Third.</p></item>');
      await worked('the Backspace key in it', () => editor.erase(-1), '<item><p>Third</p></item>');
      await back('an item');
      await caret('Pictures are copied last.', 9, 12);
      await worked('italic over a word', () => editor.toggle('italic'), '<p>Pictures <em>are</em> copied last.</p>');
      await worked('and bold', () => editor.toggle('bold'));
      await back('marks');
      await caret('Before the move', 6);
      await worked('a character typed in a heading', () => editor.insert('x'), '<title>Beforex the move</title>');
      await back('a heading');
    });
  }
}

// ---- a report: every role, and the same document type saying nothing ---------------------
const report_dtd = `<!ELEMENT report (title, meta?, (para|steps|bullets|grid|listing|aside|figure|rule)*, part*)>
<!ATTLIST report id ID #IMPLIED>
<!ELEMENT part (title, (para|steps|bullets|grid|listing|aside|figure|rule)*, part*)>
<!ATTLIST part id ID #IMPLIED>
<!ELEMENT meta (author+, date?)>
<!ELEMENT author (first, last)>
<!ELEMENT first (#PCDATA)>
<!ELEMENT last (#PCDATA)>
<!ELEMENT date (#PCDATA)>
<!ELEMENT title (#PCDATA|em|term)*>
<!ELEMENT para (#PCDATA|em|term|ref|pic|author|br|low|high|gone|under|a)*>
<!ELEMENT em (#PCDATA|em|term)*>
<!ATTLIST em weight (heavy|light) #IMPLIED>
<!ELEMENT term (#PCDATA)>
<!ELEMENT low (#PCDATA)>
<!ELEMENT high (#PCDATA)>
<!ELEMENT gone (#PCDATA)>
<!ELEMENT under (#PCDATA)>
<!ELEMENT a (#PCDATA|em)*>
<!ATTLIST a to IDREF #IMPLIED>
<!ELEMENT ref EMPTY>
<!ATTLIST ref to IDREF #REQUIRED>
<!ELEMENT pic EMPTY>
<!ATTLIST pic file CDATA #REQUIRED>
<!ELEMENT br EMPTY>
<!ELEMENT steps (step+)>
<!ELEMENT bullets (step+)>
<!ELEMENT step (para|listing|bullets|steps|grid)+>
<!ELEMENT grid (caption?, body)>
<!ELEMENT body (line+)>
<!ELEMENT line (box+)>
<!ELEMENT box (#PCDATA|em)*>
<!ELEMENT caption (#PCDATA|em)*>
<!ELEMENT listing (#PCDATA)>
<!ELEMENT aside (para+)>
<!ELEMENT figure (pic, caption?)>
<!ELEMENT rule EMPTY>
`;
// (a tip with what is markup to the parser of a stylesheet, and beyond ASCII)
const report_hints = `<?ed-version 1?>
<?ed element="title" context="report" role="heading" level="1" tip="What the report is about -- with a <b>, an & and a \u201Cword\u201D in the tip"?>
<?ed element="title" context="part" role="heading" level="depth"?>
<?ed element="para" role="paragraph"?>
<?ed element="em" role="italic"?>
<?ed element="em" attr="weight" value="heavy" role="bold"?>
<?ed element="low" role="sub"?>
<?ed element="high" role="sup"?>
<?ed element="gone" role="strike"?>
<?ed element="under" role="underline"?>
<?ed element="a" role="link"?>
<?ed element="br" role="break"?>
<?ed element="pic" role="image" src="file"?>
<?ed element="steps" role="list-ordered"?>
<?ed element="bullets" role="list-unordered"?>
<?ed element="step" role="list-item"?>
<?ed element="grid" role="table"?>
<?ed element="line" role="row"?>
<?ed element="box" role="cell"?>
<?ed element="listing" role="codeblock"?>
<?ed element="aside" role="quote"?>
<?ed element="figure" role="figure"?>
`;
const report = `<?xml version="1.0"?>
<!DOCTYPE report SYSTEM "report.dtd">
<report id="r"><title>A report with a <term>term</term></title>
<meta><author><first>Ada</first><last>Lovelace</last></author><date>1843</date></meta>
<para>A paragraph by <author><first>Charles</first><last>Babbage</last></author>, with <em>stress</em>, <em weight="heavy">weight</em>, H<low>2</low>O, x<high>2</high>, <gone>gone</gone>, <under>under</under>, <a to="two">a link</a>, a reference to <ref to="two"/>, a picture <pic file="dot.png"/> in the line<br/>and a second line.</para>
<steps><step><para>The first step.</para></step><step><bullets><step><para>A list first in an item.</para></step></bullets><para>Then a paragraph.</para></step><step><listing>a listing
  first in an item</listing></step></steps>
<grid><caption>A table</caption><body><line><box>one</box><box><em>two</em></box></line><line><box/><box>four</box></line></body></grid>
<listing>(define x
  1)</listing>
<aside><para>Words of another.</para></aside>
<figure><pic file="dot.png"/><caption>A picture</caption></figure>
<rule/>
<part id="two"><title>The second part</title><para>Its paragraph.</para><part><title>A part in a part</title><para/></part></part></report>
`;
for (const hinted of [false, true]) {
  const label = hinted ? 'a report whose document type says what every element is for' : 'the report, its document type saying nothing';
  const files = { '/work/xml.dcl': data['/work/xml.dcl'], '/work/report.xml': encode(report), '/work/report.dtd': encode(report_dtd + (hinted ? report_hints : '')), '/work/dot.png': png(8, 6) };
  const it = await made_for(label, files, 'report.xml', 'report.dsl');
  const text = it.made.text, said = texts_of(it.description);
  await placed(label, it, 'report.dsl', report);
  if (!hinted) {
    check(/^\(element author \(if \(in-line\?\) \(make sequence \(spaced-children\)\) \(process-children\)\)\)$/m.test(text) && /^\(element first \(text-here\)\)$/m.test(text) && /^\(element term \(text-piece\)\)$/m.test(text)
      && /^\(element a \(text-piece "to"\)\)$/m.test(text) && /^\(element ref \(reference "to"\)\)$/m.test(text),
      `${label}: an element that may stand in a line and among paragraphs asks which; one that refers to another leads there`);
    // (the first and the last name of the author in the paragraph: a space the stylesheet wrote between them)
    const first = elements_of(report).indexOf('first', elements_of(report).indexOf('first') + 1);
    const runs = it.description.pages.flatMap(page => page.lines).flatMap(line => line[5]), at = runs.findIndex(run => run[5] === first);
    check(said.includes('[pic]') && said.includes('[rule]') && ops_of(it.description, 'link').length === 2, `${label}: what holds nothing shows its name, and two elements lead to another`, said.slice(0, 30));
    check(at >= 0 && runs[at + 1][5] === -1 && runs[at + 1][4] === 1 && runs[at + 2][5] === first + 1, `${label}: the elements of one that stands in a line are a space apart`, runs.slice(at, at + 3));
    continue;
  }
  check(it.made.hints.errors.length === 0 && it.made.made.roles === 18 && it.made.hints.handles.table.body === 'body', `${label}: eighteen elements by their roles -- and the editor has their table, whose rows stand in an element of it`, [it.made.made, it.made.hints.errors, it.made.hints.left]);
  check(text.includes(';; a heading -- What the report is about -- with a (b>, an and and a "word" in the tip'), `${label}: a tip is said in a comment, with no markup in it`);
  check(/^\(element \(report title\) \(section-heading 1\)\)$/m.test(text) && /^\(element \(part title\) \(section-heading \(\+ 1 \(nested "part"\)\)\)\)$/m.test(text), `${label}: the headings by their levels`);
  check(/^\(element grid \(the-table\)\)$/m.test(text) && /^\(element body \(the-rows\)\)$/m.test(text) && /\(define %table-parts% '\("body"\)\)/.test(text), `${label}: the rows of a table may stand in an element between`);
  check(/^\(element pic \(picture "file"\)\)$/m.test(text) && ops_of(it.description, 'image').length === 2, `${label}: a picture in a line and one by itself`, ops_of(it.description, 'image'));
  check(['1.', '2.', '3.', '\u2013'].every(mark => said.includes(mark)), `${label}: the steps are counted, and a list in a list has a dash`, said.slice(0, 60));
  check(ops_of(it.description, 'line').length >= 8 && ops_of(it.description, 'link').some(op => op[5] === '#two') && said.join(' ').includes('a reference to 1 The second part'), `${label}: a table with its lines, and a reference that says the heading`, [ops_of(it.description, 'line').length, ops_of(it.description, 'link')]);
  check(!said.includes('[br]') && !said.includes('[pic]') && said.includes('[rule]'), `${label}: of what holds nothing only what has no role shows its name`);
  await edited(label, it, 'report.xml', 'report.dsl', it.made.hints.handles, false, async ({ editor, caret, worked, back }) => {
    await caret('The first step.', 15);
    await worked('the Enter key at the end of a step', () => editor.enter(), '<step><para>The first step.</para></step><step><para/></step>');
    await worked('typed in the step that came', () => editor.insert('Between.'), '<step><para>Between.</para></step>');
    await back('a step');
    await caret('four', 4);
    await worked('typed in a cell', () => editor.insert('!'), '<box>four!</box>');
    await back('a cell');
    await caret('Words of another.', 5);
    await worked('the Enter key in a quotation', () => editor.enter(), '<aside><para>Words</para><para> of another.</para></aside>');
    await back('a quotation');
  });
}

// ---- a manual: what a document is as a whole, and the roles that are no marks and no paragraphs ----
// A title page, what is said about the document, chapters with sections,
// footnotes, a reference, terms with what is said of them, remarks, a
// table with its columns, its head and its foot, titles of what is no
// section.
const manual_dtd = `<!ELEMENT manual (front, keywords?, chapter+)>
<!ELEMENT front (title, subtitle?, author*, date?)>
<!ELEMENT subtitle (#PCDATA)>
<!ELEMENT author (#PCDATA)>
<!ELEMENT date (#PCDATA)>
<!ELEMENT keywords (keyword+)>
<!ELEMENT keyword (#PCDATA)>
<!ELEMENT chapter (title, (para|steps|bullets|defs|note|warning|grid|figure|listing)*, section*)>
<!ATTLIST chapter id ID #IMPLIED>
<!ELEMENT section (title, (para|steps|bullets|defs|note|warning|grid|figure|listing)*, section*)>
<!ATTLIST section id ID #IMPLIED>
<!ELEMENT title (#PCDATA|em|fn|ix)*>
<!ELEMENT para (#PCDATA|em|b|code|fn|ref|ix|br)*>
<!ELEMENT em (#PCDATA)>
<!ELEMENT b (#PCDATA)>
<!ELEMENT code (#PCDATA)>
<!ELEMENT br EMPTY>
<!ELEMENT fn (para+)>
<!ELEMENT ix (#PCDATA)>
<!ELEMENT ref EMPTY>
<!ATTLIST ref to IDREF #REQUIRED>
<!ELEMENT steps (step+)>
<!ELEMENT bullets (step+)>
<!ELEMENT step (para|bullets|steps|listing)+>
<!ELEMENT defs (caption?, entry+)>
<!ELEMENT entry (term+, def)>
<!ELEMENT term (#PCDATA|em|code)*>
<!ELEMENT def (para|bullets|listing)+>
<!ELEMENT note (caption?, (para|bullets|steps)+)>
<!ELEMENT warning (para+)>
<!ELEMENT grid (caption?, col*, head?, body, foot?)>
<!ATTLIST grid id ID #IMPLIED>
<!ELEMENT col EMPTY>
<!ATTLIST col width CDATA #IMPLIED align (left|center|right|justify) #IMPLIED>
<!ELEMENT head (row+)>
<!ELEMENT body (row+)>
<!ELEMENT foot (row+)>
<!ELEMENT row (cell+)>
<!ELEMENT cell (#PCDATA|em|b|code|fn|ref)*>
<!ATTLIST cell align (left|center|right|justify) #IMPLIED>
<!ELEMENT caption (#PCDATA|em)*>
<!ELEMENT figure (pic, caption?)>
<!ATTLIST figure id ID #IMPLIED>
<!ELEMENT pic EMPTY>
<!ATTLIST pic file CDATA #REQUIRED>
<!ELEMENT listing (#PCDATA)>
`;
const manual_ed = `<?ed-version 1?>
<?ed element="front" role="title-page" tip="What stands on the title page"?>
<?ed element="keywords" role="meta" tip="Words the manual is found by"?>
<?ed element="ix" role="meta" tip="A word for the index"?>
<?ed element="title" context="section" role="heading" level="depth"?>
<?ed element="para" role="paragraph"?>
<?ed element="em" role="italic"?>
<?ed element="b" role="bold"?>
<?ed element="code" role="code"?>
<?ed element="br" role="break"?>
<?ed element="fn" role="footnote" tip="A remark at the foot of the page"?>
<?ed element="ref" role="reference" tip="Names a chapter, a section, a table or a figure"?>
<?ed element="steps" role="list-ordered"?>
<?ed element="bullets" role="list-unordered"?>
<?ed element="step" role="list-item"?>
<?ed element="defs" role="list-terms" tip="Terms, each with what is said of it"?>
<?ed element="term" role="term"?>
<?ed element="def" role="definition"?>
<?ed element="note" role="note" tip="A remark set apart"?>
<?ed element="warning" role="note" tip="What must not be missed"?>
<?ed element="caption" role="caption" tip="The title of a table, a figure, a list of terms or a remark"?>
<?ed element="grid" role="table"?>
<?ed element="col" role="column" width="width" align="align"?>
<?ed element="head" role="table-head"?>
<?ed element="foot" role="table-foot"?>
<?ed element="row" role="row"?>
<?ed element="cell" role="cell" align="align"?>
<?ed element="figure" role="figure"?>
<?ed element="pic" role="image" src="file"?>
<?ed element="listing" role="codeblock"?>
`;
const manual_rows = Array.from({ length: 40 }, (_, i) => `<row><cell>Key ${i + 1}</cell><cell>${(i + 1) * 3}</cell><cell>what the key number ${i + 1} does, said at some length so that the cell has two lines of text in it</cell></row>`).join('');
const manual = `<?xml version="1.0"?>
<!DOCTYPE manual SYSTEM "manual.dtd">
<manual>
<front><title>The Machine<fn><para>Second edition.</para></fn></title><subtitle>How it is set up and run</subtitle><author>A. Writer</author><date>December</date></front>
<keywords><keyword>machine</keyword><keyword>upkeep</keyword></keywords>
<chapter id="c1"><title>Setting up</title>
<para>The machine<ix>engine</ix> is set up in three steps<fn><para>Four, where it stands on a slope.</para><para>See <ref to="s11"/> for that.</para></fn>, and each is <em>said</em> below. A second remark<fn><para>A short one.</para></fn> with it.</para>
<steps><step><para>Unpack it.</para></step><step><para>Put it down.</para><bullets><step><para>level</para></step></bullets></step></steps>
<note><para>Keep the box.</para></note>
<warning><para>Do not open the lid.</para></warning>
<note><caption>About the box</caption><para>It is needed again.</para></note>
<section id="s11"><title>On a slope</title><para>See <ref to="t1"/> and <ref to="f1"/>, and <ref to="c2"/>.</para>
<defs><caption>The words used here</caption><entry><term>slope</term><def><para>A floor that is not level.</para></def></entry><entry><term>wedge</term><term>chock</term><def><para>What is put under a foot.</para></def></entry></defs>
<section><title>Steep slopes</title><para>Not on those.</para></section>
</section>
<section><title>The table of the keys</title>
<grid id="t1"><caption>The keys</caption><col width="20mm"/><col width="1*" align="right"/><col width="4*"/>
<head><row><cell>Key</cell><cell>Code</cell><cell align="center">Deed</cell></row></head>
<body>${manual_rows}</body>
<foot><row><cell>Forty</cell><cell/><cell/></row></foot></grid>
<figure id="f1"><pic file="dot.png"/><caption>A dot</caption></figure>
</section>
</chapter>
<chapter id="c2"><title>Running <em>it</em></title><para>It runs.<br/>And runs.</para>
<section><title>Fast</title><para>Faster.</para></section>
<section><title>Slow</title><para>Slower.</para></section>
</chapter>
</manual>
`;
{
  const label = 'a manual, whose document type says what its parts are';
  const files = { '/work/xml.dcl': data['/work/xml.dcl'], '/work/manual.dtd': encode(manual_dtd + manual_ed), '/work/manual.xml': encode(manual), '/work/dot.png': png(8, 8) };
  const it = await made_for(label, files, 'manual.xml', 'manual.dsl');
  const text = it.made.text, handles = it.made.hints.handles;
  check(it.made.hints.errors.length === 0 && it.made.hints.warnings.length === 0 && it.made.made.roles === 28, `${label}: its hints are read, and 28 elements are set by their roles`, [it.made.made, it.made.hints.errors, it.made.hints.warnings]);
  // ---- the rules of the roles ----
  check(/^\(element fn \(footnote\)\)$/m.test(text) && /^\(element ref \(reference "to"\)\)$/m.test(text) && /^\(element term \(term\)\)$/m.test(text) && /^\(element def \(definition\)\)$/m.test(text)
    && /^\(element note \(note\)\)$/m.test(text) && /^\(element warning \(note\)\)$/m.test(text) && /^\(element caption \(caption\)\)$/m.test(text),
    `${label}: a footnote, a reference, a term and what is said of it, a remark, a title of what is no section: each by its rule`);
  check(/^\(element head \(head-rows\)\)$/m.test(text) && /^\(element foot \(foot-rows\)\)$/m.test(text) && /^\(element col \(empty-sosofo\)\)$/m.test(text) && text.includes('((equal? (gi nd) "col") (attribute-string "width" nd))')
    && text.includes('((equal? (gi nd) "cell") (attribute-string "align" nd))') && text.includes('(table-columns nd)'), `${label}: the head and the foot of a table, and its columns by the attributes the roles name`);
  check(/^\(element front \(title-page\)\)$/m.test(text) && /^\(element \(front title\) \(page-title\)\)$/m.test(text) && /^\(element keywords\n {2}\(if %show-meta%\n {6}\(process-children\)\n {6}\(empty-sosofo\)\)\)$/m.test(text)
    && /^\(element ix\n {2}\(if %show-meta%\n {6}\(text-piece\)\n {6}\(empty-sosofo\)\)\)$/m.test(text), `${label}: the title page, and what is said about the document`);
  check(/^\(element manual \(division\)\)$/m.test(text) && /^\(element chapter \(division\)\)$/m.test(text) && /^\(element section \(division\)\)$/m.test(text) && /^\(element \(chapter title\) \(section-heading 0\)\)$/m.test(text)
    && /^\(element \(section title\) \(section-heading \(nested "section"\)\)\)$/m.test(text) && text.includes(`(define %chapters% '("chapter"))`) && text.includes(`(define %numbered% '("manual" "chapter" "section"))`),
    `${label}: what holds sections is a division, a chapter begins on a page of its own, and the headings of sections have their numbers`, (/\(define %chapters%.*/.exec(text) ?? [''])[0]);
  // (the parameters stand at the head of the file, before the first rule)
  const first_rule = text.indexOf('(root');
  check(['%heading-numbers% #t', '%contents-depth% 2', '%contents-from% 3', '%contents-title% "Contents"', '%chapters% ', '%show-meta% #f'].every(said => { const at = text.indexOf(`(define ${said}`); return at > 0 && at < first_rule; }),
    `${label}: the numbers, the contents, the chapters and what is shown of what is said about the document are parameters at the head of the file`);
  // ---- the handles of the roles ----
  check(JSON.stringify(handles.entries) === JSON.stringify({ list: 'defs', entry: 'entry', term: 'term', item: 'def' }) && JSON.stringify(handles.table) === JSON.stringify({ table: 'grid', row: 'row', cell: 'cell', body: 'body', column: 'col' })
    && JSON.stringify(handles.references) === JSON.stringify({ element: 'ref', attribute: 'to' }) && handles.atomic.join() === 'ref,ix' && handles.unless_shown.join() === 'ix' && handles.blocks.join() === 'term,caption' && handles.enter.caption === 'para',
    `${label}: the handles the roles make -- a list of terms, a table whose rows stand in its body, a reference, what comes and goes as a whole`, handles);
  // ---- the pages ----
  const said = texts_of(it.description), all = said.join(' ');
  const page_texts = it.description.pages.map(page => page.ops.filter(op => op[0] === 'text').map(op => op[6]).join(' '));
  check(it.description.pages.length >= 5 && page_texts[0].includes('The Machine') && page_texts[0].includes('December') && !page_texts[0].includes('Contents') && !page_texts[0].includes('Setting'),
    `${label}: the title page is a page of its own`, page_texts[0]);
  check(page_texts[1].includes('Contents 1 Setting up') && page_texts[1].includes('1.1 On a slope') && page_texts[1].includes('1.2 The table of the keys') && page_texts[1].includes('2 Running it') && page_texts[1].includes('2.2 Slow') && !page_texts[1].includes('1.1.1')
    && ops_of(it.description, 'link').filter(op => op[5] === '#c2').length >= 2,
    `${label}: the contents -- a line for each chapter and each section down to the second level, with its number, a link to it -- before the first chapter`, page_texts[1].slice(0, 200));
  check(page_texts[2].includes('1\u00A0 Setting up The machine') && !page_texts[2].includes('Contents') && page_texts[5].includes('2\u00A0 Running it'), `${label}: a chapter begins on a page of its own, its number before its heading`, page_texts[2].slice(0, 60));
  check(all.includes('1.1.1\u00A0 Steep slopes') && all.includes('2.2\u00A0 Slow'), `${label}: the headings of sections have their numbers`, said.filter(t => /^\d/.test(t)).slice(0, 30));
  check([1, 3, 4].every(n => page_texts[n].includes('The Machine')) && [2, 5].every(n => !page_texts[n].includes('The Machine')) && [3, 4].every(n => page_texts[n].includes('1 Setting up') && !page_texts[n].includes('1\u00A0 Setting')) && !page_texts[1].includes('1 Setting up Key'),
    `${label}: the title of the document stands at the head of its pages but the first of a chapter, and the heading of the chapter with it`, page_texts.map(t => t.slice(0, 40)));
  check(!all.includes('Second edition. How') && page_texts.slice(1).every(t => !t.includes('Second edition')), `${label}: the footnote in the title is not said again at the head of the pages`);
  check(!all.includes('upkeep') && !all.includes('engine'), `${label}: what is said about the document is on no page`);
  check(page_texts[0].endsWith('1 Second edition.') && page_texts[2].includes('2 Four, where it stands on a slope.') && page_texts[2].includes('3 A short one.') && page_texts[2].indexOf('Four,') > page_texts[2].indexOf('Steep slopes'),
    `${label}: what a footnote holds stands at the foot of the page it is called on, with its number`, page_texts[2].slice(-160));
  check(all.includes('See 1.1 On a slope for that.') && all.includes('See The keys and A dot , and 2 Running it .') || all.includes('See The keys and A dot, and 2 Running it.'), `${label}: a reference says what its target is called, a section with its number`, all.slice(all.indexOf('See'), all.indexOf('See') + 80));
  check(all.includes('Note Keep the box.') && all.includes('Warning Do not open the lid.') && all.includes('About the box It is needed again.') && !all.includes('Note About'), `${label}: a remark has its word over it, or its title`);
  check(all.includes('The words used here slope A floor that is not level. wedge chock What is put under a foot.'), `${label}: terms, each with what is said of it`);
  const heads = page_texts.filter(t => t.includes('Key Code Deed')).length;
  check(heads >= 2 && all.includes('Forty') && all.indexOf('Forty') > all.indexOf('Key 40'), `${label}: the head of the table is set again where the table goes on, its foot at its end`, heads);
  const cells = it.description.pages.flatMap(page => page.ops.filter(op => op[0] === 'text' && (op[6] === '3' || op[6] === 'Key')));
  check(cells.length >= 2, `${label}: the cells of the table are set`, cells.slice(0, 3));
  check(ops_of(it.description, 'image').length === 1 && all.includes('A dot'), `${label}: a picture with its title`);
  const about = hidden_of(it);
  check([...about].sort().join() === 'ix,keyword,keywords', `${label}: what is left out`, [...about]);
  const all_of = manual.replace('<para>It runs.', '<para>It <b>runs</b> as <code>run</code> says.').replace('<section><title>Slow</title>', '<section><title>Slow</title><listing>go</listing>');
  await placed(label, it, 'manual.dsl', all_of, about);
  // ---- the parameters ----
  const with_parameter = async (from, to, name) => {
    check(text.includes(from), `${label}: the parameter ${from}`);
    const set = await set_by(it.engine, name, 'made-manual.xml', encode(manual), 'xml.dcl', text.replace(from, to));
    check(!!set.description, `${label}: set with ${to}`, set.said);
    return set.description ?? { pages: [] };
  };
  let other = await with_parameter('(define %heading-numbers% #t)', '(define %heading-numbers% #f)', 'manual-plain.dsl');
  check(texts_of(other).join(' ').includes('Contents Setting up') && !texts_of(other).join(' ').includes('1.1'), `${label}: without numbers before the headings`, texts_of(other).slice(0, 12));
  other = await with_parameter('(define %contents-depth% 2)', '(define %contents-depth% 0)', 'manual-bare.dsl');
  check(!texts_of(other).includes('Contents') && other.pages.length === it.description.pages.length - 1, `${label}: without contents`, other.pages.length);
  other = await with_parameter(`(define %chapters% '("chapter"))`, `(define %chapters% '())`, 'manual-one.dsl');
  check(other.pages.length < it.description.pages.length && other.pages[1].ops.some(op => op[0] === 'text' && op[6] === 'Contents') && other.pages[1].ops.some(op => op[0] === 'text' && op[6] === 'Unpack'),
    `${label}: without chapters on pages of their own the text follows the contents`, other.pages.length);
  other = await with_parameter('(define %show-meta% #f)', '(define %show-meta% #t)', 'manual-shown.dsl');
  check(texts_of(other).includes('upkeep') && texts_of(other).some(t => t.startsWith('engine')), `${label}: what is said about the document shown where it stands`);
  check(await place_of(it.engine, 'manual-shown.dsl', 'keyword', manual) === '' && await place_of(it.engine, 'manual-shown.dsl', 'ix', manual) === '', `${label}: and each of it has its place then`);
  // ---- what a stylesheet that was kept lacks ----
  const names = it.declared.map(e => e.name);
  check(JSON.stringify(unruled(text, names)) === '[]' && JSON.stringify(unruled(text, [...names, 'aside', 'margin'])) === '["aside","margin"]', `${label}: the stylesheet has a rule for every element; under a document type that has two more, those are said`, unruled(text, [...names, 'aside']));
  check(JSON.stringify(unruled(text.replace(/^\(element warning \(note\)\)$/m, ';; (element warning (note))\n(define x "(element warning")'), names)) === '["warning"]', `${label}: a rule in a comment or a string is none`);
  check(unruled([text, '(default (process-children))'], [...names, 'aside']) === null && JSON.stringify(unruled([text, '(mode m (default (empty-sosofo)))\n(element (a b aside) (x))'], [...names, 'aside'])) === '[]',
    `${label}: a stylesheet with a rule for every element lacks nothing; a rule in a context is a rule, one in a mode for all is none`);
  // ---- edited ----
  for (const kept of [false, true]) {
    await edited(label, it, 'manual.xml', 'manual.dsl', handles, kept, async ({ editor, core, caret, worked, back, shown }) => {
      // a heading typed on: its line of the contents follows
      await caret('Fast', 4);
      await worked('typed at the end of a heading', () => editor.insert(' lane'), '<title>Fast lane</title>');
      check(shown().filter(t => t === 'lane').length === 2 && shown().join(' ').includes('2.1 Fast lane'), `${label}: the contents follow the heading`, shown().filter(t => t === 'lane').length);
      await back('a heading');
      // a section comes in: its number, its line of the contents, and the numbers behind it
      await caret('Faster.', 0);
      await worked('a paragraph the heading of a section', () => editor.section());
      check(shown().join(' ').includes('2.1.1\u00A0 Faster.'), `${label}: a new section is counted in its heading`, shown().filter(t => /^2\./.test(t)));
      await worked('the section a level up', () => editor.section_level(-1));
      check(shown().join(' ').includes('2.2 Faster.') && shown().join(' ').includes('2.3 Slow') && shown().join(' ').includes('2.3\u00A0 Slow'), `${label}: and a level up it has its line in the contents, and the sections behind it are counted on`, shown().filter(t => /^2\./.test(t)));
      await back('a section');
      // a footnote from the catalogue, with its paragraph: typed at the foot of the page
      await caret('Faster.', 6);
      await worked('a footnote comes in with its paragraph', () => editor.make('fn'), '<para>Faster<fn><para/></fn>.</para>');
      await worked('typed into it', () => editor.insert('Much.'), '<fn><para>Much.</para></fn>');
      check(shown().join(' ').includes('4 Much.'), `${label}: the footnote has its number at the foot of the page`, shown().slice(-8));
      await worked('the Enter key in a footnote', () => editor.enter(), '<fn><para>Much.</para><para/></fn>');
      await back('a footnote');
      await caret('A short one.', 12);
      await worked('typed in a footnote that was there', () => editor.insert(' Really.'), '<fn><para>A short one. Really.</para></fn>');
      await back('a footnote that was there');
      // a list of terms out of a paragraph, and typed into what is said of the term
      await caret('Slower.', 7);
      await worked('a paragraph the term of a list of terms', () => editor.entry(), '<defs><entry><term>Slower.</term><def><para/></def></entry></defs>');
      await worked('the Enter key in the term', () => editor.enter());
      await worked('typed into what is said of it', () => editor.insert('Not fast.'), '<def><para>Not fast.</para></def>');
      await back('a list of terms');
      await caret('slope', 5);
      await worked('typed in a term', () => editor.insert('s'), '<term>slopes</term>');
      await back('a term');
      // a table whose rows stand in its body, and the Tab key from cell to cell
      await caret('Slower.', 7);
      await worked('a table comes in', () => editor.insert_table(2, 2), '<grid><body><row><cell/><cell/></row><row><cell/><cell/></row></body></grid>');
      await worked('typed in its first cell', () => editor.insert('one'), '<row><cell>one</cell><cell/></row>');
      await worked('the Tab key', () => editor.tab(1));
      await worked('typed in the next cell', () => editor.insert('two'), '<row><cell>one</cell><cell>two</cell></row>');
      await worked('a row under it', () => editor.insert_row(1), '<row><cell>one</cell><cell>two</cell></row><row><cell/><cell/></row><row>');
      await back('a table');
      // typed in a cell of the table with a head, and in its head
      await caret('Deed', 4);
      await worked('typed in a cell of the head', () => editor.insert('s'), '<cell align="center">Deeds</cell>');
      check(shown().filter(t => t === 'Deeds').length >= 2 && !shown().includes('Deed'), `${label}: the head set again on the next page follows`, shown().filter(t => t.startsWith('Deed')));
      await back('the head of a table');
      // a reference, which says what its target is called
      await caret('Slower.', 7);
      await worked('a reference comes in', () => editor.refer('c1'), '<para>Slower.<ref to="c1"/></para>');
      check(shown().join(' ').includes('Slower. 1 Setting up'), `${label}: and says the heading of its target, with its number`, shown().slice(-12));
      await back('a reference');
      // the Enter key in the title of a remark: a paragraph behind it
      await caret('About the box', 9);
      await worked('the Enter key in the title of a remark', () => editor.enter(), '<caption>About the</caption><para> box</para>');
      await back('the title of a remark');
      await caret('Keep the box.', 13);
      await worked('the Enter key in a remark', () => editor.enter(), '<note><para>Keep the box.</para><para/></note>');
      await back('a remark');
    });
  }
}

// ---- what is made of hints that lack something --------------------------------------------
{
  const elements = [{ name: 'doc', content: 'elements', holds: ['p', 'img', 'tab', 'tr'] }, { name: 'p', content: 'mixed', holds: [] }, { name: 'img', content: 'empty', holds: [] },
    { name: 'tab', content: 'elements', holds: ['p'] }, { name: 'tr', content: 'elements', holds: ['td'] }, { name: 'td', content: 'mixed', holds: [] }];
  const roles = [['image', 'img'], ['table', 'tab'], ['row', 'tr'], ['cell', 'td']].map(([role, element]) => ({ role, element, attribute: null, values: [], context: null, level: null, src: null }));
  const made = plain_sheet({ elements, attributes: {}, hints: { roles, elements: {} }, doctype: 'doc' });
  check(made.left.length === 2 && made.left.some(line => line.startsWith('image: "img"')) && made.left.some(line => line.startsWith('table: "tab"')), 'a picture without the attribute that names its file and a table without a row are said, and set by what they hold', made.left);
  check(/^\(element img \(name-shown\)\)$/m.test(made.text) && /^\(element tab \(process-children\)\)$/m.test(made.text) && /^\(element td \(text-paragraph\)\)$/m.test(made.text) && !made.text.includes('table-cell'), 'and no row is made where no table is');
  const odd = plain_sheet({ elements: [{ name: 'p', content: 'mixed', holds: [] }], hints: { roles: [{ role: 'bold', element: 'p', attribute: 'kind', values: ['a&b <c', 'caf\u00E9 "x"'], context: null, level: null, src: null }], elements: {} } });
  check(plain_sheet().text.includes('(root') && odd.text.includes(String.raw`'("a\U-0026;b \U-003C;c" "caf\U-00E9; \"x\"")`), 'a document type of nothing has its page; a value is written so that it is no markup', (/member.*/.exec(odd.text) ?? [''])[0]);
}

// ---- DocBook as it is declared, with DocBook's hints laid under ---------------------------
{
  const label = 'DocBook';
  const shaped = text => text.replaceAll(' id="', ' xml:id="').replaceAll(' lang="', ' xml:lang="').replaceAll('<math>', '<mathphrase>').replaceAll('</math>', '</mathphrase>');
  const files = { '/work/xml.dcl': data['/work/xml.dcl'], '/work/docbook.dtd': readFileSync(docbook_dtd), '/work/docbook.xml': encode(shaped(decode(data['/work/docbook.xml']))) };
  const under = lines_of(readFileSync(docbook_ed, 'utf8'));
  const it = await made_for(label, files, 'docbook.xml', 'docbook-made.dsl', { under });
  const text = it.made.text;
  check(it.declared.length > 400 && it.made.hints.own === false && it.made.hints.passed === 0 && it.made.made.roles >= 12, `${label}: ${it.declared.length} elements, a dozen of them set by their roles`, it.made.made);
  check(/^\(element \(sect1 title\) \(section-heading 1\)\)$/m.test(text) && /^\(element \(section title\) \(section-heading \(nested "section"\)\)\)$/m.test(text) && /^\(element \(chapter title\) \(section-heading 0\)\)$/m.test(text)
    && /^\(element \(book title\) \(section-heading 0\)\)$/m.test(text) && /^\(element title \(caption\)\)$/m.test(text), `${label}: the heading of what holds sections is a step larger than theirs, any other the title of what it is in`);
  check(/^\(element listitem \(item\)\)$/m.test(text) && /^\(element emphasis\n {2}\(cond \(\(member \(attribute-string "role"\) '\("strong" "bold"\)\)/m.test(text), `${label}: the items, and an emphasis that is bold by its role`);
  const said = texts_of(it.description);
  check(said.filter(t => t === '\u2022').length >= 2 && said.includes('1.'), `${label}: the lists of the book have their marks`, said.slice(0, 40));
  const handles = JSON.parse(readFileSync(docbook_handles, 'utf8'));
  for (const key of ['marks', 'lists', 'roles', 'asked', 'enter']) if (it.made.hints.handles[key] || handles[key]) handles[key] = { ...(it.made.hints.handles[key] ?? {}), ...(handles[key] ?? {}) };
  for (const kept of [false, true]) {
    await edited(label, it, 'docbook.xml', 'docbook-made.dsl', { ...it.made.hints.handles, ...handles }, kept, async ({ editor, caret, worked, back }) => {
      const para = await caret('Before the list.', 6);
      await worked('a character typed', () => editor.insert('x'), '<para>Beforex the list.</para>');
      await worked('the Enter key in a paragraph', () => editor.enter(), '<para>Beforex</para><para> the list.</para>');
      await worked('the Backspace key at its beginning', () => editor.erase(-1), '<para>Beforex the list.</para>');
      await back('typed, split and joined');
      await caret(para, 0, 6);
      await worked('bold over a word', () => editor.toggle('bold'), '<para><emphasis role="strong">Before</emphasis> the list.</para>');
      await back('bold');
      await caret(para, 3);
      await worked('a paragraph into a list', () => editor.toggle_list('bullets'), '<itemizedlist><listitem><para>Before the list.</para></listitem>');
      await back('a list');
      await caret('The first item.', 15);
      await worked('the Enter key at the end of an item', () => editor.enter(), '<listitem><para>The first item.</para></listitem><listitem><para/></listitem>');
      await worked('typed in the item that came', () => editor.insert('Between.'), '<listitem><para>Between.</para></listitem>');
      await back('an item');
      await caret(para, 3);
      await worked('a paragraph the heading of a section', () => editor.section());
      await back('a section');
      await caret('A section in a section', 9);
      await worked('the Enter key in a heading', () => editor.enter(), '<title>A section</title><para> in a section</para>');
      await back('the Enter key in a heading');
    });
  }
  // a document for every element: each set, and what takes text has its place
  if (every_dir === null) console.log('dazy-plain: SKIPPED -- a document for every element of DocBook: no directory of them named (docbook/tests/every-element.py writes them)');
  else {
    const engine = it.engine;
    engine.files.write('/work/dazy.dtd', files['/work/docbook.dtd']);
    const documents = readdirSync(every_dir).filter(name => name.endsWith('.xml')).sort();
    const unset = [];
    for (const name of documents) {
      const set = await set_by(engine, 'docbook-made.dsl', 'every.xml', readFileSync(join(every_dir, name)));
      if (!set.description) unset.push(`${name}: ${set.said}`);
    }
    check(documents.length >= it.declared.length && unset.length === 0, `${label}: a document for each of its ${documents.length} elements is set without a message`, unset.slice(0, 4));
    // (what is said ABOUT the document is left out, with what it holds: those have their places where the parameter shows them)
    const about = hidden_of(it);
    engine.files.write('/work/docbook-shown.dsl', encode(text.replace('(define %show-meta% #f)', '(define %show-meta% #t)')));
    const names = it.declared.filter(e => ['mixed', 'text', 'any'].includes(e.content)).map(e => e.name);
    const without = [];
    for (const name of names) {
      const path = join(every_dir, name.replace(/:/g, '_') + '.xml');
      const missing = existsSync(path) ? await place_of(engine, about.has(name) ? 'docbook-shown.dsl' : 'docbook-made.dsl', name, readFileSync(path, 'utf8')) : 'no document for it';
      if (missing) without.push(`${name}: ${missing}`);
    }
    check(without.length === 0 && about.size >= 5 && text.includes('(define %show-meta% #f)'),
      `${label}: each of its ${names.length} elements that take text has a place, without content and with a text in it -- ${[...about].filter(name => names.includes(name)).length} of them, which are said about the document, where the parameter shows that`, without.slice(0, 6));
  }
}

if (failed > 0) {
  console.log(`dazy-plain: FAIL (${failed} of ${checks} checks)`);
  for (const failure of failures) console.log('  ' + failure);
  process.exit(1);
}
console.log(`dazy-plain: PASS (${checks} checks: a stylesheet made from the document type -- for the letter, whose document type says nothing, and with hints; for the memo of the book; for a report that uses every role of a paragraph and of a line, and without its hints; for a manual with a title page, numbered sections, its contents, footnotes, terms, remarks and a table with a head; for DocBook with its hints laid under -- is ASCII and no markup, has a rule for every element, and sets the document without a message${servers > 0 ? `; the language server finds no problem in ${servers} of them` : '; NO language server beside the engine, so none asked'}; every element that takes text has a place without content and with a text in it; ${commands} commands of an editor on those pages -- typing, the Enter key, the Backspace key, marks, lists, a table, a section, a footnote from the catalogue, a list of terms, a reference; the contents and the head of a table following what is typed --, each valid, its caret on a page, its pages those of the file written${every_dir ? '; a document for every element of DocBook set' : ''})`);
