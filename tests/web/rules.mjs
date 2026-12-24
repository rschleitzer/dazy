// tests/web/rules.mjs -- which rule of the stylesheet set a part of a page:
// from an element of the document to the rule that set it where it
// stands, and from a rule of the stylesheet to what it set.
//
//   node rules.mjs <core-dir> <engine-dir> <data-dir>
//
// The engine's directory must hold the language server for DSSSL as a page
// keeps it (dssslls.wasm, dssslls.mjs: dazzle's `web/build.sh dssslls`);
// without it this prints SKIP and ends well.
//
// The book of DocBook's shape, its stylesheet made two files as in
// sheets.mjs, with an editor whose engine keeps its pages and one whose
// engine sets the whole document every time. With an engine that says
// which rule made what (a dazzle whose `--origins` names the rules) held: for the title of a
// chapter, a paragraph, what stands in a line, the first paragraph of a
// list item and the cell of a table the rule that set it, in its file at
// its line, with its mode and the rules it was come to from; the lines of
// the list "its rules" -- what set the element first, then what can be for
// it --; what a rule set, and that a rule which only could match set
// nothing; all of it again where the stylesheet is typed into and not yet
// set, where it is set again with a rule more, and behind an Enter key, a
// key and what takes them back -- the editor that keeps saying what the
// one that sets everything says. With an engine that does not say it:
// that nothing is answered, and the list is what it was.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const [core_dir, engine_dir, root] = process.argv.slice(2, 5).map(p => resolve(p));
if (!root) {
  console.log('usage: node rules.mjs <core-dir> <engine-dir> <data-dir>');
  process.exit(2);
}
if (!existsSync(join(engine_dir, 'dssslls.wasm')) || !existsSync(join(engine_dir, 'dssslls.mjs'))) {
  console.log('dazy-rules: SKIP (no language server beside the engine: dssslls.wasm and dssslls.mjs of dazzle\'s web/build.sh dssslls)');
  process.exit(0);
}
const load = (dir, name) => import(pathToFileURL(join(dir, name)).href);
const { Core } = await load(core_dir, 'core.mjs');
const core_wasi = await load(core_dir, 'wasi.mjs');
const { Session, Engine } = await load(engine_dir, 'engine.mjs');
const engine_wasi = await load(engine_dir, 'wasi.mjs');
const { Server } = await load(engine_dir, 'dssslls.mjs');
const { Editor, prolog_of } = await load(core_dir, 'editor.mjs');
const { Coupled, rule_lines } = await load(core_dir, 'sheet.mjs');
const { changed } = await load(core_dir, 'code.mjs');

const failures = [];
let checks = 0, failed = 0;
const check = (held, text, detail) => { checks++; if (!held) { failed++; if (failures.length < 14) failures.push(text + (detail !== undefined ? ': ' + JSON.stringify(detail).slice(0, 500) : '')); } };

const files = {};
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.')) continue;
    const path = join(dir, name), s = statSync(path);
    if (s.isDirectory()) walk(path);
    else files['/work/' + relative(root, path)] = readFileSync(path);
  }
})(root);
const decode = bytes => new TextDecoder().decode(bytes), encode = text => new TextEncoder().encode(text);

// the stylesheet as two files: the rules for what stands in a line in a
// file of their own, taken in by an entity
const whole = decode(files['/work/docbook.dsl']);
const first = whole.indexOf('(element emphasis'), behind = whole.indexOf('(element xref');
if (first < 0 || behind < first) {
  console.log('dazy-rules: FAIL -- the stylesheet of the book has not the rules this test makes a file of');
  process.exit(1);
}
const MAIN = 'sheet/main.dsl', INLINE = 'sheet/inline.dsl';
files['/work/' + MAIN] = encode(whole.slice(0, first).replace('<!DOCTYPE style-sheet PUBLIC "-//James Clark//DTD DSSSL Style Sheet//EN">',
  '<!DOCTYPE style-sheet PUBLIC "-//James Clark//DTD DSSSL Style Sheet//EN" [\n<!ENTITY inline SYSTEM "inline.dsl">\n]>') + '&inline;\n' + whole.slice(behind));
files['/work/' + INLINE] = encode(';; What stands in a line.\n' + whole.slice(first, behind));

const core_module = await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm')));
const engine_module = await WebAssembly.compile(readFileSync(join(engine_dir, 'engine.wasm')));
const given = { env: { SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML', DAZZLE_FONTS: '' }, cwd: '/work' };
const source = decode(files['/work/docbook.xml']);
async function editor_with(engine) {
  const core = new Core(core_module, { cwd: '/work', files: new core_wasi.MemoryFiles(files) });
  const editor = new Editor({ core, engine, prolog: prolog_of(source), stylesheet: MAIN, declaration: 'xml.dcl' });
  const opened = await editor.open('docbook.xml');
  if (opened.status !== 0) throw new Error(`docbook.xml is not opened: status ${opened.status}\n${opened.messages}`);
  return editor;
}
// (an editor whose engine keeps its pages, as the application's, and one whose engine sets everything)
const keeps = await editor_with(new Session(engine_module, { ...given, files: new engine_wasi.MemoryFiles(files) }));
const plain = await editor_with(new Engine(engine_module, { ...given, files: new engine_wasi.MemoryFiles(files) }));
const editor = keeps, core = keeps.core;
const server = new Server(await WebAssembly.compile(readFileSync(join(engine_dir, 'dssslls.wasm'))), { files: new engine_wasi.MemoryFiles(files), cwd: '/work' });
const coupled = new Coupled(server, { lying: path => files['/work/' + path] ?? null, engine: keeps.engine, editor: keeps });
const sheets = coupled.sheets;
await sheets.begin(MAIN, { document: 'docbook.xml', declaration: 'xml.dcl' });
await sheets.open(INLINE);

// a place in a text: the offset of `what` (its n-th), plus `into`
const at = (path, what, into = 0, nth = 0) => {
  const text = sheets.text(path);
  let i = -1;
  for (let k = 0; k <= nth; k++) { i = text.indexOf(what, i + 1); if (i < 0) throw new Error(`"${what}" is not in ${path} ${nth + 1} times`); }
  return i + into;
};
const typed = async (path, what, by) => {
  const before = sheets.text(path), i = at(path, what);
  const c = changed(before, before.slice(0, i) + by + before.slice(i + what.length));
  await sheets.edit(path, c.from, c.to, c.text);
};
// the elements of the document: [{ index, node, name, within }]
const elements_of = async one => {
  const out = [], count = await one.core.elements();
  for (let index = 0; index < count; index++) {
    const node = await one.core.element_node(index), within = [];
    for (let up = await one.core.parent(node); up >= 0 && await one.core.kind(up) === 1; up = await one.core.parent(up)) within.unshift(await one.core.name(up));
    out.push({ index, node, name: await one.core.name(node), within });
  }
  return out;
};
let elements = await elements_of(keeps);
const one_of = (name, inside, nth = 0) => elements.filter(e => e.name === name && e.within[e.within.length - 1] === inside)[nth];
// a rule of a chain, as it reads: what stands at its place, its mode, the line it is in
const read = rule => (rule.path === null ? { kind: rule.kind, mode: rule.mode } : { kind: rule.kind, mode: rule.mode, path: rule.path, at: sheets.text(rule.path).slice(rule.from, rule.to), line: sheets.line(rule.path, rule.from).text });
const reads = made => made.map(one => `${one.what}: ` + one.chain.map(r => { const s = read(r); return s.path ? `${s.at}${s.mode ? '@' + s.mode : ''}` : s.kind; }).join(' < '));

const says = keeps.geometry.says_rules;
if (!says) {
  // ---- an engine that does not say which rule made what: all is as it was ----------------------
  const title = one_of('title', 'chapter');
  check((await coupled.made_for(title.node)).length === 0, 'nothing is said to have set an element');
  const made = await coupled.made_by({ path: MAIN, offset: at(MAIN, '(element para', 3) });
  check(made && made.known === false && made.boxes.length === 0 && made.form.name === 'element para', 'what a rule set is not known, and the rule is still found', made);
  const listed = rule_lines('title', title.within, [], await sheets.rules('title'));
  check(listed.where.length === 2 && listed.where.every(w => !w.made) && listed.first === listed.where[0] && /2 rules can be for this title/.test(listed.title), 'the list is the rules that can be for the element', listed);
  if (failed > 0) {
    console.log(`dazy-rules: FAIL (${failed} of ${checks})`);
    for (const f of failures) console.log('  ' + f);
    process.exit(1);
  }
  console.log(`dazy-rules: PASS (${checks} checks with an engine that does not say which rule set what -- built from a dazzle whose --origins does not name the rules: nothing is answered, and the list of an element's rules is those that can be for it; what is of the rule that SET a part of a page is SKIPPED)`);
  process.exit(0);
}

// ---- from an element to the rule that set it ---------------------------------------------------------------
check(plain.geometry.says_rules, 'the pages of an engine that sets everything say their rules too');
const title = one_of('title', 'chapter');
let made = await coupled.made_for(title.node);
check(made.length === 2 && made[0].what === 'paragraph' && made[1].what === 'mark', 'the title of a chapter: what set its lines, and what was taken for it in no mode', reads(made));
{
  const [by, from, above, top] = made[0].chain.map(read);
  check(by.kind === 'element' && by.mode === 'title' && by.path === MAIN && by.at === 'title' && by.line.startsWith('(mode title (element title'), '... set by the rule for a title in the mode title, at its line', by);
  check(from && from.at === 'chapter' && from.mode === '' && from.line.startsWith('(element chapter'), '... come to from the rule of the chapter, which asked for it in that mode', from);
  check(above && above.at === 'book' && top && top.kind === 'none' && top.path === undefined && made[0].chain.length === 4, '... that from the rule of the book, and that from no rule: the root of the document has none', [above, top]);
  const taken = read(made[1].chain[0]);
  check(taken.mode === '' && taken.line.startsWith('(element title (empty-sosofo))') && read(made[1].chain[1]).at === 'chapter', '... and in no mode the rule that sets nothing was taken for it', taken);
  check(made[0].chain[0].line === sheets.position(MAIN, at(MAIN, '(mode title (element title')).line, 'the line is the line of the file', made[0].chain[0]);
}
const para = one_of('para', 'chapter');
made = await coupled.made_for(para.node);
check(made.length === 1 && made[0].what === 'paragraph' && read(made[0].chain[0]).line.startsWith('(element para (make paragraph') && read(made[0].chain[1]).at === 'chapter', 'a paragraph: its rule, come to from the chapter\'s', reads(made));
const emphasis = one_of('emphasis', 'para');
made = await coupled.made_for(emphasis.node);
check(made.length === 1 && made[0].what === 'text' && made[0].chain[0].path === INLINE && read(made[0].chain[0]).at === 'emphasis' && read(made[0].chain[1]).at === 'para' && made[0].chain[1].path === MAIN,
  'what stands in a line: the rule that set its text, in the file taken in, come to from the paragraph\'s in the main file', reads(made));
made = await coupled.made_for(one_of('emphasis', 'title').node);
check(made.length === 1 && made[0].chain[0].path === INLINE && made[0].chain[0].mode === '' && made[0].chain[0].within === 'title' && read(made[0].chain[1]).mode === 'title',
  '... in a title the same rule, the mode the title is processed in having none for it', made[0]?.chain.slice(0, 2));
const item_para = one_of('para', 'listitem');
made = await coupled.made_for(item_para.node);
check(made.length === 1 && read(made[0].chain[0]).mode === 'first' && read(made[0].chain[0]).at === 'para' && read(made[0].chain[1]).at === 'listitem' && read(made[0].chain[2]).at === 'itemizedlist',
  'the first paragraph of a list item: the rule of the mode its item sets it in, come to from the item\'s and the list\'s', reads(made));
made = await coupled.made_for(one_of('para', 'listitem', 2).node);
check(made.length === 1 && read(made[0].chain[0]).mode === '' && read(made[0].chain[0]).line.startsWith('(element para'), '... its second paragraph: the rule of no mode', reads(made));
const cell = one_of('entry', 'row', 2), head = one_of('entry', 'row');
made = await coupled.made_for(cell.node);
check(made.length === 1 && read(made[0].chain[0]).at === 'row' && read(made[0].chain[0]).line.startsWith('(element row'), 'the cell of a table, which has no rule: the rule of its row made its paragraph', reads(made));
made = await coupled.made_for(head.node);
check(made.length === 1 && read(made[0].chain[0]).at === '(thead row)' && read(made[0].chain[1]).kind === 'none', '... in the head of the table the rule for a row there, come to from no rule: none is for the head', reads(made));
made = await coupled.made_for(one_of('chapter', 'book').node);
check(made.length === 1 && made[0].what === 'mark' && read(made[0].chain[0]).at === 'chapter', 'a chapter, which sets no line itself: the rule taken for it', reads(made));

// ---- the list "its rules" ---------------------------------------------------------------
let listed = rule_lines('title', title.within, await coupled.made_for(title.node), await sheets.rules('title'));
{
  const set = listed.where.filter(w => w.made), can = listed.where.filter(w => !w.made);
  check(set.length === 5 && can.length === 2 && listed.where.indexOf(can[0]) === 5, 'what set the element stands first, with what it was come to from; then the rules that can be for it', listed.where.map(w => [w.lead, w.mode, w.path]));
  check(set[0].lead === 'set by:' && set[0].mode === 'title' && set[0].path === MAIN && listed.first === set[0] && /^what set this title/.test(listed.title), '... the first line is the rule that set it, with its mode, and it is the one gone to', set[0]);
  check(/from$/.test(set[1].lead) && set[3].path === null && /no rule/.test(set[3].text) && set[4].lead === 'taken for it in no mode:' && set[4].mode === '' && can.every(w => w.lead === 'can be:'), '... each said as what it is, and what a second one was come to from only where that is another rule', listed.where.map(w => w.lead));
  check(set.filter(w => w.path !== null).every(w => sheets.text(w.path).slice(w.from, w.to).length > 0), '... each with its place');
}
listed = rule_lines('entry', cell.within, await coupled.made_for(cell.node), await sheets.rules('entry'));
check(listed.where.length >= 2 && listed.where[0].made && listed.where.every(w => w.made) && sheets.text(MAIN).slice(listed.first.from, listed.first.to) === 'row', 'an element no rule names: the rule that set it all the same', listed.where.map(w => [w.lead, w.text]));
listed = rule_lines('title', title.within, [], await sheets.rules('title'));
check(listed.where.length === 2 && listed.where.every(w => !w.made) && /2 rules can be for this title/.test(listed.title), 'nothing said to have set it: the list as it was', listed.title);

// ---- from a rule to what it set ---------------------------------------------------------------
const named = found => found.elements.map(index => elements[index]);
let found = await coupled.made_by({ path: MAIN, offset: at(MAIN, '(element para (make paragraph', 20) });
const paras = elements.filter(e => e.name === 'para'), firsts = elements.filter((e, i) => e.name === 'para' && e.within.at(-1) === 'listitem' && elements[i - 1].name === 'listitem' && elements[i - 2]?.name !== 'varlistentry' && elements[i - 2]?.name !== 'term' && !(elements[i - 1].within.at(-1) === 'varlistentry'));
check(found && found.known && found.form.form === 'element' && found.id.name === 'element para' && found.id.mode === '' && found.id.nth === 0, 'the rule a place of the stylesheet is in', found?.id);
check(named(found).every(e => e.name === 'para') && found.elements.length === paras.length - firsts.length && !found.elements.includes(item_para.index) && found.elements.includes(para.index),
  'the rule for a paragraph set the paragraphs -- and not the first of a list item, which it can match and another rule set', [found.elements.length, paras.length, firsts.length]);
check(found.boxes.length === found.elements.length && found.boxes.every(b => b.width > 0 && b.height > 0 && b.page >= 0) && found.taken.length === found.elements.length, '... a box for each, and it was taken for each', found.boxes.length);
const in_first = await coupled.made_by({ path: MAIN, offset: at(MAIN, '(mode first', 0) + sheets.text(MAIN).slice(at(MAIN, '(mode first')).indexOf('(element para') + 3 });
check(in_first && in_first.id.mode === 'first' && in_first.elements.join() === firsts.map(e => e.index).join() && in_first.taken.length === 0, 'the rule of the mode set those first paragraphs, and was taken for none in no mode', [in_first?.id, in_first?.elements, firsts.map(e => e.index)]);
found = await coupled.made_by({ path: MAIN, offset: at(MAIN, '(element title (empty-sosofo))', 12) });
check(found && found.boxes.length === 0 && found.elements.length === 0 && found.taken.length === elements.filter(e => e.name === 'title').length - 1, 'the rule that sets nothing for a title set nothing, and was taken for every title but the book\'s', found && [found.boxes.length, found.taken.length]);
found = await coupled.made_by({ path: MAIN, offset: at(MAIN, '(mode title (element title', 20) });
check(found && found.id.mode === 'title' && named(found).every(e => e.name === 'title') && found.elements.length === elements.filter(e => e.name === 'title').length && found.boxes.length > found.elements.length,
  'the rule for a title in its mode set every title, and more than once: in its heading, in the contents, at the head of pages', found && [found.boxes.length, found.elements.length]);
found = await coupled.made_by({ path: INLINE, offset: at(INLINE, '(element emphasis', 4) });
{
  const lines = keeps.description.pages.map(page => page.lines);
  check(found && named(found).every(e => e.name === 'emphasis') && found.elements.length === elements.filter(e => e.name === 'emphasis').length
    && found.boxes.every(b => lines[b.page].some(l => l[1] === b.top && b.x >= l[0] && b.x + b.width <= l[0] + l[2] + 1 && b.width < l[2])),
  'a rule for what stands in a line set that text: a part of a line, not the line', found && found.boxes.slice(0, 2));
}
check(await coupled.made_by({ path: MAIN, offset: at(MAIN, '(define (columns n)', 5) }) === null, 'a place in no rule: nothing');
const row_id = (await coupled.made_by({ path: MAIN, offset: at(MAIN, '(element row', 4) })).id;
found = await coupled.made_by(row_id);
check(found && found.elements.includes(cell.index) && !found.elements.includes(head.index) && named(found).every(e => e.name === 'entry'), 'the rule of a row, found again by what it is: it set the cells that have no paragraph of their own', found?.elements);

// ---- the two editors, and all that is said ---------------------------------------------------------------
// every element's rules and what three rules set, as one text
const para_id = (await coupled.made_by({ path: MAIN, offset: at(MAIN, '(element para (make paragraph', 20) })).id;
const all_said = async one => {
  const count = await one.core.elements(), out = [];
  await one.fresh();
  for (let index = 0; index < count; index++) out.push(one.geometry.rules_of(index));
  // (the same rules by their names in the engine's own words: the file, and the line as the engine has it)
  const lines = new Map();
  for (const page of one.description.pages) for (const rule of page.rules) lines.set(JSON.stringify(rule), rule);
  for (const rule of [...lines.values()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1] || a[2] - b[2])).filter(rule => rule[4] !== 'none'))
    out.push(one.geometry.set_by(r => r.file === rule[0] && r.line === rule[1] && r.character === rule[2] && r.mode === rule[3]));
  return JSON.stringify(out);
};
let compared = 0;
const same_said = async what => { compared++; const a = await all_said(keeps), b = await all_said(plain); check(a === b, `${what}: the editor that keeps its pages says the rules the one that sets everything says`, [a.length, b.length]); };
await same_said('as opened');
// a fresh reading of the same pages says the same
{
  const { Geometry } = await load(core_dir, 'geometry.mjs');
  await keeps.fresh();
  const fresh = new Geometry(keeps.description, { ...keeps.blocks_told, fresh: true });
  check(JSON.stringify(elements.map(e => fresh.rules_of(e.index))) === JSON.stringify(elements.map(e => keeps.geometry.rules_of(e.index))), 'a geometry made anew of the same pages says the same rules');
}

// ---- the stylesheet typed into, and not yet set ---------------------------------------------------------------
const settings = keeps.settings;
await typed(MAIN, '(define (titles nd)', ';; a line more\n;; and another\n(define (titles nd)');
check(coupled.pending().join() === MAIN, 'the text is another than the engine has');
made = await coupled.made_for(para.node);
check(made.length === 1 && read(made[0].chain[0]).line.startsWith('(element para (make paragraph') && read(made[0].chain[0]).at === 'para', 'lines typed in above a rule: the rule that set an element is found where it stands now', reads(made));
found = await coupled.made_by(para_id);
check(found && found.elements.length === paras.length - firsts.length, '... and what it set is what it set', found?.elements.length);
let applied = await coupled.apply();
check(applied.set === true && keeps.settings === settings + 1, 'the document set with it', applied);
made = await coupled.made_for(para.node);
check(made.length === 1 && read(made[0].chain[0]).line.startsWith('(element para (make paragraph') && made[0].chain[0].line === sheets.position(MAIN, at(MAIN, '(element para (make paragraph')).line, '... the engine says the line the rule has now', made[0]?.chain[0]);
plain.engine.files.write('/work/' + MAIN, encode(sheets.text(MAIN)));
await plain.restyle();
await same_said('lines more in the stylesheet');

// ---- a rule more, and another rule sets ---------------------------------------------------------------
const in_section = one_of('para', 'sect1');
await typed(MAIN, '(element para (make paragraph space-after: 4pt (process-children)))', '(element para (make paragraph space-after: 4pt (process-children)))\n(element (sect1 para) (make paragraph space-after: 5pt (process-children)))\n(default (process-children))');
found = await coupled.made_by({ path: MAIN, offset: at(MAIN, '(element (sect1 para)', 12) });
check(found && found.known && found.boxes.length === 0 && found.taken.length === 0, 'a rule typed and not set yet set nothing', found && [found.boxes.length, found.taken.length]);
applied = await coupled.apply();
check(applied.set === true, 'the document set with a rule more', applied);
made = await coupled.made_for(in_section.node);
check(made.length === 1 && read(made[0].chain[0]).at === '(sect1 para)' && read(made[0].chain[1]).at === 'sect1', 'the paragraph of a section is set by the rule for one there', reads(made));
found = await coupled.made_by({ path: MAIN, offset: at(MAIN, '(element (sect1 para)', 12) });
check(found && found.elements.join() === String(in_section.index) && found.boxes.length === 1, '... which set that one paragraph', found?.elements);
found = await coupled.made_by(para_id);
check(found && !found.elements.includes(in_section.index) && found.elements.length === paras.length - firsts.length - 1, '... and the rule for any paragraph, asked again, set one less', found?.elements.length);
made = await coupled.made_for(one_of('thead', 'tgroup').node);
check(made.length === 1 && made[0].chain[0].kind === 'default' && read(made[0].chain[0]).at === 'default' && read(made[0].chain[0]).line.startsWith('(default (process-children))'), 'an element without a rule of its own is said by the default rule that is there now', reads(made));
found = await coupled.made_by({ path: MAIN, offset: at(MAIN, '(default (process-children))', 3) });
check(found && found.form.form === 'default' && found.id.name === 'default' && found.taken.includes(one_of('thead', 'tgroup').index) && found.taken.includes(one_of('tbody', 'tgroup').index), 'the default rule: the elements it was taken for', found && [found.form.form, found.taken]);
plain.engine.files.write('/work/' + MAIN, encode(sheets.text(MAIN)));
await plain.restyle();
await same_said('a rule more');

// ---- the document changed ---------------------------------------------------------------
const both = async command => { for (const one of [keeps, plain]) await command(one); };
const before = (await coupled.made_by(para_id)).elements.length;
// (the Enter key in the middle of the first paragraph of the chapter)
await both(async one => { await one.go_to(await one.core.element_node(para.index)); for (let i = 0; i < 12; i++) await one.step(1); await one.enter(); });
await same_said('behind the Enter key');
elements = await elements_of(keeps);
found = await coupled.made_by(para_id);
check(found && found.elements.length === before + 1 && named(found).every(e => e.name === 'para'), 'the paragraph that came was set by the rule for a paragraph', [found?.elements.length, before]);
made = await coupled.made_for(await core.element_node(elements.filter(e => e.name === 'para' && e.within.at(-1) === 'sect1')[0].index));
check(made.length === 1 && read(made[0].chain[0]).at === '(sect1 para)', 'the paragraph of the section, an element further on now, is still said by its rule', reads(made));
await both(one => one.insert('Typed'));
await same_said('behind a key');
made = await coupled.made_for(await core.element_node(elements.filter(e => e.name === 'para' && e.within.at(-1) === 'chapter')[1].index));
check(made.length === 1 && read(made[0].chain[0]).line.startsWith('(element para (make paragraph'), 'the paragraph typed into: its rule', reads(made));
// (text of a new kind in the line: a mark laid over a word)
await both(async one => { await one.step(-1, { word: true, extend: true }); await one.mark_element('emphasis'); });
await same_said('behind an element laid over a word');
await both(one => one.settle());
await same_said('with the whole document set');
await both(async one => { await one.undo(); await one.undo(); await one.undo(); });
await both(one => one.settle());
await same_said('with all taken back');
elements = await elements_of(keeps);
found = await coupled.made_by(para_id);
check(found && found.elements.length === before, 'and the rule for a paragraph set what it set before', [found?.elements.length, before]);

if (failed > 0) {
  console.log(`dazy-rules: FAIL (${failed} of ${checks})`);
  for (const f of failures) console.log('  ' + f);
  process.exit(1);
}
console.log(`dazy-rules: PASS (${checks} checks: which rule of a stylesheet of two files set what -- the title of a chapter, a paragraph, what stands in a line, the first paragraph of a list item and the cell of a table `
  + `each said with its rule, its file and line, its mode and the rules it was come to from; the list of an element's rules with what set it first; what a rule set, a rule that could match and did not, one that set nothing; `
  + `with the stylesheet typed into and not yet set, set with a rule more and with a default rule; behind the Enter key, a key, an element laid over a word and all taken back -- `
  + `${compared} times every element's rules and what every rule set held against an editor whose engine sets the whole document)`);
