// tests/web/links.mjs -- the links a stylesheet makes are followed: the
// line of a chapter in the contents goes to the chapter's title, a
// reference to the element it refers to.
//
//   node links.mjs <core-dir> <engine-dir> <data-dir>
//
// The book of DocBook's shape, set by its stylesheet with two rules made
// to link: the line of a chapter in the contents goes to the chapter's
// title (an element without an ID: the engine names it by its index), a
// reference to the element of its ID (named by that ID). And where the
// stylesheet makes no link, the document says where a text leads: an
// attribute declared to refer to an ID, XLink's href, an address written
// in the text.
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

// ... and the document type and the document with what leads somewhere
// by the DOCUMENT, where the stylesheet makes no link: an attribute
// declared to refer to an ID, XLink's `href` -- its namespace laid down by
// the document type --, an address written in the text; and two `href`
// that are no link's (no prefix; a prefix that stands for nothing)
const dtd = new TextDecoder().decode(files['/work/docbook.dtd']) + `
<!ATTLIST literal xmlns:xlink CDATA #FIXED "http://www.w3.org/1999/xlink"
                  xlink:href CDATA #IMPLIED linkend IDREF #IMPLIED>
<!ATTLIST filename href CDATA #IMPLIED other:href CDATA #IMPLIED>
`;
files['/work/docbook.dtd'] = new TextEncoder().encode(dtd);
const changes = [
  ['<literal>literal</literal> and', '<literal xlink:href="https://example.org/a">literal</literal> and'],
  ['<literal>another</literal> one', '<literal linkend="second">another</literal> one'],
  ['<entry><literal>para</literal></entry>', '<entry><literal xlink:href="#picture">para</literal></entry>'],
  ['<filename>book.xml</filename>', '<filename href="https://example.org/no" other:href="https://example.org/neither">book.xml</filename>'],
  ['The last paragraph of the book, behind', 'The last paragraph of the book (see https://example.org/b), behind'],
];
let written = new TextDecoder().decode(files['/work/docbook.xml']);
for (const [was, now] of changes) {
  if (!written.includes(was)) { console.log(`dazy-links: FAIL -- the book has not "${was}"`); process.exit(1); }
  written = written.replace(was, now);
}
files['/work/docbook.xml'] = new TextEncoder().encode(written);
const source = written;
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
  // one that goes to a section: the caret is at the beginning of its
  // heading -- the first place in it the document type takes text at
  const section = references.find(l => l.to === '#lists');
  const to = await editor.link_at(section.page, section.x, section.y);
  check(to && to.name === 'sect1' && await core.name(await core.first_for_text(to.node)) === 'title' && await editor.follow(section.page, section.x, section.y), `a reference to a section: ${JSON.stringify(to)}`);
  const heading = await caret_in(), stands = await editor.selection();
  check(heading.name === 'title' && heading.id === 'lists' && stands.focus.at === 0 && !await editor.between(), `the caret is at the beginning of its title: ${JSON.stringify(heading)}`);
  const lone = await core.with_id('picture');
  check(await core.first_for_text(await core.parent(to.node)) >= 0 && await core.first_for_text(lone) >= 0, 'the first place for text in an element is asked of the document type');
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

// ---- where the document says a text leads ----
{
  // the first element of a name whose text begins so, and the point of
  // one of its own characters on the page
  const found = async (name, begins) => {
    for (let e = 0, n = await core.elements(); e < n; e++) {
      const node = await core.element_node(e);
      if (await core.name(node) === name && (await core.own_text(node)).startsWith(begins)) return node;
    }
    return -1;
  };
  const point_of = async (node, own) => {
    const run = (editor.geometry.runs.get(await core.element_index(node)) ?? []).find(r => own >= r.own && own < r.own + r.count);
    if (!run) return null;
    const line = editor.geometry.lines[run.line], i = own - run.own;
    return { page: line.page, x: (run.xs[i] + run.xs[i + 1]) / 2, y: line.top + line.height / 2 };
  };
  const leads = async (node, own) => { const at = await point_of(node, own); return at ? editor.leads_at(at.page, at.x, at.y) : undefined; };
  const web = await found('literal', 'literal'), at = await point_of(web, 3);
  const character = editor.geometry.character_at(at.page, at.x, at.y);
  check(character && character.element === await core.element_index(web) && character.own === 3 && editor.geometry.character_at(at.page, 1000, 1000) === null,
    `the character of the document at a point of a page: ${JSON.stringify(character)}`);
  check(await core.declared_value(web, 'xmlns:xlink') === 'http://www.w3.org/1999/xlink' && await core.declared_value(web, 'xlink:href') === '' && await core.declared_value(web, 'nothing') === '',
    'the value an attribute is declared with');
  let lead = await leads(web, 3);
  check(lead && lead.address === 'https://example.org/a' && lead.by === 'href', `XLink's href, its namespace the document type's: ${JSON.stringify(lead)}`);
  check(await editor.link_at(at.page, at.x, at.y) === null, '(the stylesheet made no link there)');
  lead = await leads(await found('literal', 'another'), 2);
  check(lead && lead.by === 'reference' && lead.name === 'chapter' && await core.attribute(lead.node, 'id') === 'second', `an attribute declared to refer to an ID: ${JSON.stringify(lead)}`);
  check(await editor.go_into(lead.node) && (await caret_in()).name === 'title' && (await caret_in()).id === 'second', 'the caret goes to the first place for text in it');
  lead = await leads(await found('literal', 'para'), 0);
  check(lead && lead.by === 'href' && lead.name === 'figure', `an href that begins with # is the element of that ID: ${JSON.stringify(lead)}`);
  lead = await leads(await found('filename', 'book.xml'), 2);
  check(lead === null, `an href without a prefix, and one whose prefix stands for nothing, lead nowhere: ${JSON.stringify(lead)}`);
  const last = await found('para', 'The last paragraph'), text = await core.own_text(last), from = text.indexOf('https');
  lead = await leads(last, from + 9);
  check(lead && lead.address === 'https://example.org/b' && lead.by === 'text', `an address written in the text, without what stands behind it: ${JSON.stringify(lead)}`);
  check(await leads(last, from - 2) === null && await leads(last, from + 'https://example.org/b'.length) === null, 'the text beside it leads nowhere');
  // a reference the stylesheet made a link of: the page's
  const reference = links().find(l => l.to === '#picture');
  lead = await editor.leads_at(reference.page, reference.x, reference.y);
  check(lead && lead.by === 'page' && lead.name === 'figure', `where the stylesheet made a link it is that link: ${JSON.stringify(lead)}`);
}

if (failed) { console.log(`dazy-links: FAIL -- ${failed} of ${checks}\n${failures.join('\n')}`); process.exit(1); }
console.log(`dazy-links: PASS (${checks} checks: the link at a point of a page; the line of a chapter in the contents followed to the chapter's title, a reference to the element of its ID, the caret at the first place for text in it; a click on a reference is a click as ever; a link goes where it went after elements came in before it; where the document says a text leads -- an attribute that refers to an ID, XLink's href, an address in the text)`);
