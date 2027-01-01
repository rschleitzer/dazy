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
const { Core, LOCKED, ATOMIC, FREE } = await load(core_dir, 'core.mjs');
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

// ---- a link in a line of an index: to an element the pages do not show where it stands ----
// (the book with index terms; the stylesheet leaves a term out where it
// stands and sets, on a page behind the chapters, a line for each: the
// term's own text, and behind it a word the stylesheet writes that leads
// to the term -- as an index sets the number of a page)
{
  const inline = '<!ENTITY % inline "#PCDATA|', chapters = `    (process-node-list (select-elements (children (current-node)) "chapter"))))
(mode title`, end = '</style-specification-body>';
  if (!dtd.includes(inline) || linked.split(chapters).length !== 2 || !linked.includes(end)) { console.log('dazy-links: FAIL -- the document type or the stylesheet of the book is not as the index of this test takes it to be'); process.exit(1); }
  const more = { ...files };
  const block = '<!ENTITY % block "';
  more['/work/docbook.dtd'] = new TextEncoder().encode(dtd.replace(inline, inline + 'indexterm|').replace(block, block + 'indexterm|') + '<!ELEMENT indexterm (primary)>\n<!ELEMENT primary (#PCDATA)>\n');
  const term = text => `<indexterm><primary>${text}</primary></indexterm>`;
  let indexed = written;
  for (const [was, now] of [
    ['Before the list.', `Before ${term('tides')}the list.`],
    ['The first item.', `The ${term('one')}${term('two')}first item.`],
    ['Its only paragraph.', `Its only paragraph.${term('last')}`],
    ['<para>And a paragraph behind it,', `${term('between')}<para>And a paragraph behind it,`],
  ]) {
    if (!indexed.includes(was)) { console.log(`dazy-links: FAIL -- the book has not "${was}"`); process.exit(1); }
    indexed = indexed.replace(was, now);
  }
  more['/work/docbook.xml'] = new TextEncoder().encode(indexed);
  const made = shown => linked.replace(chapters, `    (process-node-list (select-elements (children (current-node)) "chapter"))
    (make display-group break-before: 'page
      (with-mode index (process-node-list (select-elements (descendants (current-node)) "indexterm"))))))
(mode index
  (element indexterm
    (make paragraph
      (process-children)
      (literal ", ")
      (make link destination: (node-list-address (current-node)) (literal "there")))))
(mode title`).replace(end, (shown ? '(element indexterm (make sequence (literal "[") (process-children) (literal "]")))\n' : '(element indexterm (empty-sosofo))\n') + end);
  more['/work/index.dsl'] = new TextEncoder().encode(made(false));
  more['/work/shown.dsl'] = new TextEncoder().encode(made(true));
  const core = new Core(await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm'))), { cwd: '/work', files: new core_wasi.MemoryFiles(more) });
  const engine = new Engine(await WebAssembly.compile(readFileSync(join(engine_dir, 'engine.wasm'))), { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work', files: new engine_wasi.MemoryFiles(more) });
  const editor = new Editor({ core, engine, prolog: prolog_of(indexed), stylesheet: 'index.dsl', declaration: 'xml.dcl', exact: true });
  const opened = await editor.open('docbook.xml');
  if (opened.status !== 0) { console.log(`dazy-links: FAIL -- the book with index terms is not opened: status ${opened.status}\n${opened.messages}`); process.exit(1); }
  const g = () => editor.geometry;
  const to_terms = editor.description.pages.flatMap((page, p) => page.ops.filter(op => op[0] === 'link' && /^#e:\d+$/.test(op[op.length - 1])).map(op => ({ page: p, x: op[1] + op[3] / 2, y: op[2] + op[4] / 2 })))
    .filter(l => l.page === editor.description.pages.length - 1);
  check(to_terms.length === 5, `the lines of the index lead to their terms: ${to_terms.length} links on the last page`);
  // the line of a paragraph: where its first character is set
  const line_of = async said => {
    for (let e = 0, n = await core.elements(); e < n; e++) {
      const node = await core.element_node(e);
      if (await core.name(node) !== 'para' || !(await core.own_text(node)).startsWith(said)) continue;
      const run = g().runs.get(e)?.[0];
      return run ? { node, page: g().lines[run.line].page, top: g().lines[run.line].top, run } : null;
    }
    return null;
  };
  const stands = async () => { const { focus } = await editor.selection(), caret = await editor.caret(); return { holder: focus.holder, at: focus.at, page: caret?.page, top: caret?.top, x: caret?.x }; };
  const [tides, one, two, last, between] = to_terms;
  {
    const link = await editor.link_at(tides.page, tides.x, tides.y);
    check(link && link.name === 'indexterm' && link.plain === false, `the word behind a term's text in its line of the index leads to the term, in a line that holds text of the document: ${JSON.stringify(link)}`);
    // (what a view that lets a link land asks: no character of the document there, and no element's own text)
    check(g().in_text(tides.page, tides.x, tides.y) && g().character_at(tides.page, tides.x, tides.y) === null && g().made_at(tides.page, tides.x, tides.y).length === 0, 'the point is on text the stylesheet wrote, and no element\'s: a plain click may follow');
    const word = g().lines.find(l => l.page === tides.page && tides.y >= l.top && tides.y <= l.top + l.height).runs[0];
    check(g().character_at(tides.page, (word.xs[0] + word.xs[1]) / 2, tides.y) !== null && g().link_at(tides.page, (word.xs[0] + word.xs[1]) / 2, tides.y) === null, 'the term\'s own text beside it is text of the document, and no link');
    const reference = editor.description.pages.flatMap((page, p) => page.ops.filter(op => op[0] === 'link' && op[op.length - 1] === '#picture').map(op => ({ page: p, x: op[1] + op[3] / 2, y: op[2] + op[4] / 2 })))[0];
    check(reference && (g().character_at(reference.page, reference.x, reference.y) !== null || g().made_at(reference.page, reference.x, reference.y).length > 0), 'a reference in a paragraph is text of the document or of its element: a plain click is a click');
    // as a host has it: into the term, whose only place on the pages is the line of the index
    check(await editor.follow(tides.page, tides.x, tides.y), 'followed as ever');
    const into = await stands();
    check(await core.name(into.holder) === 'primary' && into.page === tides.page, `into the term: the caret is in its part, which the pages have in the index alone: ${JSON.stringify(into)}`);
    // (a host that calls an index term a whole by its rule, and tells nothing of what the pages show: the place behind the term is shown as ever, by the term's last character -- in the index)
    check(await core.protect_as(2, 'indexterm') && await editor.go_to(link.node) && await editor.selected() && (await stands()).page === tides.page && await core.protect_as(0, 'indexterm'), `a host's editor shows a place behind a whole term as it did: ${JSON.stringify(await stands())}`);
    // as the application has it: the term a whole while it is not shown, and the link lands where it stands
    check((await editor.whole_unless_shown(['indexterm'])).join() === 'indexterm', 'left out where it stands, a term is a whole');
    const para = await line_of('Before ');
    check(await editor.land(link.node), 'the link lands');
    const landed = await stands();
    check(landed.holder === para.node && landed.at === await core.offset(link.node) + 1 && !await editor.selected(), `behind the term, in its paragraph: ${JSON.stringify(landed)}`);
    check(landed.page === para.page && landed.top === para.top && landed.page < tides.page && Math.abs(landed.x - g().left(await core.element_index(para.node), 7).x) < 2, `and shown there, before the word that follows it: ${JSON.stringify(landed)} against the paragraph on page ${para.page} at ${para.top}`);
    // (and typed there, the text stands in the paragraph)
    check(await editor.insert('X') && (await core.xml(para.node)).includes('</indexterm>Xthe list.') && await editor.undo(), `what is typed there stands before the word: ${await core.xml(para.node)}`);
    // (the caret taken to it another way is shown there too, not in the index)
    await editor.go_to(link.node);
    const taken = await stands();
    check(taken.page === para.page && taken.top === para.top, `a place behind a term is shown by what follows it, not by the term's text in the index: ${JSON.stringify(taken)}`);
  }
  {
    // two terms side by side: behind both
    const first = await editor.link_at(one.page, one.x, one.y), second = await editor.link_at(two.page, two.x, two.y), para = await line_of('The ');
    check(first && second && await editor.land(first.node), 'the first of two terms side by side');
    const landed = await stands();
    check(landed.holder === para.node && landed.at === await core.offset(second.node) + 1 && landed.page === para.page && landed.top === para.top, `behind both, before their word: ${JSON.stringify(landed)}`);
    await editor.land(second.node);
    check((await stands()).at === landed.at, 'and the second the same');
  }
  {
    // one that ends its paragraph: before it, shown by what stands before it
    const link = await editor.link_at(last.page, last.x, last.y), para = await line_of('Its only');
    check(link && await editor.land(link.node), 'a term at the end of its paragraph');
    const landed = await stands();
    check(landed.holder === para.node && landed.at === await core.offset(link.node) && landed.page === para.page && landed.top === para.top, `before it, at the end of the text: ${JSON.stringify(landed)}`);
    // one that stands between two paragraphs: at the beginning of the text that follows it
    const among = await editor.link_at(between.page, between.x, between.y), behind = await line_of('And a paragraph behind it');
    check(among && await core.between(await core.parent(among.node)) && await editor.land(among.node), 'a term between two paragraphs');
    const beside = await stands();
    check(beside.holder === behind.node && beside.at === 0 && !await editor.between() && beside.page === behind.page && beside.top === behind.top, `at the beginning of the paragraph behind it, not between the two: ${JSON.stringify(beside)}`);
    // (the contents and a section, which the pages show: as `go_into`)
    const lists = await core.with_id('lists');
    check(await editor.land(lists) && await core.name((await stands()).holder) === 'title', 'to what the pages show where it stands, a link lands as it went');
  }
  {
    // shown where it stands: no whole, and the link goes into it
    editor.stylesheet = 'shown.dsl';
    await editor.restyle();
    check((await editor.whole_unless_shown(['indexterm'])).length === 0, 'shown where it stands, a term is none');
    const again = editor.description.pages.flatMap((page, p) => page.ops.filter(op => op[0] === 'link' && /^#e:\d+$/.test(op[op.length - 1])).map(op => ({ page: p, x: op[1] + op[3] / 2, y: op[2] + op[4] / 2 }))).filter(l => l.page === editor.description.pages.length - 1)[0];
    const link = await editor.link_at(again.page, again.x, again.y), para = await line_of('Before ');
    check(link && await editor.land(link.node), 'the link lands');
    const landed = await stands();
    check(await core.name(landed.holder) === 'primary' && landed.at === 0 && landed.page === para.page && landed.top === para.top, `in the term's part, where it stands in its paragraph: ${JSON.stringify(landed)}`);
  }
}

{
  // ---- there and back: where a jump went from is kept through what is typed ----
  const core = new Core(await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm'))), { cwd: '/work', files: new core_wasi.MemoryFiles(files) });
  const engine = new Engine(await WebAssembly.compile(readFileSync(join(engine_dir, 'engine.wasm'))), { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work', files: new engine_wasi.MemoryFiles(files) });
  const editor = new Editor({ core, engine, prolog: prolog_of(source), stylesheet: 'links.dsl', declaration: 'xml.dcl' });
  await editor.open('docbook.xml');
  const nodes = [];
  for (let i = 0; i < await core.elements(); i++) { const node = await core.element_node(i); if (await core.name(node) === 'para' && (await core.own_text(node)).trim().length > 20) nodes.push(node); }
  const at = async () => await core.kept(1), stands = async (node, offset) => { const now = await at(); return now.holder === node && now.at === offset; };
  check(nodes.length > 4 && !editor.can_go_back && !await editor.go_back() && !await editor.go_forth(), 'before a jump there is no way back');
  const [one, two, three] = [nodes[1], nodes[3], nodes[4]];
  await editor.go_to(one);
  check(await core.keep(0, one, 5, true) && await core.keep(1, one, 5, true) && await stands(one, 5), 'the caret five characters into a paragraph');
  const from = await at();
  check(await editor.jump(() => editor.go_to(two)) && editor.can_go_back && !editor.can_go_forth, 'a jump keeps where it went from');
  const second = await at();
  check(!await editor.jump(async () => false) && await editor.jump(() => editor.go_to(two)) && editor.places.been.length === 1, 'one that goes nowhere, or to where the caret is, keeps nothing');
  check(await editor.jump(() => editor.go_to(three)), 'a second jump');
  // (typed BEFORE the first place, in its paragraph: the place moves along)
  await core.keep(0, from.holder, 0, true); await core.keep(1, from.holder, 0, true);
  check(await editor.insert('abc'), 'typed before the place');
  await editor.go_to(three);
  check(await editor.go_back() && await stands(second.holder, second.at) && !await editor.selected(), 'back to where the second jump went from');
  check(await editor.go_back() && await stands(from.holder, from.at + 3) && !editor.can_go_back, `and to where the first did, three characters on: ${JSON.stringify([from, await at()])}`);
  check(await editor.go_forth() && await stands(second.holder, second.at) && editor.can_go_back, 'forth again');
  check(await editor.jump(() => editor.go_to(nodes[2])) && !editor.can_go_forth, 'a new jump forgets what was ahead');
  for (let n = 0; n < 40; n++) await editor.jump(() => editor.go_to(nodes[n % 2 ? 1 : 3]));
  check(editor.places.been.length === 16 && editor.places.free.length === 0, `sixteen places are kept: ${editor.places.been.length}`);
  // the reference right beside the caret, without a word of it selected
  let reference = -1;
  for (let i = 0; i < await core.elements() && reference < 0; i++) { const node = await core.element_node(i); if (await core.name(node) === 'xref' && await core.offset(node) > 0) reference = node; }
  const holder = await core.parent(reference), offset = await core.offset(reference);
  const beside = async place => { await core.keep(0, holder, place, true); await core.keep(1, holder, place, true); return (await editor.atom_beside())?.node ?? -1; };
  check(reference >= 0 && await beside(offset) === -1 && await core.protect_as(ATOMIC, 'xref'), 'an element that is no whole is not named beside the caret');
  check(await beside(offset) === reference && await beside(offset + 1) === reference && !await editor.selected(), 'a reference right behind the caret, and right before it');
  check(offset > 3 && await beside(offset - 2) === -1 && await beside(offset + 2) === -1, 'and none a character further off, on either side');
  await core.keep(0, holder, offset, true); await core.keep(1, holder, offset + 1, true);
  check(await editor.atom_beside() === null && (await editor.element_selected()).node === reference, 'nor where it is selected: then it is that');
  // ... and what it refers to, changed: for a page that says so, and for no other
  const to = async () => await core.attribute(reference, 'linkend'), before = await to(), other = before === 'second' ? 'lists' : 'second';
  check(!await editor.set_attribute_of(reference, 'linkend', other) && await to() === before, 'what a whole refers to is closed to the user of a host');
  check(await editor.set_attribute_of(reference, 'linkend', other, { wholes: true }) && await to() === other, `and open where the page says so: ${await to()}`);
  check(!await editor.set_attribute_of(reference, 'linkend', null, { wholes: true }) && await to() === other, 'what the document type asks for is not taken away');
  check(await editor.undo() && await to() === before, 'and one step takes it back');
  check(await core.protect(LOCKED, await core.name(holder)) && !await editor.set_attribute_of(reference, 'linkend', other, { wholes: true }) && await to() === before && await core.protect_as(FREE, await core.name(holder)), 'nor in what is locked');
  let steps = 0;
  while (steps < 50 && await editor.go_back()) steps++;
  check(steps === 16 && editor.places.ahead.length === 16, `and all gone back to: ${steps}`);
}

if (failed) { console.log(`dazy-links: FAIL -- ${failed} of ${checks}\n${failures.join('\n')}`); process.exit(1); }
console.log(`dazy-links: PASS (${checks} checks: the link at a point of a page; the line of a chapter in the contents followed to the chapter's title, a reference to the element of its ID, the caret at the first place for text in it; a click on a reference is a click as ever; a link goes where it went after elements came in before it; where the document says a text leads -- an attribute that refers to an ID, XLink's href, an address in the text; a link in a line of an index lands where its term stands, behind a term the pages leave out and before the word it is for, and in a term they show; where a jump went from, kept through what is typed, gone back to and forth again)`);
