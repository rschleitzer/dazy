// tests/web/names.mjs -- what a bar out of the DOCUMENT TYPE is made of
// (web/elements.mjs), through the editor: the elements a document uses in
// text, an element laid over text by its name and taken from it whatever
// its attributes, what is typed next in one, the values an attribute has
// in the document.
//
//   node names.mjs <core-dir> <engine-dir> <data-dir> <handles.json>
//
// An editor over the book of DocBook's shape, given DocBook's handles as
// the application gives them: to those "bold" is an emphasis with a role
// and "italic" one without, and a bar out of the handles goes by that. A
// bar out of the document type goes by the element alone.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const [core_dir, engine_dir, root, handles_path] = process.argv.slice(2, 6).map(p => resolve(p));
if (!handles_path) {
  console.log('usage: node names.mjs <core-dir> <engine-dir> <data-dir> <handles.json>');
  process.exit(2);
}
const load = (dir, name) => import(pathToFileURL(join(dir, name)).href);
const { Core } = await load(core_dir, 'core.mjs');
const core_wasi = await load(core_dir, 'wasi.mjs');
const { Engine } = await load(engine_dir, 'engine.mjs');
const engine_wasi = await load(engine_dir, 'wasi.mjs');
const { Editor, prolog_of } = await load(core_dir, 'editor.mjs');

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
const handles = JSON.parse(readFileSync(handles_path, 'utf8'));
const source = new TextDecoder().decode(files['/work/docbook.xml']);
const core_module = await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm')));
const engine_module = await WebAssembly.compile(readFileSync(join(engine_dir, 'engine.wasm')));
async function editor_given(given) {
  const core = new Core(core_module, { cwd: '/work', files: new core_wasi.MemoryFiles(files) });
  const engine = new Engine(engine_module, { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work', files: new engine_wasi.MemoryFiles(files) });
  const editor = new Editor({ core, engine, prolog: prolog_of(source), stylesheet: 'docbook.dsl', declaration: 'xml.dcl', ...given });
  const opened = await editor.open('docbook.xml');
  if (opened.status !== 0) {
    console.log(`dazy-names: FAIL -- docbook.xml is not opened: status ${opened.status}\n${opened.messages}`);
    process.exit(1);
  }
  return editor;
}
const editor = await editor_given(handles), core = editor.core;

// the first element of a name whose text begins so
async function found(of, name, begins = '') {
  const n = await of.core.elements();
  for (let e = 0; e < n; e++) {
    const node = await of.core.element_node(e);
    if (await of.core.name(node) === name && (await of.core.own_text(node)).startsWith(begins)) return node;
  }
  return -1;
}
async function select(of, node, from, to) {
  await of.core.keep(0, node, from, true);
  await of.core.keep(1, node, to, true);
}

// ---- what the document uses ----
const used = await editor.used(), by_name = Object.fromEntries(used.map(entry => [entry.name, entry]));
check(by_name.emphasis?.count === 3 && by_name.emphasis.text && by_name.literal?.count === 4 && by_name.keycap?.count === 1,
  `the elements that stand in text, with how often: ${JSON.stringify(used)}`);
check(by_name.xref?.count === 4 && !by_name.xref.text && by_name.inlineequation && !by_name.inlineequation.text, 'one that takes no text is said so');
check(!by_name.sect1 && !by_name.title && !by_name.listitem && !by_name.chapter, 'and what stands in no text is not among them');
check(JSON.stringify(await editor.values_used('emphasis', 'role')) === '["strong"]' && (await editor.values_used('para', 'role')).length === 0,
  `the values an attribute has on the elements of a name: ${JSON.stringify(await editor.values_used('emphasis', 'role'))}`);
check(JSON.stringify(await editor.section_names()) === JSON.stringify(handles.sections.levels[0]), `the elements a section here is one of: ${JSON.stringify(await editor.section_names())}`);

// ---- an element is the element, whatever its attributes ----
const strong = await found(editor, 'emphasis', 'Strong'), around = await core.parent(strong), before = await core.xml(around);
await select(editor, strong, 0, await core.units(strong));
let now = await editor.marks_named(['emphasis', 'code', 'literal']);
check(now.emphasis === true && now.code === false && now.literal === false, `text in an emphasis with a role is in an emphasis: ${JSON.stringify(now)}`);
{
  const said = await editor.marks_now();
  check(said.bold === true && said.italic === false && !Object.keys(said).some(handle => handle.startsWith('=')), `(to the handles it is "bold" and not "italic": ${JSON.stringify({ bold: said.bold, italic: said.italic })})`);
}
// what the document takes there, asked of the document type
const taken = new Set((await editor.catalogue('caret')).filter(entry => entry.text).map(entry => entry.name));
check(taken.has('code') && taken.has('literal') && !taken.has('sect1'), `what the document takes at the caret with text: ${[...taken].join(' ')}`);
// taken from the text: the element goes, with its attribute, and the text stays
check(await editor.mark_element('emphasis') && !(await core.xml(around)).includes('<emphasis role="strong">') && (await core.own_text(around)).includes('Strong'),
  `the element is taken from what is selected: ${(await core.xml(around)).slice(0, 120)}`);
check(await editor.undo() && await core.xml(around) === before, 'and the step taken back');

// ---- laid over text by its name, its attribute set on the element ----
const para = await found(editor, 'para', 'Before the list.');
await select(editor, para, 0, 6);
now = await editor.marks_named(['emphasis']);
check(now.emphasis === false, 'text in no emphasis is in none');
check(await editor.mark_element('emphasis') && (await core.xml(para)) === '<para><emphasis>Before</emphasis> the list.</para>', `an emphasis over six characters, and nothing but the element: ${await core.xml(para)}`);
const laid = (await core.children(para))[0].node;
check(await editor.set_attribute_of(laid, 'role', 'strong') && (await core.xml(para)).startsWith('<para><emphasis role="strong">Before</emphasis>'), 'its role is set on the element');
check(JSON.stringify(await editor.values_used('emphasis', 'role')) === '["strong"]' && (await editor.used()).find(entry => entry.name === 'emphasis').count === 4, 'the document uses one more, with the value it had');
await select(editor, laid, 0, 6);
check((await editor.marks_named(['emphasis'])).emphasis === true && await editor.mark_element('emphasis') && (await core.xml(para)) === '<para>Before the list.</para>', 'and it is taken away again by its name');
await editor.undo(); await editor.undo(); await editor.undo();
check(await core.xml(para) === '<para>Before the list.</para>' && (await editor.used()).find(entry => entry.name === 'emphasis').count === 3, 'the three steps taken back');

// ---- with nothing selected: what is typed next ----
await select(editor, para, 6, 6);
check(await editor.mark_element('keycap') && (await editor.marks_named(['keycap', 'emphasis'])).keycap === true && await core.xml(para) === '<para>Before the list.</para>',
  'an element by its name with nothing selected: the document is as it was, and what is typed next is in it');
await editor.insert('x');
check((await core.xml(para)) === '<para>Before<keycap>x</keycap> the list.</para>' && (await editor.marks_named(['keycap'])).keycap === true, `typed: ${await core.xml(para)}`);
check((await editor.used()).find(entry => entry.name === 'keycap').count === 2, 'the document uses one more of it');
await editor.undo();
check(await core.xml(para) === '<para>Before the list.</para>', 'taken back');
// (and the marks of the handles are what they were: what is copied as bold is found by them)
check(JSON.stringify(Object.keys(editor.marks).sort()) === JSON.stringify([...Object.keys(handles.marks), ...Object.keys(handles.inline)].sort()), `the marks the editor was given are the marks it has: ${Object.keys(editor.marks).join(' ')}`);

// ---- between elements nothing is laid over text ----
await editor.go_between(await core.parent(para), await core.offset(para));
check(await editor.between() !== null && !(await editor.marks_named(['emphasis'])).emphasis, 'between elements the caret is in none of them');

if (failed) { console.log(`dazy-names: FAIL -- ${failed} of ${checks}\n${failures.join('\n')}`); process.exit(1); }
console.log(`dazy-names: PASS (${checks} checks: the elements a document uses in text and the values an attribute has in it; an element laid over text by its name and taken from it whatever its attributes, where the handles see two marks; what is typed next in one; its attribute set on the element)`);
