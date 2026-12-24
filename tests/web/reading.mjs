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
//    to its end, and every paragraph of the letter is read once; the lines
//    of the text are the lines of the page, and the caret is in the line of
//    the text that is its line on the page;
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
//    where the document is locked is gone from the text area again;
//  - the lines: a step down is a step into the next line of the text area,
//    the end of a line the page broke is before its line feed, and what is
//    typed there or changed over it is in the document without it;
//  - a selection the text area is given by another hand becomes the
//    editor's, where a hand's steps would put it;
//  - without a pointer: the menu of a misspelled word from the caret, and
//    the element that comes and goes as a whole at the caret;
//  - what is said in words: locked and not, an element that goes as a
//    whole, a misspelled word, another page -- once, not at every step.
import { readFileSync, mkdtempSync, copyFileSync, writeFileSync, rmSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL, fileURLToPath } from 'node:url';
import process from 'node:process';
import { Element } from './elements.mjs';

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
copyFileSync(join(here, '..', '..', 'web', 'blocks.mjs'), join(stage, 'blocks.mjs'));
writeFileSync(join(stage, 'pages.mjs'), 'export const load_fonts = async () => [];\nexport const load_images = async () => [];\nexport const draw_page = () => {};\n');
process.on('exit', () => rmSync(stage, { recursive: true, force: true }));

// elements that are what the view asks of them (elements.mjs)
const { View: Screen, difference, carried, announced } = await load(stage, 'view.mjs');
// (What the pages say is written beside them at once here, not a moment
// later: no timer of the view asks the core while this probe asks it
// itself. That writing has a probe of its own, blocks.mjs.)
class View extends Screen {
  constructor(editor, container, options = {}) { super(editor, container, { blocks_wait: 0, ...options }); }
}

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
async function editor_of(name, text, dtd, stylesheet, options, more = {}) {
  const core = new Core(core_module, { cwd: '/work', files: new core_wasi.MemoryFiles({ '/work/xml.dcl': declaration, [`/work/${name}.dtd`]: dtd, [`/work/${name}.xml`]: text, ...more }) });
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
// a text of `reading` without the line feeds that are the page's, and an offset in it without them
const unbroken = reading => Array.from(reading.text).filter((_, i) => !reading.breaks.includes(i)).join('');
const without = (reading, offset) => offset - reading.breaks.filter(b => b < offset).length;
// the lines of the page the caret's paragraph has, and which of them the caret is drawn in
async function page_lines(core, editor) {
  const { focus } = await editor.selection();
  const lines = editor.geometry.block_lines.get(await core.element_index(await core.block_of(focus.holder))) ?? [];
  const caret = await editor.caret();
  return { lines: lines.length, at: lines.findIndex(line => { const box = editor.geometry.box(line); return box.page === caret.page && box.top === caret.top; }) };
}
let broken = 0;
{
  await editor.document_edge(false);
  let last = null;
  for (let i = 0; i < 5000; i++) {
    const reading = await editor.reading();
    const { before, behind } = await copied(core, editor);
    places++;
    check(unbroken(reading) === before + behind && without(reading, reading.start) === before.length && reading.end === reading.start && !reading.backward,
      `at place ${i} the caret's paragraph reads ${show(reading)}, and the core copies ${show(before)} and ${show(behind)}`);
    // (the letter has no characters of two units: an offset is a character)
    check(reading.breaks.every(b => reading.text[b] === '\n' && b > 0 && reading.text[b - 1] !== '\n'), `at place ${i} the lines the page broke are ${show(reading.breaks)} in ${show(reading.text)}`);
    const page = await page_lines(core, editor);
    const lines = reading.text.split('\n').length, at = reading.text.slice(0, reading.start).split('\n').length - 1;
    check(lines === page.lines && at === page.at, `at place ${i} the text has ${lines} lines and the caret is in line ${at} of it; the page has ${page.lines}, the caret in line ${page.at}: ${show(reading)}`);
    if (reading.text !== last) { read.push(unbroken(reading)); broken += reading.breaks.length; last = reading.text; }
    if (!await editor.step(1)) break;
  }
  check(show(read) === show(expected), `the paragraphs read through the letter are ${show(read)}, and the letter has ${show(expected)}`);
  check(places > expected.join('').length, `the caret took ${places} places through a letter of ${expected.join('').length} characters`);
  check(broken >= 2, `the page broke ${broken} lines of the letter's paragraphs`);
}

// ---- a selection ----
{
  await editor.document_edge(false);
  await editor.paragraph(1);
  const start = await editor.reading();
  check(unbroken(start) === expected[1] && start.start === 0 && start.end === 0, `at the beginning of the second paragraph: ${show(start)}`);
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
  check(unbroken(reading) === expected[2] && reading.start === 0 && reading.end === 2 && !reading.backward && all.endsWith(reading.text.slice(0, 2)) && all.length > 2,
    `a selection that came from the paragraph before reads ${show(reading)}, copied is ${show(all)}`);
  // and backward: the caret in the paragraph before, what is selected there its end
  await editor.step(1);
  for (let i = 0; i < 2; i++) await editor.step(1);
  await editor.paragraph(-1, { extend: true });
  await editor.step(-1, { extend: true });
  for (let i = 0; i < 3; i++) await editor.step(-1, { extend: true });
  reading = await editor.reading();
  all = await editor.copy();
  check(unbroken(reading) === expected[1] && reading.end === reading.text.length && reading.start === reading.text.length - 3 && reading.backward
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
  // lines the page broke: their line feeds are no characters of the document
  const lined = (start, end = start) => ({ text: 'ab \ncd \nef', start, end, breaks: [3, 7] });
  told(lined(4), 'ab \nxcd \nef', { before: 0, after: 0, text: 'x' });
  told(lined(3), 'ab x\ncd \nef', { before: 0, after: 0, text: 'x' });
  told(lined(2), 'ab\ncd \nef', { before: 0, after: 1, text: '' });
  told(lined(3), 'ab cd \nef', { before: 0, after: 0, text: '' });
  told(lined(1, 9), 'aXf', { before: 0, after: 0, text: 'X' });
  told(lined(5), 'ab Zd \nef', { before: 1, after: 0, text: 'Z' });
  told(lined(8), 'ab \nZef', { before: 3, after: 0, text: 'Z' });
  told(lined(2), 'ab', { before: 0, after: 6, text: '' });
  // and where they are in what the text area holds then
  const kept = (said, now, wanted) => check(show(carried(said, now)) === show(wanted), `carried(${show(said)}, ${show(now)}) is ${show(carried(said, now))}, not ${show(wanted)}`);
  kept(lined(4), 'ab \nxcd \nef', [3, 8]);
  kept(lined(0), 'xyab \ncd \nef', [5, 9]);
  kept(lined(3), 'ab cd \nef', [6]);
  kept(lined(1, 9), 'aXf', []);
  kept(lined(10), 'ab \ncd \nefg', [3, 7]);
  kept(lined(2), 'ab \ncd \nef', [3, 7]);
  kept({ text: 'abc', start: 1, end: 1, breaks: [] }, 'axbc', []);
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
  // (a page is a group with a name; its canvas is hidden from whoever reads the screen, what it says is beside it: blocks.mjs)
  const sheets = container.children.filter(c => c.className === 'dazy-page');
  check(sheets.length === editor.description.pages.length && sheets.every((f, i) => f.getAttribute('role') === 'group' && f.getAttribute('aria-label') === `Sheet ${i + 1}/${sheets.length}`),
    `the pages are named ${show(sheets.map(f => [f.getAttribute('role'), f.getAttribute('aria-label')]))}`);
  check(sheets.every(f => { const c = f.children.find(c => c.tag === 'canvas'); return c.getAttribute('aria-hidden') === 'true' && c.getAttribute('role') === null && c.getAttribute('aria-label') === null; }),
    'a canvas is not hidden from whoever reads the screen, or has a name of its own beside its page');
  check(new View(editor, new Element('div')).input.getAttribute('aria-label') === 'Document', 'a view without a label does not name its text area');
  check(view.live.parentNode === container && view.live.getAttribute('aria-live') === 'polite' && view.live.getAttribute('aria-atomic') === 'true' && view.live.getAttribute('role') === 'status' && view.live.style.position === 'absolute' && view.live.style.width === '1px',
    `what is read out is ${show([view.live.getAttribute('role'), view.live.getAttribute('aria-live'), view.live.getAttribute('aria-atomic'), view.live.style])}`);
  let reading = await agree(view, 'opened');
  check(reading.text === expected[0] && reading.start === 0, `opened, the text area holds ${show(input.value)}`);
  check(view.spoken === null, `opened in a text like any other, the view says ${show(view.spoken?.textContent)}`);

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
  let cut = '';
  check(input.tell('cut', { clipboardData: { setData(kind, text) { if (kind === 'text/plain') cut = text; } } }), 'the cutting is not the view\'s');
  reading = await agree(view, 'cut');
  check(cut === 'Hello' && reading.text.startsWith(', dear') && reading.start === 0, `cut carries ${show(cut)} and leaves ${show(reading.text.slice(0, 8))}`);
  check(input.tell('paste', { clipboardData: { getData: kind => (kind === 'text/plain' ? cut : '') } }), 'the putting in is not the view\'s');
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

// ---- the lines of the page in the text area ----
// what the browser tells when the selection of the text area was set by another hand than the view's
const tool = async (view, start, end = start, direction = 'none', event = 'selectionchange') => {
  document.activeElement = view.input;
  view.input.setSelectionRange(start, end, direction);
  view.input.tell(event);
  await settle(view);
};
const line_of = input => input.value.slice(0, input.selectionStart).split('\n').length - 1;
let lines_stepped = 0;
{
  const view = new View(editor, new Element('div'));
  const input = view.input;
  const first = await core.xml();
  const home = async () => { await editor.document_edge(false); await editor.paragraph(1); await view.refresh(); };
  await home();
  // A COMMAND THAT LEFT WHAT THE ENGINE DOES NOT SET is taken back for a
  // page that listens (`on_unset`) as if it had not been given: the
  // document and the selection as they were, and nothing to take again
  {
    const was = JSON.stringify(await editor.selection()), unset = [];
    view.on_unset = told => unset.push(told);
    const done = await view.run(async () => { await editor.insert('x'); throw new Error('the engine did not set the document: status 1\nno rule for it'); }).then(() => view.busy);
    await settle(view);
    check(await core.xml() === first && !await core.can_redo() && JSON.stringify(await editor.selection()) === was && unset.length === 1 && unset[0].back === true && unset[0].messages === 'no rule for it',
      `a command the engine did not set: ${show(unset)}, the selection ${JSON.stringify(await editor.selection())} of ${was}, again ${await core.can_redo()}`);
    // (without a listener it is an error as any other, and nothing is taken back)
    view.on_unset = null;
  }
  let reading = await agree(view, 'at the beginning of the long paragraph');
  const breaks = reading.breaks, text = reading.text;
  check(breaks.length >= 2 && text[breaks[0] - 1] === ' ', `the long paragraph is broken at ${show(breaks)} of ${show(text)}`);
  // a step down is a step into the next line of the text area, a step up into the one before
  const lines = text.split('\n').length;
  for (let i = 1; i < lines; i++) {
    key(view, 'ArrowDown');
    await agree(view, `a step down into line ${i}`);
    check(line_of(input) === i && input.value === text, `after ${i} steps down the caret of the text area is in line ${line_of(input)}`);
    lines_stepped++;
  }
  for (let i = lines - 2; i >= 0; i--) {
    key(view, 'ArrowUp');
    await agree(view, `a step up into line ${i}`);
    check(line_of(input) === i, `stepping up, the caret of the text area is in line ${line_of(input)}, not ${i}`);
    lines_stepped++;
  }
  // the end of a line the page broke at a space: before the space, in its line; a step on is the beginning of the next
  key(view, 'ArrowDown'); key(view, 'End');
  reading = await agree(view, 'at the end of a line the page broke');
  check(reading.start === breaks[0] - 1 && line_of(input) === 1, `the end of a line the page broke is at ${reading.start}, the line ends at ${breaks[0]}`);
  key(view, 'ArrowRight');
  reading = await agree(view, 'a step over the space a line was broken at');
  check(reading.start === breaks[0] + 1 && line_of(input) === 2, `behind the space a line was broken at the caret is at ${reading.start} in line ${line_of(input)}`);
  key(view, 'ArrowLeft');
  reading = await agree(view, 'and back');
  check(reading.start === breaks[0] - 1 && line_of(input) === 1, `back over the space the caret is at ${reading.start}`);
  // typed there, and at the beginning of the next line: in the document where the page shows it, the lines moved with it
  type(view, 'X');
  reading = await agree(view, 'typed at the end of a line the page broke');
  check((await core.xml()).includes('so that theX paragraph'), `typed at the end of a line makes ${(await core.xml()).slice(150, 230)}`);
  key(view, 'z', { ctrlKey: true });
  await home();
  key(view, 'ArrowDown'); key(view, 'ArrowDown'); key(view, 'Home');
  reading = await agree(view, 'at the beginning of the line behind it');
  check(reading.start === breaks[0] + 1, `the beginning of the line behind a broken one is at ${reading.start}`);
  type(view, 'Y'); type(view, 'Z');
  reading = await agree(view, 'typed at the beginning of a line, two characters at once');
  check((await core.xml()).includes('so that the YZparagraph'), `typed at the beginning of a line makes ${(await core.xml()).slice(150, 230)}`);
  key(view, 'z', { ctrlKey: true });
  await settle(view);
  check(await core.xml() === first, 'what was typed at the lines is not taken back');
  // what the browser does on its own over a line: all behind the caret in its line gone (before the space: the space)
  await home();
  key(view, 'ArrowDown'); key(view, 'End');
  await settle(view);
  input.text = text.slice(0, breaks[0] - 1) + text.slice(breaks[0]);
  input.tell('input');
  reading = await agree(view, 'the rest of a line taken by the browser');
  check((await core.xml()).includes('so that theparagraph'), `the rest of a line taken makes ${(await core.xml()).slice(150, 230)}`);
  key(view, 'z', { ctrlKey: true });
  // the line feed of the page itself taken from the text area: nothing of the document goes, and the text area has it again
  await home();
  key(view, 'ArrowDown'); key(view, 'End');
  await settle(view);
  input.text = text.slice(0, breaks[0]) + text.slice(breaks[0] + 1);
  input.setSelectionRange(breaks[0], breaks[0]);
  input.tell('input');
  reading = await agree(view, 'the line feed of the page taken from the text area');
  check(await core.xml() === first && input.value === text, `the line feed of the page taken from the text area: ${show(input.value.slice(breaks[0] - 6, breaks[0] + 6))}`);
  // a line feed that comes in as text is a space
  await home();
  for (let i = 0; i < 5; i++) key(view, 'ArrowRight');
  await settle(view);
  put(input, '\n'); input.tell('input');
  reading = await agree(view, 'a line feed typed as text');
  check((await core.xml()).includes('<p id="p1">Hello , <b>'), `a line feed typed as text makes ${(await core.xml()).slice(60, 110)}`);
  key(view, 'z', { ctrlKey: true });
  // two letters changed places around the caret (a key of the browser's)
  await home();
  for (let i = 0; i < 2; i++) key(view, 'ArrowRight');
  await settle(view);
  input.text = 'Hlelo' + text.slice(5);
  input.setSelectionRange(3, 3);
  input.tell('input');
  reading = await agree(view, 'two letters changed places');
  check((await core.xml()).includes('<p id="p1">Hlelo, <b>') && reading.start === 3, `two letters changed places make ${(await core.xml()).slice(60, 110)}`);
  key(view, 'z', { ctrlKey: true });
  await settle(view);
  check(await core.xml() === first, 'what the browser did on its own is not taken back');
  // a character typed and, before its command has run, the rest of its line taken by the browser: the line's end has moved with what was typed
  const second = text.indexOf('second') + 2;
  await home();
  await tool(view, second);
  type(view, 'x');
  input.text = input.text.slice(0, second + 1) + input.text.slice(breaks[0] + 1);
  input.setSelectionRange(second + 1, second + 1);
  input.tell('input');
  reading = await agree(view, 'a character typed and the rest of its line taken at once');
  check((await core.xml()).includes('A sexparagraph is broken'), `a character typed and the rest of its line taken at once make ${(await core.xml()).slice(100, 170)}`);
  key(view, 'z', { ctrlKey: true }); key(view, 'z', { ctrlKey: true });
  await settle(view);
  check(await core.xml() === first, 'a character typed and the rest of its line taken are not taken back');
  // a selection from the beginning of a line back into the line before it: its anchor stays behind the line feed, where the caret was
  await home();
  key(view, 'ArrowDown'); key(view, 'ArrowDown'); key(view, 'Home');
  for (let i = 0; i < 3; i++) key(view, 'ArrowLeft', { shiftKey: true });
  reading = await agree(view, 'selected from the beginning of a line back into the line before it');
  check(reading.start === breaks[0] - 3 && reading.end === breaks[0] + 1 && reading.backward, `selected from the beginning of a line back into the line before it: ${show([reading.start, reading.end, reading.backward])}, the line ends at ${breaks[0]}`);

  // ---- a selection the text area is given by another hand ----
  // the place a hand's steps reach from the beginning of the paragraph
  const stepped = async count => {
    await home();
    for (let i = 0; i < count; i++) await editor.step(1);
    const place = (await editor.selection()).focus;
    await home();
    return place;
  };
  const focus = async () => (await editor.selection()).focus;
  for (const offset of [9, breaks[0] + 5, breaks[1] + 1, text.length]) {
    const place = await stepped(without({ breaks }, offset));
    await tool(view, offset);
    reading = await agree(view, `the caret of the text area put at ${offset}`);
    check(reading.start === offset && reading.end === offset && show(await focus()) === show(place), `the caret of the text area put at ${offset}: the editor reads ${show([reading.start, reading.end])} at ${show(await focus())}, a hand's steps reach ${show(place)}`);
  }
  // the next line of the text area is the next line of the page
  await home();
  const top = (await editor.caret()).top;
  await tool(view, text.indexOf('\n') + 1 + 4);
  check((await editor.caret()).top > top && line_of(input) === 1, 'the caret of the text area put into its next line is not in the next line of the page');
  // a selection, forward and backward, and over a line the page broke
  await home();
  await tool(view, 3, 7, 'forward');
  reading = await agree(view, 'four characters selected in the text area');
  check(reading.start === 3 && reading.end === 7 && !reading.backward && await editor.copy() === text.slice(3, 7), `selected in the text area [3, 7]: ${show(reading)}, copied ${show(await editor.copy())}`);
  const three = await stepped(3);
  await tool(view, 3, 7, 'backward');
  reading = await agree(view, 'four characters selected backward in the text area');
  check(reading.start === 3 && reading.end === 7 && reading.backward && show(await focus()) === show(three) && await editor.copy() === text.slice(3, 7), `selected backward in the text area: ${show(reading)}`);
  await home();
  await tool(view, breaks[0] - 4, breaks[0] + 5, 'forward', 'select');
  reading = await agree(view, 'a selection over a line the page broke');
  check(reading.start === breaks[0] - 4 && reading.end === breaks[0] + 5 && await editor.copy() === text.slice(breaks[0] - 4, breaks[0]) + text.slice(breaks[0] + 1, breaks[0] + 5),
    `selected over a broken line: ${show(reading)}, copied ${show(await editor.copy())}`);
  // typed over it: the line feed of the page is none of what goes
  type(view, 'W');
  reading = await agree(view, 'typed over a selection that has a broken line in it');
  check((await core.xml()).includes('so that Wgraph is'), `typed over a selection with a broken line in it makes ${(await core.xml()).slice(150, 230)}`);
  key(view, 'z', { ctrlKey: true });
  await settle(view);
  // the same selection told again, and a text that is not the one given: no command
  await home();
  await tool(view, 4);
  input.tell('selectionchange');
  check(view.waiting === 0, 'a selection the text area was given is taken for one of another hand');
  input.text = 'x' + input.text;
  input.setSelectionRange(1, 1);
  input.tell('selectionchange');
  check(view.waiting === 0, 'the selection of a text area whose text has changed is taken before the text is');
  input.text = input.text.slice(1);
  input.setSelectionRange(4, 4);
  // while a command waits the selection is the one the commands leave
  type(view, 'q');
  input.setSelectionRange(0, 0);
  input.tell('selectionchange');
  check(view.waiting === 1, `a selection set while a command waits makes ${view.waiting} commands`);
  reading = await agree(view, 'a selection set while a command waited');
  check(reading.start === 5 && (await core.xml()).includes('<p id="p1">Hellqo, <b>'), `a selection set while a command waited: ${show(reading.start)}, ${(await core.xml()).slice(60, 110)}`);
  key(view, 'z', { ctrlKey: true });
  await settle(view);
  // beyond the text: its end, and its beginning
  check(await editor.select(9999, 9999) && (await editor.reading()).start === text.length, 'an offset beyond the text is not its end');
  check(await editor.select(-3, -3) && (await editor.reading()).start === 0, 'an offset before the text is not its beginning');
  // the caret of the text area moved and a character typed there before the command has run: typed where the caret was put
  await home();
  input.setSelectionRange(9, 9);
  input.tell('selectionchange');
  type(view, 'Q');
  reading = await agree(view, 'the caret of the text area moved and a character typed at once');
  check(reading.start === 10 && (await core.xml()).includes('<p id="p1">Hello, <b>deQar'), `moved and typed at once: ${reading.start}, ${(await core.xml()).slice(60, 110)}`);
  key(view, 'z', { ctrlKey: true });
  await settle(view);
  // while an input method composes the selection of the text area is its own
  await home();
  input.tell('compositionstart');
  input.setSelectionRange(6, 6);
  input.tell('selectionchange');
  check(view.waiting === 0, 'the selection of a text area an input method composes in is taken');
  input.setSelectionRange(0, 0);
  input.tell('compositionend');
  await settle(view);
  // told at the document, as some browsers do: taken for the text area that has the focus, and for no other
  await home();
  input.setSelectionRange(6, 6);
  document.activeElement = null;
  document.tell('selectionchange');
  check(view.waiting === 0, 'a selection told at the document is taken from a text area that has not the focus');
  document.activeElement = input;
  document.tell('selectionchange');
  check(view.waiting === 1, `a selection told at the document for the text area that has the focus makes ${view.waiting} commands`);
  reading = await agree(view, 'a selection told at the document');
  check(reading.start === 6 && reading.end === 6, `a selection told at the document: ${show([reading.start, reading.end])}`);
  // a text area that has not the focus is nobody's to move (a browser puts the selection of one that lost the focus to a
  // click elsewhere back where it was); given the focus again, it has the editor's selection
  await home();
  await tool(view, 6);
  document.activeElement = null;
  input.setSelectionRange(2, 2);
  input.tell('selectionchange');
  input.tell('select');
  check(view.waiting === 0, 'a selection told at a text area that has not the focus is taken');
  await settle(view);
  check((await editor.reading()).start === 6, `a text area without the focus moved the caret to ${(await editor.reading()).start}`);
  document.activeElement = input;
  input.tell('focus');
  await settle(view);
  check(view.waiting === 0 && input.selectionStart === 6 && input.selectionEnd === 6, `a text area that got the focus back has the selection ${show([input.selectionStart, input.selectionEnd])}`);
  input.tell('selectionchange');
  check(view.waiting === 0, 'the selection a text area was given with the focus is taken for one of another hand');
  document.activeElement = null;
  check(await core.xml() === first, 'selections changed the document');
}

// ---- lines the page broke without a space, at a soft hyphen and inside an element that goes as a whole; white space ----
{
  const shy = String.fromCodePoint(0xAD);
  const dtd = '<!ELEMENT form (p+)>\n<!ELEMENT p (#PCDATA|field|br)*>\n<!ELEMENT field (#PCDATA)>\n<!ELEMENT br EMPTY>\n';
  const doc = '<?xml version="1.0"?>\n<!DOCTYPE form SYSTEM "form.dtd">\n<form><p>abcd-efgh-ijkl-mnop-qrst-uvwx-yzab-cdef-ghij-klmn-opqr-stuv</p>'
    + `<p>one two three four five six seven eight nine ten eleven extra${shy}ordinarily${shy}long twelve</p>`
    + '<p>tab\there\nnow</p>'
    + '<p>aaaa bbbb cccc dddd eeee ffff gggg hhhh iiii jjjj kkkk <field>llll mmmm nnnn oooo pppp</field> qqqq</p></form>\n';
  const dsl = `<!DOCTYPE style-sheet PUBLIC "-//James Clark//DTD DSSSL Style Sheet//EN">
<style-sheet>
<style-specification>
<style-specification-body>
(element form
  (make simple-page-sequence
    page-width: 80mm page-height: 120mm
    left-margin: 12mm right-margin: 12mm top-margin: 12mm bottom-margin: 12mm
    font-family-name: "Helvetica" font-size: 10pt line-spacing: 13pt
    (process-children)))
(element p (make paragraph space-after: 5pt (process-children)))
(element br (make paragraph-break))
</style-specification-body>
</style-specification>
</style-sheet>
`;
  const { core: narrow_core, editor: narrow } = await editor_of('form', doc, dtd, dsl, { paragraph: 'p', line_break: 'br' });
  check(await narrow_core.protect(ATOMIC, 'field'), 'the rule of the narrow form is not taken');
  const original = await narrow_core.xml();
  const view = new View(narrow, new Element('div'));
  const input = view.input;
  await narrow.document_edge(false);
  await view.refresh();
  // broken behind a hyphen: one place, the end of a line and the beginning of the next -- the text area says which
  let reading = await agree(view, 'the paragraph broken behind a hyphen');
  const at = reading.breaks[0];
  check(reading.breaks.length === 1 && reading.text[at - 1] === '-' && (await page_lines(narrow_core, narrow)).lines === 2, `the paragraph of hyphens reads ${show(reading)}`);
  const seen = [];
  for (let i = 0; i < 80; i++) {
    key(view, 'ArrowRight');
    reading = await agree(view, `step ${i} through the paragraph of hyphens`);
    if (reading.breaks.length !== 1 || reading.breaks[0] !== at) break;
    seen.push(reading.start);
    const page = await page_lines(narrow_core, narrow);
    check(line_of(input) === page.at, `at ${reading.start} of the paragraph of hyphens the text area's caret is in line ${line_of(input)}, the page's in line ${page.at}`);
  }
  const wanted = [];
  for (let i = 1; i <= 60; i++) if (i !== at + 1) wanted.push(i);
  check(show(seen) === show(wanted), `the caret's offsets through the paragraph of hyphens are ${show(seen)} (the line ends at ${at})`);
  await narrow.document_edge(false);
  await view.refresh();
  key(view, 'End');
  reading = await agree(view, 'the end of the line broken behind a hyphen');
  const end = await narrow.selection();
  check(reading.start === at && line_of(input) === 0, `the end of the line broken behind a hyphen is at ${reading.start}`);
  key(view, 'ArrowDown'); key(view, 'Home');
  reading = await agree(view, 'the beginning of the line behind it');
  check(reading.start === at + 1 && line_of(input) === 1 && show((await narrow.selection()).focus) === show(end.focus), `the beginning of the line behind it is at ${reading.start}, the place ${show((await narrow.selection()).focus)} (the end of the line before: ${show(end.focus)})`);
  // put there by another hand: before the line feed the end of the line, behind it the beginning of the next
  await tool(view, at);
  reading = await agree(view, 'the caret of the text area put before the line feed');
  const before = await narrow.caret();
  await tool(view, at + 1);
  const behind = await narrow.caret();
  check(reading.start === at && before.top < behind.top && before.x > behind.x && (await narrow.reading()).start === at + 1, `put before and behind the line feed the caret is drawn at ${show([before.x, before.top])} and ${show([behind.x, behind.top])}`);
  // typed at either: once in the document, at the one place
  type(view, 'Q');
  await agree(view, 'typed at the beginning of the line behind a hyphen');
  check((await narrow_core.xml()).includes('uvwx-Qyzab'), `typed behind the line feed makes ${(await narrow_core.xml()).slice(0, 60)}`);
  key(view, 'z', { ctrlKey: true });
  await settle(view);

  // a line broken at a soft hyphen goes on in the text area: the word is one word
  key(view, 'ArrowDown', larger);
  reading = await agree(view, 'the paragraph broken at a soft hyphen');
  let page = await page_lines(narrow_core, narrow);
  const text_lines = reading.text.split('\n').length;
  check(page.lines === 3 && text_lines === 2 && reading.text.includes(`extra${shy}ordinarily${shy}long`), `the paragraph with soft hyphens has ${page.lines} lines on the page and reads ${show(reading)}`);
  await narrow.line(1); await narrow.line(1); await narrow.line_edge(false);
  await view.refresh();
  reading = await agree(view, 'the beginning of the line behind a soft hyphen');
  page = await page_lines(narrow_core, narrow);
  check(page.at === 2 && line_of(input) === 1 && reading.text[reading.start - 1] === shy, `at the beginning of the line behind a soft hyphen (line ${page.at} of the page) the text area's caret is in line ${line_of(input)} behind ${show(reading.text[reading.start - 1])}`);
  type(view, 'K');
  await agree(view, 'typed behind a soft hyphen');
  check((await narrow_core.xml()).includes(`${shy}Klong`) || (await narrow_core.xml()).includes(`${shy}Kordinarily`), 'what is typed at the beginning of a line behind a soft hyphen is not behind that hyphen');
  key(view, 'z', { ctrlKey: true });
  await settle(view);

  // white space that is no space in the document is one in the text area, character for character
  await narrow.paragraph(1);
  await view.refresh();
  reading = await agree(view, 'the paragraph with a tab and a line feed');
  const { before: raw_before, behind: raw_behind } = await copied(narrow_core, narrow);
  const raw = raw_before + raw_behind;
  check(/^tab here +now$/.test(reading.text) && reading.breaks.length === 0 && reading.text.length === raw.length && /[\t\n\r]/.test(raw) && reading.text === raw.replace(/[\t\n\r]/g, ' '),
    `a tab and a line feed of the document read ${show(reading.text)}, the document has ${show(raw)}`);
  for (let i = 0; i < 4; i++) key(view, 'ArrowRight');
  await settle(view);
  type(view, 'T');
  await agree(view, 'typed behind a tab');
  check((await narrow_core.xml()).includes('tab\tThere'), 'what is typed behind a tab is not behind it in the document');
  key(view, 'z', { ctrlKey: true });
  await settle(view);

  // an element that goes as a whole over two lines: the line feed is in its text, and it counts as its characters
  await narrow.paragraph(1);
  await view.refresh();
  reading = await agree(view, 'the paragraph with a field over two lines');
  const from = reading.text.indexOf('llll'), to = reading.text.indexOf(' qqqq');
  const inside = reading.breaks.filter(b => b > from && b < to);
  check(reading.breaks.length === 2 && inside.length === 1 && reading.text.slice(from, to).replace('\n', '') === 'llll mmmm nnnn oooo pppp', `the field over two lines reads ${show(reading)}`);
  await tool(view, to);
  reading = await agree(view, 'the caret put behind the field');
  check(reading.start === to, `the caret put behind the field over two lines is at ${reading.start}, not ${to}`);
  // (put into the field: its nearer end)
  await tool(view, from + 3);
  check((await narrow.reading()).start === from, `the caret put into the field near its beginning is at ${(await narrow.reading()).start}, not ${from}`);
  await tool(view, to - 3);
  check((await narrow.reading()).start === to, `the caret put into the field near its end is at ${(await narrow.reading()).start}, not ${to}`);
  // (a little way into it from an end: that end)
  await tool(view, to - 3);
  check((await narrow.reading()).start === to, `the caret put a little way into the field from its end is at ${(await narrow.reading()).start}, not ${to}`);
  await tool(view, from);
  await tool(view, from + 3);
  check((await narrow.reading()).start === from, `the caret put a little way into the field from its beginning is at ${(await narrow.reading()).start}, not ${from}`);
  // (a selection that begins in the field begins before it, and ends where it was to end)
  await tool(view, from + 3, to + 3, 'forward');
  reading = await agree(view, 'a selection from inside the field to behind it');
  check(reading.start === from && reading.end === to + 3 && await narrow.copy() === 'llll mmmm nnnn oooo pppp qq', `selected from inside the field to behind it: ${show([reading.start, reading.end])}, copied ${show(await narrow.copy())}`);
  await tool(view, to);
  // text in the place of the field and of the letter before it: the field as its 24 characters, whatever lines it is on
  check(await narrow.retype(25, 0, 'Z') && (await narrow_core.xml()).includes('kkkkZ qqqq'), `text in the place of a field over two lines makes ${(await narrow_core.xml()).slice(-60)}`);
  check(await narrow.undo() && await narrow_core.xml() === original, 'text in the place of a field is not one thing to take back');
  await view.refresh();
  // through the text area: its line feed in the field is none of the characters counted
  await tool(view, to);
  put(input, 'V', { before: to - from }); input.tell('input');
  await agree(view, 'the field typed over in the text area');
  check((await narrow_core.xml()).includes('kkkk V qqqq'), `the field typed over in the text area makes ${(await narrow_core.xml()).slice(-60)}`);
  key(view, 'z', { ctrlKey: true });
  await settle(view);
  check(await narrow_core.xml() === original, 'the narrow form is not what it was');
}

// ---- without a pointer: the menu of a misspelled word; and a misspelled word said ----
let sayings = 0;
{
  const { core: spelled_core, editor: spelled } = await editor_of('letter', letter, readFileSync(join(data, 'letter.dtd')), readFileSync(join(data, 'letter.dsl')), handles,
    { '/work/letter.aff': readFileSync(join(data, 'letter.aff')), '/work/letter.dic': readFileSync(join(data, 'letter.dic')) });
  check(await spelled.dictionary('letter.aff', 'letter.dic') === 0, 'the dictionary of the letter is not read');
  const said = [];
  const view = new View(spelled, new Element('div'), { announce: (kind, details) => { said.push([kind, details]); return kind === 'misspelled' ? `wrong ${details.word}` : kind; } });
  const input = view.input;
  const asked = [];
  view.on_misspelled = found => asked.push(found);
  await spelled.document_edge(false);
  await spelled.paragraph(1);
  await view.refresh();
  for (let i = 0; i < 7; i++) key(view, 'ArrowRight');
  await settle(view);
  check(said.length === 0 && view.spoken === null, `in a text like any other the view says ${show(said)}`);
  // a word typed: said when it has become a misspelled word, and once
  for (const character of 'wrnog') { type(view, character); await settle(view); }
  check(said.length === 0 && view.wrong.length === 0, `while a word is typed the view says ${show(said)}`);
  type(view, ' ');
  await settle(view);
  check(view.wrong.length === 1 && said.length === 1 && said[0][0] === 'misspelled' && said[0][1].word === 'wrnog' && view.spoken?.textContent === 'wrong wrnog' && view.spoken.parentNode === view.live,
    `a misspelled word typed: the view says ${show(said)} (${show(view.spoken?.textContent)}), ${view.wrong.length} words are marked`);
  let spoken = view.spoken;
  type(view, 'a');
  await settle(view);
  key(view, 'Backspace');
  await settle(view);
  check(said.length === 1 && view.spoken === spoken, `typing on behind a misspelled word the view says ${show(said.slice(1))}`);
  // the caret back in the word: said, and not again for every place in it
  key(view, 'ArrowLeft');
  await settle(view);
  check(said.length === 2 && said[1][0] === 'misspelled' && said[1][1].word === 'wrnog' && view.spoken !== spoken && view.spoken.textContent === 'wrong wrnog' && spoken.parentNode === null,
    `the caret at the end of a misspelled word: the view says ${show(said.slice(1))}`);
  key(view, 'ArrowLeft'); key(view, 'ArrowLeft');
  await settle(view);
  check(said.length === 2, `the caret going on in a misspelled word: the view says ${show(said.slice(2))}`);
  const standing = await spelled.standing();
  check(standing.misspelled?.word === 'wrnog' && standing.misspelled.start === 7 && standing.page === 0 && standing.pages === spelled.description.pages.length && !standing.locked && standing.atom === null
    && standing.paragraph === await spelled_core.block_of((await spelled.selection()).focus.holder), `in a misspelled word the caret stands ${show(standing)}`);
  // the menu key: the word the caret is in, selected, with what might be meant and where the caret is
  check(key(view, 'ContextMenu'), 'the menu key in a misspelled word is not the view\'s');
  await settle(view);
  check(asked.length === 1 && asked[0].word === 'wrnog' && asked[0].suggestions[0] === 'wrong' && asked[0].keyboard === true && typeof asked[0].x === 'number' && await spelled.copy() === 'wrnog',
    `the menu key in a misspelled word asks ${show(asked)}, selected is ${show(await spelled.copy())}`);
  await agree(view, 'the misspelled word selected by the menu key');
  // what the browser asks for behind that key is the view's, and asks nothing more
  check(input.tell('contextmenu'), 'the browser\'s menu behind the menu key is not prevented');
  await settle(view);
  check(asked.length === 1, `behind the menu key the word is asked for ${asked.length} times`);
  // asked for by the browser alone
  check(input.tell('contextmenu'), 'the browser\'s menu at a misspelled word is not the view\'s');
  await settle(view);
  check(asked.length === 2 && asked[1].word === 'wrnog', `the browser's menu at a misspelled word asks ${show(asked.slice(1))}`);
  // Shift+F10 -- and F10 alone is nobody's here
  check(key(view, 'F10', { shiftKey: true }), 'Shift+F10 in a misspelled word is not the view\'s');
  await settle(view);
  check(asked.length === 3 && asked[2].keyboard === true, `Shift+F10 in a misspelled word asks ${show(asked.slice(2))}`);
  check(!key(view, 'F10') && !key(view, 'F8'), 'the F10 key or the F8 key alone is taken');
  await settle(view);
  check(asked.length === 3 && !input.tell('keyup'), `the F10 key alone asks ${show(asked.slice(3))}`);
  // where no misspelled word is, the keys are the browser's
  key(view, 'Home');
  await settle(view);
  check(!key(view, 'ContextMenu') && !input.tell('contextmenu') && !key(view, 'F10', { shiftKey: true }), 'the menu keys are taken where no misspelled word is');
  await settle(view);
  check(asked.length === 3, 'a menu is asked for where no misspelled word is');
  // a suggestion in its place; with nobody to tell, the keys are the browser's
  for (let i = 0; i < 9; i++) key(view, 'ArrowRight');
  await settle(view);
  // (the caret has come into the word once more: said once more)
  check(said.length === 3 && said[2][1].word === 'wrnog', `the caret back in the misspelled word: the view says ${show(said.slice(2))}`);
  check(key(view, 'ContextMenu') && (await settle(view), asked.length === 4), 'the menu key asks nothing after the caret came back into the word');
  // the key twice before the word is found: asked for once
  check(key(view, 'ContextMenu') && key(view, 'ContextMenu') && (await settle(view), asked.length === 5), `the menu key pressed twice at once asks ${asked.length - 4} times`);
  await view.run(() => spelled.correct('wrong'));
  check((await spelled_core.xml()).includes('<p id="p1">Hello, wrong <b>dear') && view.wrong.length === 0 && said.length === 3, `the suggestion in the place of the word: ${(await spelled_core.xml()).slice(60, 110)}, said ${show(said.slice(3))}`);
  await spelled.undo();
  await view.refresh();
  view.on_misspelled = null;
  key(view, 'ArrowLeft');
  await settle(view);
  check(view.wrong.length === 1 && !key(view, 'ContextMenu') && !input.tell('contextmenu'), 'the menu keys are taken with nobody to tell');
  // out of the misspelled word to its right: it was said when the caret came into it, and is not said again behind it
  await spelled.document_edge(false);
  await spelled.paragraph(1);
  for (let i = 0; i < 12; i++) await spelled.step(1);
  await view.refresh();
  let count = said.length;
  check(said[count - 1][1].word === 'wrnog' && (await spelled.standing()).misspelled?.word === 'wrnog', `at the end of the misspelled word the view has said ${show(said[count - 1])}`);
  key(view, 'ArrowRight'); key(view, 'ArrowRight');
  await settle(view);
  check(said.length === count && (await spelled.standing()).wrong_before?.word === 'wrnog', `behind a misspelled word the caret came out of the view says ${show(said.slice(count))}`);
  // a misspelled word typed before another one of the paragraph: the one that was typed is said
  await spelled.document_edge(false);
  await spelled.paragraph(1);
  await view.refresh();
  count = said.length;
  for (const character of 'qqz') { type(view, character); await settle(view); }
  type(view, ' ');
  await settle(view);
  check(view.wrong.length === 2 && said.length === count + 1 && said[count][1].word === 'qqz', `a misspelled word typed before another one: the view says ${show(said.slice(count))}, ${view.wrong.length} words are marked`);
  sayings += said.length;
}

// ---- without a pointer: an element that goes as a whole; what is said of locked parts, such elements and pages ----
{
  const dtd = '<!ELEMENT sheet (fixed, p+)>\n<!ELEMENT fixed (#PCDATA|field)*>\n<!ELEMENT p (#PCDATA|field)*>\n'
    + '<!ELEMENT field (#PCDATA)>\n<!ATTLIST field name CDATA #REQUIRED kind CDATA #IMPLIED>\n';
  const doc = '<?xml version="1.0"?>\n<!DOCTYPE sheet SYSTEM "sheet.dtd">\n'
    + '<sheet><fixed>To <field name="who">someone</field>.</fixed><p><field name="a">one</field><field name="b">two</field> end</p>'
    + '<p>Dear <field name="name" kind="k">reader</field>, hello.</p>' + Array.from({ length: 14 }, (_, i) => `<p>line ${i}</p>`).join('') + '</sheet>\n';
  const dsl = `<!DOCTYPE style-sheet PUBLIC "-//James Clark//DTD DSSSL Style Sheet//EN">
<style-sheet>
<style-specification>
<style-specification-body>
(element sheet
  (make simple-page-sequence
    page-width: 120mm page-height: 90mm
    left-margin: 12mm right-margin: 12mm top-margin: 12mm bottom-margin: 12mm
    font-family-name: "Helvetica" font-size: 10pt line-spacing: 13pt
    (process-children)))
(element fixed (make paragraph space-after: 5pt (process-children)))
(element p (make paragraph space-after: 5pt (process-children)))
</style-specification-body>
</style-specification>
</style-sheet>
`;
  const { core: sheet_core, editor: sheet } = await editor_of('sheet', doc, dtd, dsl, { paragraph: 'p' });
  check(await sheet_core.protect(LOCKED, 'fixed') && await sheet_core.protect(ATOMIC, 'field') && sheet.description.pages.length === 2, `the sheet has ${sheet.description.pages.length} pages`);
  await sheet.set();
  const original = await sheet_core.xml();
  const said = [];
  const words = (kind, details) => (kind === 'atom' ? `${details.selected ? 'chosen ' : ''}${details.attributes.name}=${details.text}` : kind === 'page' ? `page ${details.page}/${details.pages}` : kind);
  const view = new View(sheet, new Element('div'), { announce: (kind, details) => { said.push([kind, details]); return words(kind, details); } });
  const input = view.input;
  const asked = [];
  view.on_atom = found => asked.push(found);
  const name_of = async node => (await sheet.attributes_of(node)).find(a => a.name === 'name').value;
  // opened in the locked part: that is said, the page is not
  await sheet.document_edge(false);
  await view.refresh();
  check(show(said.map(s => s[0])) === show(['locked']) && view.spoken.textContent === 'locked' && (await sheet.standing()).locked, `opened in a locked part the view says ${show(said)}`);
  // at an element that goes as a whole: what it is and says, once
  key(view, 'ArrowRight'); key(view, 'ArrowRight');
  await settle(view);
  check(said.length === 1, `in the locked part the view says ${show(said.slice(1))}`);
  key(view, 'ArrowRight');
  await settle(view);
  check(said.length === 2 && said[1][0] === 'atom' && said[1][1].name === 'field' && said[1][1].text === 'someone' && show(said[1][1].attributes) === show({ name: 'who' }) && said[1][1].selected === false
    && await sheet_core.name(said[1][1].node) === 'field' && view.spoken.textContent === 'who=someone', `before a field the view says ${show(said.slice(1))}`);
  let spoken = view.spoken;
  await view.refresh();
  check(said.length === 2 && view.spoken === spoken, `brought up to date before a field the view says ${show(said.slice(2))}`);
  key(view, 'ArrowRight');
  await settle(view);
  check(said.length === 2 && view.spoken === spoken, `behind the field the view says ${show(said.slice(2))}`);
  // back before it: said again, in an element of its own
  key(view, 'ArrowLeft');
  await settle(view);
  check(said.length === 3 && view.spoken !== spoken && view.spoken.textContent === 'who=someone' && spoken.parentNode === null && view.spoken.parentNode === view.live, `back before the field the view says ${show(said.slice(2))}`);
  // F2: the field is selected, and whoever shows the editor is told
  check(key(view, 'F2'), 'the F2 key is not the view\'s');
  await settle(view);
  let reading = await agree(view, 'a field asked for by the F2 key');
  check(asked.length === 1 && await name_of(asked[0].node) === 'who' && asked[0].keyboard === true && typeof asked[0].y === 'number' && reading.start === 3 && reading.end === 10,
    `the F2 key before a field asks ${show(asked)}, selected is ${show([reading.start, reading.end])}`);
  check(said.length === 4 && said[3][1].selected === true && view.spoken.textContent === 'chosen who=someone', `a field selected: the view says ${show(said.slice(3))}`);
  // out of the locked part, to a paragraph that begins with a field: both said at once
  key(view, 'ArrowLeft'); key(view, 'ArrowLeft'); key(view, 'ArrowLeft'); key(view, 'ArrowLeft');
  await settle(view);
  const before = said.length;
  key(view, 'ArrowDown');
  await settle(view);
  check(show(said.slice(before).map(s => s[0])) === show(['unlocked', 'atom']) && view.spoken.textContent === 'unlocked, a=one', `into a paragraph that begins with a field the view says ${show(said.slice(before))} (${show(view.spoken.textContent)})`);
  // two fields one behind the other: between them the one behind the caret
  key(view, 'ArrowRight');
  await settle(view);
  check(said.length === before + 3 && view.spoken.textContent === 'b=two', `between two fields the view says ${show(view.spoken.textContent)}`);
  check(key(view, 'F2') && (await settle(view), asked.length === 2 && await name_of(asked[1].node) === 'b'), `the F2 key between two fields asks ${show(asked.slice(1))}`);
  key(view, 'ArrowRight');
  await settle(view);
  // behind the last field: the one before the caret; Alt+Enter is the same key
  check(key(view, 'Enter', { altKey: true }) && (await settle(view), asked.length === 3 && await name_of(asked[2].node) === 'b'), `Alt+Enter behind a field asks ${show(asked.slice(2))}`);
  // selected by the keys of a hand, and asked for then
  key(view, 'Home'); key(view, 'ArrowRight', { shiftKey: true });
  await settle(view);
  check(view.spoken.textContent === 'chosen a=one', `a field selected by keys: the view says ${show(view.spoken.textContent)}`);
  check(key(view, 'F2') && (await settle(view), asked.length === 4 && await name_of(asked[3].node) === 'a'), `the F2 key on a selected field asks ${show(asked.slice(3))}`);
  // where no such element is the key is taken and asks nothing; the caret stays
  key(view, 'End');
  await settle(view);
  reading = await agree(view, 'at the end of the paragraph with two fields');
  check(key(view, 'F2') && (await settle(view), asked.length === 4) && show(await sheet.reading()) === show(reading), 'the F2 key where no field is asks for one, or moves the caret');
  // a selection of text, and one that ends right behind a field: none is asked for
  key(view, 'ArrowLeft', { shiftKey: true }); key(view, 'ArrowLeft', { shiftKey: true });
  await settle(view);
  check(key(view, 'F2') && (await settle(view), asked.length === 4), 'the F2 key on a selection of text asks for a field');
  key(view, 'ArrowLeft', { shiftKey: true }); key(view, 'ArrowLeft', { shiftKey: true });
  await settle(view);
  check(await sheet.copy() === ' end' && key(view, 'F2') && (await settle(view), asked.length === 4), `the F2 key on a selection of text behind a field (${show(await sheet.copy())}) asks for the field`);
  // the Enter key alone is the Enter key, and the F8 and F10 keys are nobody's here
  key(view, 'Home');
  await settle(view);
  check(!key(view, 'F8') && !key(view, 'F10') && (await settle(view), asked.length === 4), 'the F8 key or the F10 key before a field is taken');
  check(key(view, 'Enter') && (await settle(view), asked.length === 4) && await sheet_core.xml() !== original, 'the Enter key before a field asks for it');
  key(view, 'z', { ctrlKey: true });
  await settle(view);
  check(await sheet_core.xml() === original, 'the keys that ask changed the sheet');

  // text in the place of characters over a field: the field is as many characters as it says, and goes as a whole or not at all
  // (the caret after so many steps into the third paragraph: 5 before its field, 6 behind it)
  const into = async steps => {
    await sheet.document_edge(false);
    await sheet.paragraph(1); await sheet.paragraph(1);
    for (let i = 0; i < steps; i++) await sheet.step(1);
    await view.refresh();
  };
  await into(6);
  reading = await agree(view, 'behind the field of the third paragraph');
  check(reading.text === 'Dear reader, hello.' && reading.start === 11, `behind the field: ${show(reading)}`);
  check(!await sheet.retype(3, 0, 'X') && await sheet_core.xml() === original && show(await sheet.reading()) === show(reading), 'text in the place of a part of a field is taken');
  check(await sheet.retype(6, 0, 'X') && (await sheet_core.xml()).includes('<p>Dear X, hello.</p>'), `text in the place of a field makes ${(await sheet_core.xml()).slice(140, 200)}`);
  check(await sheet.undo() && await sheet_core.xml() === original, 'text in the place of a field is not one thing to take back');
  await into(6);
  check(await sheet.retype(7, 1, '') && (await sheet_core.xml()).includes('<p>Dear hello.</p>'), `a field, the character before it and the one behind it gone: ${(await sheet_core.xml()).slice(140, 200)}`);
  check(await sheet.undo() && await sheet_core.xml() === original, 'a field gone with its neighbours is not one thing to take back');
  await into(5);
  check(!await sheet.retype(0, 2, '') && await sheet_core.xml() === original, 'the first characters of a field are taken');
  // (and never out of the paragraph)
  await into(1);
  reading = await sheet.reading();
  check(!await sheet.retype(3, 0, 'X') && await sheet_core.xml() === original && show(await sheet.reading()) === show(reading), 'characters of the paragraph before are taken');
  check(!await sheet.retype(0, 30, '') && await sheet_core.xml() === original && show(await sheet.reading()) === show(reading), 'characters of the paragraph behind are taken');
  await into(5);
  check(await sheet.retype(0, 6, '') && (await sheet_core.xml()).includes('<p>Dear , hello.</p>') && await sheet.undo(), `a field behind the caret gone: ${(await sheet_core.xml()).slice(140, 200)}`);
  // through the text area: the last letter of the field changed (a key held behind it) is refused, and the text area has the field again
  await into(6);
  const given = input.given;
  put(input, 'x', { before: 1 }); input.tell('input');
  reading = await agree(view, 'the last letter of a field changed in the text area');
  check(reading.text === 'Dear reader, hello.' && input.given === given + 1 && await sheet_core.xml() === original, `the last letter of a field changed in the text area: ${show(input.value)}`);
  // and the whole field typed over there
  put(input, 'you', { before: 6 }); input.tell('input');
  await agree(view, 'a field typed over in the text area');
  check((await sheet_core.xml()).includes('<p>Dear you, hello.</p>'), `a field typed over in the text area makes ${(await sheet_core.xml()).slice(140, 200)}`);
  key(view, 'z', { ctrlKey: true });
  await settle(view);
  check(await sheet_core.xml() === original, 'the sheet is not what it was');

  // another page: said when the caret comes to it
  const count = said.length;
  let pages = 0;
  for (let i = 0; i < 14; i++) {
    key(view, 'ArrowDown');
    await settle(view);
    if ((await sheet.caret()).page === 1) break;
  }
  check(show(said.slice(count)) === show([['page', { page: 2, pages: 2 }]]) && view.spoken.textContent === 'page 2/2', `down to the second page the view says ${show(said.slice(count))}`);
  key(view, 'ArrowDown');
  await settle(view);
  check(said.length === count + 1, `further down the second page the view says ${show(said.slice(count + 1))}`);
  key(view, 'ArrowUp'); key(view, 'ArrowUp');
  await settle(view);
  check(show(said.slice(count + 1)) === show([['page', { page: 1, pages: 2 }]]), `back up to the first page the view says ${show(said.slice(count + 1))}`);
  pages = said.filter(s => s[0] === 'page').length;
  check(pages === 2, `${pages} pages said`);
  sayings += said.length;
  // with nobody to tell, the F2 key is the browser's
  view.on_atom = null;
  check(!key(view, 'F2') && (await settle(view), asked.length === 4), 'the F2 key is taken with nobody to tell');

  // a kind that is given no text is not said; with no one to make texts nothing is; and the words of the view itself
  const quiet = new View(sheet, new Element('div'), { announce: kind => (kind === 'locked' ? '' : kind) });
  await sheet.document_edge(false);
  await quiet.refresh();
  check(quiet.spoken === null, `a kind without a text is said as ${show(quiet.spoken?.textContent)}`);
  key(quiet, 'ArrowRight'); key(quiet, 'ArrowRight'); key(quiet, 'ArrowRight');
  await settle(quiet);
  check(quiet.spoken?.textContent === 'atom', `behind a kind without a text the view says ${show(quiet.spoken?.textContent)}`);
  const silent = new View(sheet, new Element('div'), { announce: null });
  await silent.refresh();
  key(silent, 'ArrowDown');
  await settle(silent);
  check(silent.spoken === null, `a view that is to say nothing says ${show(silent.spoken?.textContent)}`);
  const plain_view = new View(sheet, new Element('div'));
  await sheet.document_edge(false);
  await plain_view.refresh();
  check(plain_view.spoken?.textContent === 'Locked', `a view with its own words says ${show(plain_view.spoken?.textContent)} in a locked part`);
  check(announced('page', { page: 2, pages: 5 }) === 'Page 2 of 5' && announced('locked', {}) === 'Locked' && announced('unlocked', {}) === 'Not locked'
    && announced('atom', { name: 'field', text: 'x y', selected: false }) === 'field: x y' && announced('atom', { name: 'field', text: 'x', selected: true }) === 'field selected: x'
    && announced('misspelled', { word: 'wrnog' }) === 'Misspelled: wrnog' && announced('other', {}) === '', 'the words of the view are not what they were');
}

if (failures.length > 0) {
  for (const f of failures) console.log('dazy-reading: FAIL ' + f);
  process.exit(1);
}
console.log(`dazy-reading: PASS (${checks} checks: the caret's paragraph read at ${places} places of the letter, ${read.length} paragraphs, ${broken} lines the page broke; ` +
  'selections, what a text area was changed by, text in the place of characters, and the view over a text area: keys, typing, an input method, the clipboard, a field, a locked part; ' +
  `${lines_stepped} steps up and down through the lines, selections given by another hand, the menu of a misspelled word and a field without a pointer, ${sayings} things said in words)`);
