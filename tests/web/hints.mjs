// tests/web/hints.mjs -- what a document type says to whoever edits its
// documents: its processing instructions `ed`, read by the parser with the
// document type, held against it, and made the editor's handles and the
// tips of a list to choose from.
//
//   node hints.mjs <core-dir> <engine-dir> <data-dir>
//
// The letter, with a document type that says what its elements are for --
// in a file of its own, as a document type is: the hints are read where
// the declarations are. The handles they make are held against those
// written by hand for the same document type (letter.json), and an editor
// that has nothing but them makes bold, a list and a table.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const [core_dir, engine_dir, root] = process.argv.slice(2, 5).map(p => resolve(p));
if (!root) {
  console.log('usage: node hints.mjs <core-dir> <engine-dir> <data-dir>');
  process.exit(2);
}
const load = (dir, name) => import(pathToFileURL(join(dir, name)).href);
const { Core } = await load(core_dir, 'core.mjs');
const core_wasi = await load(core_dir, 'wasi.mjs');
const { Engine } = await load(engine_dir, 'engine.mjs');
const engine_wasi = await load(engine_dir, 'wasi.mjs');
const { Editor, prolog_of } = await load(core_dir, 'editor.mjs');
const { hints_of, read_hints, handles_of, tips_of, parse_hint, catalogue_of, ROLES } = await load(core_dir, 'hints.mjs');

const failures = [];
let checks = 0, failed = 0;
const check = (held, text) => { checks++; if (!held) { failed++; if (failures.length < 12) failures.push(text); } };

const files = {};
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.')) continue;
    const path = join(dir, name), s = statSync(path);
    if (s.isDirectory()) walk(path);
    else files['/work/' + relative(root, path)] = readFileSync(path);
  }
})(root);
const text_of = path => new TextDecoder().decode(files[path]);
const put_file = (path, text) => { files[path] = new TextEncoder().encode(text); };

// ---- the document type of the letter, saying what its elements are for ----
const good = `<?ed-version 1?>
<?ed element="head" role="heading" level="1" tip="What the letter is about"?>
<?ed element="p" role="paragraph" tip="A paragraph of the letter"?>
<?ed element="b" role="bold" tip="Heavy: what must not be missed"?>
<?ed element="i" role="italic"?>
<?ed element='i' tip='Slanted: a title, a word of another language -- "so"'?>
<?ed element="ul" role="list-unordered" tip="A list whose items have no order"?>
<?ed element="ol" role="list-ordered"?>
<?ed element="li" role="list-item" tip="An item of a list"?>
<?ed element="li" context="ol" tip="An item with its number"?>
<?ed element="table" role="table"?>
<?ed element="row" role="row"?>
<?ed element="cell" role="cell"?>
<?ed element="p" attr="role" value="motto" role="quote"?>
<?ed attlist="p" attr="align" tip="Where the lines of the paragraph stand"?>
<?ed attlist="p" attr="align"
     value="justify" tip="Both edges straight"?>
`;
// (each of these is left out, and said)
const mistakes = [
  ['<?ed element="nope" tip="x"?>', 'no element "nope"'],
  ['<?ed attlist="p" attr="nope" tip="x"?>', 'no attribute "nope"'],
  ['<?ed attlist="p" attr="align" value="middle" tip="x"?>', '"middle" is no value'],
  ['<?ed element="b" role="heavy"?>', 'is no role'],
  ['<?ed element="b" colour="red"?>', 'no name this vocabulary has'],
  ['<?ed element="li" context="p" tip="x"?>', 'does not take'],
  ['<?ed element="b"?>', 'says nothing'],
  ['<?ed element="b" tip=unquoted?>', 'name="value" is expected'],
  ['<?ed element="b" attlist="p" attr="align" tip="x"?>', 'OR'],
  ['<?ed element="head" role="heading" level="deep"?>', 'a number, or "depth"'],
  ['<?ed element="head" role="heading" level="depth"?>', 'context='],
  ['<?ed element="p" role="bold" level="2"?>', 'a heading\'s'],
  ['<?ed attlist="p" attr="align" role="bold" tip="x"?>', 'not of an attribute'],
  ['<?ed-colour red?>', 'no target'],
];
put_file('/work/hinted.dtd', text_of('/work/letter.dtd') + good + mistakes.map(m => m[0]).join('\n') + '\n<?editor not a hint?>\n<?other thing?>\n');
put_file('/work/hinted.xml', text_of('/work/letter.xml').replace('"letter.dtd"', '"hinted.dtd"').replace('</head>', '<?ed element="p" tip="a hint is the document type\'s, not the document\'s"?></head>'));
check(text_of('/work/hinted.xml').includes('"hinted.dtd"') && text_of('/work/hinted.xml').includes('<?ed '), 'the letter refers to the document type with the hints');

const core_module = await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm')));
const engine_module = await WebAssembly.compile(readFileSync(join(engine_dir, 'engine.wasm')));
const core_given = () => new Core(core_module, { cwd: '/work', files: new core_wasi.MemoryFiles(files) });

// ---- read with the document type ----
const core = core_given();
const opened = await core.open('hinted.xml', { declaration: 'xml.dcl' });
if (opened.status !== 0) {
  console.log(`dazy-hints: FAIL -- hinted.xml is not opened: status ${opened.status}\n${opened.messages}`);
  process.exit(1);
}
const lines = await core.hints();
check(lines.length === 16 + mistakes.length && lines[0] === 'ed-version 1' && !lines.some(l => l.startsWith('editor') || l.startsWith('other') || l.includes('not the document')),
  `the processing instructions "ed" of the document type, and no other: ${lines.length} -- ${lines.slice(0, 2).join(' | ')}`);
check(lines.some(l => /^ed attlist="p" attr="align"\s+value="justify"/.test(l)), 'one written over two lines is one');
const elements = await core.elements_declared();
const declared = Object.fromEntries(elements.map(e => [e.name, e]));
check(elements.length === 14 && declared.p.content === 'mixed' && declared.ul.content === 'elements' && declared.br.content === 'empty'
  && declared.ul.holds.join() === 'li' && declared.letter.holds.join() === 'head,p,ul,ol,table,list' && declared.p.holds.join() === 'b,i,br',
  `the elements the document type declares, with what each holds: ${elements.map(e => `${e.name}:${e.content}(${e.holds})`).join(' ')}`);

const hints = await hints_of(core);
check(hints.version === 1, 'the version of the vocabulary');
// ---- the tips ----
const tips = tips_of(hints);
check(tips.element('b') === 'Heavy: what must not be missed' && tips.element('p') === 'A paragraph of the letter' && tips.element('br') === null && tips.element('nope') === null, 'the tip of an element; none where none is said');
check(tips.element('i') === 'Slanted: a title, a word of another language -- "so"', `a hint in another one about the same element; a value between single quotes holds double ones: ${tips.element('i')}`);
check(tips.element('li') === 'An item of a list' && tips.element('li', 'ul') === 'An item of a list' && tips.element('li', 'ol') === 'An item with its number', 'the tip of an element in a context before the one it has anywhere');
check(tips.attribute('p', 'align') === 'Where the lines of the paragraph stand' && tips.attribute('p', 'indent') === null && tips.value('p', 'align', 'justify') === 'Both edges straight' && tips.value('p', 'align', 'left') === null,
  'the tip of an attribute, and of a value of it');
// ---- what is wrong is said, and left out ----
for (const [written, why] of mistakes) {
  const said = hints.errors.find(e => e.startsWith(written.replace(/\?>$/, '').trim() + '?>') || e.startsWith(written));
  check(said !== undefined && said.includes(why), `${written} is refused -- ${why}: ${said ?? hints.errors.join(' / ').slice(0, 200)}`);
}
check(hints.errors.length === mistakes.length && hints.warnings.length === 0, `and nothing else: ${hints.errors.length} errors, ${hints.warnings.join(' / ')}`);
check(hints.roles.length === 11 && !hints.roles.some(r => r.role === 'heavy') && hints.roles.find(r => r.role === 'quote').values.join() === 'motto', `the roles: ${hints.roles.map(r => `${r.role}=${r.element}`).join(' ')}`);

// ---- the handles they make: those written by hand, but for what no role says ----
const by_hand = JSON.parse(text_of('/work/letter.json'));
const made = hints.handles;
check(JSON.stringify(made.marks) === JSON.stringify(by_hand.marks), `the marks: ${JSON.stringify(made.marks)}`);
check(made.paragraph === by_hand.paragraph && JSON.stringify(made.lists) === JSON.stringify(by_hand.lists), `the paragraph and the lists: ${made.paragraph} ${JSON.stringify(made.lists)}`);
check(JSON.stringify(made.table) === JSON.stringify({ table: 'table', row: 'row', cell: 'cell' }), `the table: ${JSON.stringify(made.table)}`);
check(JSON.stringify(made.roles) === JSON.stringify({ head: { heading: 1 } }) && made.sections === undefined, `the heading, for who reads the page: ${JSON.stringify(made.roles)}`);
check(hints.left.length === 1 && hints.left[0].startsWith('quote'), `and what nothing is made of is said: ${hints.left.join(' / ')}`);

// ---- an editor that has nothing but them ----
{
  const engine = new Engine(engine_module, { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work', files: new engine_wasi.MemoryFiles(files) });
  const editor = new Editor({ core, engine, prolog: prolog_of(text_of('/work/hinted.xml')), stylesheet: 'letter.dsl', declaration: 'xml.dcl', ...made });
  const again = await editor.open('hinted.xml');
  check(again.status === 0, `the document opened by an editor with those handles: ${again.messages ?? ''}`);
  let p = -1;
  for (let e = 0, n = await core.elements(); e < n && p < 0; e++) { const node = await core.element_node(e); if (await core.name(node) === 'p' && await core.attribute(node, 'role') !== null) p = node; }
  const letter = await core.parent(p), before = await core.xml(letter);
  await core.keep(0, p, 0, true); await core.keep(1, p, 5, true);
  check(await editor.toggle('bold') && (await core.xml(p)).includes('<b>Grüße</b>'), `"bold" over a word: ${(await core.xml(p)).slice(0, 60)}`);
  check((await editor.marks_now()).bold === true && (await editor.marks_now()).italic === false, 'and the editor says so');
  await editor.undo();
  await core.keep(0, p, 2, true); await core.keep(1, p, 2, true);
  check(await editor.toggle_list('bullets') && (await core.xml(letter)).includes('<ul><li>Grüße'), `"bullets": the paragraph an item of a list -- ${(await core.xml(letter)).slice(-150)}`);
  check((await editor.lists_now()).bullets === true, 'and the editor says so');
  await editor.undo();
  check(await editor.insert_table(2, 2) && (await core.xml(letter)).includes('<table><row><cell/><cell/></row><row>'), `a table comes in: ${(await core.xml(letter)).slice(-120)}`);
  await editor.undo();
  check(await core.xml(letter) === before, 'taken back');
  // the catalogue of the document type, as one thing to write down
  const catalogue = await catalogue_of(core);
  const written = JSON.parse(JSON.stringify(catalogue));
  check(JSON.stringify(written) === JSON.stringify(catalogue) && Object.keys(written.elements).length === 14
    && written.elements.b.tip === 'Heavy: what must not be missed' && written.elements.b.roles[0].role === 'bold'
    && written.elements.p.attributes.find(a => a.name === 'align').values.justify === 'Both edges straight' && written.elements.p.attributes.find(a => a.name === 'align').tokens.length === 4
    && written.elements.li.tips.ol === 'An item with its number' && written.elements.ul.holds.join() === 'li' && written.handles.paragraph === 'p',
    'the catalogue: every element with what it holds, its attributes, its tips and roles -- and it is JSON');
}

// ---- a document type that says nothing ----
{
  const plain = core_given();
  await plain.open('letter.xml', { declaration: 'xml.dcl' });
  check((await plain.hints()).length === 0 && await hints_of(plain) === null && tips_of(null) === null, 'a document type without hints: none, and no handles of them');
}

// ---- what the roles need of each other, and several that are one role ----
{
  const some = [
    { name: 'doc', content: 'elements', holds: ['sec', 'p', 'list', 'tab', 'pic'] }, { name: 'sec', content: 'elements', holds: ['title', 'p', 'sec'] },
    { name: 'title', content: 'mixed', holds: [] }, { name: 'p', content: 'mixed', holds: ['b', 'strong', 'hi', 'a'] },
    { name: 'b', content: 'mixed', holds: [] }, { name: 'strong', content: 'mixed', holds: [] }, { name: 'hi', content: 'mixed', holds: [] }, { name: 'a', content: 'mixed', holds: [] },
    { name: 'list', content: 'elements', holds: ['item'] }, { name: 'item', content: 'elements', holds: ['p'] },
    { name: 'tab', content: 'elements', holds: ['body'] }, { name: 'body', content: 'elements', holds: ['tr'] }, { name: 'tr', content: 'elements', holds: ['td'] }, { name: 'td', content: 'mixed', holds: [] },
    { name: 'pic', content: 'empty', holds: [] }, { name: 'pre', content: 'mixed', holds: [] },
  ];
  const attributes = {
    hi: [{ name: 'rend', required: false, tokens: null }], list: [{ name: 'type', required: false, tokens: ['ordered', 'plain'] }],
    a: [{ name: 'href', required: true, tokens: null }, { name: 'rel', required: false, tokens: null }], pic: [{ name: 'fileref', required: true, tokens: null }],
  };
  const read = lines => { const h = read_hints(lines, { elements: some, attributes }); return { ...h, ...handles_of(h, { elements: some, attributes }) }; };
  // a list without an item, a table without a row, a row without a cell
  let h = read(['ed element="list" role="list-unordered"', 'ed element="tab" role="table"', 'ed element="tr" role="row"']);
  check(h.errors.length === 2 && h.errors[0].includes('takes no element that is a list-item') && h.errors[1].includes('takes no element that is a cell') && !h.handles.lists && !h.handles.table,
    `a list needs its item, a row its cell: ${h.errors.join(' / ')}`);
  h = read(['ed element="tab" role="table"', 'ed element="td" role="cell"']);
  check(h.errors.length === 1 && h.errors[0].includes('takes no element that is a row'), `a table needs its row: ${h.errors.join(' / ')}`);
  // two that are bold: a warning, and the first; with one preferred, that one
  h = read(['ed element="b" role="bold"', 'ed element="strong" role="bold"']);
  check(h.errors.length === 0 && h.warnings.length === 1 && h.warnings[0].includes('"b" and "strong" are both "bold"') && h.handles.marks.bold === 'b', `two that are bold: ${h.warnings.join(' / ')}`);
  h = read(['ed element="b" role="bold"', 'ed element="strong" role="bold" preferred="yes"']);
  check(h.warnings.length === 0 && h.handles.marks.bold === 'strong', 'the preferred of them is the role');
  // a role told by the value of an attribute; two values are one way to say it
  h = read(['ed element="hi" attr="rend" value="sup" role="sup"', 'ed element="hi" attr="rend" value="bold" role="bold"', 'ed element="hi" attr="rend" value="strong" role="bold"', 'ed element="hi" role="italic"']);
  check(h.errors.length === 0 && h.warnings.length === 0 && JSON.stringify(h.handles.marks) === JSON.stringify({ bold: { element: 'hi', attribute: 'rend', values: ['bold', 'strong'] }, italic: 'hi', sup: { element: 'hi', attribute: 'rend', values: ['sup'] } }),
    `marks told by the value of an attribute, as the editor takes them: ${JSON.stringify(h.handles.marks)}`);
  // sections: a heading in what is nested in itself; and counted levels
  h = read(['ed element="title" context="sec" role="heading" level="depth"', 'ed element="p" role="paragraph"']);
  check(JSON.stringify(h.handles.sections) === JSON.stringify({ title: 'title', levels: ['sec'] }) && JSON.stringify(h.handles.enter) === JSON.stringify({ title: 'p' }) && h.handles.roles.title.heading === 2,
    `the heading of a section: ${JSON.stringify(h.handles.sections)} ${JSON.stringify(h.handles.enter)}`);
  // items that hold paragraphs; a link asks for what it must have; code set as it is written
  h = read(['ed element="list" role="list-ordered"', 'ed element="item" role="list-item"', 'ed element="a" role="link"', 'ed element="pre" role="codeblock"', 'ed element="pic" role="image" src="fileref"']);
  check(JSON.stringify(h.handles.lists) === JSON.stringify({ numbers: { list: 'list', item: 'item', holds: true } }) && JSON.stringify(h.handles.asked) === JSON.stringify({ a: ['href'] }) && h.handles.marks.link === 'a'
    && h.handles.verbatim.join() === 'pre' && h.roles.find(r => r.role === 'image').src === 'fileref' && h.left.some(l => l.startsWith('image')),
    `an item that holds paragraphs, a link with what it must have, and an image kept: ${JSON.stringify(h.handles)}`);
  // a list told by an attribute, a table whose rows are not its children: read, checked, and said to be left
  h = read(['ed element="list" attr="type" value="ordered" role="list-ordered"', 'ed element="item" role="list-item"', 'ed element="tab" role="table"', 'ed element="tr" role="row"', 'ed element="td" role="cell"']);
  check(h.errors.length === 0 && !h.handles.lists && !h.handles.table && h.left.length === 2, `what the editor has no command for yet is left, and said: ${h.left.join(' / ')}`);
  // another version; and the pseudo-attributes as they are written
  h = read(['ed-version 2', 'ed element="b" role="bold"']);
  check(h.errors.length === 1 && h.errors[0].includes('version 2') && h.version === null && h.handles.marks.bold === 'b', 'another version of the vocabulary is said');
  const parsed = parse_hint(`ed element = "a"  tip='it said "no"' ?`);
  check(parsed.wrong === null && parsed.given.element === 'a' && parsed.given.tip === 'it said "no"', `the pseudo-attributes of a hint: ${JSON.stringify(parsed)}`);
  check(ROLES.inline.length === 8 && ROLES.block.length === 12, 'the roles of the vocabulary');
}

if (failed > 0) {
  console.log(`dazy-hints: FAIL -- ${failed} of ${checks}`);
  for (const text of failures) console.log(text);
  process.exit(1);
}
console.log(`dazy-hints: PASS (${checks} checks: the processing instructions "ed" of a document type read with it, where its declarations are; the tip of an element, of one in a context, of an attribute and of a value; ${mistakes.length} hints that name what is not declared or say what the vocabulary has not, each refused and said; the handles the roles make held against those written by hand, and an editor that has nothing but them makes bold, a list and a table; what the roles need of each other; the catalogue as JSON)`);
