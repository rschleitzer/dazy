// tests/web/index.mjs -- the index beside the pages and the card of an
// index term (web/index.mjs), over elements that are no browser's: what
// the panel shows of the book of DocBook's shape with index terms, what
// its box finds, a line gone to, the commands of a line, and a term made
// and changed in the card with what the index offers.
//
//   node index.mjs <core-dir> <engine-dir> <data-dir> <handles.json>
//
// The elements here are just enough of a page for the panel: a tree of
// them with attributes, listeners and a text; nothing is laid out, and no
// pointer is moved. What a hand does is told to them as a browser tells
// it -- a click, a key, a text typed into a field.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import process from 'node:process';

const [core_dir, engine_dir, root, handles_path] = process.argv.slice(2, 6).map(p => resolve(p));
if (!handles_path) {
  console.log('usage: node index.mjs <core-dir> <engine-dir> <data-dir> <handles.json>');
  process.exit(2);
}
const load = (dir, name) => import(pathToFileURL(join(dir, name)).href);
const { Core } = await load(core_dir, 'core.mjs');
const core_wasi = await load(core_dir, 'wasi.mjs');
const { Engine } = await load(engine_dir, 'engine.mjs');
const engine_wasi = await load(engine_dir, 'wasi.mjs');
const { Editor, prolog_of } = await load(core_dir, 'editor.mjs');
const { index_panel } = await load(core_dir, 'index.mjs');

const failures = [];
let checks = 0, failed = 0;
const check = (held, text) => { checks++; if (!held) { failed++; if (failures.length < 14) failures.push(text); } };
const stop = text => { console.log(`dazy-index: FAIL -- ${text}`); process.exit(1); };
const sleep = ms => new Promise(done => setTimeout(done, ms));

// ---- elements that are no browser's ----
class Node {
  constructor(tag) {
    this.tagName = tag.toUpperCase(); this.attributes = new Map(); this.childNodes = []; this.parentNode = null; this.listeners = [];
    this.style = {}; this.value = ''; this.checked = false; this.hidden = false; this.said = ''; this.scrollTop = 0; this.clientHeight = 600; this.isConnected = true;
  }
  get ownerDocument() { return page; }
  get children() { return this.childNodes.filter(n => n instanceof Node); }
  get childElementCount() { return this.children.length; }
  get scrollHeight() { return this.children.length * 18; }
  get options() { return this.children.filter(c => c.tagName === 'OPTION'); }
  get className() { return this.attributes.get('class') ?? ''; }
  set className(v) { this.attributes.set('class', v); }
  get id() { return this.attributes.get('id') ?? ''; }
  set id(v) { this.attributes.set('id', v); }
  get title() { return this.attributes.get('title') ?? ''; }
  set title(v) { this.attributes.set('title', v); }
  get classList() {
    const names = () => this.className.split(' ').filter(n => n);
    return { contains: n => names().includes(n), toggle: (n, on) => { const now = names().filter(x => x !== n); if (on ?? !names().includes(n)) now.push(n); this.className = now.join(' '); } };
  }
  setAttribute(n, v) { this.attributes.set(n, String(v)); if (n === 'hidden') this.hidden = true; }
  getAttribute(n) { return this.attributes.get(n) ?? null; }
  removeAttribute(n) { this.attributes.delete(n); if (n === 'hidden') this.hidden = false; }
  get textContent() { return this.said + this.childNodes.map(n => n.textContent).join(''); }
  set textContent(v) { for (const c of this.childNodes) c.parentNode = null; this.childNodes = []; this.said = String(v); }
  appendChild(c) { c.parentNode?.childNodes.splice(c.parentNode.childNodes.indexOf(c), 1); c.parentNode = this; this.childNodes.push(c); return c; }
  append(...cs) { for (const c of cs) this.appendChild(c); }
  replaceChildren(...cs) { for (const c of this.childNodes) c.parentNode = null; this.childNodes = []; this.said = ''; this.append(...cs); }
  remove() { if (this.parentNode) { this.parentNode.childNodes.splice(this.parentNode.childNodes.indexOf(this), 1); this.parentNode = null; } }
  contains(o) { for (let n = o; n; n = n.parentNode) if (n === this) return true; return false; }
  addEventListener(type, call, capture = false) { this.listeners.push({ type, call, capture: !!capture }); }
  removeEventListener(type, call) { this.listeners = this.listeners.filter(l => l.type !== type || l.call !== call); }
  dispatchEvent(event) { fire(this, event.type, event); return true; }
  getBoundingClientRect() { return { left: 10, right: 110, top: 10, bottom: 28, width: 100, height: 18 }; }
  focus() { const was = page.activeElement; if (was === this) return; page.activeElement = this; if (was instanceof Node) fire(was, 'blur'); fire(this, 'focus'); }
  select() {}
  scrollIntoView() {}
  click() { fire(this, 'mousedown'); fire(this, 'click'); }
  all(test, out = []) { for (const c of this.children) { if (test(c)) out.push(c); c.all(test, out); } return out; }
  querySelector(tag) { return this.all(c => c.tagName === tag.toUpperCase())[0] ?? null; }
}
// an event told to an element and to those it is in, as a page tells it
function fire(target, type, given = {}) {
  const event = { type, target, key: '', ...given, defaultPrevented: false, stopped: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.stopped = true; } };
  const path = [];
  for (let n = target; n; n = n.parentNode) path.push(n);
  path.push(page);
  for (const n of [...path].reverse()) for (const l of [...n.listeners]) if (l.capture && l.type === type) { event.currentTarget = n; l.call(event); }
  for (const n of path) {
    if (event.stopped) break;
    for (const l of [...n.listeners]) if (!l.capture && l.type === type) { event.currentTarget = n; l.call(event); }
    if (n.onkeydown && type === 'keydown') { event.currentTarget = n; n.onkeydown(event); }
  }
  return event;
}
const page = { listeners: [], activeElement: null, head: null, body: null, defaultView: { innerWidth: 1400, innerHeight: 900 },
  createElement: tag => new Node(tag), createTextNode: text => ({ textContent: text, parentNode: null }),
  getElementById: id => [page.head, page.body].flatMap(top => top.all(c => c.id === id))[0] ?? null,
  addEventListener(type, call, capture = false) { this.listeners.push({ type, call, capture: !!capture }); },
  removeEventListener(type, call) { this.listeners = this.listeners.filter(l => l.type !== type || l.call !== call); } };
page.head = new Node('head'); page.body = new Node('body');
globalThis.Option = function Option(text, value) { const o = new Node('option'); o.said = text; o.value = value; return o; };
const typed_into = (input, text) => { input.focus(); input.value = text; fire(input, 'input'); };
const key = (target, name) => fire(target, 'keydown', { key: name });
const by_class = (within, name) => within.all(c => c.classList.contains(name));
const texts = list => list.map(e => e.textContent);

// ---- the book, with index terms ----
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
{
  const inline = '<!ENTITY % inline "#PCDATA|';
  let dtd = decoder.decode(files['/work/docbook.dtd']);
  if (!dtd.includes(inline)) stop('the document type of the book has no entity for what stands in a line');
  // (a part of a term takes the elements a name is marked up with: three of them here)
  dtd = dtd.replace(inline, inline + 'indexterm|option|') + `<!ELEMENT option (#PCDATA)>
<!ELEMENT indexterm (primary?, ((secondary, ((tertiary, (see|seealso+)?) | see | seealso+)?) | see | seealso+)?)>
<!ATTLIST indexterm id ID #IMPLIED class (singular|startofrange|endofrange) #IMPLIED startref IDREF #IMPLIED significance (preferred|normal) #IMPLIED>
<!ELEMENT primary (#PCDATA|option|literal|keycap)*>
<!ATTLIST primary sortas CDATA #IMPLIED>
<!ELEMENT secondary (#PCDATA|option|literal|keycap)*>
<!ATTLIST secondary sortas CDATA #IMPLIED>
<!ELEMENT tertiary (#PCDATA|option|literal|keycap)*>
<!ELEMENT see (#PCDATA)>
<!ELEMENT seealso (#PCDATA)>
`;
  files['/work/docbook.dtd'] = encoder.encode(dtd);
  const term = (p, s = '', more = '') => `<indexterm${more}><primary>${p}</primary>${s ? `<secondary>${s}</secondary>` : ''}</indexterm>`;
  let source = decoder.decode(files['/work/docbook.xml']);
  for (const [was, now] of [
    ['Before the list.', `Before the ${term('lists')}list.`],
    ['The first item.', `The first ${term('items')}item.`],
    ['The second item, of two paragraphs.', `The second ${term('items', 'of two paragraphs')}item, of two ${term('paragraphs')}paragraphs.`],
    ['A list in an item.', `A ${term('lists', 'in an item')}list in an ${term('Items')}item.`],
    ['Its only paragraph.', `Its only ${term('paragraphs')}paragraph.${'<indexterm><primary>section</primary><see>sections</see></indexterm>'}`],
    ['What a note says is a paragraph in it.', `What a ${term('notes', '', ' id="n" class="startofrange"')}note says is a ${term('paragraphs')}paragraph in it.<indexterm class="endofrange" startref="n"/>`],
  ]) {
    if (!source.includes(was)) stop(`the book has not "${was}"`);
    source = source.replace(was, now);
  }
  files['/work/docbook.xml'] = encoder.encode(source);
  const sheet = decoder.decode(files['/work/docbook.dsl']), end = '</style-specification-body>';
  if (!sheet.includes(end)) stop('the stylesheet of the book is not as this test takes it to be');
  files['/work/docbook.dsl'] = encoder.encode(sheet.replace(end, '(element indexterm (empty-sosofo))\n' + end));
}
const handles = JSON.parse(readFileSync(handles_path, 'utf8'));
const source = decoder.decode(files['/work/docbook.xml']);
const core = new Core(await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm'))), { cwd: '/work', files: new core_wasi.MemoryFiles(files) });
const engine = new Engine(await WebAssembly.compile(readFileSync(join(engine_dir, 'engine.wasm'))), { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work', files: new engine_wasi.MemoryFiles(files) });
const editor = new Editor({ core, engine, prolog: prolog_of(source), stylesheet: 'docbook.dsl', declaration: 'xml.dcl', exact: true, written: true, stops: true, flowed: true, ...handles });
const opened = await editor.open('docbook.xml');
if (opened.status !== 0) stop(`docbook.xml is not opened: status ${opened.status}\n${opened.messages}`);
for (const element of handles.atomic ?? []) if (!(handles.unless_shown ?? []).includes(element)) await core.protect(2, element);
await editor.whole_unless_shown(handles.unless_shown ?? []);

// a view that runs one command after the other and tells of each, as the page's does
const told = [], errors = [], said = [];
const view = {
  busy: Promise.resolve(), input: new Node('textarea'), caret: new Node('div'), gap: new Node('div'),
  run(command) {
    this.busy = this.busy.then(command).then(async () => { for (const tell of told) await tell(); }).catch(error => { errors.push(error); });
    return this.busy;
  },
};
const root_element = page.body.appendChild(new Node('aside'));
const panel = index_panel(root_element, editor, view, told, { tell: (text, kind = '') => said.push(`${kind}:${text}`) });
const settled = async () => { await sleep(340); await view.busy; await sleep(20); await view.busy; };
const original = await core.xml();

// ---- the panel, seen ----
check(by_class(root_element, 'row').length === 0, 'not seen, the panel has read nothing');
panel.shown(true);
await settled();
const list = by_class(root_element, 'list')[0], box = root_element.querySelector('input'), foot = by_class(root_element, 'foot')[0];
const rows = () => by_class(list, 'row');
const entries = () => rows().map(r => by_class(r, 'entry')[0].textContent + '=' + by_class(r, 'n')[0].textContent);
check(entries().join(' | ') === 'items=1 | of two paragraphs=1 | Items=1 | lists=1 | in an item=1 | notes=1\u2194 | paragraphs=3 | section; see sections=', `the index as it will be filed, each line with its places: ${entries().join(' | ')}`);
check(texts(by_class(list, 'letter')).join('') === 'ILNPS', `under its letters: ${texts(by_class(list, 'letter')).join('')}`);
const counts = by_class(root_element, 'counts')[0];
check(counts.textContent.startsWith('11 terms, 8 lines, 9 places') && counts.querySelector('button').textContent === '6 to look at', `the counts over it: ${counts.textContent}`);
check(rows().filter(r => by_class(r, 'wrong').length > 0).length === 6 && by_class(rows()[0], 'wrong')[0].title.includes('places of its own beside its secondaries'), 'what is wrong is marked at its line, and said there');
// what is wrong, shown alone
counts.querySelector('button').click();
check(rows().length === 6 && texts(by_class(list, 'why')).some(t => t.includes('a secondary alone')) && texts(by_class(list, 'why')).some(t => t.includes('refers to an entry the index has not (see sections)')) && entries()[1] === 'items, of two paragraphs=1', `those lines alone, each with what is said of it: ${texts(by_class(list, 'why')).join(' | ')}`);
by_class(root_element, 'counts')[0].querySelector('button').click();
check(rows().length === 8, 'and all lines again');

// ---- the box ----
typed_into(box, 'it');
check(entries().join(' | ') === 'items=1 | Items=1 | lists, in an item=1', `what is typed is looked for at once -- a primary that begins with it, then a word that does: ${entries().join(' | ')}`);
check(rows()[0].classList.contains('marked'), 'the first of them is marked');
key(box, 'ArrowDown');
check(rows()[1].classList.contains('marked') && !rows()[0].classList.contains('marked'), 'the arrow down marks the next');
key(box, 'Enter');
await settled();
{
  const { focus } = await editor.selection(), unit = await core.unit(focus.holder, focus.at - 1);
  check(unit.kind === 1 && (await core.xml(unit.node)).includes('<primary>Items</primary>') && !await editor.selected(), `the Enter key puts the caret where the term of the marked line stands, behind it: ${await core.xml(focus.holder)}`);
  check(foot.textContent.startsWith('Items: its place, on page ') && page.activeElement === box, `and the line under the list says the place; the keys stay in the box: ${foot.textContent}`);
  check(rows()[1].classList.contains('here'), 'the line of the term the caret stands at is marked as that');
}
key(box, 'Escape');
check(box.value === '' && rows().length === 8, 'the Escape key empties the box');
key(box, 'Escape');
check(page.activeElement === view.input, 'and then gives the keys back to the text');

// ---- a line gone to, place by place; a range ----
{
  const line = rows().find(r => by_class(r, 'entry')[0].textContent === 'paragraphs'), seen = [];
  for (let i = 0; i < 4; i++) {
    by_class(line, 'entry')[0].click();
    await settled();
    const { focus } = await editor.selection();
    seen.push(`${(await core.own_text(focus.holder)).slice(0, 12)}@${focus.at}`);
  }
  check(new Set(seen.slice(0, 3)).size === 3 && seen[3] === seen[0] && foot.textContent.startsWith('paragraphs: place 1 of 3'), `a click on a line goes to its place, again to the next, and round: ${seen.join(' | ')} -- ${foot.textContent}`);
  check(page.activeElement === view.input, 'the keys are in the text then');
  const range = rows().find(r => by_class(r, 'entry')[0].textContent === 'notes');
  by_class(range, 'entry')[0].click();
  await settled();
  check(/a range, to page \d/.test(foot.textContent) && texts(foot.all(c => c.tagName === 'BUTTON')).join() === 'its end,open', `a range says where it ends: ${foot.textContent}`);
  foot.all(c => c.tagName === 'BUTTON')[0].click();
  await settled();
  const { focus } = await editor.selection();
  // (the end of the range ends its paragraph: the caret stands before it, at the end of the text)
  check(focus.at === await core.units(focus.holder) - 1 && (await core.xml(focus.holder)).includes('class="endofrange"'), `and goes there: ${focus.at} in ${await core.xml(focus.holder)}`);
  // ... and from there it is the term the caret stands at: its line is marked, and "index this" opens it
  check(rows().find(r => by_class(r, 'entry')[0].textContent === 'notes').classList.contains('here'), 'the line of a range is marked as the one the caret stands at where the caret stands before its end, which ends its paragraph');
  await panel.term();
  {
    const cards = () => by_class(page.body, 'dazy-index-card').filter(c => !c.classList.contains('menu'));
    check(cards().length === 1 && cards()[0].querySelector('h4').textContent === 'the index term that begins a range', `"index this" before the term that ends a range and its paragraph opens the range, not the card of a new term: ${cards()[0]?.querySelector('h4').textContent}`);
    cards()[0]?.all(c => c.tagName === 'BUTTON').find(b => b.textContent === 'close')?.click();
    await settled();
    check(cards().length === 0, 'and its card is closed again');
  }
}

// ---- the commands of a line ----
const menu_of = text => { by_class(rows().find(r => by_class(r, 'entry')[0].textContent === text), 'more')[0].click(); return by_class(page.body, 'menu')[0]; };
const item = (menu, begins) => menu.all(c => c.tagName === 'BUTTON').find(b => b.textContent.startsWith(begins));
const card = () => by_class(page.body, 'dazy-index-card').find(c => !c.classList.contains('menu')) ?? null;
{
  const menu = menu_of('items');
  check(texts(menu.all(c => c.tagName === 'BUTTON')).join(' | ') === 'open its term | another wording everywhere \u2026 | make one with \u2026 | under another entry \u2026 | where else it stands | take all 2 terms away' && by_class(menu, 'said').length === 2, `what can be done with a line: ${texts(menu.all(c => c.tagName === 'BUTTON')).join(' | ')}`);
  // another wording everywhere
  item(menu, 'another wording').click();
  const asked = card(), field = asked.querySelector('input');
  check(asked !== null && field.value === 'items' && page.activeElement === field, 'another wording is asked for in a card, the wording that is in its field');
  typed_into(field, 'list items');
  key(field, 'Enter');
  await settled();
  check(card() === null && (await core.xml()).split('<primary>list items</primary>').length === 3 && !(await core.xml()).includes('<primary>items</primary>') && (await core.xml()).includes('<primary>Items</primary>'), `every term of the line says it: ${said[said.length - 1]}`);
  check(entries()[0] === 'Items=1' && entries().includes('list items=1') && foot.textContent.includes('list items now, in 2 terms'), `and the panel shows the index as it is now: ${entries().join(' | ')}`);
  check(await editor.undo() && await core.xml() === original, 'one step back: the document as it was');
  await view.run(() => {});
  await settled();
  check(entries()[0] === 'items=1', 'and the panel again');
}
{
  // two entries made one: what is typed is offered, and taken
  const menu = menu_of('Items');
  item(menu, 'make one with').click();
  const field = card().querySelector('input');
  typed_into(field, 'it');
  const offered = by_class(card(), 'offers')[0].children;
  check(texts(offered).join(' | ') === 'items1 place', `the entries to make it one with are offered while they are typed: ${texts(offered).join(' | ')}`);
  key(field, 'ArrowDown'); key(field, 'Enter');
  check(field.value === 'items' && card() !== null, 'the arrow down and the Enter key take the one marked');
  key(field, 'Enter');
  await settled();
  check(card() === null && !(await core.xml()).includes('<primary>Items</primary>') && entries()[0] === 'items=2', `the two are one: ${entries().join(' | ')}`);
  check(await editor.undo() && await core.xml() === original, 'one step back');
  await view.run(() => {}); await settled();
  // (a wording the index has not at that level is not taken)
  item(menu_of('Items'), 'make one with').click();
  typed_into(card().querySelector('input'), 'nothing of that kind');
  key(card().querySelector('input'), 'Enter');
  await settled();
  check(card() !== null && by_class(card(), 'note')[0].textContent.includes('no such entry') && await core.xml() === original, 'what is no entry is said to be none, and nothing is done');
  key(card().querySelector('input'), 'Escape');
  check(card() === null && page.activeElement === view.input, 'the Escape key closes the card and gives the keys back');
}
{
  // under another entry; all terms taken away
  item(menu_of('notes'), 'under another entry').click();
  const [primary, secondary] = card().all(c => c.tagName === 'INPUT');
  check(secondary.value === 'notes', 'under another entry: its own wording is the secondary offered');
  typed_into(primary, 'paragraphs');
  key(primary, 'Enter');
  await settled();
  check((await core.xml()).includes('<primary>paragraphs</primary><secondary>notes</secondary>') && entries().includes('notes=1\u2194'), `its places are a secondary of the other: ${entries().join(' | ')}`);
  check(await editor.undo() && await core.xml() === original, 'one step back');
  await view.run(() => {}); await settled();
  item(menu_of('notes'), 'take its term away').click();
  await settled();
  check(!(await core.xml()).includes('notes</primary>') && !(await core.xml()).includes('endofrange') && foot.textContent.includes('1 term taken out'), `the term of a line taken away, the range with its end: ${foot.textContent}`);
  check(await editor.undo() && await core.xml() === original, 'one step back');
  await view.run(() => {}); await settled();
}

// ---- the card of a term ----
async function saying(said_by) {
  for (let e = 0, n = await core.elements(); e < n; e++) { const node = await core.element_node(e); if (await core.own_text(node) === said_by) return node; }
  throw new Error(`no element says ${JSON.stringify(said_by)}`);
}
{
  const para = await saying('And its second item.');
  await core.keep(0, para, 16, true); await core.keep(1, para, 16, true);
  await panel.term();
  const fields = card().all(c => c.tagName === 'INPUT'), [primary, primary_as, secondary] = fields;
  check(card().querySelector('h4').textContent === 'a new index term, before the word' && primary.value === 'item' && page.activeElement === primary, `"index this": the word at the caret is the primary: ${primary.value}`);
  {
    // (nothing is selected: no range of what is selected is offered -- one over the section the caret is in can be made)
    const stands = card().all(c => c.tagName === 'SELECT').find(c => !c.classList.contains('mark')) ?? null;
    check(stands !== null && stands.value === '' && texts(stands.options).length === 2 && texts(stands.options)[0] === 'this place' && texts(stands.options)[1].startsWith('this whole ') && !texts(stands.options).some(t => t.includes('what is selected')),
      `with nothing selected the card offers no range of what is selected: ${stands ? texts(stands.options).join(' | ') : 'no choice at all'}`);
  }
  fire(primary, 'focus');
  check(texts(by_class(card(), 'offers')[0].children).join(' | ') === 'items2 places | Items1 place', `and the card offers the entries the book has that begin with it, each with its places: ${texts(by_class(card(), 'offers')[0].children).join(' | ')}`);
  key(primary, 'ArrowDown'); key(primary, 'Enter');
  check(primary.value === 'items' && primary_as.value === '', 'one taken: the same wording, not a third spelling');
  secondary.focus();
  check(texts(by_class(card(), 'offers')[1].children).join(' | ') === 'of two paragraphs1 place', `the secondaries the entry has are offered for the secondary: ${texts(by_class(card(), 'offers')[1].children).join(' | ')}`);
  typed_into(secondary, 'second');
  key(secondary, 'Enter');
  await settled();
  check(card() === null && (await core.xml()).includes('And its second <indexterm><primary>items</primary><secondary>second</secondary></indexterm>item.') && said[said.length - 1] === 'changed:indexed under items, second', `the Enter key lays the term right before the word: ${said[said.length - 1]}`);
  check(entries().slice(0, 3).join(' | ') === 'items=1 | of two paragraphs=1 | second=1' && page.activeElement === view.input, `the panel has it, and the keys are in the text: ${entries().slice(0, 3).join(' | ')}`);
  // with the caret behind it, the card is that term's
  await panel.term();
  const again = card().all(c => c.tagName === 'INPUT');
  check(card().querySelector('h4').textContent === 'the index term here' && again[0].value === 'items' && again[2].value === 'second' && texts(by_class(card(), 'buttons')[0].children).join() === 'change,take away,another term here,close', `"index this" at a term opens it: ${again[0].value}, ${again[2].value}`);
  typed_into(again[2], '');
  typed_into(again[0], 'entries');
  again.find(i => i.getAttribute('type') === 'checkbox').checked = true;
  key(again[0], 'Enter');
  await settled();
  check((await core.xml()).includes('<indexterm significance="preferred"><primary>entries</primary></indexterm>item.'), `changed there: ${said[said.length - 1]}`);
  await panel.term();
  by_class(card(), 'buttons')[0].children[1].click();
  await settled();
  check(card() === null && !(await core.xml()).includes('entries</primary>') && said[said.length - 1] === 'changed:the term is taken away', 'and taken away there');
  check(await editor.undo() && await editor.undo() && await editor.undo() && await core.xml() === original, 'three steps: made, changed, taken away');
  await view.run(() => {}); await settled();
  // (an empty primary is no term)
  await panel.term();
  typed_into(card().querySelector('input'), '  ');
  key(card().querySelector('input'), 'Enter');
  await settled();
  check(card() !== null && by_class(card(), 'note')[0].textContent.includes('the primary is empty') && await core.xml() === original, 'a term without a primary is not made, and the card says so');
  key(card().querySelector('input'), 'Escape');
}
{
  // over two paragraphs: a range is what the card proposes
  const from = await saying('And its second item.'), to = await saying('Its second paragraph.');
  await core.keep(0, to, 3, true); await core.keep(1, from, 4, true);
  await panel.term();
  const select = card().all(c => c.tagName === 'SELECT').find(c => !c.classList.contains('mark')) ?? null;
  check(select !== null && select.value === 'selection' && texts(select.options).slice(0, 2).join(' | ') === 'this place | what is selected, as a range' && texts(select.options)[2].startsWith('this whole ') && card().querySelector('input').value === '', `selected over two paragraphs, a range is proposed and no wording: ${texts(select.options).join(' | ')}`);
  typed_into(card().querySelector('input'), 'second things');
  key(card().querySelector('input'), 'Enter');
  await settled();
  const now = await core.xml();
  check(now.includes('class="startofrange"><primary>second things</primary>') && now.includes('startref="ix.second-things"') && said[said.length - 1].startsWith('changed:indexed under second things -- a range'), `a range from where the selection begins to where it ends: ${said[said.length - 1]}`);
  check(await editor.undo() && await core.xml() === original, 'one step back');
  await view.run(() => {}); await settled();
  // (a word selected in one paragraph: a range of it can be made, and is not proposed)
  await core.keep(0, from, 4, true); await core.keep(1, from, 7, true);
  await panel.term();
  const within = card().all(c => c.tagName === 'SELECT').find(c => !c.classList.contains('mark')) ?? null;
  check(within !== null && within.value === '' && texts(within.options)[1] === 'what is selected, as a range' && card().querySelector('input').value === 'its', `a word selected: a range of it is offered, the place proposed: ${within ? texts(within.options).join(' | ') : 'no choice'}`);
  key(card().querySelector('input'), 'Escape');
}

// ---- a name: marked up in its term as the text marks it up, and shown so ----
{
  const marks = () => card().all(c => c.tagName === 'SELECT' && c.classList.contains('mark'));
  const coded = within => within.all(c => c.tagName === 'CODE' || c.tagName === 'KBD').map(c => `${c.tagName.toLowerCase()}:${c.textContent}:${c.getAttribute('title')}`).join();
  const row = text => rows().find(r => by_class(r, 'entry')[0].textContent === text);
  // "index this" in a name of the text: the name, with its element
  const literal = await saying('literal');
  await core.keep(0, literal, 3, true); await core.keep(1, literal, 3, true);
  await panel.term();
  let primary = card().querySelector('input');
  check(primary.value === 'literal' && marks().length === 3 && marks()[0].value === 'literal' && marks()[1].value === '' && texts(marks()[0].options).join() === 'plain,option,literal,keycap', `"index this" in a name of the text takes its element along: ${marks().map(m => m.value)}, ${texts(marks()[0].options)}`);
  key(primary, 'Enter');
  await settled();
  check((await core.xml()).includes('<indexterm><primary><literal>literal</literal></primary></indexterm><literal>literal</literal>'), `and the term is marked up so, before the name: ${said[said.length - 1]}`);
  check(row('literal') !== undefined && coded(row('literal')) === 'code:literal:literal' && by_class(row('literal'), 'wrong').length === 0, `the panel shows the line in a typewriter face: ${coded(list)}`);
  // typed at another place: the entry is offered as it is written, and taken with its markup
  const para = await saying('Its second paragraph.');
  await core.keep(0, para, 5, true); await core.keep(1, para, 5, true);
  await panel.term();
  primary = card().querySelector('input');
  check(marks()[0].value === '', 'a word of the text has no element');
  typed_into(primary, 'lit');
  const offered = by_class(card(), 'offers')[0];
  check(offered.children.length === 1 && coded(offered) === 'code:literal:literal', `the entry is offered in a typewriter face: ${coded(offered)}`);
  key(primary, 'ArrowDown'); key(primary, 'Enter');
  check(primary.value === 'literal' && marks()[0].value === 'literal', 'taken, the card shows its element');
  typed_into(card().all(c => c.tagName === 'INPUT')[2], 'a key (pressed)');
  marks()[1].value = 'keycap'; fire(marks()[1], 'change');
  key(primary, 'Enter');
  await settled();
  check((await core.xml()).includes('Its <indexterm><primary><literal>literal</literal></primary><secondary><keycap>a key</keycap> (pressed)</secondary></indexterm>second'), `laid with it, and the secondary with the element chosen, what says which outside: ${said[said.length - 1]}`);
  check(coded(row('a key (pressed)')) === 'kbd:a key:keycap' && row('a key (pressed)').textContent.includes(' (pressed)'), `a key is shown as a key: ${coded(list)}`);
  // the element taken off in the card: the term is plain, and the line says that its terms differ
  const third = await saying('And its second item.');
  await core.keep(0, third, 5, true); await core.keep(1, third, 5, true);
  await panel.term();
  primary = card().querySelector('input');
  typed_into(primary, 'literal');
  marks()[0].value = ''; fire(marks()[0], 'change');
  key(primary, 'Enter');
  await settled();
  check((await core.xml()).includes('<indexterm><primary>literal</primary></indexterm>'), `the element taken off: a plain term (${said[said.length - 1]})`);
  const wrong = by_class(row('literal'), 'wrong');
  check(wrong.length === 1 && wrong[0].title.includes('do not write it alike') && coded(row('literal')) === 'code:literal:literal',
    `the line says that its terms do not write it alike, and is shown as the marked-up one writes it: ${wrong[0]?.title}`);
  by_class(root_element, 'counts')[0].querySelector('button').click();
  check(texts(by_class(list, 'why')).some(t => t.includes('<literal>literal</literal> and literal')), `and among what is to look at, how they write it: ${texts(by_class(list, 'why')).join(' | ')}`);
  by_class(root_element, 'counts')[0].querySelector('button').click();
  // filtered by its text
  typed_into(box, 'liter');
  await settled();
  check(entries()[0] === 'literal=2', `the box looks for the text: ${entries().join(' | ')}`);
  typed_into(box, '');
  await settled();
  // "another wording everywhere" with the wording as it is: all written alike
  const before = await core.xml();
  item(menu_of('literal'), 'another wording').click();
  const field = card().querySelector('input');
  check(field.value === 'literal' && marks().length === 1 && marks()[0].value === 'literal', `another wording: the line's element beside it: ${marks().map(m => m.value)}`);
  key(field, 'Enter');
  await settled();
  check(card() === null && (await core.xml()).split('<primary><literal>literal</literal></primary>').length === 4 && !by_class(row('literal'), 'wrong').some(w => w.title.includes('do not write')) && foot.textContent.includes('written alike in 3 terms'), `every term of the line written alike: ${foot.textContent}`);
  check(await editor.undo() && await core.xml() === before, 'one step back');
  await view.run(() => {}); await settled();
  // and with another element chosen: all of them in that one
  item(menu_of('literal'), 'another wording').click();
  marks()[0].value = 'option'; fire(marks()[0], 'change');
  key(card().querySelector('input'), 'Enter');
  await settled();
  check((await core.xml()).split('<primary><option>literal</option></primary>').length === 4 && coded(row('literal')) === 'code:literal:option', `another element for all of them: ${foot.textContent}`);
  // the wording of a term typed over in its card: in the element it has, what says which outside
  await core.keep(0, third, 5, true); await core.keep(1, third, 5, true);
  await panel.term();
  primary = card().querySelector('input');
  check(card().querySelector('h4').textContent === 'the index term here' && primary.value === 'literal' && marks()[0].value === 'option', `the term's card shows its element: ${marks().map(m => m.value)}`);
  typed_into(primary, 'literally (a word)');
  key(primary, 'Enter');
  await settled();
  check((await core.xml()).includes('<indexterm><primary><option>literally</option> (a word)</primary></indexterm>'), `typed over, it keeps its element: ${said[said.length - 1]}`);
  // the card of a term shows what it is marked up with
  await core.keep(0, para, 5, true); await core.keep(1, para, 5, true);
  await panel.term();
  check(card().querySelector('h4').textContent === 'the index term here' && marks()[0].value === 'option' && marks()[1].value === 'keycap', `the card of a term shows its elements: ${marks().map(m => m.value)}`);
  key(card().querySelector('input'), 'Escape');
  for (let i = 0; i < 8 && await core.xml() !== original; i++) await editor.undo();
  check(await core.xml() === original, 'all of it taken back');
  await view.run(() => {}); await settled();
}

// ---- where the words of an entry stand and are not indexed ----
{
  const bar = by_class(root_element, 'walk')[0], places = by_class(root_element, 'places')[0];
  const place_rows = () => by_class(places, 'place'), sentences = () => place_rows().map(r => by_class(r, 'said')[0].textContent);
  const marked_at = () => place_rows().findIndex(r => r.classList.contains('marked'));
  check(places.hidden && bar.hidden && !list.hidden, 'before it is asked for, the list is the index');
  item(menu_of('paragraphs'), 'where else').click();
  await settled();
  // (the title "Paragraphs" is a heading; the paragraphs with a term of the entry and the note its range begins in are not among them)
  check(!bar.hidden && !places.hidden && list.hidden && place_rows().length >= 4 && sentences()[0].startsWith('A paragraph with') && !sentences().some(t => t.includes('Its only paragraph') || t.includes('The second item') || t.includes('What a note says') || t.startsWith('Paragraphs')),
    `the places its words stand at without a term of it, listed in the place of the index: ${sentences().join(' | ')}`);
  const all = place_rows().length;
  check(texts(by_class(places, 'under'))[0] === 'Paragraphs and what is in them' && place_rows()[0].all(c => c.tagName === 'B').map(b => b.textContent).join() === 'paragraph',
    `each with its sentence, what was found marked in it, under the heading of its section: ${texts(by_class(places, 'under')).join(' | ')}`);
  check(bar.textContent.includes(`\u201Cparagraphs\u201D stands here, on page `) && bar.textContent.includes(`place 1 of the ${all} that are left`) && texts(bar.all(c => c.tagName === 'BUTTON')).join() === 'index here,pass,done' && marked_at() === 0 && await editor.copy() === 'paragraph',
    `the first of them is gone to, its word selected, and the bar says which of how many it is: ${bar.textContent} (${await editor.copy()})`);
  check(page.activeElement === by_class(place_rows()[0], 'said')[0], 'the keys are in the list');
  const first = await editor.selection();
  key(page.activeElement, 'ArrowDown');
  await settled();
  const second = await editor.selection();
  check(marked_at() === 1 && second.focus.holder !== first.focus.holder && await core.xml() === original && bar.textContent.includes(`place 2 of the ${all} that are left`) && page.activeElement === by_class(place_rows()[1], 'said')[0], `the arrow down goes to the next: ${bar.textContent}`);
  key(page.activeElement, 'ArrowUp');
  await settled();
  check(marked_at() === 0 && (await editor.selection()).focus.holder === first.focus.holder, 'the arrow up goes back');
  // a click on a row goes to its place
  by_class(place_rows()[2], 'said')[0].click();
  await settled();
  check(marked_at() === 2 && bar.textContent.includes('place 3 of the') && /^paragraphs?$/.test(await editor.copy()), `a click on a place goes there: ${bar.textContent}`);
  const third = sentences()[2], fourth = sentences()[3];
  key(page.activeElement, 'Enter');
  await settled();
  check((await core.xml()).split('<primary>paragraphs</primary>').length === 5 && !bar.hidden && place_rows().length === all - 1 && !sentences().includes(third),
    `the Enter key indexes it -- a term of the entry before the word -- and its place is gone from the list: ${sentences().join(' | ')}`);
  check(sentences()[marked_at()] === fourth && bar.textContent.includes(`place 3 of the ${all - 1} that are left, 1 indexed`) && /^paragraphs?$/.test(await editor.copy()), `and the walk is at the next: ${bar.textContent}`);
  // "+" at a row indexes that one
  const top = sentences()[0];
  by_class(place_rows()[0], 'take')[0].click();
  await settled();
  check((await core.xml()).includes('<para>A <indexterm><primary>paragraphs</primary></indexterm>paragraph with') && place_rows().length === all - 2 && !sentences().includes(top) && bar.textContent.includes('2 indexed'), `the "+" of a row indexes that place: ${bar.textContent}`);
  // a term taken back while the list stands: its place is there again
  await view.run(() => editor.undo());
  await settled();
  check(place_rows().length === all - 1 && sentences()[0] === top && page.activeElement === by_class(place_rows()[marked_at()], 'said')[0] && bar.textContent.includes(`of the ${all - 1} that are left, 1 indexed`),
    `a term taken back, the place is in the list again and is not counted as indexed, and the keys are still in the list: ${bar.textContent}`);
  key(page.activeElement, 'Escape');
  check(bar.hidden && places.hidden && !list.hidden && foot.textContent.includes(`1 place indexed, ${all - 1} left`) && page.activeElement === view.input, `the Escape key ends it, and the index is shown again: ${foot.textContent}`);
  // (the card of a term the caret is not at: the caret is taken there first)
  {
    const term = (await panel.terms.read()).find(t => t.primary?.text === 'notes');
    check(await panel.card_at(term.node) && card() !== null && card().querySelector('h4').textContent === 'the index term that begins a range' && card().querySelector('input').value === 'notes', 'the card of a term the caret is not at: the caret goes there and the card is that term\'s');
    const { focus } = await editor.selection();
    check((await core.xml(focus.holder)).includes('<primary>notes</primary>'), 'the caret is at the term');
    key(card().querySelector('input'), 'Escape');
    await view.run(() => {}); await settled();
  }
  check(await editor.undo() && await core.xml() === original, 'one step back');
  await view.run(() => {}); await settled();
  // a line under a primary: where the primary and its own words stand in one sentence
  const menu = menu_of('of two paragraphs');
  check(item(menu, 'where else') !== undefined, 'a line under a primary has the walk too');
  item(menu, 'where else').click();
  await settled();
  // (the one sentence that has both is the paragraph of its term)
  check(bar.hidden && foot.textContent.includes('items, of two paragraphs: its words stand in 1 paragraph, and it has a term of it'), `where every such place has its term, that is said: ${foot.textContent}`);
  // a name: found where the text marks it up so, and nowhere else
  const literal = await saying('literal');
  await core.keep(0, literal, 3, true); await core.keep(1, literal, 3, true);
  await panel.term();
  key(card().querySelector('input'), 'Enter');
  await settled();
  item(menu_of('literal'), 'where else').click();
  await settled();
  check(bar.hidden && /literal: its words stand in \d+ paragraphs?, and (it|each) has a term/.test(foot.textContent), `a name is looked for where the text marks it up: ${foot.textContent}`);
  check(await editor.undo() && await core.xml() === original, 'the term taken back');
  await view.run(() => {}); await settled();
}

// ---- not seen, it reads nothing ----
{
  panel.shown(false);
  const para = await saying('And its second item.');
  await core.keep(0, para, 3, true); await core.keep(1, para, 3, true);
  const before = entries().join();
  await view.run(() => panel.terms.make({ primary: { text: 'unseen' } }, { from: { holder: para, at: 3 } }));
  await settled();
  check(entries().join() === before, 'a panel that is not seen is not made anew');
  panel.shown(true);
  await settled();
  check(entries().some(e => e === 'unseen=1'), 'seen again, it has read');
}

// ---- a term that ends its paragraph: the caret is taken before it, and it is the term the caret stands at ----
{
  const para = await saying('And its second item.'), end = await core.units(para);
  await view.run(() => panel.terms.make({ primary: { text: 'ending' } }, { from: { holder: para, at: end } }));
  await settled();
  const line = () => rows().find(r => by_class(r, 'entry')[0].textContent === 'ending');
  check(line() !== undefined && !line().classList.contains('here'), 'a term at the end of a paragraph has its line');
  by_class(line(), 'entry')[0].click();
  await settled();
  const { focus } = await editor.selection();
  check(focus.holder === para && focus.at === end && (await core.unit(para, end)).kind === 1, `a click on its line puts the caret before it, at the end of the text: ${focus.at} of ${await core.units(para)}`);
  check(line().classList.contains('here'), 'and its line is marked as the one the caret stands at');
  await panel.term();
  check(card() !== null && card().querySelector('h4').textContent === 'the index term here' && card().querySelector('input').value === 'ending', `"index this" there opens that term: ${card()?.querySelector('h4').textContent}`);
  key(card().querySelector('input'), 'Escape');
  await view.run(() => {}); await settled();
}
check(errors.length === 0, `nothing went wrong in a turn of the view: ${errors.map(e => e.message).join(' | ')}`);

if (failed) { console.log(`dazy-index: FAIL -- ${failed} of ${checks}\n${failures.join('\n')}`); process.exit(1); }
console.log(`dazy-index: PASS (${checks} checks: the panel shows the index as it will be filed with what is wrong at its lines; its box finds at once; a line gone to place by place, a range to its end; another wording everywhere, two entries made one, an entry under another, terms taken away -- each taken back with one step; the card offers the entries the book has, lays a term before the word, opens the term at the caret, proposes a range; a name in a typewriter face in the panel and in what the card offers, its element taken along from the text, chosen and taken off in the card, set for every term of a line; a range of what is selected offered only where something is; the places where the words of an entry stand without a term of it listed with their sentences, gone to with a key or a click, indexed with one key and the walk on at the next, read anew when a term is taken back)`);
