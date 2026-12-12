// tests/web/links.mjs -- the links a stylesheet makes are followed: the
// line of a chapter in the contents goes to the chapter's title, a
// reference to the element it refers to.
//
//   node links.mjs <core-dir> <engine-dir> <data-dir>
//
// The book of DocBook's shape, set by its stylesheet with two rules made
// to link: the line of a chapter in the contents goes to the chapter's
// title (an element without an ID: the engine names it by its index), a
// reference to the element of its ID (named by that ID).
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const [core_dir, engine_dir, root] = process.argv.slice(2, 5).map(p => resolve(p));
if (!root) {
  console.log('usage: node links.mjs <core-dir> <engine-dir> <data-dir>');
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

// the stylesheet, with links
const plain = new TextDecoder().decode(files['/work/docbook.dsl']);
const contents = `(make paragraph start-indent: 5mm
      (with-mode title (process-node-list (titles (current-node))))`;
const reference = `(make sequence font-posture: 'italic
    (with-mode title (process-node-list (titles (element-with-id (attribute-string "linkend")))))))`;
if (!plain.includes(contents) || !plain.includes(reference)) {
  console.log('dazy-links: FAIL -- the stylesheet of the book has not the two rules this test makes links of');
  process.exit(1);
}
const linked = plain
  .replace(contents, `(make paragraph start-indent: 5mm
      (make link destination: (node-list-address (titles (current-node)))
        (with-mode title (process-node-list (titles (current-node)))))`)
  .replace(reference, `(make link destination: (node-list-address (element-with-id (attribute-string "linkend")))
    (make sequence font-posture: 'italic
      (with-mode title (process-node-list (titles (element-with-id (attribute-string "linkend"))))))))`);
files['/work/links.dsl'] = new TextEncoder().encode(linked);

const source = new TextDecoder().decode(files['/work/docbook.xml']);
const core = new Core(await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm'))), { cwd: '/work', files: new core_wasi.MemoryFiles(files) });
const engine = new Engine(await WebAssembly.compile(readFileSync(join(engine_dir, 'engine.wasm'))), { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work', files: new engine_wasi.MemoryFiles(files) });
const editor = new Editor({ core, engine, prolog: prolog_of(source), stylesheet: 'links.dsl', declaration: 'xml.dcl' });
const opened = await editor.open('docbook.xml');
if (opened.status !== 0) {
  console.log(`dazy-links: FAIL -- docbook.xml is not opened: status ${opened.status}\n${opened.messages}`);
  process.exit(1);
}

// the links of the pages, each with the middle of its box
const links = () => editor.description.pages.flatMap((page, p) => page.ops.filter(op => op[0] === 'link')
  .map(op => ({ page: p, x: op[1] + op[3] / 2, y: op[2] + op[4] / 2, to: op[op.length - 1] })));
// the element the caret is in, and the one around it
const caret_in = async () => {
  const { focus } = await editor.selection();
  const around = await core.parent(focus.holder);
  return { name: await core.name(focus.holder), holder: focus.holder, around, around_name: await core.name(around), id: await core.attribute(around, 'id') };
};

let all = links();
const lines = all.filter(l => /^#e:\d+$/.test(l.to)), references = all.filter(l => !/^#e:/.test(l.to));
// (a reference broken over two lines is two boxes)
check(lines.length === 3 && references.length >= 4, `the links of the pages: ${JSON.stringify(all.map(l => l.to))}`);
check(references.every(l => ['#lists', '#second', '#picture'].includes(l.to)), 'one that goes to an element with an ID names it by the ID');

// ---- the line of a chapter in the contents ----
{
  const line = lines[1];
  const at = editor.geometry.link_at(line.page, line.x, line.y);
  check(at && at.to === line.to && at.width > 0 && at.height > 0, `the link at a point of a page: ${JSON.stringify(at)}`);
  check(editor.geometry.link_at(line.page, line.x, 1000) === null && editor.geometry.link_at(line.page + 1, 1000, 1000) === null, 'none where none is');
  const link = await editor.link_at(line.page, line.x, line.y);
  check(link && link.name === 'title' && link.plain === true && await core.attribute(await core.parent(link.node), 'id') === 'second',
    `it goes to the title of the second chapter, and the point is in no text of the document: ${JSON.stringify(link)}`);
  check(await editor.follow(line.page, line.x, line.y), 'it is followed');
  const now = await caret_in();
  check(now.name === 'title' && now.id === 'second' && (await editor.caret()).page > line.page, `the caret is in that title, on its page: ${JSON.stringify(now)}`);
}

// ---- a reference in a paragraph ----
{
  const reference = references.find(l => l.to === '#picture');
  const link = await editor.link_at(reference.page, reference.x, reference.y);
  check(link && link.name === 'figure' && link.plain === false && await core.attribute(link.node, 'id') === 'picture',
    `a reference goes to the element of its ID, and the point is in a line of the document: ${JSON.stringify(link)}`);
  check(await editor.follow(reference.page, reference.x, reference.y), 'it is followed');
  const now = await caret_in();
  check(now.name === 'title' && now.around_name === 'figure' && now.id === 'picture', `the caret is in the title of the figure: ${JSON.stringify(now)}`);
  // (a click there without following puts the caret into that line, as ever)
  const clicked = await editor.click(reference.page, reference.x, reference.y), there = await caret_in();
  check(clicked && there.name === 'para' && (await editor.caret()).page === reference.page, `a click on it is a click: ${JSON.stringify(there)}`);
}

// ---- elements come in before where a link goes ----
{
  const first = await core.with_id('first');
  let para = -1;
  for (let child = await core.first(first); child >= 0 && para < 0; child = await core.next(child)) if (await core.kind(child) === 1 && await core.name(child) === 'para') para = child;
  await core.keep(0, para, 3, true); await core.keep(1, para, 3, true);
  check(await editor.enter() && await editor.insert('x'), 'a paragraph more in the first chapter');
  all = links();
  const line = all.filter(l => /^#e:\d+$/.test(l.to))[1];
  const link = await editor.link_at(line.page, line.x, line.y);
  check(link && link.name === 'title' && await core.attribute(await core.parent(link.node), 'id') === 'second', `the line of the second chapter goes to its title still: ${JSON.stringify(link)}`);
  // the chapter it goes to taken out: the line is gone with it
  const second = await core.with_id('second'), book = await core.parent(second), offset = await core.offset(second);
  await core.keep(0, book, offset, true); await core.keep(1, book, offset + 1, true);
  check(await editor.erase(-1), 'the second chapter taken out');
  all = links();
  check(all.filter(l => /^#e:\d+$/.test(l.to)).length === 2 && await core.with_id('second') < 0, `its line is gone: ${JSON.stringify(all.map(l => l.to))}`);
  // (a reference to it would go nowhere: an ID no element has)
  check(await core.with_id('nothing') < 0, 'an ID no element has names none');
  await editor.undo();
  check(await core.with_id('second') === second, 'taken back');
}

if (failed) { console.log(`dazy-links: FAIL -- ${failed} of ${checks}\n${failures.join('\n')}`); process.exit(1); }
console.log(`dazy-links: PASS (${checks} checks: the link at a point of a page; the line of a chapter in the contents followed to the chapter's title, a reference to the element of its ID; a click on a reference is a click as ever; a link goes where it went after elements came in before it)`);
