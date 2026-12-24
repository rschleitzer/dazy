// tests/web/sheets.mjs -- the stylesheet of a document edited beside it:
// what the language server says of its texts, and the document set again
// with them.
//
//   node sheets.mjs <core-dir> <engine-dir> <data-dir>
//
// The engine's directory must hold the language server for DSSSL as a page
// keeps it (dssslls.wasm, dssslls.mjs: dazzle's `web/build.sh dssslls`);
// without it this prints SKIP and ends well.
//
// The book of DocBook's shape with its stylesheet made two files that are
// one specification (a main file, and its rules for what stands in a line
// taken in by an entity). Held: the files of the specification; no problem
// in them; the colours; a problem typed in and out; what can stand at a
// place, what a name is, where it is defined, the outline and the rules
// for an element; a name renamed in both files; a line indented -- and
// with a real editor and a real engine: a rule changed and the pages other,
// a stylesheet the engine does not take leaving the pages as they are with
// its message at its place, the engine going on with the one it took; the
// traps of a stylesheet each said at its place, and what the server offers
// to put right put in; what can be folded; the expressions around a place;
// a text and a pattern found in every file, and replaced; a stylesheet of
// one's own over the one of the book, which sets the pages that one sets,
// and a definition written again into it, which is the one taken;
// saving, a file another hand wrote, a file that is not to be changed; and
// a server that stopped told again what it was told.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const [core_dir, engine_dir, root] = process.argv.slice(2, 5).map(p => resolve(p));
if (!root) {
  console.log('usage: node sheets.mjs <core-dir> <engine-dir> <data-dir>');
  process.exit(2);
}
if (!existsSync(join(engine_dir, 'dssslls.wasm')) || !existsSync(join(engine_dir, 'dssslls.mjs'))) {
  console.log('dazy-sheets: SKIP (no language server beside the engine: dssslls.wasm and dssslls.mjs of dazzle\'s web/build.sh dssslls)');
  process.exit(0);
}
const load = (dir, name) => import(pathToFileURL(join(dir, name)).href);
const { Core } = await load(core_dir, 'core.mjs');
const core_wasi = await load(core_dir, 'wasi.mjs');
const { Session, Engine } = await load(engine_dir, 'engine.mjs');
const engine_wasi = await load(engine_dir, 'wasi.mjs');
const { Server } = await load(engine_dir, 'dssslls.mjs');
const { Editor, prolog_of } = await load(core_dir, 'editor.mjs');
const { Coupled } = await load(core_dir, 'sheet.mjs');
const { changed, pair_at } = await load(core_dir, 'code.mjs');
const { matches, replaced, sheet_over, path_from, defined_again } = await load(core_dir, 'sheets.mjs');

const failures = [];
let checks = 0, failed = 0;
const check = (held, text, detail) => { checks++; if (!held) { failed++; if (failures.length < 14) failures.push(text + (detail !== undefined ? ': ' + JSON.stringify(detail).slice(0, 400) : '')); } };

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

// the stylesheet as two files: the rules for what stands in a line go into
// a file of their own, taken in by an entity
const whole = decode(files['/work/docbook.dsl']);
const first = whole.indexOf('(element emphasis'), behind = whole.indexOf('(element xref');
if (first < 0 || behind < first) {
  console.log('dazy-sheets: FAIL -- the stylesheet of the book has not the rules this test makes a file of');
  process.exit(1);
}
const MAIN = 'sheet/main.dsl', INLINE = 'sheet/inline.dsl', FIXED = 'sheet/latin.dsl';
files['/work/' + MAIN] = encode(whole.slice(0, first).replace('<!DOCTYPE style-sheet PUBLIC "-//James Clark//DTD DSSSL Style Sheet//EN">',
  '<!DOCTYPE style-sheet PUBLIC "-//James Clark//DTD DSSSL Style Sheet//EN" [\n<!ENTITY inline SYSTEM "inline.dsl">\n]>') + '&inline;\n' + whole.slice(behind));
files['/work/' + INLINE] = encode(';; What stands in a line.\n' + whole.slice(first, behind));
// (a file that is not UTF-8: the letter e with an acute accent as one byte)
files['/work/' + FIXED] = Uint8Array.from([...encode(';; caf'), 0xE9, 0x0A]);

// what the page does around the texts: the directory, a server, an engine, an editor
const disk = new Map(Object.entries(files).map(([path, bytes]) => [path.slice('/work/'.length), bytes]));
const server = new Server(await WebAssembly.compile(readFileSync(join(engine_dir, 'dssslls.wasm'))), { files: new engine_wasi.MemoryFiles(files), cwd: '/work' });
const core = new Core(await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm'))), { cwd: '/work', files: new core_wasi.MemoryFiles(files) });
const engine = new Session(await WebAssembly.compile(readFileSync(join(engine_dir, 'engine.wasm'))),
  { env: { SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML', DAZZLE_FONTS: '' }, cwd: '/work', files: new engine_wasi.MemoryFiles(files) });
const editor = new Editor({ core, engine, prolog: prolog_of(decode(files['/work/docbook.xml'])), stylesheet: MAIN, declaration: 'xml.dcl' });
const opened = await editor.open('docbook.xml');
check(opened.status === 0, 'the book opens and is set by the stylesheet of two files', opened);
const wrote = [];
const coupled = new Coupled(server, {
  lying: path => files['/work/' + path] ?? null,
  engine, editor,
  read: async path => disk.get(path) ?? null,
  write: async (path, bytes) => { disk.set(path, bytes); return true; },
  wrote: (path, bytes) => { files['/work/' + path] = bytes; wrote.push(path); },
});
const sheets = coupled.sheets;
let told = 0;
sheets.on_problems = () => { told++; };

// ---- the specification ---------------------------------------------------------------
await sheets.begin(MAIN, { document: 'docbook.xml', declaration: 'xml.dcl' });
check(sheets.capabilities.executeCommandProvider === undefined, 'the server a page keeps names no command that starts an engine');
let paths = await sheets.files();
check(paths.join(' ') === `${MAIN} ${INLINE}`, 'the files of the specification, the main one first', paths);
check(await sheets.open(INLINE) && !await sheets.open('sheet/none.dsl'), 'a file of it is opened, one that is not there is not');
check(sheets.problems(MAIN).length === 0 && sheets.problems(INLINE).length === 0, 'neither has a problem', [sheets.problems(MAIN), sheets.problems(INLINE)]);
check(told > 0, 'what the server says of a file is told as it says it');

// a place in a text: the offset of `what` (its n-th), plus `into`
const at = (path, what, into = 0, nth = 0) => {
  const text = sheets.text(path);
  let i = -1;
  for (let k = 0; k <= nth; k++) { i = text.indexOf(what, i + 1); if (i < 0) throw new Error(`"${what}" is not in ${path} ${nth + 1} times`); }
  return i + into;
};
// a text typed over another, as the surface says it: the part that is other
const typed = async (path, what, by, nth = 0) => {
  const before = sheets.text(path), i = at(path, what, 0, nth);
  const c = changed(before, before.slice(0, i) + by + before.slice(i + what.length));
  await sheets.edit(path, c.from, c.to, c.text);
};

// ---- the colours ---------------------------------------------------------------
const kinds = async (path, line_of) => {
  const { lines } = await sheets.colours(path), number = sheets.position(path, at(path, line_of)).line;
  const text = sheets.text(path).split('\n')[number];
  return Object.fromEntries((lines[number] ?? []).map(c => [text.slice(c.from, c.to), c.kind]));
};
let colour = await kinds(MAIN, ';; Pages for');
check(Object.values(colour).join() === 'comment', 'a comment is a comment to the end of its line', colour);
colour = await kinds(MAIN, 'font-family-name: "Helvetica"');
check(colour['"Helvetica"'] === 'string' && colour['font-family-name:'] === 'property' && colour['9pt'] === 'number', 'a string, a characteristic and a length in a line', colour);
colour = await kinds(MAIN, '(element book');
check(colour.element === 'keyword' && colour.book === 'type', 'the form of a rule and the element it is for', colour);
colour = await kinds(MAIN, '(make simple-page-sequence');
check(colour.make === 'keyword' && colour['simple-page-sequence'] === 'class', 'a flow object class', colour);
colour = await kinds(MAIN, '<style-specification-body>');
check(colour['<style-specification-body>'] === 'macro', 'the markup around the expressions', colour);
colour = await kinds(MAIN, '(define (heading size)');
check(colour.heading === 'function' && colour.size === 'parameter', 'a procedure defined and its argument', colour);

// ---- a problem typed in and out ---------------------------------------------------------------
await typed(INLINE, "font-posture: 'italic", "font-posture: 'italic (hedding 9pt)");
let found = sheets.problems(INLINE);
check(found.length === 1 && found[0].code === 'unknown-name' && found[0].severity === 1 && sheets.text(INLINE).slice(found[0].from, found[0].to) === 'hedding',
  'a name nothing defines is an error at the name', found);
check(sheets.severe() !== null && sheets.severe().path === INLINE, 'a stylesheet with an error the server finds is one the engine need not be asked about', sheets.severe());
let applied = await coupled.apply();
check(applied.held && applied.held.path === INLINE && editor.settings === 1, 'and it is not asked: nothing was set', applied);
await typed(INLINE, ' (hedding 9pt)', '');
check(sheets.problems(INLINE).length === 0 && sheets.severe() === null && sheets.changed().length === 0, 'typed out again, the problem is gone and the text is what lies there', sheets.problems(INLINE));

// ---- at a place ---------------------------------------------------------------
let offered = await sheets.completion(MAIN, at(MAIN, '(make paragraph font-size: size', '(make '.length));
check(offered.some(o => o.label === 'paragraph') && offered.some(o => o.label === 'simple-page-sequence') && !offered.some(o => o.label === 'car'),
  'behind make: the flow object classes', offered.slice(0, 5).map(o => o.label));
const para = offered.find(o => o.label === 'paragraph');
check(para && sheets.text(MAIN).slice(para.from, para.to) === '' && para.text.startsWith('paragraph'), '... each goes where the name is being written', para);
offered = await sheets.completion(MAIN, at(MAIN, '(make paragraph font-size: size', '(make paragraph '.length));
check(offered.some(o => o.label === 'font-size:') && offered.some(o => o.label === 'quadding:'), 'behind the class: the characteristics it takes', offered.slice(0, 5).map(o => o.label));
offered = await sheets.completion(MAIN, at(MAIN, '(heading 13pt)', '(hea'.length));
check(offered.some(o => o.label === 'heading' && sheets.text(MAIN).slice(o.from, o.to) === 'hea'), 'a name begun: what the stylesheet defines, in the place of what is written', offered.filter(o => o.label.startsWith('hea')));
offered = await sheets.completion(MAIN, at(MAIN, '(element book', '(element '.length));
check(offered.some(o => o.label === 'chapter') && offered.some(o => o.label === 'para'), 'behind element: the elements of the document type of the document', offered.slice(0, 5).map(o => o.label));
let said = await sheets.hover(MAIN, at(MAIN, '(process-children)', 3));
check(said && /engine/.test(said.text) && sheets.text(MAIN).slice(said.from, said.to) === 'process-children', 'what a name is: a procedure of the engine', said);
said = await sheets.hover(MAIN, at(MAIN, '(heading 13pt)', 3));
check(said && /heading size/.test(said.text), '... one of the stylesheet, with its arguments', said);
const call = await sheets.signature(MAIN, at(MAIN, '(heading 13pt)', '(heading 1'.length));
check(call && call.label === '(heading size)' && call.active && call.label.slice(...call.active) === 'size', 'the call the caret is in, and which argument is being written', call);
let where = await sheets.definition(MAIN, at(MAIN, '(heading 13pt)', 3));
check(where.length === 1 && where[0].path === MAIN && sheets.text(MAIN).slice(where[0].from, where[0].to) === 'heading' && where[0].from === at(MAIN, '(define (heading', '(define ('.length),
  'where a name is defined', where);
where = await sheets.references(MAIN, at(MAIN, '(define (titles nd)', '(define (ti'.length));
check(where.length >= 3 && where.every(w => sheets.text(w.path).slice(w.from, w.to) === 'titles'), 'every place a name stands at', where.length);
const same = await sheets.same(MAIN, at(MAIN, '(define (heading size)', '(define (heading si'.length));
check(same.length >= 3 && same.every(r => sheets.text(MAIN).slice(r.from, r.to) === 'size'), 'the places of the same name in the file', same);

// ---- the outline, and the rules for an element ---------------------------------------------------------------
const outline = await sheets.outline(MAIN);
check(outline.some(o => o.name === 'heading' && !o.rule) && outline.some(o => o.name === 'element book' && o.rule && o.pattern.join() === 'book'), 'the outline: a definition, a rule', outline.slice(0, 4).map(o => o.name));
const in_mode = outline.find(o => o.name === 'element title' && o.mode === 'title');
check(in_mode && in_mode.depth === 1 && sheets.text(MAIN).slice(in_mode.at, in_mode.at + 5) === 'title', 'a rule in a mode says its mode, and where its name is', in_mode);
const several = outline.find(o => o.name === 'element (thead row)');
check(several && several.pattern.join(' ') === 'thead row', 'a rule for an element in another says both', several);
let rule = await sheets.rule_at(MAIN, at(MAIN, "(make table-row label: 'header"));
check(rule && rule.pattern.join(' ') === 'thead row', 'the rule a place is in', rule);
check(await sheets.rule_at(MAIN, at(MAIN, '(define (columns n)', 5)) === null, '... none in a definition');
let rules = await sheets.rules('emphasis');
check(rules.length === 1 && rules[0].path === INLINE && rules[0].mode === '' && rules[0].line.text.startsWith('(element emphasis'), 'the rules for an element: one, in the file taken in', rules);
rules = await sheets.rules('row');
check(rules.length === 2 && rules.map(r => r.pattern.join(' ')).sort().join('|') === 'row|thead row', '... two, one of them for the element in another', rules.map(r => r.pattern));
rules = await sheets.rules('title');
check(rules.length === 2 && rules.map(r => r.mode).sort().join('|') === '|title', '... two, one of them in a mode', rules.map(r => [r.mode, r.line.number]));
check((await sheets.rules('bridgehead')).length === 0, '... none for an element no rule names');

// ---- the document set with the stylesheet as it is typed ---------------------------------------------------------------
const pages_before = JSON.stringify(editor.description.pages);
check((await coupled.apply()).same === true && editor.settings === 1, 'nothing changed: nothing is set');
await typed(INLINE, "font-posture: 'italic", "font-posture: 'upright");
check(coupled.pending().join() === INLINE && sheets.changed().join() === INLINE, 'a text that is another: not what the engine has, not what lies there');
applied = await coupled.apply();
check(applied.set === true && applied.paths.join() === INLINE && editor.settings === 2, 'the document is set with it', applied);
check(JSON.stringify(editor.description.pages) !== pages_before, 'and the pages are other: what was slanted stands upright');
check(coupled.pending().length === 0 && sheets.changed().join() === INLINE, 'the engine has the text now; the directory has not');
const pages_upright = JSON.stringify(editor.description.pages);

// a stylesheet the server has nothing against and the engine does not take
await typed(MAIN, '(element para (make paragraph space-after: 4pt (process-children)))', '(element para (make paragraph space-after: "four" (process-children)))');
check(sheets.severe() === null, 'what only the engine knows is no error for the server', sheets.problems(MAIN));
applied = await coupled.apply();
check(Array.isArray(applied.failed) && applied.failed.length > 0 && /did not set/.test(applied.message), 'the engine does not set the document with it', applied);
check(JSON.stringify(editor.description.pages) === pages_upright, 'the pages are as they were');
found = sheets.problems(MAIN).filter(p => p.source === 'dazzle');
check(found.length === 1 && found[0].severity === 1 && sheets.line(MAIN, found[0].from).text.includes('space-after: "four"') && /space-after/.test(found[0].message),
  'and what the engine said stands at its place in the stylesheet', [applied.failed, found]);
// the document goes on being edited: the engine has the stylesheet it last took
await editor.go_to(await core.element_node(3));
await editor.insert('X');
check(editor.description && JSON.stringify(editor.description.pages) !== pages_upright, 'a key in the document is set, with the stylesheet the engine last took');
await editor.undo();
check(coupled.pending().join() === MAIN, 'the text the engine refused is still not what it has');
await typed(MAIN, 'space-after: "four"', 'space-after: 9pt');
check(sheets.problems(MAIN).length === 0, 'what the engine said of a text is not said of another text', sheets.problems(MAIN));
applied = await coupled.apply();
check(applied.set === true && JSON.stringify(editor.description.pages) !== pages_upright, 'put right, the document is set again', applied);
// ... and with the rule as it was, the pages are what they were at the beginning
await typed(MAIN, 'space-after: 9pt', 'space-after: 4pt');
await typed(INLINE, "font-posture: 'upright", "font-posture: 'italic");
applied = await coupled.apply();
check(applied.set === true && JSON.stringify(editor.description.pages) === pages_before && sheets.changed().length === 0, 'the stylesheet typed back to what it was sets the pages it set', applied);
await typed(INLINE, "font-posture: 'italic", "font-posture: 'upright");

// ---- another name, in both files ---------------------------------------------------------------
check(/defines|engine/.test(await sheets.renamable(MAIN, at(MAIN, '(process-children)', 3))), 'a name of the engine is not to be another', await sheets.renamable(MAIN, at(MAIN, '(process-children)', 3)));
check(await sheets.renamable(MAIN, at(MAIN, '(define (titles nd)', '(define (ti'.length)) === '', 'one of the stylesheet is');
await typed(INLINE, "font-weight: 'bold", "font-weight: 'bold (titles (current-node))");
const renamed = await sheets.rename(MAIN, at(MAIN, '(define (titles nd)', '(define (ti'.length), 'headings');
check(renamed.count >= 4 && renamed.paths.sort().join(' ') === `${INLINE} ${MAIN}`, 'a name is another in every file of the specification', renamed);
check(renamed.files.length === 2 && renamed.files.every(f => f.changes.length > 0 && f.changes.reduce((text, c) => text.slice(0, c.from) + c.text + text.slice(c.to), f.before) === sheets.text(f.path)),
  '... said file by file: the text as it was, and the changes that make it the text it is', renamed.files.map(f => [f.path, f.changes.length]));
check(!/\(titles /.test(sheets.text(MAIN) + sheets.text(INLINE)) && sheets.text(INLINE).includes('(headings (current-node))') && sheets.problems(MAIN).length + sheets.problems(INLINE).length === 0,
  '... and nothing is wrong with either', [sheets.problems(MAIN), sheets.problems(INLINE)]);
const refused = await sheets.rename(MAIN, at(MAIN, '(define (headings nd)', '(define (he'.length), 'car');
check(typeof refused.refused === 'string' && refused.refused.length > 0, 'a name the engine has is refused, with the reason', refused);
await typed(INLINE, ' (headings (current-node))', '');

// ---- a line indented ---------------------------------------------------------------
await typed(MAIN, '(define (columns n)\n  (if (< n 1)', '(define (columns n)\n        (if (< n 1)');
let edits = await sheets.indentation(MAIN, at(MAIN, '(if (< n 1)'), at(MAIN, '(if (< n 1)'));
check(edits.length === 1 && edits[0].text === '  ' && sheets.text(MAIN).slice(edits[0].from, edits[0].to) === '        ', 'a line is indented as the server sets it: the white space before it is another', edits);
for (const e of edits) await sheets.edit(MAIN, e.from, e.to, e.text);
check((await sheets.indentation(MAIN, 0, sheets.text(MAIN).length)).length === 0, 'and then nothing of the file is to be indented otherwise');
// (a line just begun by the Enter key)
{
  const end = at(MAIN, '(define (columns n)') + '(define (columns n)'.length;
  await sheets.edit(MAIN, end, end, '\n');
  check((await sheets.indentation(MAIN, end + 1, end + 1)).length === 0, 'an empty line is left empty where lines are indented');
  edits = await sheets.begun(MAIN, end + 1);
  check(edits.length === 1 && edits[0].from === end + 1 && edits[0].to === end + 1 && edits[0].text === '  ', '... and given the room of what will be written where the Enter key has just begun it', edits);
  await sheets.edit(MAIN, end, end + 1, '');
}

// ---- the directory ---------------------------------------------------------------
check(sheets.changed().sort().join(' ') === `${INLINE} ${MAIN}`, 'both files are other than what lies there', sheets.changed());
// another hand writes the file taken in, while it is changed here
const theirs = decode(disk.get(INLINE)).replace(';; What stands in a line.', ';; What stands in a line, said by another hand.');
disk.set(INLINE, encode(theirs));
let saved = await coupled.save();
check(saved.written.join() === MAIN && saved.refused.join() === INLINE && saved.failed.length === 0, 'saving writes the one, and not the one another hand wrote meanwhile', saved);
check(decode(disk.get(INLINE)) === theirs && wrote.join() === MAIN && sheets.conflicts().join() === INLINE && sheets.changed().join() === INLINE, '... which lies there as that hand left it, and is held against it here');
check(decode(disk.get(MAIN)) === sheets.text(MAIN), 'what was written is the text');
saved = await coupled.save({ over: [INLINE] });
check(saved.written.join() === INLINE && decode(disk.get(INLINE)) === sheets.text(INLINE) && sheets.conflicts().length === 0 && sheets.changed().length === 0, 'told to write over it, it does', saved);
// a file another hand wrote that is not changed here is taken
const more = sheets.text(INLINE).replace(';; What stands in a line.', ';; What stands in a line, and more.');
files['/work/' + INLINE] = encode(more);
disk.set(INLINE, encode(more));
let lies = await coupled.lies([INLINE, 'docbook.xml']);
check(lies.taken.join() === INLINE && lies.held.length === 0 && sheets.text(INLINE) === more && sheets.changed().length === 0, 'a file written by another hand and not changed here is taken as it lies there', lies);
// ... and one that is changed here is held
await typed(INLINE, ', and more.', ', and more, and mine.');
const other = more.replace(', and more.', ', and theirs.');
files['/work/' + INLINE] = encode(other);
disk.set(INLINE, encode(other));
lies = await coupled.lies([INLINE]);
check(lies.held.join() === INLINE && sheets.text(INLINE).includes('and mine') && sheets.conflicts().join() === INLINE, 'one that is changed here too stays as it is here', lies);
check((await coupled.save()).refused.join() === INLINE, '... and is not written over what lies there');
check(await sheets.take_theirs(INLINE) && sheets.text(INLINE) === other && sheets.changed().length === 0 && sheets.conflicts().length === 0, 'until what lies there is taken');
// lines that end in CR LF are written so again
files['/work/sheet/crlf.dsl'] = encode(';; one\r\n;; two\r\n');
disk.set('sheet/crlf.dsl', files['/work/sheet/crlf.dsl']);
await sheets.open('sheet/crlf.dsl');
check(sheets.text('sheet/crlf.dsl') === ';; one\n;; two\n' && coupled.fixed('sheet/crlf.dsl') === '', 'a file whose lines end in CR LF is edited as lines');
await typed('sheet/crlf.dsl', ';; two', ';; three');
saved = await coupled.save();
check(saved.written.join() === 'sheet/crlf.dsl' && decode(disk.get('sheet/crlf.dsl')) === ';; one\r\n;; three\r\n', '... and written with those ends', decode(disk.get('sheet/crlf.dsl')));
// a file that is not UTF-8 is shown and not changed
await sheets.open(FIXED);
check(coupled.fixed(FIXED) !== '' && sheets.text(FIXED).startsWith(';; caf'), 'a file that is not written in UTF-8 is shown, and said to be fixed', coupled.fixed(FIXED));
await typed(FIXED, ';; caf', ';; kaf');
saved = await coupled.save();
check(saved.written.length === 0 && disk.get(FIXED)[6] === 0xE9 && !coupled.pending().includes(FIXED), '... nothing of it is written, and the engine is not given it', saved);

// ---- the traps of a stylesheet, and what the server offers to put right ---------------------------------------------------------------
const TRAPS = 'sheet/traps.dsl';
const traps = `<!DOCTYPE style-sheet PUBLIC "-//James Clark//DTD DSSSL Style Sheet//EN">
<!-- a head -- with dashes -->
(declare-flow-object-class gadget "UNREGISTERED::Nobody//Flow Object Class::gadget")
(define (paragraph text) text)
(define size (actual-font-size))
(define plain (style space-before: 3pt font-size: 12pt))
(define (unused) 1)
;; see <xref>
;; a block of comment lines,
;; three of them
;; and a fourth
(root
  (make simple-page-sequence
    font-size: 1pi
    use: plain
    (make scroll (literal "a <b> c" "caf\u00e9"))
    (literal (number->string (node-list-length (children (current-node)))))
    (make paragraph (missing 1))
    (make display-group keep-with-next: #t)))
`;
files['/work/' + TRAPS] = encode(traps);
disk.set(TRAPS, files['/work/' + TRAPS]);
check(await sheets.open(TRAPS), 'a stylesheet with the traps of one is opened');
{
  const said = () => sheets.problems(TRAPS), slice = p => sheets.text(TRAPS).slice(p.from, p.to), one = code => said().find(p => p.code === code);
  const codes = [...new Set(said().map(p => p.code))].sort();
  const wanted = ['comment-dashes', 'hidden-class', 'hides-class', 'markup-in-comment', 'markup-in-string', 'non-ascii', 'option-2', 'reader-outside', 'root-children', 'style-not-inherited', 'unknown-extension', 'unknown-name', 'unknown-unit', 'unused'];
  check(wanted.every(code => codes.includes(code)), 'each trap is said by its code', codes);
  // (a scroll was a trap while the engine stopped at one under -t pdf: the
  // server of a dazzle that sets it has no warning of it)
  const scroll = one('scroll-pdf');
  check(said().every(p => p.to > p.from && p.to <= sheets.text(TRAPS).length && p.message.length > 10 && p.severity >= 1 && p.severity <= 4), '... at a stretch of the text, with its words and its weight');
  check(slice(one('unknown-unit')) === 'pi' && one('unknown-unit').severity === 1 && slice(one('hides-class')) === 'paragraph' && one('hides-class').severity === 2 && slice(one('hidden-class')) === 'paragraph' && one('hidden-class').severity === 1
    && slice(one('root-children')) === '(children (current-node))' && (!scroll || slice(scroll) === 'scroll') && slice(one('reader-outside')) === 'actual-font-size' && slice(one('style-not-inherited')) === 'space-before:'
    && slice(one('unknown-extension')).includes('Nobody') && one('unknown-extension').severity === 3 && slice(one('markup-in-string')) === '<b' && slice(one('option-2')) === 'keep-with-next:',
  '... each at the words it is about, an error where the engine stops and a warning or a note where it does not', said().map(p => [p.code, p.severity, slice(p)]));
  // what is offered, and what is not
  for (const code of ['hides-class', 'hidden-class', 'reader-outside', 'style-not-inherited', 'scroll-pdf', 'unknown-extension', 'comment-dashes'].filter(code => one(code)))
    check((await sheets.fixes(TRAPS, one(code))).length === 0, `nothing is offered for ${code}: a hand decides`);
  check((await sheets.fixes(TRAPS, { ...one('unknown-unit'), source: 'dazzle' })).length === 0, 'nor for what the engine said');
  // a fix put in: its edits, in their order, and the problem is gone
  const put = async code => {
    const [fix] = await sheets.fixes(TRAPS, one(code));
    if (!fix) return null;
    for (const e of fix.edits) await sheets.edit(e.path, e.from, e.to, e.text);
    return fix;
  };
  let fix = await put('unknown-unit');
  check(fix && /pica/.test(fix.title) && fix.edits.length === 1 && fix.edits[0].path === TRAPS && sheets.text(TRAPS).includes('font-size: 1pica') && !one('unknown-unit'), 'the unit others write for the pica: put right, and no problem any more', [fix, one('unknown-unit')]);
  fix = await put('markup-in-string');
  check(fix && sheets.text(TRAPS).includes('(literal "a \\U-003C;b> c"') && !one('markup-in-string'), 'the character that begins markup in a string: by its number', sheets.text(TRAPS).split('\n')[15]);
  fix = await put('non-ascii');
  check(fix && sheets.text(TRAPS).includes('"caf\\U-00E9;"') && !one('non-ascii'), 'a character beyond ASCII: by its number');
  fix = await put('root-children');
  check(fix && sheets.text(TRAPS).includes("(node-list-length (node-property 'document-element (current-node)))") && !one('root-children'), 'the children of the root: the element of the document asked for');
  fix = await put('option-2');
  check(fix && sheets.text(TRAPS).includes('keep-with-next?: #t') && !one('option-2'), 'a keyword given its question mark');
  fix = await put('unknown-name');
  check(fix && /\(define \(missing argument1\)\n  #f\)\n\n\(root/.test(sheets.text(TRAPS)) && !one('unknown-name'), 'a name nothing defines: defined before the form that uses it', fix);
  const unused = said().filter(p => p.code === 'unused').length;
  fix = await put('unused');
  check(fix && /Remove/.test(fix.title) && said().filter(p => p.code === 'unused').length === unused - 1, 'a definition nothing uses: taken away', fix);
}

// ---- the shape of a text ---------------------------------------------------------------
{
  const line_of = what => sheets.position(TRAPS, at(TRAPS, what)).line, folds = await sheets.folds(TRAPS), has = (first, last) => folds.some(f => f[0] === first && f[1] === last);
  const end = sheets.position(TRAPS, sheets.text(TRAPS).trimEnd().length).line;
  check(has(line_of('(root'), end) && has(line_of('(make simple-page-sequence'), end) && has(line_of('(define (missing'), line_of('(define (missing') + 1), 'what can be folded: a rule, an expression in it over several lines, a definition', folds);
  check(has(line_of(';; see'), line_of(';; and a fourth')) && folds.every(f => f[1] > f[0]) && new Set(folds.map(f => f[0])).size === folds.length, '... and a block of comment lines; each by its first line, once', folds);
  const main_folds = await sheets.folds(MAIN);
  const mode = sheets.position(MAIN, at(MAIN, '(mode contents')).line;
  check(main_folds.some(f => f[0] === mode && f[1] > mode + 2) && main_folds.length > 20, 'a mode is folded with its rules', main_folds.filter(f => f[0] === mode));
  // the expressions around a place
  const inner = at(TRAPS, '(current-node)))))', 3), around = await sheets.around(TRAPS, inner);
  const texts = around.map(r => sheets.text(TRAPS).slice(r.from, r.to));
  check(texts[0] === 'current-node' && texts[1] === '(current-node)' && texts[2] === "(node-property 'document-element (current-node))" && texts.at(-1).startsWith('(root') && around.every((r, i) => i === 0 || r.from <= around[i - 1].from && r.to >= around[i - 1].to),
    'the expressions around a place, each inside the next, out to the rule', texts.map(t => t.slice(0, 30)));
  const grown = await sheets.around(TRAPS, around[1].from, around[1].to);
  check(grown.length === around.length - 2 && grown[0].from === around[2].from, '... and around a stretch: what is wider than it', grown.length);
  // the parenthesis that belongs to one
  const t = sheets.text(TRAPS), open = at(TRAPS, '(make scroll'), close = pair_at(t, open);
  check(close && t.slice(open, close[1] + 1).startsWith('(make scroll (literal') && t.slice(open, close[1] + 1).endsWith('"))') && pair_at(t, close[1] + 1)[1] === open && pair_at(t, at(TRAPS, ';; see', 3)) === null,
    'the parenthesis that closes one, and the one that opens it -- none in a comment', close);
}

// ---- a text found in the files, and replaced ---------------------------------------------------------------
{
  let where = await sheets.found('font-size');
  const by_file = paths => Object.fromEntries([...new Set(paths.map(w => w.path))].map(path => [path, paths.filter(w => w.path === path).length]));
  check(where.length > 4 && where.every(w => sheets.text(w.path).slice(w.from, w.to).toLowerCase() === 'font-size') && by_file(where)[MAIN] > 0 && by_file(where)[INLINE] > 0 && by_file(where)[TRAPS] > 0
    && where.findIndex(w => w.path === INLINE) > where.findIndex(w => w.path === MAIN), 'a text in every file of the stylesheet, file by file', by_file(where));
  check((await sheets.found('FONT-size', { exact: true })).length === 0 && (await sheets.found('font-size', { exact: true })).length === where.length, 'capitals told from small letters where that is asked');
  where = await sheets.found('font-(size|posture):\\s+\\S+', { pattern: true });
  check(where.length > 4 && where.every(w => /^font-(size|posture):\s+\S+$/.test(sheets.text(w.path).slice(w.from, w.to))), 'a pattern', where.length);
  let thrown = '';
  try { await sheets.found('font-(size', { pattern: true }); } catch (error) { thrown = error.message; }
  check(thrown !== '', 'what is no pattern is said to be none');
  check(JSON.stringify(matches('aXa xa', 'xa')) === '[{"from":1,"to":3},{"from":4,"to":6}]' && matches('aaa', 'aa').length === 1 && matches('a\nb', '^b$', { pattern: true }).length === 1 && matches('abc', 'x*', { pattern: true }).length === 0,
    'the places of a text in a text: one behind the other, none of no length');
  let done = replaced('(a 1pt) (b 2pt)', '(\\d)pt', '$1mm', { pattern: true });
  check(done.text === '(a 1mm) (b 2mm)' && done.count === 2 && done.changes[0].from > done.changes[1].from, 'replaced by what the pattern took, the changes the last first', done);
  done = replaced('aa aa aa', 'aa', 'b', { only: [{ from: 3, to: 5 }] });
  check(done.text === 'aa b aa' && done.count === 1 && replaced('aa', 'aa', 'aa').count === 0, 'one place of them; and nothing where it reads so already', done);
  // replaced in a file: the changes put in one after the other are the text
  const before_text = sheets.text(INLINE);
  done = replaced(before_text, "font-posture: 'upright", "font-posture: 'oblique");
  for (const c of done.changes) await sheets.edit(INLINE, c.from, c.to, c.text);
  check(done.count >= 1 && sheets.text(INLINE) === done.text && sheets.problems(INLINE).length === 0, 'the changes of a replacing, put in as they are given, are the text replaced', done.count);
  for (const c of replaced(sheets.text(INLINE), "font-posture: 'oblique", "font-posture: 'upright").changes) await sheets.edit(INLINE, c.from, c.to, c.text);
  check(sheets.text(INLINE) === before_text, '... and back');
}

// ---- a stylesheet of one's own over another ---------------------------------------------------------------
{
  check(path_from('', 'docbook/dsssl/dazy.dsl') === 'docbook/dsssl/dazy.dsl' && path_from('book/', 'docbook/dsssl/dazy.dsl') === '../docbook/dsssl/dazy.dsl' && path_from('a/b/', 'a/c/d.dsl') === '../c/d.dsl' && path_from('a/', 'a/d.dsl') === 'd.dsl',
    'the path of a file from where another lies');
  const OWN = 'own.dsl', own = sheet_over(path_from('', MAIN), 'own.dsl: the stylesheet of docbook.xml -- over sheet/main.dsl.');
  check(own.includes('<!ENTITY main.dsl SYSTEM "sheet/main.dsl" CDATA DSSSL>') && own.includes('<style-specification use="base">') && own.includes('<external-specification id="base" document="main.dsl">') && !/--[^>]/.test(own.slice(own.indexOf('<!--') + 4, own.indexOf('-->'))),
    'a stylesheet of one\'s own over another: it names the other as an entity and uses it, and its comment ends where it is meant to', own);
  // what the engine sets with it: the pages the other sets (the files as they stand in the directory)
  const engine_module = await WebAssembly.compile(readFileSync(join(engine_dir, 'engine.wasm'))), core_module = await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm')));
  const pages_with = async (sheet, more = {}) => {
    const all = { ...files, ...more };
    const one = new Editor({ core: new Core(core_module, { cwd: '/work', files: new core_wasi.MemoryFiles(all) }),
      engine: new Engine(engine_module, { env: { SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML', DAZZLE_FONTS: '' }, cwd: '/work', files: new engine_wasi.MemoryFiles(all) }), prolog: prolog_of(decode(files['/work/docbook.xml'])), stylesheet: sheet, declaration: 'xml.dcl' });
    const opened_so = await one.open('docbook.xml');
    return opened_so.status === 0 ? JSON.stringify(one.description.pages.map(({ rules, ...page }) => page)) : `status ${opened_so.status}: ${opened_so.messages}`;
  };
  const theirs = await pages_with(MAIN), mine = await pages_with(OWN, { ['/work/' + OWN]: encode(own) });
  check(theirs.startsWith('[') && mine === theirs, 'the engine sets with it the pages it sets with the other', mine.slice(0, 300));
  // the server has nothing against it
  files['/work/' + OWN] = encode(own);
  disk.set(OWN, files['/work/' + OWN]);
  check(await sheets.open(OWN) && sheets.problems(OWN).filter(p => p.severity <= 2).length === 0, 'and the server finds nothing wrong in it', sheets.problems(OWN));
  // a definition written again into it is the one the engine takes
  const o = (await sheets.outline(MAIN)).find(e => e.name === 'heading' && !e.form), form = sheets.text(MAIN).slice(o.from, o.to);
  const change = defined_again(own, form, 'heading: defined again, in the place of what sheet/main.dsl defines');
  const again = own.slice(0, change.from) + change.text + own.slice(change.to);
  check(change && again.slice(change.at, change.end) === form && again.indexOf(';; heading: defined again') < change.at && again.indexOf('</style-specification-body>') > change.end && defined_again('(define x 1)', form, 'x') === null,
    'a definition written again: at the end of the body, under a line that says so -- and nowhere in a text without a body', again);
  check(await pages_with(OWN, { ['/work/' + OWN]: encode(again) }) === theirs, 'defined again as it was: the same pages');
  const other = again.replace('font-size: size', 'font-size: (* 2 size)');
  const larger = await pages_with(OWN, { ['/work/' + OWN]: encode(other) });
  check(other !== again && larger.startsWith('[') && larger !== theirs, 'defined otherwise there: the pages are others -- the definition of one\'s own is the one taken', larger.slice(0, 200));
  await sheets.edit(OWN, change.from, change.to, change.text);
  check(sheets.text(OWN) === again && sheets.problems(OWN).filter(p => p.severity <= 2).length === 0, '... and the server has nothing against a name defined again in the stylesheet that uses the other', sheets.problems(OWN));
}

// ---- a server that stopped ---------------------------------------------------------------
await typed(MAIN, '(heading 13pt)', '(hedding 13pt)');
const before_lost = JSON.stringify(sheets.problems(MAIN));
server.library.drop();
said = await sheets.hover(MAIN, at(MAIN, '(process-children)', 3));
check(said && /engine/.test(said.text) && server.library.instances === 2, 'a server that is gone is made anew by the next question, and answers it', server.library.instances);
check(JSON.stringify(sheets.problems(MAIN)) === before_lost && sheets.problems(MAIN).length === 1 && (await sheets.files()).length === 2 && (await sheets.fixes(TRAPS, sheets.problems(TRAPS).find(p => p.code === 'unused'))).length === 1,
  '... told what the one before it was told: the texts as they stand, with their problems', sheets.problems(MAIN));

if (failed > 0) {
  console.log(`dazy-sheets: FAIL (${failed} of ${checks})`);
  for (const f of failures) console.log('  ' + f);
  process.exit(1);
}
console.log(`dazy-sheets: PASS (${checks} checks: a stylesheet of two files with the language server for DSSSL kept as a page keeps it -- its files, its colours, a problem typed in and out, `
  + `what can stand at a place, what a name is and where it is defined, the outline and the rules for an element, a name renamed in both files, a line indented and one just begun; `
  + `the document set with the stylesheet as it is typed, ${editor.settings} settings, one the engine refused leaving the pages as they were with its message at its place; `
  + `the traps of a stylesheet each said at its place and what the server offers for seven of them put in; what can be folded, the expressions around a place, the parenthesis that belongs to one; `
  + `a text and a pattern found in every file and replaced; a stylesheet of one's own over another setting the same pages, a definition written again into it taken; saving, a file another hand wrote, lines that end in CR LF, a file that is not UTF-8; a server that stopped told again)`);
