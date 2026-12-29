// tests/web/terms.mjs -- the index terms of a DocBook document made,
// changed and taken away as the panel of an index and its card do it
// (web/terms.mjs), over the book of DocBook's shape (tests/data).
//
//   node terms.mjs <core-dir> <engine-dir> <data-dir> <handles.json> [kept] [<a .dtd>]
//
// Without a document type named, the fixture's -- with index terms as an
// older DocBook declares them (a term is named by `id`) --; with one
// (docbook/dazy.dtd) DocBook as it is declared. After every command the
// round of tests/web/docbook.mjs is gone: the document is valid, it is
// written as its file, a second core reads that file as the same
// document, and the engine sets the file as the pages shown. And every
// command is ONE step of the history: taken back once, the file is the
// file it was.
//
// The stylesheet leaves an index term out where it stands unless
// %show-indexterms% says otherwise, as DocBook's do: the switch of the
// application (a definition given to the engine beside the stylesheet,
// `-V`) is worked here too -- shown, a term is no whole and what is
// typed into its part stands there.
//
// 'kept': the editor's engine keeps what it made.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import process from 'node:process';

const [core_dir, engine_dir, root, handles_path] = process.argv.slice(2, 6).map(p => resolve(p));
const kept = process.argv.slice(6).includes('kept');
const real = process.argv.slice(6).find(given => given.endsWith('.dtd'));
if (!handles_path) {
  console.log('usage: node terms.mjs <core-dir> <engine-dir> <data-dir> <handles.json> [kept] [<a .dtd>]');
  process.exit(2);
}
const ID = real === undefined ? 'id' : 'xml:id';
const shaped = text => (real === undefined ? text
  : text.replaceAll(' id="', ' xml:id="').replaceAll(' lang="', ' xml:lang="').replaceAll('<math>', '<mathphrase>').replaceAll('</math>', '</mathphrase>'));
// (the attributes of an element are said in the order they are declared in)
const ordered = text => text.replace(/<([^\s<>\/!?]+)((?:\s+[^\s=<>\/]+="[^"]*")+)(\s*\/?)>/g, (_, name, attributes, end) => `<${name} ${attributes.trim().match(/[^\s=]+="[^"]*"/g).sort().join(' ')}${end}>`);
const load = (dir, name) => import(pathToFileURL(join(dir, name)).href);
const { Core } = await load(core_dir, 'core.mjs');
const core_wasi = await load(core_dir, 'wasi.mjs');
const { Engine, Session } = await load(engine_dir, 'engine.mjs');
const engine_wasi = await load(engine_dir, 'wasi.mjs');
const { Editor, prolog_of } = await load(core_dir, 'editor.mjs');
const { Terms, mark_of } = await load(core_dir, 'terms.mjs');
const { index_lines, wrong_lines, place_line } = await load(core_dir, 'filing.mjs');

const failures = [];
let checks = 0, failed = 0, rounds = 0;
const check = (held, text) => { checks++; if (!held) { failed++; if (failures.length < 14) failures.push(text); } };
const stop = text => { console.log(`dazy-terms: FAIL -- ${text}`); process.exit(1); };
const decoder = new TextDecoder(), encoder = new TextEncoder();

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
  files['/work/docbook.xml'] = encoder.encode(shaped(decoder.decode(files['/work/docbook.xml'])));
} else {
  // the fixture's document type with index terms, as an older DocBook has them
  const inline = '<!ENTITY % inline "#PCDATA|';
  let dtd = decoder.decode(files['/work/docbook.dtd']);
  if (!dtd.includes(inline)) stop('the document type of the book has no entity for what stands in a line');
  dtd = dtd.replace(inline, inline + 'indexterm|option|') + `<!ELEMENT indexterm (primary?, ((secondary, ((tertiary, (see|seealso+)?) | see | seealso+)?) | see | seealso+)?)>
<!ATTLIST indexterm id ID #IMPLIED class (singular|startofrange|endofrange) #IMPLIED startref IDREF #IMPLIED significance (preferred|normal) #IMPLIED zone IDREFS #IMPLIED>
<!ELEMENT primary (#PCDATA|option|literal)*>
<!ATTLIST primary sortas CDATA #IMPLIED>
<!ELEMENT secondary (#PCDATA|option|literal)*>
<!ATTLIST secondary sortas CDATA #IMPLIED>
<!ELEMENT tertiary (#PCDATA|option|literal)*>
<!ATTLIST tertiary sortas CDATA #IMPLIED>
<!ELEMENT see (#PCDATA)>
<!ELEMENT seealso (#PCDATA)>
<!ELEMENT option (#PCDATA)>
`;
  files['/work/docbook.dtd'] = encoder.encode(dtd);
}
// the stylesheet: an index term is nothing where it stands, unless
// %show-indexterms% -- then it stands there between brackets, each part
// with its place
{
  const sheet = decoder.decode(files['/work/docbook.dsl']), end = '</style-specification-body>';
  if (!sheet.includes(end)) stop('the stylesheet of the book is not as this test takes it to be');
  files['/work/docbook.dsl'] = encoder.encode(sheet.replace(end, `(define %show-indexterms% #f)
(element indexterm (if %show-indexterms% (make sequence (literal "[") (process-children) (literal "]")) (empty-sosofo)))
(element primary (process-children))
(element secondary (make sequence (literal ", ") (process-children)))
(element tertiary (make sequence (literal ", ") (process-children)))
(element see (make sequence (literal "; see ") (process-children)))
(element seealso (make sequence (literal "; see also ") (process-children)))
(element option (make sequence font-family-name: "Courier" (process-children)))
` + end));
}
const handles = JSON.parse(readFileSync(handles_path, 'utf8'));
const source = decoder.decode(files['/work/docbook.xml']);
const core_module = await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm')));
const core = new Core(core_module, { cwd: '/work', files: new core_wasi.MemoryFiles(files) });
const engine_module = await WebAssembly.compile(readFileSync(join(engine_dir, 'engine.wasm')));
const options = () => ({ env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work', files: new engine_wasi.MemoryFiles(files) });
const plain = options(), engine = new Engine(engine_module, plain);
const editor = new Editor({ core, engine: kept ? new Session(engine_module, options()) : engine, prolog: prolog_of(source), stylesheet: 'docbook.dsl', declaration: 'xml.dcl', exact: true, written: true, stops: true, flowed: true, ...handles });
const opened = await editor.open('docbook.xml');
if (opened.status !== 0) stop(`docbook.xml is not opened: status ${opened.status}\n${opened.messages}`);
// (as the application does: what is a whole by its rule, and what is one while the pages show nothing of it)
const unless_shown = handles.unless_shown ?? [];
for (const element of handles.atomic ?? []) if (!unless_shown.includes(element)) await core.protect(2, element);
await editor.whole_unless_shown(unless_shown);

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
// the round: valid, written, read by a second core as the same document,
// and the file's pages are the pages shown
async function round(what) {
  rounds++;
  check(await core.valid(), `${what}: the document is not valid`);
  const written = await file();
  const second = new Core(core_module, { cwd: '/work', files: new core_wasi.MemoryFiles({ ...files, '/work/docbook.xml': encoder.encode(written) }) });
  const again = await second.open('docbook.xml', { declaration: 'xml.dcl' });
  check(again.status === 0 && await second.xml() === await xml(), `${what}: the file written is not read as the document${again.status ? ` (status ${again.status}: ${again.messages})` : ''}`);
  await editor.settle();
  plain.files.write('/work/written.xml', written);
  const set = await engine.run(['-t', 'canvas', '--origins', '-o', 'written.json', ...editor.more, '-d', 'docbook.dsl', 'xml.dcl', 'written.xml']);
  check(set.status === 0 && !set.stderr && JSON.stringify(JSON.parse(plain.files.text('/work/written.json'))) === JSON.stringify({ ...editor.description, version: 1 }), `${what}: the pages of the file written are not the pages shown`);
  return written;
}
const has = async (what, expected) => check(ordered(await xml()).includes(ordered(shaped(expected))), `${what}: the document has no ${shaped(expected)}\n   ${(await xml()).slice(0, 700)}`);
// a command taken back with one step: the file as it was before it
async function once(what, before) {
  check(await editor.undo(), `${what}: nothing to take back`);
  check(await file() === before, `${what}: taken back once, the file is not the file it was`);
  await round(`${what}, taken back`);
  check(await editor.redo(), `${what}: nothing to take again`);
  await round(`${what}, taken again`);
}

const terms = new Terms(editor);
const original = await file();
check(original === source, 'the file is written as it was read');

// ---- what the document type has of an index ----
const can = await terms.able();
check(can !== null && can.id === ID && can.range && can.preferred && can.sortas && can.parts.join() === 'secondary,tertiary,see,seealso', `what the document type has of an index: ${JSON.stringify(can)}`);
{
  // (a document type without index terms: the letter)
  const letter = new Core(core_module, { cwd: '/work', files: new core_wasi.MemoryFiles(files) });
  check((await letter.open('letter.xml', { declaration: 'xml.dcl' })).status === 0 && await new Terms({ core: letter, verbatim: new Set() }).able() === null, 'a document type without index terms has none');
}

// ---- reading changes nothing ----
{
  const settings = editor.settings;
  const para = await caret('Before the list.', 9);
  const here = await terms.here();
  const { anchor, focus } = await editor.selection();
  check(here.text === 'the' && here.from.holder === para && here.from.at === 7 && here.to.at === 10 && !here.several && here.term < 0, `the word at the caret: ${JSON.stringify(here)}`);
  check(anchor.holder === para && anchor.at === 9 && focus.at === 9 && !await editor.selected(), 'and the caret stands where it stood, nothing selected');
  const index = await terms.index();
  check(index.lines.length === 0 && await terms.index() === index && editor.settings === settings && !await core.can_undo() && await file() === original, 'the index of a document without a term: nothing, and asking leaves the document and its pages as they were');
  await caret('Before the list.', 7, 15);
  const over = await terms.here();
  check(over.text === 'the list' && over.from.at === 7 && over.to.at === 15, `what is selected: ${JSON.stringify(over)}`);
  await caret('Before the list.', 15, 7);
  const back = await terms.here();
  check(back.text === 'the list' && back.from.at === 7 && back.to.at === 15, 'selected backward: its ends in the order of the document');
}

// ---- a term comes in, right before the word ----
let first;
{
  const para = await caret('Before the list.', 9);
  const before = await file();
  check(await terms.make({ primary: { text: 'lists' } }, await terms.here()), `a term at the word: ${terms.why}`);
  await has('a term at the word', '<para>Before <indexterm><primary>lists</primary></indexterm>the list.</para>');
  first = terms.made;
  check(await core.parent(first) === para && await core.name(first) === 'indexterm', 'the term made is said');
  const { focus } = await editor.selection();
  check(focus.holder === para && focus.at === 10, `the caret stays in its word, behind the term: ${focus.at}`);
  await round('a term at the word');
  await once('a term at the word', before);
  first = (await terms.read())[0].node;
  check(await core.atom(first) === first, 'the pages show nothing of it: a whole');
  // (the caret taken to it stands behind it, and "index this" there opens it)
  await editor.go_to(first);
  const here = await terms.here();
  check(here.term === first, `right behind a term, that term is what is asked of: ${JSON.stringify(here)}`);
  // (but with text selected from there on, what is selected is)
  const stood = await editor.selection();
  await core.keep(1, stood.focus.holder, stood.focus.at + 3, true);
  const over = await terms.here();
  check(over.term < 0 && over.text === 'the', `with text selected behind a term, what is selected is asked of: ${JSON.stringify(over)}`);
  await core.keep(1, stood.focus.holder, stood.focus.at, true);
  // with every part, the place to read first, what a part is sorted as, an element around its text
  await caret('The first item.', 4);
  const whole = await file();
  check(await terms.make({ primary: { text: '-V', sortas: 'v', wraps: [['option', {}]] }, secondary: { text: ' first   item ' }, tertiary: { text: 'third' }, seealso: ['lists', ' other  things '], preferred: true }, await terms.here()), `a term with every part: ${terms.why}`);
  await has('a term with every part', `<para>The <indexterm significance="preferred"><primary sortas="v"><option>-V</option></primary><secondary>first item</secondary><tertiary>third</tertiary><seealso>lists</seealso><seealso>other things</seealso></indexterm>first item.</para>`);
  await round('a term with every part');
  await once('a term with every part', whole);
  const read = await terms.read();
  check(read.length === 2 && read[1].primary.text === '-V' && read[1].primary.sortas === 'v' && JSON.stringify(read[1].primary.wraps) === '[["option",{}]]' && read[1].preferred && read[1].seealso.join('|') === 'lists|other things', `read again: ${JSON.stringify(read[1])}`);
  // (what the document type does not take leaves nothing behind)
  const steps = await core.can_undo(), was = await file();
  await caret('The first item.', 4);
  check(!await terms.make({ primary: { text: 'x' }, see: 'y', tertiary: { text: 'z' } }, await terms.here()) && terms.why !== '' && await file() === was, `a tertiary without a secondary is not taken, and nothing of it is left: ${terms.why}`);
  check(!await terms.make({ primary: { text: '  ' } }, await terms.here()) && await file() === was && steps === await core.can_undo(), 'a term without a primary is none');
  check(await editor.undo() && (await file()).includes('<indexterm><primary>lists') && !(await file()).includes('first item</secondary>'), 'and the step before it is the one taken back next');
  await editor.redo();
}

// ---- a term between two paragraphs: at the beginning of the text behind it, it is the term asked of ----
if (real !== undefined) {
  const para = await saying('Before the list.'), holder = await core.parent(para), at = await core.offset(para), before = await file();
  check(await terms.make({ primary: { text: 'between' } }, { from: { holder, at } }) && await core.parent(terms.made) === holder, `a term between a heading and a paragraph: ${terms.why}`);
  await round('a term between paragraphs');
  await editor.land(terms.made);
  const { focus } = await editor.selection(), here = await terms.here();
  check(focus.holder === para && focus.at === 0 && here.term === terms.made && (await terms.at_caret())[0] === terms.made, `the caret taken to it is at the beginning of the paragraph behind it, and the term is found from there: ${JSON.stringify(here)}`);
  check(await terms.remove(terms.made) && await file() === before, 'and taken away');
}

// ---- a term that ends its paragraph: before it, it is the term asked of ----
{
  const para = await saying('Its only paragraph.'), end = await core.units(para), before = await file();
  check(await terms.make({ primary: { text: 'ending' } }, { from: { holder: para, at: end } }) && await core.parent(terms.made) === para && await core.offset(terms.made) === end, `a term at the end of a paragraph: ${terms.why}`);
  const last = terms.made;
  await round('a term at the end of a paragraph');
  await editor.land(last);
  let { focus } = await editor.selection(), here = await terms.here();
  check(focus.holder === para && focus.at === end && here.term === last && (await terms.at_caret()).join() === String(last),
    `the caret taken to a term that ends its paragraph is before it, and the term is found from there: ${JSON.stringify(here)}, ${await terms.at_caret()}`);
  // (a second one behind it: the caret is taken before both, and both are found, the nearest first)
  check(await terms.make({ primary: { text: 'ending too' } }, { from: { holder: para, at: end + 1 } }) && await core.offset(terms.made) === end + 1, `a second term at the end of a paragraph: ${terms.why}`);
  const second = terms.made;
  await editor.land(second);
  ({ focus } = await editor.selection());
  check(focus.holder === para && focus.at === end && (await terms.at_caret()).join() === [last, second].join() && (await terms.here()).term === last,
    `two terms that end a paragraph are found from before them, the nearest first: ${await terms.at_caret()}`);
  // (terms that stand before text are not found from before them: the caret is taken behind those)
  const begins = await saying('Before the list.');
  await caret(begins, 7);
  check((await terms.at_caret()).length === 0, 'a term behind the caret with text behind it is not the term the caret is at');
  check(await terms.remove(second) && await terms.remove(last) && await file() === before, 'and taken away');
}

// ---- in an element that takes no term: before it, in the same paragraph ----
{
  const code = await saying('code and a  of it'), para = await core.parent(code), before = await file();
  await caret(code, 3);
  const taken = await terms.make({ primary: { text: 'code' } }, await terms.here());
  if (real === undefined) {
    check(taken && await core.parent(terms.made) === para && await core.offset(terms.made) === await core.offset(code) - 1, `in a piece of code, which takes none: before it (${terms.why})`);
    await round('a term before a piece of code');
    await once('a term before a piece of code', before);
    check(await terms.remove(terms.made), 'and taken away');
  } else {
    // (DocBook's code is a name, and the caret in a name asks of the whole name: the term stands before it)
    check(taken && await core.parent(terms.made) === para && await core.offset(terms.made) === await core.offset(code) - 1 && (await terms.term_at(terms.made)).primary.text === 'code', `in DocBook's code, a name: before it (${terms.why})`);
    check(await terms.remove(terms.made), 'and taken away');
  }
  check(await file() === before, 'the file as it was');
}

// ---- a range ----
let range;
{
  const from = await saying('The second item, of two paragraphs.'), to = await saying('Its second paragraph.'), before = await file();
  await core.keep(0, from, 4, true); await core.keep(1, to, 10, true);
  const here = await terms.here();
  check(here.several && here.from.holder === from && here.to.holder === to && here.text === 'second item, of two paragraphs.', `selected over two paragraphs: ${JSON.stringify(here)}`);
  check(await terms.make({ primary: { text: 'Second Items!' } }, here, { range: true }), `a range over what is selected: ${terms.why}`);
  await has('a range', `<para>The <indexterm class="startofrange" ${ID}="ix.second-items"><primary>Second Items!</primary></indexterm>second item, of two paragraphs.</para>`);
  await has('a range', '<para>Its second<indexterm class="endofrange" startref="ix.second-items"/> paragraph.</para>');
  await round('a range');
  await once('a range', before);
  range = (await terms.read()).find(t => t.kind === 'startofrange');
  const end = await terms.other_end(range);
  check(end !== null && end.kind === 'endofrange' && (await terms.other_end(end)).node === range.node, 'a range knows its other end, either way');
  // a second of the same wording: a name of its own
  await core.keep(0, from, 0, true); await core.keep(1, from, 3, true);
  check(await terms.make({ primary: { text: 'Second Items!' } }, await terms.here(), { range: true }), `a second range of the same wording: ${terms.why}`);
  await has('a second range', `<indexterm class="startofrange" ${ID}="ix.second-items-2"><primary>Second Items!</primary></indexterm>`);
  await round('a second range');
  const second = terms.made, with_two = await file();
  // taken away: both ends, one step
  check(await terms.remove(second) && !(await xml()).includes('ix.second-items-2'), `a range taken away goes with its end: ${terms.why}`);
  await round('a range taken away');
  await once('a range taken away', with_two);
  await editor.undo();
  // ... and from its end
  const ends = (await terms.read()).filter(t => t.kind === 'endofrange');
  check(ends.length === 2, `two ranges again: ${ends.length} ends`);
  check(await terms.remove(ends.find(t => t.startref === 'ix.second-items-2').node) && !(await xml()).includes('ix.second-items-2') && (await xml()).includes('ix.second-items"'), 'taken away at its end, a range goes with its beginning');
  await round('a range taken away at its end');
  // the whole section
  await caret('Its only paragraph.', 3);
  const section = await terms.section_here();
  check(section !== null && section.name === 'sect2' && await core.own_text(section.from.holder) === 'Its only paragraph.' && section.to.at === 19, `the section of the caret: ${JSON.stringify(section)}`);
  check(await terms.make({ primary: { text: 'deeper' } }, section, { range: true }), `a range over the section: ${terms.why}`);
  await has('a range over a section', `<title>A section in a section</title><para><indexterm class="startofrange" ${ID}="ix.deeper"><primary>deeper</primary></indexterm>Its only paragraph.<indexterm class="endofrange" startref="ix.deeper"/></para>`);
  await round('a range over a section');
  // (the section of a section that holds sections: its first paragraph is no heading)
  await caret('Before the list.', 2);
  const outer = await terms.section_here();
  check(outer.name === 'sect1' && (await core.xml(outer.from.holder)).startsWith('<para>Before') && await core.own_text(outer.to.holder) === 'Its only paragraph.', `the section around it: from ${await core.xml(outer.from.holder)}`);
}

// ---- a term changed ----
{
  const node = (await terms.read()).find(t => t.primary?.text === '-V').node, before = await file();
  check(await terms.change(node, { primary: { text: '-W', sortas: 'w', wraps: [['option', {}]] }, secondary: { text: 'first item', sortas: 'item' }, tertiary: null, seealso: [], see: 'lists', preferred: false }), `a term changed: ${terms.why}`);
  await has('a term changed', '<indexterm><primary sortas="w"><option>-W</option></primary><secondary sortas="item">first item</secondary><see>lists</see></indexterm>');
  await round('a term changed');
  await once('a term changed', before);
  // (a part that is not named stays; one made empty goes with what stands under it)
  const mid = await file();
  check(await terms.change(node, { see: null, seealso: ['a', 'b', 'c'] }) && (await terms.term_at(node)).seealso.join() === 'a,b,c' && (await terms.term_at(node)).secondary.text === 'first item', `what it refers to, changed alone: ${terms.why}`);
  check(await terms.change(node, { seealso: ['b'] }) && (await terms.term_at(node)).seealso.join() === 'b', 'fewer of them');
  check(await terms.change(node, { secondary: { text: '' }, seealso: [] }), `its secondary taken away: ${terms.why}`);
  await has('a secondary taken away', '<indexterm><primary sortas="w"><option>-W</option></primary></indexterm>');
  check(await terms.change(node, { primary: { text: 'plain words', sortas: '' } }), `a primary typed anew: ${terms.why}`);
  // (typed, not taken from an entry: in the elements it stood in)
  await has('a primary typed anew', '<indexterm><primary><option>plain words</option></primary></indexterm>');
  check(await terms.change(node, { primary: { text: 'plain words', wraps: [] }, secondary: { text: 's' }, tertiary: { text: 't' }, preferred: true }), `and written as an entry without them writes it: ${terms.why}`);
  await has('a term written as another', '<indexterm significance="preferred"><primary>plain words</primary><secondary>s</secondary><tertiary>t</tertiary></indexterm>');
  await round('a term changed again');
  const was = await file();
  check(!await terms.change(node, { primary: { text: '' } }) && !await terms.change(node, { secondary: null }) && await file() === was, `what would be no term is not done: ${terms.why}`);
  check(await terms.change(node, {}) && await file() === was, 'changed to what it is: nothing');
  for (let i = 0; i < 6 && await file() !== mid; i++) await editor.undo();
  check(await file() === mid, 'the five changes, five steps back');
  check(!await terms.change(range.node + 100000, {}) && !await terms.change((await terms.other_end(range)).node, { primary: { text: 'x' } }), 'what is no term, and the end of a range, are not changed');
}

// ---- the index of it, and commands on its lines ----
{
  // more terms: the same wording five times, two entries that are one
  for (const [said, at] of [['Its second paragraph.', 4], ['A list in an item.', 2], ['And its second item.', 8], ['What a note says is a paragraph in it.', 7], ['What the term means.', 5]]) {
    await caret(said, at);
    check(await terms.make({ primary: { text: 'lists' }, ...(said.startsWith('A list') ? { secondary: { text: 'in an item' } } : {}) }, await terms.here()), `a term in "${said}": ${terms.why}`);
  }
  await caret('And what that one means.', 4);
  await terms.make({ primary: { text: 'List' }, secondary: { text: 'meaning' } }, await terms.here());
  let index = await terms.index();
  check(await terms.index() === index, 'asked again with no term changed: the same index');
  const line = text => index.lines.findIndex(l => l.texts.join(', ') === text);
  check(line('lists') >= 0 && index.lines[line('lists')].places === 5 && index.lines[line('lists')].under === 1 && index.counts.terms === (await terms.read()).length, `the index of the document: ${index_lines(index).join(' | ')}`);
  check(wrong_lines(index).some(w => w.startsWith('alike\tList: lists')) && wrong_lines(index).some(w => w === 'beside\tlists: 5 of its own, 1 secondary') && wrong_lines(index).some(w => w === 'alone\tlists, in an item'), `what is wrong with it: ${wrong_lines(index).join(' | ')}`);

  // another wording everywhere
  let before = await file();
  check(await terms.reword(index, line('lists'), 'bullet lists') === 6, `another wording everywhere: ${terms.why}`);
  check(!(await xml()).includes('<primary>lists</primary>') && (await xml()).split('<primary>bullet lists</primary>').length === 7 && (await xml()).includes('<primary>bullet lists</primary><secondary>in an item</secondary>'), 'every term of the line and of the lines under it says it');
  await round('another wording everywhere');
  await once('another wording everywhere', before);
  index = await terms.index();
  check(line('bullet lists') >= 0 && line('lists') < 0, 'the index is another');
  // (to a wording the index has: written as that entry writes it, one entry from then on)
  before = await file();
  check(await terms.reword(index, line('List'), 'bullet lists') === 1 && (await xml()).includes('<primary>bullet lists</primary><secondary>meaning</secondary>'), 'to the wording of another entry: one entry');
  await once('reworded into another entry', before);
  await editor.undo();
  index = await terms.index();

  // two entries made one
  before = await file();
  check(await terms.merge(index, line('List'), line('bullet lists')) === 1, `two entries made one: ${terms.why}`);
  index = await terms.index();
  check(line('List') < 0 && index.lines[line('bullet lists')].under === 2 && line('bullet lists, meaning') >= 0, `the index has one of them: ${index_lines(index).join(' | ')}`);
  await round('two entries made one');
  await once('two entries made one', before);
  // (a secondary into another secondary of its primary)
  index = await terms.index();
  before = await file();
  check(await terms.merge(index, line('bullet lists, meaning'), line('bullet lists, in an item')) === 1 && (await xml()).split('<secondary>in an item</secondary>').length === 3, `a secondary into another: ${terms.why}`);
  await once('a secondary into another', before);
  index = await terms.index();
  check(await terms.merge(index, line('bullet lists'), line('bullet lists, in an item')) === -1 && await terms.merge(index, line('deeper'), line('deeper')) === -1, 'lines of two levels, or one line, are not made one');

  // the places of an entry made a secondary of another
  before = await file();
  check(await terms.under(index, line('deeper'), 'bullet lists') === 1, `an entry made a secondary of another: ${terms.why}`);
  await has('an entry under another', `<indexterm class="startofrange" ${ID}="ix.deeper"><primary>bullet lists</primary><secondary>deeper</secondary></indexterm>`);
  await round('an entry under another');
  await once('an entry under another', before);
  await editor.undo();
  // (one with secondaries: they are its tertiaries then; with what the other is sorted as)
  index = await terms.index();
  before = await file();
  check(await terms.under(index, line('bullet lists'), '-W', 'lists of bullets') === 7, `one with secondaries under another: ${terms.why}`);
  await has('one with secondaries under another', '<indexterm><primary sortas="w"><option>-W</option></primary><secondary>lists of bullets</secondary><tertiary>in an item</tertiary></indexterm>');
  await round('one with secondaries under another');
  index = await terms.index();
  const under_it = await file();
  check(await terms.under(index, line('-W'), 'deeper') === -1 && terms.why.includes('tertiary') && await file() === under_it, `one with tertiaries has no room under another, and nothing of it is done: ${terms.why}`);
  await once('one with secondaries under another', before);
  await editor.undo();
  check(await file() === before, 'taken back');

  // all its terms taken away
  index = await terms.index();
  before = await file();
  const count = (await terms.read()).length;
  check(await terms.remove_all(index, line('Second Items!')) === 1 && (await terms.read()).length === count - 2, `all the terms of a line taken away, a range with its end: ${terms.why}`);
  await round('the terms of a line taken away');
  await once('the terms of a line taken away', before);
  await editor.undo();
  index = await terms.index();
  check(await terms.remove_all(index, line('bullet lists')) === 7 && !(await xml()).includes('bullet lists'), 'and of a line with lines under it');
  await once('seven terms taken away', before);
  await editor.undo();
}

// ---- a name: a part of a term marked up as the text marks it up ----
{
  const start = await file();
  const literal = await saying('literal'), para = await core.parent(literal);
  check(can.names.includes('literal') && can.names.includes('option') && !can.names.includes('para') && !can.names.includes('emphasis'), `the elements a name is marked up with, of those a part takes: ${can.names}`);
  // the caret in such an element of the text: the whole name, its element, and the place before it
  await caret(literal, 3);
  const here = await terms.here();
  check(here.text === 'literal' && here.mark === 'literal' && here.from.holder === para && here.from.at === await core.offset(literal) && here.term < 0, `the name the caret is in: ${JSON.stringify(here)}`);
  await caret(literal, 0, 3);
  const some = await terms.here();
  check(some.text === 'lit' && some.mark === 'literal' && some.from.holder === literal && some.from.at === 0, `a piece of a name selected: that piece, in the name's element: ${JSON.stringify(some)}`);
  await caret(literal, 0, 7);
  const all = await terms.here();
  check(all.text === 'literal' && all.mark === 'literal' && all.from.holder === para, 'all of it selected: the name');
  await caret('Before the list.', 9);
  check((await terms.here()).mark === '', 'a word of the text is no name');
  let before = await file();
  check(await terms.make({ primary: { text: here.text, mark: here.mark } }, here), `a name indexed: ${terms.why}`);
  await has('a name indexed', '<indexterm><primary><literal>literal</literal></primary></indexterm><literal>literal</literal>');
  await round('a name indexed');
  await once('a name indexed', before);
  // what says which thing of the name is meant stands outside its element; a part without a name is plain
  const at = async said => { const holder = await saying(said); return { from: { holder, at: 0 }, to: { holder, at: 0 }, several: false }; };
  check(await terms.make({ primary: { text: 'literal  (an element)', mark: 'literal' }, secondary: { text: '-x', mark: 'option', sortas: 'x' }, tertiary: { text: 'plain', mark: '' } }, await at('What the term means.')), `a name with what says which: ${terms.why}`);
  await has('a name with what says which', '<indexterm><primary><literal>literal</literal> (an element)</primary><secondary sortas="x"><option>-x</option></secondary><tertiary>plain</tertiary></indexterm>');
  const made = terms.made;
  let read = await terms.term_at(made);
  check(read.primary.text === 'literal (an element)' && mark_of(read.primary) === 'literal' && mark_of(read.secondary) === 'option' && mark_of(read.tertiary) === '', 'read again: filed by its text, marked up with its element');
  await round('a name with what says which');
  // another wording typed into the card: the name's element stays, what is unchanged stays as it is written
  before = await file();
  check(await terms.change(made, { primary: { text: 'verbatim (an element)' }, secondary: { text: '-y', sortas: 'x' } }), `a marked-up part worded anew: ${terms.why}`);
  await has('a marked-up part worded anew', '<indexterm><primary><literal>verbatim</literal> (an element)</primary><secondary sortas="x"><option>-y</option></secondary><tertiary>plain</tertiary></indexterm>');
  await once('a marked-up part worded anew', before);
  // the element taken off, another set
  check(await terms.change(made, { primary: { text: 'verbatim (an element)', mark: '' }, secondary: { text: '-y', mark: 'literal', sortas: 'x' } }), `the markup of a part changed: ${terms.why}`);
  await has('the markup of a part changed', '<indexterm><primary>verbatim (an element)</primary><secondary sortas="x"><literal>-y</literal></secondary><tertiary>plain</tertiary></indexterm>');
  await round('the markup of a part changed');
  // names with a sign between them, each in its element: worded anew in that form
  check(await terms.change(made, { primary: { text: '-a+-b', runs: [{ text: '-a', wraps: [['option', {}]] }, { text: '+', wraps: [] }, { text: '-b', wraps: [['option', {}]] }] }, secondary: null, tertiary: null }), `a part written in several runs: ${terms.why}`);
  await has('a part written in several runs', '<indexterm><primary><option>-a</option>+<option>-b</option></primary></indexterm>');
  check(mark_of((await terms.term_at(made)).primary) === null && await terms.change(made, { primary: { text: '-c+-d+-e' } }), `worded anew: ${terms.why}`);
  await has('several names worded anew', '<indexterm><primary><option>-c</option>+<option>-d</option>+<option>-e</option></primary></indexterm>');
  check(await terms.change(made, { primary: { text: 'no sign' } }), 'and what has not that form is plain');
  await has('a wording without the sign', '<indexterm><primary>no sign</primary></indexterm>');
  await round('a part of several runs');
  check(await terms.remove(made), 'and taken away');

  // a line its terms do not write alike: said, and written alike with one command
  for (const [said, primary] of [['Its second paragraph.', { text: 'literal' }], ['A list in an item.', { text: 'literal', mark: 'option' }], ['And its second item.', { text: 'literal', mark: 'literal' }]])
    check(await terms.make({ primary }, await at(said)), `a term in "${said}": ${terms.why}`);
  let index = await terms.index();
  const line = text => index.lines.findIndex(l => l.texts.join(', ') === text);
  check(index.lines[line('literal')].places === 4 && index.lines[line('literal')].shapes.length === 3 && wrong_lines(index).includes('marked\tliteral: <literal>literal</literal> and literal and <option>literal</option>') && mark_of(index.lines[line('literal')].part) === 'literal',
    `four terms of one text are one line, which does not write its name alike: ${wrong_lines(index).filter(w => w.startsWith('marked')).join(' | ')}`);
  before = await file();
  // (its wording as it is: every term as the line shows it)
  check(await terms.reword(index, line('literal'), 'literal') === 4, `the terms of a line written alike: ${terms.why}`);
  index = await terms.index();
  check(index.lines[line('literal')].shapes.join() === '<literal>literal</literal>' && !wrong_lines(index).some(w => w.startsWith('marked')) && (await xml()).split('<primary><literal>literal</literal></primary>').length === 5, 'all four in the element, nothing said any more');
  await round('the terms of a line written alike');
  await once('the terms of a line written alike', before);
  // another wording everywhere keeps the element; one said sets it; none takes it off
  before = await file();
  index = await terms.index();
  check(await terms.reword(index, line('literal'), 'verbatim (element)') === 4 && (await xml()).split('<primary><literal>verbatim</literal> (element)</primary>').length === 5, `another wording everywhere, in the name's element: ${terms.why}`);
  await once('another wording of a name', before);
  await editor.undo();
  index = await terms.index();
  check(await terms.reword(index, line('literal'), 'literal', { mark: 'option' }) === 4 && (await xml()).split('<primary><option>literal</option></primary>').length === 5, 'another element for the name, in all its terms');
  await once('another element for a name', before);
  await editor.undo();
  index = await terms.index();
  check(await terms.reword(index, line('literal'), 'literal', { mark: '' }) === 4 && (await xml()).split('<primary>literal</primary>').length === 5 && !(await xml()).includes('<primary><literal>'), 'and none: a notion');
  await once('the element of a name taken off', before);
  await editor.undo();
  check(await file() === before, 'taken back');

  // two entries made one: written as the one that stays writes it
  check(await terms.make({ primary: { text: 'plain name' }, secondary: { text: 'under it' } }, await at('What a note says is a paragraph in it.')) && await terms.make({ primary: { text: 'opt (a switch)', mark: 'option' }, secondary: { text: 'sub', mark: 'literal' } }, await at('What the term means.')), `two entries: ${terms.why}`);
  index = await terms.index();
  before = await file();
  check(await terms.merge(index, line('plain name, under it'), line('opt (a switch), sub')) === 1, `a secondary made one with a marked-up one: ${terms.why}`);
  check((await xml()).split('<indexterm><primary><option>opt</option> (a switch)</primary><secondary><literal>sub</literal></secondary></indexterm>').length === 3, 'both parts as the line that stays writes them');
  await round('made one with a marked-up entry');
  await once('made one with a marked-up entry', before);
  await editor.undo();
  // an entry made a secondary of a marked-up one: the primary as that one writes it, its own name kept under it
  index = await terms.index();
  check(await terms.under(index, line('literal'), 'opt (a switch)') === 4, `a name made a secondary of another: ${terms.why}`);
  index = await terms.index();
  check(index.lines[line('opt (a switch), literal')].places === 4 && index.lines[line('opt (a switch), literal')].shapes.join() === '<literal>literal</literal>' && index.lines[line('opt (a switch)')].shapes.join() === '<option>opt</option> (a switch)' && !wrong_lines(index).some(w => w.startsWith('marked')),
    `under it, each written one way: ${index.lines.filter(l => l.texts[0].startsWith('opt')).map(l => l.shapes.join('/')).join(' | ')}`);
  await round('a name under another');
  await once('a name under another', before);
  for (let i = 0; i < 40 && await file() !== start; i++) await editor.undo();
  check(await file() === start, 'all of it taken back');
}

// ---- where the words of an entry stand and are not indexed ----
{
  const index = await terms.index(), line = index.lines.findIndex(l => l.texts[0] === 'bullet lists');
  const before = await file();
  check(await terms.reword(index, line, 'paragraph') === 7, 'the entry reworded');
  const lines = got => got.places.map(place => `${place.heading}: ${place_line(place.said)}${place.more ? ` +${place.more}` : ''}`);
  const of = async name => { const now = await terms.index(); return [now, now.lines.findIndex(l => l.texts.join(', ') === name)]; };
  let [now, at] = await of('paragraph');
  const selection = await editor.selection(), settings = editor.settings;
  let got = await terms.unindexed(now, at);
  check(got !== null && got.said.join() === 'paragraph' && got.stood === got.places.length + got.indexed && got.indexed > 0, `what the entry is looked for by, and in how many paragraphs it stands: ${JSON.stringify(got && [got.said, got.stood, got.indexed])}`);
  // (reading changes nothing: not the document, not what is selected, not the pages)
  check(await file() !== before && JSON.stringify(await editor.selection()) === JSON.stringify(selection) && editor.settings === settings, 'reading them selects nothing and sets nothing');
  // (one place a paragraph, in the order of the book, each with its sentence under the heading of its section; no heading among them, and no paragraph with a term of the entry)
  check(lines(got)[0] === 'Paragraphs and what is in them: A *paragraph* with emphasis, with code and a part of it, with a literal and a reference to .'
    && lines(got)[1] === 'Lists, whose items hold paragraphs: The second item, of two *paragraphs*.' && !lines(got).some(l => l.includes('*Paragraphs* and what')) && !lines(got).some(l => l.includes('second paragraph')) && !lines(got).some(l => l.includes('What a note says')) && got.places.length >= 4,
    `where its words stand and no term of the entry does: ${lines(got).join(' | ')}`);
  check(new Set(got.places.map(place => place.key)).size === got.places.length, 'each place once');
  // (the word as it stands there is what is selected, with its ending)
  check(await editor.select_between(got.places[1].from, got.places[1].to) && await editor.copy() === 'paragraphs', `a place gone to: its word selected whole (${await editor.copy()})`);
  // (the first of them is indexed: one step, right before the word, and its paragraph is none of them from then on)
  const was = await file(), second = got.places[1];
  check(await terms.unindexed_take(now, at, got.places[0]), `a place gets a term of the entry: ${terms.why}`);
  check((await xml()).includes('<para>A <indexterm><primary>paragraph</primary></indexterm>paragraph with'), `right before the word: ${(await xml()).slice(100, 300)}`);
  await once('a place found indexed', was);
  // (a place of the document as it was is not taken: the places are read anew first)
  check(!await terms.unindexed_take(now, at, second) && terms.why.includes('another since') && (await xml()).split('<primary>paragraph</primary>').length === 9, `a place read before the document changed is not indexed: ${terms.why}`);
  [now, at] = await of('paragraph');
  const then = await terms.unindexed(now, at);
  check(then.places.length === got.places.length - 1 && then.places[0].key === second.key && then.indexed === got.indexed + 1, `read anew, the others are as they were: ${lines(then).join(' | ')}`);
  // a range of the entry: what lies in it is indexed
  const section = await saying('Lists, whose items hold paragraphs'), inside = then.places.filter(place => place.heading === 'Lists, whose items hold paragraphs').length;
  await caret(await saying('Before the list.'), 3);
  check(inside > 0 && await terms.make({ primary: { text: 'paragraph' } }, await terms.section_here(), { range: true }), `a range of the entry over a section: ${terms.why}`);
  [now, at] = await of('paragraph');
  const ranged = await terms.unindexed(now, at);
  check(ranged.places.length < then.places.length && !ranged.places.some(place => place.heading === 'Lists, whose items hold paragraphs') && ranged.indexed > then.indexed, `what lies in a range of the entry is indexed: ${lines(ranged).join(' | ')} (${section})`);
  check(await editor.undo(), 'the range taken back');
  // a line under a primary: where the primary stands and its own words do, in one sentence
  await caret(await saying('Before the list.'), 3);
  check(await terms.make({ primary: { text: 'item' }, secondary: { text: 'the second' } }, await terms.here()), `a term with a secondary: ${terms.why}`);
  [now, at] = await of('item, the second');
  const under = await terms.unindexed(now, at);
  check(under !== null && under.said.join('|') === 'item|the second' && lines(under).join(' | ') === 'Lists, whose items hold paragraphs: The *second* *item*, of two paragraphs. | Lists, whose items hold paragraphs: And its *second* *item*.',
    `a line under a primary is found where its own words stand in the primary's sentence, whatever their order: ${under && lines(under).join(' | ')}`);
  const laid = await file();
  check(await terms.unindexed_take(now, at, under.places[1]) && (await xml()).includes('second <indexterm><primary>item</primary><secondary>the second</secondary></indexterm>item.</para>'), `and gets a term of that line, before the primary's word: ${terms.why} ${(await xml()).match(/And its[^]{0,160}/)}`);
  await once('a place of a line under a primary indexed', laid);
  check(await editor.undo() && await editor.undo(), 'both taken back');
  // a name: exactly, where the text marks it up so -- and the term before its element
  const name = await saying('literal');
  await caret(name, 2);
  check(await terms.make({ primary: { text: 'another', mark: 'literal' } }, { from: { holder: await saying('Before the list.'), at: 0 } }), `a name indexed elsewhere: ${terms.why}`);
  [now, at] = await of('another');
  const named = await terms.unindexed(now, at);
  check(named !== null && named.places.length === 1 && lines(named)[0].endsWith('*another* one') && named.stood === 1, `a name is found where the text has it in its element, not where the word stands: ${named && lines(named).join(' | ')}`);
  const term_before = await file();
  check(await terms.unindexed_take(now, at, named.places[0]) && (await xml()).includes('<term><indexterm><primary><literal>another</literal></primary></indexterm><literal>another</literal> one</term>'), `its term stands before the element, written as the index writes it: ${terms.why}`);
  await once('a name found indexed', term_before);
  while (await file() !== before && await editor.undo());
  check(await file() === before, 'taken back');
}

// ---- the switch: index terms shown where they stand ----
{
  const node = (await terms.read())[0].node, before = await file();
  check((await editor.whole_unless_shown(unless_shown)).join() === 'indexterm' && await core.atom(node) === node, 'left out where it stands, an index term is a whole');
  // (a definition beside the stylesheet, which is not written)
  editor.more = [...editor.more, '-V', '(define %show-indexterms% #t)'];
  await editor.set({ whole: true });
  check((await editor.whole_unless_shown(unless_shown)).length === 0 && await core.atom(node) < 0, 'shown by the switch, it is none');
  const primary = await core.first(node), run = editor.geometry.runs.get(await core.element_index(primary))?.[0], shown_line = run ? editor.geometry.lines[run.line] : null;
  check(!!shown_line, 'its part has a place on the page');
  if (shown_line) {
    await editor.click(shown_line.page, (run.xs[1] + run.xs[2]) / 2, shown_line.top + shown_line.height / 2);
    const here = await terms.here();
    check(here.term === node, `"index this" with the caret in a term is asked of that term: ${JSON.stringify(here)}`);
    await editor.insert('X');
    check((await core.xml(node)).includes('X') && (await terms.index()).lines.some(l => l.texts[0].includes('X')), `what is typed into it stands there, and the index says it: ${await core.xml(node)}`);
    await editor.undo();
  }
  // a term made while they are shown: on the page at once
  await caret('Its only paragraph.', 9);
  check(await terms.make({ primary: { text: 'shown' }, secondary: { text: 'at once' } }, await terms.here()), `a term made while they are shown: ${terms.why}`);
  await round('a term made while terms are shown');
  const made = editor.geometry.runs.get(await core.element_index(await core.first(terms.made)));
  check(!!made && made.length > 0, 'it stands on the page');
  await editor.undo();
  editor.more = editor.more.slice(0, -2);
  await editor.set({ whole: true });
  check((await editor.whole_unless_shown(unless_shown)).join() === 'indexterm' && await core.atom(node) === node && await file() === before, 'switched off: a whole again, and the document was not touched');
  await round('the switch off');
}

// ---- a place the user may not change ----
{
  await core.protect(1, 'note');
  await caret('What a note says is a paragraph in it.', 7);
  const was = await file();
  check(!await terms.make({ primary: { text: 'locked' } }, await terms.here()) && terms.why.includes('not to be changed') && await file() === was, `where the user may not change the text, no term comes in: ${terms.why}`);
}

if (failed) { console.log(`dazy-terms: FAIL -- ${failed} of ${checks}\n${failures.join('\n')}`); process.exit(1); }
console.log(`dazy-terms: PASS (${checks} checks, ${rounds} rounds${real === undefined ? '' : ', DocBook as it is declared'}${kept ? ', an engine that keeps' : ''}: a term at a word, with every part, before what takes none; a range over what is selected and over a section, taken away with its other end; a term changed part by part; another wording everywhere, two entries made one, an entry under another, all terms of a line taken away -- each one step, taken back once; a name marked up as the text marks it up, taken along from the text, worded anew in its element, a line written alike in all its terms; the places where the words of an entry stand and no term of it does -- one a paragraph, with its sentence, none in a range of the entry, a line under a primary by its own words, a name where the text marks it up --, each indexed in one step; index terms shown by a definition beside the stylesheet)`);
