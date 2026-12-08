// tests/web/reading.mjs -- what whoever reads the screen to its user is
// given: the text area of the view, which holds the caret's paragraph.
//
//   node reading.mjs <core-dir> <engine-dir> <data-dir>
//     core-dir     core.wasm, core.mjs, editor.mjs, ... (web/build.sh)
//     engine-dir   engine.wasm, engine.mjs, library.mjs, wasi.mjs
//     data-dir     tests/data
//
// A browser is not needed: the view (web/view.mjs) runs here over elements
// that are no more than what it asks of them -- a text area is its text and
// its selection, an element its attributes and its listeners -- and over a
// pages.mjs that draws nothing. What a hand does is told as the browser
// tells it: a key as `keydown`, a character typed as the text area changed
// and `input`, an input method as `compositionstart`, the text area changed
// while it composes, and `compositionend`.
//
// Checked:
//  - `editor.reading`: at every place the caret takes through the letter,
//    the text before the caret and the text behind it are what the core
//    copies from the paragraph's beginning to the caret and from the caret
//    to its end, and every paragraph of the letter is read once;
//  - a selection in the paragraph is its offsets, with its direction; one
//    that reaches out of the paragraph is shown as far as it lies in it;
//  - `difference`: what a text area was changed by, from two texts;
//  - `editor.retype`: text in the place of characters before and behind
//    the caret, one thing to take back; refused where the document is
//    locked, with the selection where it was;
//  - the view: the text area has a name and says that it has lines, the
//    pages have names; after every key the text area is the paragraph and
//    its selection the editor's; what is typed, typed fast, typed over a
//    selection, typed in the place of the letter before, composed, taken
//    back, is in the document once and where it belongs; an element that
//    comes and goes as a whole is read as its text, and what is typed
//    where the document is locked is gone from the text area again.
import { readFileSync, mkdtempSync, copyFileSync, writeFileSync, rmSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL, fileURLToPath } from 'node:url';
import process from 'node:process';

const [core_dir, engine_dir, data] = process.argv.slice(2).map(p => resolve(p));
if (!data) {
  console.log('usage: node reading.mjs <core-dir> <engine-dir> <data-dir>');
  process.exit(2);
}
const load = (dir, name) => import(pathToFileURL(join(dir, name)).href);
const { Core, LOCKED, ATOMIC } = await load(core_dir, 'core.mjs');
const core_wasi = await load(core_dir, 'wasi.mjs');
const { Engine } = await load(engine_dir, 'engine.mjs');
const { Editor, prolog_of } = await load(core_dir, 'editor.mjs');
const engine_wasi = await load(engine_dir, 'wasi.mjs');

// the view of this repository, beside a pages.mjs that draws nothing
const here = dirname(fileURLToPath(import.meta.url));
const stage = mkdtempSync(join(tmpdir(), 'dazy-reading-'));
copyFileSync(join(here, '..', '..', 'web', 'view.mjs'), join(stage, 'view.mjs'));
writeFileSync(join(stage, 'pages.mjs'), 'export const load_fonts = async () => [];\nexport const load_images = async () => [];\nexport const draw_page = () => {};\n');
process.on('exit', () => rmSync(stage, { recursive: true, force: true }));

// ---- elements that are what the view asks of them ----
class Element {
  constructor(tag) {
    this.tag = tag;
    this.attributes = new Map();
    this.listeners = new Map();
    this.children = [];
    this.parentNode = null;
    this.style = {};
    this.className = '';
    this.classList = { add() {}, remove() {} };
    this.offsetLeft = 0; this.offsetTop = 0; this.offsetWidth = 0;
    this.text = '';
    this.selectionStart = 0; this.selectionEnd = 0; this.selectionDirection = 'none';
    // how often the text was given anew
    this.given = 0;
  }
  // (a text area given a text has its caret behind it)
  get value() { return this.text; }
  set value(text) { this.text = String(text); this.selectionStart = this.selectionEnd = this.text.length; this.selectionDirection = 'none'; this.given++; }
  setSelectionRange(start, end, direction = 'none') { this.selectionStart = start; this.selectionEnd = end; this.selectionDirection = direction; }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.has(name) ? this.attributes.get(name) : null; }
  addEventListener(type, listener) { this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]); }
  appendChild(child) { child.parentNode = this; this.children.push(child); return child; }
  remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter(c => c !== this); this.parentNode = null; }
  focus() {}
  scrollIntoView() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0 }; }
  // an event told; whether a listener prevented what the browser would do
  tell(type, event = {}) {
    let prevented = false;
    for (const listener of this.listeners.get(type) ?? []) listener({ type, preventDefault() { prevented = true; }, ...event });
    return prevented;
  }
}
globalThis.document = { createElement: tag => new Element(tag) };
globalThis.getComputedStyle = () => ({ position: 'relative' });
const { View, difference } = await load(stage, 'view.mjs');

const failures = [];
const fail = text => { if (failures.length < 12) failures.push(text); };
let checks = 0;
const check = (ok, text) => { checks++; if (!ok) fail(text); };
const show = value => JSON.stringify(value);

const declaration = readFileSync(join(data, 'xml.dcl'));
const handles = JSON.parse(readFileSync(join(data, 'letter.json'), 'utf8'));
const core_module = await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm')));
const engine_module = await WebAssembly.compile(readFileSync(join(engine_dir, 'engine.wasm')));

// an editor over a document of its own
async function editor_of(name, text, dtd, stylesheet, options) {
  const core = new Core(core_module, { cwd: '/work', files: new core_wasi.MemoryFiles({ '/work/xml.dcl': declaration, [`/work/${name}.dtd`]: dtd, [`/work/${name}.xml`]: text }) });
  const engine = new Engine(engine_module, { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work',
    files: new engine_wasi.MemoryFiles({ '/work/xml.dcl': declaration, [`/work/${name}.dtd`]: dtd, [`/work/${name}.dsl`]: stylesheet }) });
  const editor = new Editor({ core, engine, prolog: prolog_of(text), stylesheet: `${name}.dsl`, declaration: 'xml.dcl', ...options });
  if ((await editor.open(`${name}.xml`)).status !== 0) fail(`the editor does not open the ${name}`);
  return { core, editor };
}

// The paragraph around the caret as the core copies it: what stands from
// its beginning to the caret, and from the caret to its end. (The anchor
// is borrowed for it and put back to the caret, where it was.)
async function copied(core, editor) {
  const { focus } = await editor.selection();
  const block = await core.block_of(focus.holder);
  await core.keep(0, block, 0);
  const before = await core.selected_text(editor.line_break);
  await core.keep(0, block, await core.units(block));
  const behind = await core.selected_text(editor.line_break);
  await core.keep(0, focus.holder, focus.at, true);
  return { before, behind };
}

// ---- the letter: every place of the caret ----
const letter = readFileSync(join(data, 'letter.xml'), 'utf8');
const { core, editor } = await editor_of('letter', letter, readFileSync(join(data, 'letter.dtd')), readFileSync(join(data, 'letter.dsl')), handles);
// what the letter's paragraphs say, read from its text with other means
const plain = xml => xml.replace(/<br\/>/g, '\n').replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const expected = Array.from(letter.matchAll(/<(head|p|item)\b[^>]*>([\s\S]*?)<\/\1>/g), m => plain(m[2]));
let places = 0;
const read = [];
{
  await editor.document_edge(false);
  let last = null;
  for (let i = 0; i < 5000; i++) {
    const reading = await editor.reading();
    const { before, behind } = await copied(core, editor);
    places++;
    check(reading.text === before + behind && reading.start === before.length && reading.end === before.length && !reading.backward,
      `at place ${i} the caret's paragraph reads ${show(reading)}, and the core copies ${show(before)} and ${show(behind)}`);
    if (reading.text !== last) { read.push(reading.text); last = reading.text; }
    if (!await editor.step(1)) break;
  }
  check(show(read) === show(expected), `the paragraphs read through the letter are ${show(read)}, and the letter has ${show(expected)}`);
  check(places > expected.join('').length, `the caret took ${places} places through a letter of ${expected.join('').length} characters`);
}

// ---- a selection ----
{
  await editor.document_edge(false);
  await editor.paragraph(1);
  const start = await editor.reading();
  check(start.text === expected[1] && start.start === 0 && start.end === 0, `at the beginning of the second paragraph: ${show(start)}`);
  for (let i = 0; i < 3; i++) await editor.step(1);
  for (let i = 0; i < 4; i++) await editor.step(1, { extend: true });
  let reading = await editor.reading();
  check(reading.start === 3 && reading.end === 7 && !reading.backward && reading.text.slice(3, 7) === await editor.copy(),
    `four characters selected forward read ${show(reading)}, copied is ${show(await editor.copy())}`);
  for (let i = 0; i < 6; i++) await editor.step(-1, { extend: true });
  reading = await editor.reading();
  check(reading.start === 1 && reading.end === 3 && reading.backward && reading.text.slice(1, 3) === await editor.copy(),
    `two characters selected backward read ${show(reading)}, copied is ${show(await editor.copy())}`);
  // out of the paragraph, forward: the caret is in the next one, and what is selected there is its beginning
  await editor.step(1);
  await editor.paragraph(1, { extend: true });
  for (let i = 0; i < 2; i++) await editor.step(1, { extend: true });
  reading = await editor.reading();
  let all = await editor.copy();
  check(reading.text === expected[2] && reading.start === 0 && reading.end === 2 && !reading.backward && all.endsWith(reading.text.slice(0, 2)) && all.length > 2,
    `a selection that came from the paragraph before reads ${show(reading)}, copied is ${show(all)}`);
  // and backward: the caret in the paragraph before, what is selected there its end
  await editor.step(1);
  for (let i = 0; i < 2; i++) await editor.step(1);
  await editor.paragraph(-1, { extend: true });
  await editor.step(-1, { extend: true });
  for (let i = 0; i < 3; i++) await editor.step(-1, { extend: true });
  reading = await editor.reading();
  all = await editor.copy();
  check(reading.text === expected[1] && reading.end === reading.text.length && reading.start === reading.text.length - 3 && reading.backward
    && all.startsWith(reading.text.slice(reading.start)) && all.length > 3,
    `a selection that goes back into the paragraph before reads ${show(reading)}, copied is ${show(all)}`);
  await editor.step(-1);
}

// ---- what a text area was changed by ----
{
  const told = (said, now, wanted) => check(show(difference(said, now)) === show(wanted), `difference(${show(said)}, ${show(now)}) is ${show(difference(said, now))}, not ${show(wanted)}`);
  told({ text: 'abcdef', start: 3, end: 3 }, 'abcdef', null);
  told({ text: 'abcdef', start: 3, end: 3 }, 'abcxdef', { before: 0, after: 0, text: 'x' });
  told({ text: 'aaa', start: 1, end: 1 }, 'aaaa', { before: 0, after: 0, text: 'a' });
  told({ text: 'abcdef', start: 2, end: 4 }, 'abxyef', { before: 0, after: 0, text: 'xy' });
  told({ text: 'abcdef', start: 2, end: 4 }, 'abef', { before: 0, after: 0, text: '' });
  told({ text: 'cafe', start: 4, end: 4 }, 'café', { before: 1, after: 0, text: 'é' });
  told({ text: 'one two three', start: 7, end: 7 }, 'one  three', { before: 3, after: 0, text: '' });
  told({ text: 'one two three', start: 4, end: 4 }, 'one three', { before: 0, after: 4, text: '' });
  told({ text: 'a😀b', start: 3, end: 3 }, 'a😁b', { before: 1, after: 0, text: '😁' });
  told({ text: '', start: 0, end: 0 }, 'x', { before: 0, after: 0, text: 'x' });
  told({ text: 'abab', start: 0, end: 2 }, 'bab', { before: 0, after: 0, text: 'b' });
}

// ---- text in the place of characters around the caret ----
{
  const first = await core.xml();
  await editor.document_edge(false);
  await editor.paragraph(1);
  for (let i = 0; i < 5; i++) await editor.step(1);
  // "Hello|, " -- the letter before the caret becomes another
  check(await editor.retype(1, 0, 'ö') && (await core.xml()).includes('>Hellö, <b>'), `a letter in the place of the one before the caret: ${(await core.xml()).slice(60, 130)}`);
  let reading = await editor.reading();
  check(reading.text.startsWith('Hellö, ') && reading.start === 5 && reading.end === 5, `after it the paragraph reads ${show(reading)}`);
  check(await editor.undo() && await core.xml() === first, 'a letter in the place of another is not one thing to take back');
  // two before and one behind gone, nothing in their place
  await editor.document_edge(false);
  await editor.paragraph(1);
  for (let i = 0; i < 4; i++) await editor.step(1);
  check(await editor.retype(2, 1, '') && (await core.xml()).includes('>He, <b>'), `characters around the caret gone: ${(await core.xml()).slice(60, 130)}`);
  check(await editor.undo() && await core.xml() === first, 'characters gone around the caret are not one thing to take back');
  // plain typing, and what is selected gone
  await editor.document_edge(false);
  await editor.paragraph(1);
  check(await editor.retype(0, 0, 'X') && (await core.xml()).includes('<p id="p1">XHello'), 'text with nothing around it is not typed');
  await editor.step(-1, { extend: true });
  check(await editor.retype(0, 0, '') && await core.xml() === first, 'no text in the place of what is selected does not take it');
  check(!await editor.retype(0, 0, ''), 'no text in the place of nothing is taken');
  // behind a run of typing it is a thing of its own to take back
  await editor.insert('a'); await editor.insert('b');
  check(await editor.retype(1, 0, 'c') && (await core.xml()).includes('<p id="p1">acHello'), `a letter in the place of one just typed: ${(await core.xml()).slice(60, 110)}`);
  check(await editor.undo() && (await core.xml()).includes('<p id="p1">abHello'), `taken back, what was typed before is ${(await core.xml()).slice(60, 110)}`);
  check(await editor.undo() && await core.xml() === first, 'the run of typing is not taken back as one');
  // around a selection, whichever of its ends the caret is
  for (const backward of [false, true]) {
    await editor.document_edge(false);
    await editor.paragraph(1);
    for (let i = 0; i < (backward ? 4 : 2); i++) await editor.step(1);
    for (let i = 0; i < 2; i++) await editor.step(backward ? -1 : 1, { extend: true });
    check(await editor.retype(1, 1, 'Z') && (await core.xml()).includes('<p id="p1">HZ, <b>'), `text around a selection made ${backward ? 'backward' : 'forward'}: ${(await core.xml()).slice(60, 110)}`);
    check(await editor.undo() && await core.xml() === first, 'text around a selection is not one thing to take back');
  }
  while (await core.can_undo()) await editor.undo();
}

// ---- the view ----
const settle = async view => { do { await view.busy; } while (view.waiting > 0); };
// the text area is the caret's paragraph, its selection the editor's
async function agree(view, label) {
  await settle(view);
  const reading = await view.editor.reading(), input = view.input;
  check(input.value === reading.text && input.selectionStart === reading.start && input.selectionEnd === reading.end
    && (reading.start === reading.end || input.selectionDirection === (reading.backward ? 'backward' : 'forward')),
    `${label}: the text area holds ${show(input.value)} [${input.selectionStart}, ${input.selectionEnd}, ${input.selectionDirection}], the editor reads ${show(reading)}`);
  return reading;
}
// a key, as the browser tells it; whether the view took it
const key = (view, name, more = {}) => view.input.tell('keydown', { key: name, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...more });
// what the browser does with a character typed: it stands in the place of what is selected
function put(input, text, { before = 0 } = {}) {
  const start = input.selectionStart - before;
  input.text = input.text.slice(0, start) + text + input.text.slice(input.selectionEnd);
  input.selectionStart = input.selectionEnd = start + text.length;
}
const type = (view, text, more) => { put(view.input, text, more); view.input.tell('input'); };
// the key beside an arrow that takes the larger step: the Ctrl key, on a Mac the Option key -- both, so that it is one here and there
const larger = { ctrlKey: true, altKey: true };

{
  const container = new Element('div');
  const view = new View(editor, container, { label: 'Letter', page_label: (page, pages) => `Sheet ${page}/${pages}` });
  const input = view.input;
  await editor.document_edge(false);
  await view.refresh();
  // names
  check(input.tag === 'textarea' && input.getAttribute('aria-label') === 'Letter' && input.getAttribute('aria-multiline') === 'true' && input.getAttribute('wrap') === 'off',
    `the text area is ${input.tag} named ${input.getAttribute('aria-label')}, multiline ${input.getAttribute('aria-multiline')}, wrap ${input.getAttribute('wrap')}`);
  const canvases = container.children.filter(c => c.className === 'dazy-page').map(frame => frame.children.find(c => c.tag === 'canvas'));
  check(canvases.length === editor.description.pages.length && canvases.every((c, i) => c.getAttribute('role') === 'img' && c.getAttribute('aria-label') === `Sheet ${i + 1}/${canvases.length}`),
    `the pages are named ${show(canvases.map(c => [c.getAttribute('role'), c.getAttribute('aria-label')]))}`);
  check(new View(editor, new Element('div')).input.getAttribute('aria-label') === 'Document', 'a view without a label does not name its text area');
  let reading = await agree(view, 'opened');
  check(reading.text === expected[0] && reading.start === 0, `opened, the text area holds ${show(input.value)}`);

  // the keys: after each the text area is the paragraph
  const first = await core.xml();
  let keys = 0;
  for (const [name, more] of [['ArrowRight'], ['ArrowRight'], ['ArrowDown'], ['End'], ['ArrowLeft', { shiftKey: true }], ['ArrowLeft', { shiftKey: true }], ['ArrowDown'], ['Home'],
    ['ArrowRight', larger], ['ArrowUp', { shiftKey: true }], ['ArrowRight'], ['ArrowDown'], ['ArrowDown'], ['ArrowDown'], ['ArrowDown'], ['ArrowDown'], ['ArrowLeft']]) {
    check(key(view, name, more), `the key ${name} is not the view's`);
    await agree(view, `after ${name}${more ? ' with ' + Object.keys(more)[0] : ''}`);
    keys++;
  }
  check(await core.xml() === first, 'keys that move the caret changed the document');

  // typing: one character, the text area is not given anew for it by a hand's count -- the document has it
  await editor.document_edge(false);
  await editor.paragraph(1);
  await view.refresh();
  for (let i = 0; i < 5; i++) { key(view, 'ArrowRight'); }
  await agree(view, 'five steps into the second paragraph');
  type(view, 'x');
  reading = await agree(view, 'one character typed');
  check((await core.xml()).includes('<p id="p1">Hellox, <b>') && reading.start === 6, `one character typed makes ${(await core.xml()).slice(60, 110)}`);
  // typed fast: the second and third come before the first one's command has run
  const given = input.given;
  type(view, 'y'); type(view, 'z'); type(view, 'ä');
  check(view.waiting === 3, `three keys typed at once, and ${view.waiting} commands wait`);
  reading = await agree(view, 'three characters typed at once');
  check(input.given === given, `while a hand typed, the text area was given its text ${input.given - given} times`);
  check((await core.xml()).includes('<p id="p1">Helloxyzä, <b>') && reading.start === 9, `typed fast makes ${(await core.xml()).slice(60, 110)}`);
  // over a selection
  key(view, 'ArrowLeft', { shiftKey: true }); key(view, 'ArrowLeft', { shiftKey: true });
  await agree(view, 'two characters selected backward');
  check(input.selectionStart === 7 && input.selectionEnd === 9 && input.selectionDirection === 'backward', `two characters selected backward are [${input.selectionStart}, ${input.selectionEnd}, ${input.selectionDirection}]`);
  type(view, 'Q');
  await agree(view, 'typed over a selection');
  check((await core.xml()).includes('<p id="p1">HelloxyQ, <b>'), `typed over a selection makes ${(await core.xml()).slice(60, 110)}`);
  // a key held for another form of its letter: the letter before the caret goes with it
  type(view, 'é', { before: 1 });
  await agree(view, 'a letter in the place of the one before');
  check((await core.xml()).includes('<p id="p1">Helloxyé, <b>'), `a letter in the place of the one before makes ${(await core.xml()).slice(60, 110)}`);
  // an input method: while it composes nothing is typed and the text area is left alone; at its end what it made is typed, once
  input.tell('compositionstart');
  put(input, 'k'); input.tell('input');
  await settle(view);
  check((await core.xml()).includes('<p id="p1">Helloxyé, <b>') && input.value.startsWith('Helloxyék, '), `while an input method composes: ${(await core.xml()).slice(60, 110)} and ${show(input.value.slice(0, 12))}`);
  check(!key(view, 'ArrowLeft'), 'a key is taken while an input method composes');
  await view.refresh();
  check(input.value.startsWith('Helloxyék, '), `a refresh while an input method composes gives the text area ${show(input.value.slice(0, 12))}`);
  put(input, 'か', { before: 1 }); input.tell('input');
  input.tell('compositionend', { data: 'か' });
  input.tell('input');
  await agree(view, 'composed');
  check((await core.xml()).includes('<p id="p1">Helloxyéか, <b>'), `composed text makes ${(await core.xml()).slice(60, 110)}`);
  // (a browser that tells nothing more after the end)
  input.tell('compositionstart');
  put(input, 'n'); input.tell('input');
  put(input, 'に', { before: 1 }); input.tell('input');
  input.tell('compositionend', { data: 'に' });
  await agree(view, 'composed, and nothing told after its end');
  check((await core.xml()).includes('<p id="p1">Helloxyéかに, <b>'), `composed text with nothing told after its end makes ${(await core.xml()).slice(60, 110)}`);
  key(view, 'Backspace');
  await agree(view, 'the backspace key');
  check((await core.xml()).includes('<p id="p1">Helloxyéか, <b>'), `the backspace key makes ${(await core.xml()).slice(60, 110)}`);
  // a character of two units: the selection counts as the text area does
  type(view, '😀');
  reading = await agree(view, 'a character of two units typed');
  key(view, 'ArrowLeft');
  const back = await agree(view, 'a step back over a character of two units');
  check(reading.start - back.start === 2 && (await core.xml()).includes('か😀, <b>'), `a step over a character of two units goes from ${reading.start} to ${back.start}`);
  // a line break
  check(key(view, 'Enter', { shiftKey: true }), 'the Enter key with the Shift key is not the view\'s');
  reading = await agree(view, 'a line broken');
  check(reading.text.slice(reading.start - 1, reading.start) === '\n' && (await core.xml()).includes('か<br/>😀'), `a line broken reads ${show(reading.text.slice(0, 16))}`);
  // all of it taken back, key by key
  let taken = 0;
  while (await core.can_undo() && taken < 50) { key(view, 'z', { ctrlKey: true }); await agree(view, 'taken back'); taken++; }
  check(await core.xml() === first && input.value === (await editor.reading()).text, `after ${taken} times taking back the document is not the first one`);
  // cut, and put in: the clipboard is the editor's, not the text area's
  await editor.document_edge(false);
  await editor.paragraph(1);
  for (let i = 0; i < 5; i++) await editor.step(1, { extend: true });
  await view.refresh();
  let carried = '';
  check(input.tell('cut', { clipboardData: { setData(kind, text) { if (kind === 'text/plain') carried = text; } } }), 'the cutting is not the view\'s');
  reading = await agree(view, 'cut');
  check(carried === 'Hello' && reading.text.startsWith(', dear') && reading.start === 0, `cut carries ${show(carried)} and leaves ${show(reading.text.slice(0, 8))}`);
  check(input.tell('paste', { clipboardData: { getData: kind => (kind === 'text/plain' ? carried : '') } }), 'the putting in is not the view\'s');
  await agree(view, 'put in');
  check(plain(/<p id="p1">([\s\S]*?)<\/p>/.exec(await core.xml())[1]) === expected[1], 'what was cut and put in again is not the paragraph it was');
  while (await core.can_undo()) await editor.undo();
  check(keys === 17, `${keys} keys`);
}

// ---- elements that come and go as a whole, and what is locked ----
{
  const form_dtd = '<!ELEMENT form (fixed, p+)>\n<!ELEMENT fixed (#PCDATA|field|br)*>\n<!ELEMENT p (#PCDATA|field|mark|br)*>\n'
    + '<!ELEMENT field (#PCDATA|br)*>\n<!ATTLIST field name CDATA #REQUIRED>\n<!ELEMENT br EMPTY>\n<!ELEMENT mark EMPTY>\n';
  const form = '<?xml version="1.0"?>\n<!DOCTYPE form SYSTEM "form.dtd">\n'
    + '<form><fixed>To <field name="who">someone</field>.</fixed><p>Dear <field name="name">reader</field>, hello<mark/>.</p><p>bye</p>'
    + '<p><field name="a">one</field><field name="b">two</field><mark/></p><p></p></form>\n';
  const form_dsl = `<!DOCTYPE style-sheet PUBLIC "-//James Clark//DTD DSSSL Style Sheet//EN">
<style-sheet>
<style-specification>
<style-specification-body>
(element form
  (make simple-page-sequence
    page-width: 120mm page-height: 90mm
    left-margin: 12mm right-margin: 12mm top-margin: 12mm bottom-margin: 12mm
    font-family-name: "Helvetica" font-size: 10pt line-spacing: 13pt
    (process-children)))
(element fixed (make paragraph space-after: 5pt (process-children)))
(element p (make paragraph space-after: 5pt (process-children)))
(element br (make paragraph-break))
(element mark (empty-sosofo))
</style-specification-body>
</style-specification>
</style-sheet>
`;
  const { core: form_core, editor: filled } = await editor_of('form', form, form_dtd, form_dsl, { paragraph: 'p', line_break: 'br', dissolving: ['field'] });
  check(await form_core.protect(LOCKED, 'fixed') && await form_core.protect(ATOMIC, 'field'), 'the rules of the form are not taken');
  const original = await form_core.xml();
  const view = new View(filled, new Element('div'));
  const input = view.input;
  await filled.document_edge(false);
  await view.refresh();
  // the locked part is read, with its field
  let reading = await agree(view, 'the form opened');
  check(reading.text === 'To someone.', `the locked part reads ${show(reading.text)}`);
  // what is typed there is gone from the text area again
  const given = input.given;
  type(view, 'x');
  check(input.value === 'xTo someone.', `typed into the text area: ${show(input.value)}`);
  reading = await agree(view, 'typed where the form is locked');
  check(reading.text === 'To someone.' && input.given === given + 1 && await form_core.xml() === original, `typed where the form is locked: the text area holds ${show(input.value)}, the form ${await form_core.xml()}`);
  // the paragraph with a field: its text, and the caret before it and behind it, never in it
  key(view, 'ArrowDown');
  reading = await agree(view, 'in the paragraph with a field');
  const object = String.fromCodePoint(0xFFFC);
  check(reading.text === `Dear reader, hello${object}.`, `the paragraph with a field reads ${show(reading.text)}`);
  key(view, 'Home');
  const seen = [];
  for (let i = 0; i < 40; i++) {
    reading = await agree(view, `step ${i} through the paragraph with a field`);
    seen.push(reading.start);
    if (reading.start === reading.text.length) break;
    key(view, 'ArrowRight');
  }
  const wanted = [0, 1, 2, 3, 4, 5, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
  check(show(seen) === show(wanted), `the caret's offsets through the paragraph with a field are ${show(seen)}, not ${show(wanted)}`);
  // typed behind the field, and the field selected as a whole
  key(view, 'Home');
  for (let i = 0; i < 6; i++) key(view, 'ArrowRight');
  await settle(view);
  type(view, '!');
  await agree(view, 'typed behind a field');
  check((await form_core.xml()).includes('<p>Dear <field name="name">reader</field>!, hello<mark/>.</p>'), `typed behind a field makes ${await form_core.xml()}`);
  key(view, 'z', { ctrlKey: true });
  key(view, 'ArrowLeft', { shiftKey: true });
  reading = await agree(view, 'a field selected');
  check(reading.start === 5 && reading.end === 11 && reading.backward && reading.text.slice(5, 11) === 'reader' && await form_core.xml() === original, `a field selected reads ${show(reading)}`);
  key(view, 'ArrowRight');
  // a paragraph that begins with a field, has a second one right behind it and ends with an element without content; and one without any content
  for (const [text, offsets] of [['bye', [0, 1, 2, 3]], [`onetwo${object}`, [0, 3, 6, 7]], ['', [0]]]) {
    key(view, 'ArrowDown', larger);
    await settle(view);
    const stops = [];
    for (let i = 0; i < 12; i++) {
      reading = await agree(view, `step ${i} through the paragraph ${show(text)}`);
      if (reading.text !== text) break;
      stops.push(reading.start);
      if (reading.start === reading.text.length) break;
      key(view, 'ArrowRight');
    }
    check(reading.text === text && show(stops) === show(offsets), `the paragraph ${show(text)} reads ${show(reading.text)}, the caret's offsets through it are ${show(stops)}, not ${show(offsets)}`);
  }
  key(view, 'ArrowUp', larger); key(view, 'ArrowUp', larger); key(view, 'ArrowUp', larger);
  key(view, 'Home');
  for (let i = 0; i < 6; i++) key(view, 'ArrowRight');
  key(view, 'ArrowLeft', { shiftKey: true });
  reading = await agree(view, 'the field selected again');
  // refused there, the selection stays
  check(!await filled.retype(40, 0, 'x') && show(await filled.reading()) === show(reading) && await form_core.xml() === original, 'more characters than the document has before the caret are taken');
}

if (failures.length > 0) {
  for (const f of failures) console.log('dazy-reading: FAIL ' + f);
  process.exit(1);
}
console.log(`dazy-reading: PASS (${checks} checks: the caret's paragraph read at ${places} places of the letter, ${read.length} paragraphs; ` +
  'selections, what a text area was changed by, text in the place of characters, and the view over a text area: keys, typing, an input method, the clipboard, a field, a locked part)');
