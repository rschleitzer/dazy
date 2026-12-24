// tests/web/hints.mjs -- what a document type says to whoever edits its
// documents: its processing instructions `ed`, read by the parser with the
// document type, held against it, and made the editor's handles and the
// tips of a list to choose from.
//
//   node hints.mjs <core-dir> <engine-dir> <data-dir> [<docbook.ed> <docbook.json> [<docbook's .dtd>]]
//
// The letter, with a document type that says what its elements are for --
// in a file of its own, as a document type is: the hints are read where
// the declarations are. The handles they make are held against those
// written by hand for the same document type (letter.json), and an editor
// that has nothing but them makes bold, a list and a table.
// With the two files of the application: DocBook's hints, laid under a
// DocBook document whose document type says nothing -- held against the
// document type of the fixture, which has a part of DocBook's elements --,
// and the icons of their roles. With DocBook's own document type named
// (docbook/dazy.dtd): the same hints held against THAT one strictly --
// none of them about what DocBook has not.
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
const { hints_of, read_hints, handles_of, tips_of, parse_hint, catalogue_of, lines_of, ROLES } = await load(core_dir, 'hints.mjs');
const { icons_of, ICONS } = await load(core_dir, 'icons.mjs');
const [ed_path, docbook_handles_path, docbook_dtd] = process.argv.slice(5, 8);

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
<?ed element="br" role="break"?>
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
  ['<?ed element="b" role="break"?>', 'holds nothing'],
  ['<?ed element="b" role="column"?>', 'a column is an element that holds nothing'],
  ['<?ed element="b" role="reference"?>', 'a reference is an element that holds nothing (EMPTY) and has an attribute that refers'],
  ['<?ed element="br" role="footnote"?>', 'a footnote holds text or elements'],
  ['<?ed element="ul" role="caption"?>', 'a caption is an element that holds text'],
  ['<?ed element="ul" role="term"?>', 'a term is an element that holds text'],
  ['<?ed element="p" role="paragraph" width="align"?>', 'width= is said of a column'],
  ['<?ed element="p" role="paragraph" align="align"?>', 'align= is said of a column or a cell'],
  ['<?ed element="table" role="table" columns="nope"?>', 'has no attribute "nope"'],
  ['<?ed element="table" role="table" around="p"?>', '"p" does not take "table"'],
  ['<?ed element="table" role="table" around="nope"?>', 'no element "nope"'],
  ['<?ed element="p" attr="role" value="motto" role="footnote"?>', 'a footnote is told by its name'],
  ['<?ed element="p" tip="x" name="align"?>', '"name" is said of a role'],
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
check(lines.length === 17 + mistakes.length && lines[0] === 'ed-version 1' && !lines.some(l => l.startsWith('editor') || l.startsWith('other') || l.includes('not the document')),
  `the processing instructions "ed" of the document type, and no other: ${lines.length} -- ${lines.slice(0, 2).join(' | ')}`);
check(lines.some(l => /^ed attlist="p" attr="align"\s+value="justify"/.test(l)), 'one written over two lines is one');
const elements = await core.elements_declared();
const declared = Object.fromEntries(elements.map(e => [e.name, e]));
check(elements.length === 14 && declared.p.content === 'mixed' && declared.ul.content === 'elements' && declared.br.content === 'empty'
  && declared.ul.holds.join() === 'li' && declared.letter.holds.join() === 'head,p,ul,ol,table,list' && declared.p.holds.join() === 'b,i,br',
  `the elements the document type declares, with what each holds: ${elements.map(e => `${e.name}:${e.content}(${e.holds})`).join(' ')}`);

const hints = await hints_of(core);
check(hints.version === 1 && hints.own === true && hints.passed === 0, 'the version of the vocabulary; and they are the document type\'s own');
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
check(hints.roles.length === 12 && !hints.roles.some(r => r.role === 'heavy') && hints.roles.find(r => r.role === 'quote').values.join() === 'motto', `the roles: ${hints.roles.map(r => `${r.role}=${r.element}`).join(' ')}`);

// ---- the handles they make: those written by hand, but for what no role says ----
const by_hand = JSON.parse(text_of('/work/letter.json'));
const made = hints.handles;
check(JSON.stringify(made.marks) === JSON.stringify(by_hand.marks), `the marks: ${JSON.stringify(made.marks)}`);
check(made.paragraph === by_hand.paragraph && JSON.stringify(made.lists) === JSON.stringify(by_hand.lists), `the paragraph and the lists: ${made.paragraph} ${JSON.stringify(made.lists)}`);
check(made.line_break === by_hand.line_break && made.marks.break === undefined, `what ends a line in a paragraph, which is no mark: ${made.line_break}`);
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
    { name: 'doc', content: 'elements', holds: ['sec', 'p', 'list', 'tab', 'pic', 'defs', 'wrap', 'box', 'about'] }, { name: 'sec', content: 'elements', holds: ['title', 'p', 'sec'] },
    { name: 'title', content: 'mixed', holds: [] }, { name: 'p', content: 'mixed', holds: ['b', 'strong', 'hi', 'a', 'fn', 'xr', 'ix'] },
    { name: 'defs', content: 'elements', holds: ['cap', 'ent'] }, { name: 'ent', content: 'elements', holds: ['term', 'def'] }, { name: 'term', content: 'mixed', holds: ['b'] }, { name: 'def', content: 'elements', holds: ['p'] },
    { name: 'fn', content: 'elements', holds: ['p'] }, { name: 'xr', content: 'empty', holds: [] }, { name: 'ix', content: 'mixed', holds: [] }, { name: 'about', content: 'elements', holds: ['title', 'ix'] },
    { name: 'cap', content: 'mixed', holds: ['b'] }, { name: 'wrap', content: 'elements', holds: ['cap', 'tab'] }, { name: 'box', content: 'elements', holds: ['cap', 'p'] },
    { name: 'thead', content: 'elements', holds: ['tr'] }, { name: 'tfoot', content: 'elements', holds: ['tr'] }, { name: 'col', content: 'empty', holds: [] },
    { name: 'b', content: 'mixed', holds: [] }, { name: 'strong', content: 'mixed', holds: [] }, { name: 'hi', content: 'mixed', holds: [] }, { name: 'a', content: 'mixed', holds: [] },
    { name: 'list', content: 'elements', holds: ['item'] }, { name: 'item', content: 'elements', holds: ['p'] },
    { name: 'tab', content: 'elements', holds: ['cap', 'col', 'thead', 'tfoot', 'body'] }, { name: 'body', content: 'elements', holds: ['tr'] }, { name: 'tr', content: 'elements', holds: ['td'] }, { name: 'td', content: 'mixed', holds: ['p'] },
    { name: 'pic', content: 'empty', holds: [] }, { name: 'pre', content: 'mixed', holds: [] },
  ];
  const attributes = {
    hi: [{ name: 'rend', required: false, tokens: null }], list: [{ name: 'type', required: false, tokens: ['ordered', 'plain'] }],
    a: [{ name: 'href', required: true, tokens: null }, { name: 'rel', required: false, tokens: null }], pic: [{ name: 'fileref', required: true, tokens: null }],
    xr: [{ name: 'kind', required: false, tokens: null }, { name: 'to', required: true, refers: true, tokens: null }],
    tab: [{ name: 'cols', required: true, tokens: null }], col: [{ name: 'w', required: false, tokens: null }, { name: 'id', required: false, tokens: null }, { name: 'al', required: false, tokens: ['left', 'right'] }],
    td: [{ name: 'al', required: false, tokens: ['left', 'right'] }],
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
  check(h.errors.length === 0 && !h.handles.lists && h.left.length === 1 && JSON.stringify(h.handles.table) === JSON.stringify({ table: 'tab', row: 'tr', cell: 'td', body: 'body' }),
    `a list told by an attribute is left, and said; a table whose rows stand in an element of it is the editor's, of several such the last: ${h.left.join(' / ')} ${JSON.stringify(h.handles.table)}`);
  // ---- the roles that are no marks and no paragraphs ----
  // a table as CALS has it: an element around it, its head and its foot, its columns counted and described
  h = read(['ed element="tab" role="table" columns="cols" around="wrap"', 'ed element="thead" role="table-head"', 'ed element="tfoot" role="table-foot"', 'ed element="tr" role="row"', 'ed element="td" role="cell" align="al"',
    'ed element="col" role="column" width="w" name="id" align="al"', 'ed element="p" role="paragraph"', 'ed element="cap" role="caption"']);
  check(h.errors.length === 0 && h.warnings.length === 0 && JSON.stringify(h.handles.table) === JSON.stringify({ table: 'tab', row: 'tr', cell: 'td', around: 'wrap', body: 'body', columns: 'cols', column: 'col', column_name: 'id', paragraphs: true })
    && h.roles.find(r => r.role === 'column').width === 'w' && h.roles.find(r => r.role === 'cell').align === 'al',
    `a table with an element around it, a head, a foot and its columns: ${JSON.stringify(h.handles.table)} ${h.errors.join(' / ')}`);
  check(h.handles.blocks.join() === 'cap' && JSON.stringify(h.handles.enter) === JSON.stringify({ cap: 'p' }), `a caption is a paragraph whatever the pages say, and the Enter key in it makes a paragraph: ${JSON.stringify(h.handles.blocks)} ${JSON.stringify(h.handles.enter)}`);
  h = read(['ed element="tab" role="table"', 'ed element="body" role="table-head"', 'ed element="tr" role="row"', 'ed element="td" role="cell"', 'ed element="p" role="table-foot"']);
  check(h.errors.length === 1 && h.errors[0].includes('the table-foot "p" takes no element that is a row') && h.handles.table.body === 'tfoot', `a head and a foot hold rows; what is the head is not the body: ${h.errors.join(' / ')} ${JSON.stringify(h.handles.table)}`);
  // terms, each with what is said of it: the entry is the element of the list that holds both
  h = read(['ed element="defs" role="list-terms"', 'ed element="term" role="term"', 'ed element="def" role="definition"', 'ed element="p" role="paragraph"']);
  check(h.errors.length === 0 && JSON.stringify(h.handles.entries) === JSON.stringify({ list: 'defs', entry: 'ent', term: 'term', item: 'def' }) && h.handles.blocks.join() === 'term' && h.left.length === 0,
    `a list of terms: ${JSON.stringify(h.handles.entries)}`);
  h = read(['ed element="defs" role="list-terms"', 'ed element="def" role="definition"']);
  check(h.errors.length === 1 && h.errors[0].includes('the list of terms "defs" takes no element that is a term') && !h.handles.entries, `a list of terms needs its term: ${h.errors.join(' / ')}`);
  h = read(['ed element="ent" role="list-terms"', 'ed element="term" role="term"', 'ed element="def" role="definition"']);
  check(h.errors.length === 0 && !h.handles.entries && h.left.length === 1 && h.left[0].startsWith('list-terms'), `one whose terms are its children is left, and said: ${h.left.join(' / ')}`);
  // what refers to another element, a footnote, and what is said about the document
  h = read(['ed element="xr" role="reference"', 'ed element="fn" role="footnote"', 'ed element="ix" role="meta"', 'ed element="about" role="meta"', 'ed element="box" role="note"', 'ed element="about" context="doc" role="title-page"', 'ed element="b" role="bold"']);
  check(h.errors.length === 0 && h.warnings.length === 0 && JSON.stringify(h.handles.references) === JSON.stringify({ element: 'xr', attribute: 'to' }) && h.handles.atomic.join() === 'xr,ix' && h.handles.unless_shown.join() === 'ix'
    && JSON.stringify(h.handles.marks) === JSON.stringify({ bold: 'b' }) && h.left.length === 0,
    `a reference with the attribute that refers; it and what is said about the document in a line come and go as a whole, the second while the pages show nothing of it; a footnote and a remark are no marks: ${JSON.stringify(h.handles)} ${h.errors.join(' / ')}`);
  h = read(['ed element="pic" role="reference"', 'ed element="xr" attr="kind" value="x" role="reference"', 'ed element="pic" role="note"', 'ed element="tab" role="column"']);
  check(h.errors.length === 4 && !h.handles.references, `a reference refers, a remark holds something, a column nothing: ${h.errors.join(' / ')}`);
  // another version; and the pseudo-attributes as they are written
  h = read(['ed-version 2', 'ed element="b" role="bold"']);
  check(h.errors.length === 1 && h.errors[0].includes('version 2') && h.version === null && h.handles.marks.bold === 'b', 'another version of the vocabulary is said');
  const parsed = parse_hint(`ed element = "a"  tip='it said "no"' ?`);
  check(parsed.wrong === null && parsed.given.element === 'a' && parsed.given.tip === 'it said "no"', `the pseudo-attributes of a hint: ${JSON.stringify(parsed)}`);
  check(ROLES.inline.length === 11 && ROLES.block.length === 22, 'the roles of the vocabulary');
}

// ---- the icons of the roles ----
{
  check([...ROLES.inline, ...ROLES.block].every(role => typeof ICONS[role] === 'string' && ICONS[role].startsWith('<svg ') && ICONS[role].endsWith('</svg>') && !/(\s[\w-]+=)"[^"]*"[^<>]*\1"/.test(ICONS[role])),
    'every role has an icon: a picture as text, no attribute said twice');
  const icons = icons_of(hints, hints.handles);
  check(icons.marks.map(m => m.handle).join() === 'bold,italic' && icons.marks[0].plain && icons.marks[0].element === 'b' && icons.marks[0].svg === ICONS.bold
    && icons.marks[0].title === 'bold (b): Heavy: what must not be missed', `the marks that are roles, with their icons and what they are: ${JSON.stringify(icons.marks.map(m => m.title))}`);
  check(icons.element('ul') === ICONS['list-unordered'] && icons.element('ol') === ICONS['list-ordered'] && icons.element('br') === ICONS.break && icons.element('letter') === null && icons_of(null) === null, 'the icon of a list, by its element; none without a role');
  const other = read_hints(['ed element="b" role="bold" icon="heading"'], { elements });
  check(icons_of(other, { marks: { bold: 'b' } }).marks[0].svg === ICONS.heading, 'a hint may name another icon than its role\'s');
}

// ---- DocBook's hints, laid under a DocBook document whose document type says nothing ----
if (ed_path) {
  const text = readFileSync(resolve(ed_path), 'utf8'), under = lines_of(text);
  check(under.length > 100 && under[0] === 'ed-version 1' && under.every(l => /^ed(-version)? /.test(l)) && lines_of('<!-- <?ed element="x" tip="in a comment"?> --><?ed element="b"\n  tip="two lines"?><?other x?>').join('|') === 'ed element="b" tip="two lines"',
    `the processing instructions of a file of hints, its comments passed over: ${under.length}`);
  const docbook = core_given();
  await docbook.open('docbook.xml', { declaration: 'xml.dcl' });
  const laid = await hints_of(docbook, { under });
  check(laid.own === false && laid.errors.length === 0 && laid.warnings.length === 0 && laid.left.every(line => /^(quote|image|figure): /.test(line)) && laid.passed > 0,
    `held against the fixture's document type: nothing wrong, ${laid.passed} about what it has not passed over -- ${[...laid.errors, ...laid.warnings, ...laid.left].join(' / ').slice(0, 300)}`);
  const by_hand = JSON.parse(readFileSync(resolve(docbook_handles_path), 'utf8'));
  const made = laid.handles;
  check(made.paragraph === by_hand.paragraph && JSON.stringify(made.lists) === JSON.stringify(by_hand.lists) && JSON.stringify(made.enter) === JSON.stringify(by_hand.enter)
    && made.marks.italic === by_hand.marks.italic && JSON.stringify(made.marks.bold) === JSON.stringify(by_hand.marks.bold) && made.marks.code === by_hand.marks.code && made.marks.sub === 'subscript'
    && made.sections.title === by_hand.sections.title && by_hand.sections.levels.flat().join().includes(made.sections.levels.flat().join()),
    `the handles they make are those written by hand for DocBook, and "sub" more: ${JSON.stringify(made).slice(0, 400)}`);
  const tips = tips_of(laid);
  check(tips.element('para').startsWith('A paragraph') && tips.element('listitem', 'varlistentry').startsWith('What is said of the term') && tips.element('listitem', 'itemizedlist').startsWith('An item of a list') && tips.attribute('emphasis', 'role') !== null,
    'the tips of DocBook\'s elements');
  // (the hints of a document type of its own are not mixed with them)
  check((await hints_of(core, { under })).own === true && (await hints_of(core, { under })).handles.paragraph === 'p', 'a document type that says something itself has its own, and not these');
  // an editor with the handles written by hand over those: the mark "sub", and the icons
  const handles = { ...made, ...by_hand, marks: { ...made.marks, ...by_hand.marks } };
  const icons = icons_of(laid, handles);
  check(icons.marks.map(m => m.handle).join() === 'bold,italic,sub,code' && !icons.marks[0].plain && icons.marks[0].element === 'emphasis' && icons.marks[0].title.startsWith('bold (emphasis role="strong")')
    && icons.element('itemizedlist') === ICONS['list-unordered'] && icons.element('orderedlist') === ICONS['list-ordered'],
    `the icons of DocBook's roles: ${icons.marks.map(m => m.title.slice(0, 30)).join(' | ')}`);
  const engine = new Engine(engine_module, { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work', files: new engine_wasi.MemoryFiles(files) });
  const editor = new Editor({ core: docbook, engine, prolog: prolog_of(text_of('/work/docbook.xml')), stylesheet: 'docbook.dsl', declaration: 'xml.dcl', exact: true, ...handles });
  check((await editor.open('docbook.xml')).status === 0, 'the book opened by an editor with them');
  let para = -1;
  for (let e = 0, n = await docbook.elements(); e < n && para < 0; e++) { const node = await docbook.element_node(e); if (await docbook.name(node) === 'para' && (await docbook.xml(node)).includes('H<subscript>2</subscript>O')) para = node; }
  const whole = await docbook.xml(para);
  await docbook.keep(0, para, 1, true); await docbook.keep(1, para, 1, true);
  const upright = await editor.caret();
  check(await editor.toggle('sub') && (await docbook.xml(para)).includes('<subscript/>') && (await editor.marks_now()).sub === true && (await editor.caret()).ink?.height < (upright.ink?.height ?? upright.height),
    `the mark "sub" of the hints, switched with nothing selected: its element, and the caret small -- ${(await docbook.xml(para)).slice(0, 50)}`);
  check(await editor.toggle('sub') && await docbook.xml(para) === whole, 'and gone again');
}

// ---- ... and held strictly against DocBook as it is declared: every hint is about what it has ----
if (ed_path && docbook_dtd) {
  const under = lines_of(readFileSync(resolve(ed_path), 'utf8'));
  const whole = new Core(core_module, { cwd: '/work', files: new core_wasi.MemoryFiles({
    '/work/whole.dtd': readFileSync(resolve(docbook_dtd)), '/work/xml.dcl': files['/work/xml.dcl'],
    '/work/whole.xml': new TextEncoder().encode('<?xml version="1.0"?>\n<!DOCTYPE book SYSTEM "whole.dtd">\n<book><title>A book</title></book>\n') }) });
  const opened = await whole.open('whole.xml', { declaration: 'xml.dcl' });
  check(opened.status === 0, `a book of DocBook's own document type is opened: ${opened.messages}`);
  const elements = await whole.elements_declared(), names = new Set(elements.map(e => e.name)), attributes = {};
  for (const line of under) for (const name of [parse_hint(line).given.element, parse_hint(line).given.attlist])
    if (name !== undefined && names.has(name) && !(name in attributes)) attributes[name] = await whole.declared_named(name);
  const strict = read_hints(under, { elements, attributes });
  check(elements.length > 380 && strict.errors.length === 0 && strict.warnings.length === 0 && strict.passed === 0,
    `DocBook's hints held strictly against its ${elements.length} elements: ${[...strict.errors, ...strict.warnings].join(' / ').slice(0, 400)}`);
  const made = handles_of(strict, { elements, attributes });
  check(made.left.length === 4 && made.left.every(line => /^(quote|image|figure): /.test(line)) && made.handles.paragraph === 'para' && made.handles.marks.sup === 'superscript' && made.handles.lists.numbers.list === 'orderedlist',
    `and every role of them makes a handle there, but those the editor has no command for: ${made.left.join(' / ')}`);
  // (the table, the list of terms and the reference are those written by hand, and what comes and goes as a whole is among those)
  const by_hand = JSON.parse(readFileSync(resolve(docbook_handles_path), 'utf8'));
  const same = (a, b) => JSON.stringify(Object.entries(a ?? {}).sort()) === JSON.stringify(Object.entries(b ?? {}).sort());
  check(same(made.handles.table, by_hand.table) && same(made.handles.entries, by_hand.entries) && same(made.handles.references, by_hand.references),
    `the table, the list of terms and the reference they make are those written by hand: ${JSON.stringify([made.handles.table, made.handles.entries, made.handles.references])}`);
  // (the hints say more elements that are about the document than the handles written by hand protect: those win in the application)
  check(made.handles.atomic.every(name => by_hand.atomic.includes(name) || made.handles.unless_shown.includes(name)) && by_hand.unless_shown.every(name => made.handles.unless_shown.includes(name))
    && made.handles.blocks.every(name => by_hand.blocks.includes(name) || name === 'caption') && made.handles.enter.title === by_hand.enter.title,
    `what comes and goes as a whole, what does so only while the pages show nothing of it, what is a paragraph whatever the pages say: ${JSON.stringify([made.handles.atomic, made.handles.unless_shown, made.handles.blocks, made.handles.enter])}`);
  check(strict.roles.filter(r => r.role === 'note').length === 7 && strict.roles.filter(r => r.role === 'caption').length === 4 && strict.roles.filter(r => r.role === 'title-page').map(r => r.context).join() === 'book,article,set'
    && strict.roles.find(r => r.role === 'image').src === 'fileref' && strict.roles.find(r => r.role === 'column').width === 'colwidth',
    'the remarks, the titles of what is no section, the title page, the picture and the column of DocBook');
  // the elements that are DocBook's since 5.0 and that a hand takes have a tip too
  const tips = tips_of(strict);
  const since = ['danger', 'formalgroup', 'topic', 'buildtarget', 'enumname', 'macroname', 'typedefname', 'unionname', 'templatename'];
  check(since.every(name => names.has(name) && tips.element(name) !== null), `tips for what DocBook has since 5.0: ${since.filter(name => !names.has(name) || tips.element(name) === null).join(' ')}`);
}

if (failed > 0) {
  console.log(`dazy-hints: FAIL -- ${failed} of ${checks}`);
  for (const text of failures) console.log(text);
  process.exit(1);
}
console.log(`dazy-hints: PASS (${checks} checks: the processing instructions "ed" of a document type read with it, where its declarations are; the tip of an element, of one in a context, of an attribute and of a value; ${mistakes.length} hints that name what is not declared or say what the vocabulary has not, each refused and said; the handles the roles make held against those written by hand, and an editor that has nothing but them makes bold, a list and a table; what the roles need of each other; the catalogue as JSON; an icon for every role${ed_path ? '; DocBook\'s hints laid under a DocBook document, held against its document type, with the handles and the icons they make' : ''})`);
