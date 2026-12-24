// tests/web/shown.mjs -- what is a whole only while the pages show nothing
// of it: an index term that a stylesheet leaves out where it stands comes
// and goes as a whole, and with the stylesheet that shows it there -- each
// part with a place of its own -- it is clicked into and typed in.
//
//   node shown.mjs <core-dir> <engine-dir> <data-dir> <handles.json>
//
// The book of DocBook's shape with index terms in it -- one with a part,
// one without content, one without content right before a reference --
// and two stylesheets written here: one leaves an index term out where it
// stands and sets its parts in a mode behind the chapters, as an index
// does, the other shows it where it stands between two marks. An editor
// as the application has it (every place its own, DocBook's handles) is
// asked after each setting what the pages show (`Editor.shows`,
// `whole_unless_shown`).
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const [core_dir, engine_dir, root, handles_path] = process.argv.slice(2, 6).map(p => resolve(p));
if (!handles_path) {
  console.log('usage: node shown.mjs <core-dir> <engine-dir> <data-dir> <handles.json>');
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
const stop = text => { console.log(`dazy-shown: FAIL -- ${text}`); process.exit(1); };

const files = {};
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.')) continue;
    const path = join(dir, name), s = statSync(path);
    if (s.isDirectory()) walk(path);
    else files['/work/' + relative(root, path)] = readFileSync(path);
  }
})(root);
const decoder = new TextDecoder(), encoder = new TextEncoder();
const handles = JSON.parse(readFileSync(handles_path, 'utf8'));
const names = handles.unless_shown ?? [];
if (!names.includes('indexterm') || !(handles.atomic ?? []).includes('indexterm')) stop('the handles do not name indexterm among `atomic` and `unless_shown`');

// the document type and the document, with index terms
const inline = '<!ENTITY % inline "#PCDATA|';
let dtd = decoder.decode(files['/work/docbook.dtd']);
if (!dtd.includes(inline)) stop('the document type of the book has no entity for what stands in a line');
dtd = dtd.replace(inline, inline + 'indexterm|remark|') + '<!ELEMENT indexterm (primary?, secondary?)>\n<!ELEMENT primary (#PCDATA)>\n<!ELEMENT secondary (#PCDATA)>\n<!ELEMENT remark (#PCDATA)>\n';
let source = decoder.decode(files['/work/docbook.xml']);
for (const [was, now] of [
  ['Before the list.', 'Before<indexterm><primary>tides</primary></indexterm> the list.'],
  ['The first item.', 'The first<indexterm/> item.'],
  ['Its only paragraph.', 'Its only<remark>to be said better</remark> paragraph.'],
  ['which says where the lists are:\n      <xref linkend="lists"/>', 'which says where the lists are:\n      <indexterm/><xref linkend="lists"/>'],
]) {
  if (!source.includes(was)) stop(`the book has not "${was}"`);
  source = source.replace(was, now);
}
// the stylesheets: an index term left out where it stands, its parts set
// in a mode behind the chapters; and one shown where it stands
const sheet = decoder.decode(files['/work/docbook.dsl']);
const chapters = `    (process-node-list (select-elements (children (current-node)) "chapter"))))
(mode title`, end = '</style-specification-body>';
if (sheet.split(chapters).length !== 2 || !sheet.includes(end)) stop('the stylesheet of the book is not as this test takes it to be');
const hidden = sheet.replace(chapters, `    (process-node-list (select-elements (children (current-node)) "chapter"))
    (make paragraph break-before: 'page
      (with-mode index (process-node-list (select-elements (descendants (current-node)) "primary"))))))
(mode index (element primary (make sequence (process-children) (literal "; "))))
(mode title`).replace(end, '(element indexterm (empty-sosofo))\n(element remark (empty-sosofo))\n' + end);
const shown = sheet.replace(end, `(element indexterm (make sequence (literal "[") (process-children) (literal "]")))
(element remark (make sequence font-posture: 'italic (process-children)))
(element secondary (make sequence (literal ", ") (process-children)))
` + end);
files['/work/docbook.dtd'] = encoder.encode(dtd);
files['/work/docbook.xml'] = encoder.encode(source);
files['/work/hidden.dsl'] = encoder.encode(hidden);
files['/work/shown.dsl'] = encoder.encode(shown);

const core = new Core(await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm'))), { cwd: '/work', files: new core_wasi.MemoryFiles(files) });
const engine = new Engine(await WebAssembly.compile(readFileSync(join(engine_dir, 'engine.wasm'))), { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work', files: new engine_wasi.MemoryFiles(files) });
const editor = new Editor({ core, engine, prolog: prolog_of(source), stylesheet: 'hidden.dsl', declaration: 'xml.dcl', exact: true, written: true, stops: true, ...handles });
const opened = await editor.open('docbook.xml');
if (opened.status !== 0) stop(`docbook.xml is not opened: status ${opened.status}\n${opened.messages}`);
// (as the application does: every other element of `atomic` by its rule,
// those of `unless_shown` by what the pages show)
for (const element of handles.atomic) if (!names.includes(element)) await core.protect(2, element);

const all = async name => { const out = []; for (let e = 0, n = await core.elements(); e < n; e++) { const node = await core.element_node(e); if (await core.name(node) === name) out.push(node); } return out; };
const set_with = async stylesheet => { editor.stylesheet = stylesheet; await editor.restyle(); return editor.whole_unless_shown(names); };
const terms = await all('indexterm'), [primary] = await all('primary'), para = await core.parent(terms[0]), [reference] = await all('xref');
const whole = await core.xml();
const at = async () => { const { focus } = await editor.selection(); return `${await core.name(focus.holder)}@${focus.at}`; };

// ---- left out where it stands: a whole ----
let are = await editor.whole_unless_shown(names);
check(are.join() === 'indexterm' && !await editor.shows('indexterm'), `left out where it stands, an index term is a whole: ${JSON.stringify(are)}`);
check(editor.geometry.runs.has(await core.element_index(primary)), 'the text of its part is on the pages all the same: set in a mode, behind the chapters');
check(await core.atom(terms[0]) === terms[0] && await core.atom(primary) === terms[0] && await core.atom(terms[1]) === terms[1], 'every one of them, and what is in one');
// (an element that holds text of its own and no element: left out too)
check(!await editor.shows('remark'), 'a remark the stylesheet leaves out is not shown');
// (the caret taken TO it stands behind it: nothing on the page would show
// that it is selected, and the next key would take it away)
check(await editor.go_to(terms[0]) && !await editor.selected() && await at() === `para@${await core.offset(terms[0]) + 1}`, `the caret taken to an index term that is left out stands behind it: ${await at()}`);
check(await editor.go_to(reference) && await editor.selected(), 'taken to a reference, which the page shows, that is selected as ever');
// (a step goes over it as over one thing)
const before = await core.offset(terms[0]);
await core.keep(0, para, before, true); await core.keep(1, para, before, true);
await editor.step(1);
check(await at() === `para@${before + 1}`, `a step over the index term: ${await at()}`);

// ---- shown where it stands: clicked into and typed in ----
are = await set_with('shown.dsl');
check(are.length === 0 && await editor.shows('indexterm'), `shown where it stands, an index term is none: ${JSON.stringify(are)}`);
check(await core.atom(terms[0]) < 0 && await core.atom(primary) < 0 && await core.atom(terms[1]) < 0, 'none of them, with or without content');
check(await core.atom(reference) === reference, 'a reference is a whole as ever');
// (its own text set where it stands: shown, though no element is in it and no text of the stylesheet stands there)
check(await editor.shows('remark'), 'a remark whose text the stylesheet sets where it stands is shown');
{
  const g = editor.geometry, run = g.runs.get(await core.element_index(primary))?.[0], line = run ? g.lines[run.line] : null;
  check(!!line, 'the part of the index term has its place in the line');
  if (line) {
    await editor.click(line.page, (run.xs[2] + run.xs[3]) / 2 - 100, line.top + line.height / 2);
    const there = await editor.selection();
    check(there.focus.holder === primary, `a click on the part puts the caret into ${await core.name(there.focus.holder)}`);
    await editor.insert('X');
    check((await core.xml()).includes('<indexterm><primary>ti') && (await core.xml(primary)).includes('X') && (await core.xml(primary)).length === '<primary>tides</primary>'.length + 1, `what is typed there is in the part: ${await core.xml(primary)}`);
    await editor.undo();
    check(await core.xml() === whole, 'taken back');
  }
  // (a step from the text before it goes into it, and rests there)
  await core.keep(0, para, before, true); await core.keep(1, para, before, true);
  editor.bound = 'after';
  const seen = [];
  for (let i = 0; i < 3; i++) { await editor.step(1); seen.push(await at()); }
  check(seen.some(place => place.startsWith('indexterm@') || place.startsWith('primary@')), `steps from before the index term go into it: ${seen.join(' ')}`);
}

// ---- only index terms without content ----
// (the one with a part goes: the pages show the mark of an empty one, and
// that is the stylesheet's text for it -- but not what stands where a
// reference begins behind one that is left out)
await editor.erase_element(terms[0]);
check(!(await core.xml()).includes('<primary>'), 'the index term with a part is gone');
are = await editor.whole_unless_shown(names);
check(are.length === 0, `with only index terms without content, shown: ${JSON.stringify(are)}`);
are = await set_with('hidden.dsl');
check(are.join() === 'indexterm' && await core.atom(terms[1]) === terms[1] && await core.atom(terms[2]) === terms[2], `and left out, though a reference writes its text where one of them begins: ${JSON.stringify(are)}`);
// ... and shown again, and back: the rule is one rule, made another
are = await set_with('shown.dsl');
check(are.length === 0 && await core.atom(terms[1]) < 0, 'shown again: none');
are = await set_with('hidden.dsl');
check(are.join() === 'indexterm' && await core.atom(terms[1]) === terms[1] && await core.atom(reference) === reference, 'and a whole again');
await editor.undo();
check(await core.xml() === whole, 'the index term with a part is back');

// ---- a document without any ----
check(!await editor.shows('footnoteref') && (await core.named('nothing-of-that-name')).length === 0, 'of a name the document has not, the pages show nothing');

if (failed) { console.log(`dazy-shown: FAIL -- ${failed} of ${checks}\n${failures.join('\n')}`); process.exit(1); }
console.log(`dazy-shown: PASS (${checks} checks: an index term left out where it stands is a whole, though an index sets its parts in a mode; shown where it stands it is none, a click on a part puts the caret into it and what is typed stands there; one without content is told by the text the stylesheet writes for it; a reference stays a whole)`);
