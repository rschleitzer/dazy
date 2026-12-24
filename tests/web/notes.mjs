// tests/web/notes.mjs -- footnotes that stand at the foot of their pages
// are edited there.
//
//   node notes.mjs <core-dir> <engine-dir> <data-dir>
//
// The book of DocBook's shape with five footnotes (tests/web/noted.mjs),
// set by a stylesheet that makes a page-footnote of each: the engine puts
// what they hold at the foot of the page they are called on, one of them
// over two pages, and says with a page which of its lines are a
// footnote's and where each is called. Held here, with an engine that
// keeps what it made, once as a host has the editor and once with every
// place its own (`exact`):
//  - the lines of a footnote are a flow of their own: a click in one puts
//    the caret into its paragraph, what is typed stands there, at the foot
//    of the page;
//  - on a walk through the whole document, step by step, the caret is at
//    the foot of a page exactly where its place is in a footnote -- the
//    place behind a footnote is in the line that calls it, and what is
//    typed there is text of that line;
//  - what is selected is shown as the document has it: in a footnote,
//    over a footnote from text to text, from text into a footnote and out
//    of one; the frame of a footnote that goes over two pages, and of the
//    paragraph that calls it;
//  - a place between the paragraphs of a footnote is among its lines;
//  - a footnote comes in empty with its caret at the foot of the page, is
//    typed into, and goes; text typed above a call takes the footnote to
//    the next page with its line.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, relative, dirname } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const [core_dir, engine_dir, root] = process.argv.slice(2, 5).map(p => resolve(p));
if (!root) {
  console.log('usage: node notes.mjs <core-dir> <engine-dir> <data-dir>');
  process.exit(2);
}
const load = (dir, name) => import(pathToFileURL(join(dir, name)).href);
const { Core } = await load(core_dir, 'core.mjs');
const core_wasi = await load(core_dir, 'wasi.mjs');
const { Session } = await load(engine_dir, 'engine.mjs');
const engine_wasi = await load(engine_dir, 'wasi.mjs');
const { Editor, prolog_of } = await load(core_dir, 'editor.mjs');
const { noted, at_the_foot, NO_FOOT } = await load(dirname(fileURLToPath(import.meta.url)), 'noted.mjs');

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
const { document: source, calls } = noted(files);
const core_module = await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm')));
const engine_module = await WebAssembly.compile(readFileSync(join(engine_dir, 'engine.wasm')));

let walked = 0, at_foot = 0;
async function round(exact) {
  const what = exact ? 'every place its own' : 'as a host has it';
  const core = new Core(core_module, { cwd: '/work', files: new core_wasi.MemoryFiles(files) });
  const engine = new Session(engine_module, { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work', files: new engine_wasi.MemoryFiles(files) });
  const editor = new Editor({ core, engine, prolog: prolog_of(source), stylesheet: 'notes.dsl', declaration: 'xml.dcl', exact });
  const opened = await editor.open('docbook.xml');
  if (opened.status !== 0) { check(false, `${what}: docbook.xml is not opened: status ${opened.status}\n${opened.messages}`); return; }
  const g = () => editor.geometry;
  const path = async () => (await editor.path()).map(e => e.name).join('/');
  // where the footnotes of a page begin (Infinity: it has none), and
  // whether a caret is among them
  const foot = page => { const notes = editor.description.pages[page]?.notes; return notes ? notes[0][2] : Infinity; };
  // (a place between elements above a footnote's first line is in the
  // white over it, under the separator)
  const low = caret => caret !== null && caret.top >= foot(caret.page) - (caret.between ? 4000 : 1);
  const state = async () => { const caret = await editor.caret(), p = await path(); return { caret, path: p, noted: p.includes('/footnote'), low: low(caret) }; };
  const text_of = async name => (await core.xml()).split(`<${name}>`).length - 1;

  // ---- what the pages say ----
  await editor.fresh();
  const pages = editor.description.pages;
  // (an engine that sets a footnote where it is called: nothing of this
  // can be held)
  if (!at_the_foot(pages, engine_dir)) { console.log(`dazy-notes: SKIPPED: ${NO_FOOT} (one built from a dazzle of 2026-12-24 or newer does)`); process.exit(0); }
  const first_notes = [...g().notes.keys()];
  check(first_notes.length === calls && pages.filter(p => p.notes).length >= 4 && pages.some(p => !p.notes),
    `${what}: ${first_notes.length} footnotes at the foot of ${pages.filter(p => p.notes).length} of ${pages.length} pages`);
  let parted = -1;
  for (const [note, lines] of g().notes) {
    const on = [...new Set(lines.map(l => g().lines[l].page))];
    if (on.length > 1) parted = note;
    const call = g().call(note), called = call ? g().lines[call.line] : null;
    check(called && called.note === undefined && called.page === on[0] && called.top < foot(on[0]),
      `${what}: the footnote of element ${note} is called in a line of the text of the page it begins on (${JSON.stringify(call)})`);
    check(lines.every(l => g().lines[l].top >= foot(g().lines[l].page)), `${what}: the lines of the footnote of element ${note} are at the foot of their pages`);
  }
  check(parted >= 0, `${what}: a footnote goes over two pages`);

  // ---- up and down go by the flow, and the end of the document is the end of its text ----
  {
    let across = 0, held = true, out = true;
    for (const [note, lines] of g().notes) {
      const call = g().call(note), first = lines[0], last = lines[lines.length - 1], x = g().lines[first].x + 1000;
      // (the last line of the text over the footnotes of that page: down from it is text again, or nothing)
      const page = g().lines[first].page;
      let text = -1;
      g().lines.forEach((l, i) => { if (l.page === page && l.note === undefined && l.runs.length > 0) text = i; });
      const under = text >= 0 ? g().line_vertical(text, 1, x) : -1;
      if (under >= 0) across++;
      if (under >= 0 && g().lines[under].note !== undefined) held = false;
      // (out of a footnote as the document goes on: up to the line that calls it, down to the line under that)
      // (but among cells side by side, where the line is the one of the cell the column is in)
      const next = g().line_on(call.line, 1), rowed = l => l >= 0 && g().row_of.has(g().lines[l].paragraph);
      if (!rowed(call.line) && g().line_vertical(first, -1, x) !== call.line) out = false;
      if (!rowed(next) && g().line_vertical(last, 1, x) !== next) out = false;
    }
    check(held && across > 0, `${what}: a line down from the last line of the text of a page is the text of the next page, not the footnotes under it (${across} pages)`);
    check(out, `${what}: a line up from the first line of a footnote is the line that calls it, a line down from its last the line under that`);
    const tail = g().lines[g().lines.length - 1];
    await editor.document_edge(true);
    const end = await state();
    check(!end.noted && !end.low, `${what}: the end of the document is the end of its text${tail.note !== undefined ? ', though a footnote stands under it on the last page' : ''}: ${JSON.stringify(end)}`);
    await editor.document_edge(false);
    check(!(await state()).noted, `${what}: and its beginning the beginning`);
  }

  // ---- a click in a footnote, and what is typed there ----
  for (const [note, lines] of [...g().notes]) {
    const line = g().lines[lines[0]];
    const clicked = await editor.click(line.page, line.x + Math.floor(line.width / 2), line.top + line.height / 2);
    const there = await state();
    check(clicked && there.noted && there.low && there.caret.page === line.page && there.caret.top === line.top, `${what}: a click in the footnote of element ${note} is in it: ${JSON.stringify(there)}`);
    const before = await core.xml();
    check(await editor.insert('Q') && await editor.insert('q'), `${what}: typed into the footnote of element ${note}`);
    const typed = await state(), now = await core.xml();
    check(typed.noted && typed.low && typed.caret.x > there.caret.x && /<footnote><para>[^<]*Qq/.test(now) && now.length === before.length + 2,
      `${what}: what is typed there stands in the footnote, at the foot of the page: ${JSON.stringify(typed)}`);
    check(g().notes.has(note) && g().lines[g().notes.get(note)[0]].runs.length > 0, `${what}: the footnote of element ${note} is where it was after the keys`);
    await editor.undo();
    if (await core.xml() !== before) await editor.undo();
    check(await core.xml() === before, `${what}: the keys are taken back`);
  }

  // ---- a walk through the whole document ----
  // (from the first place on: a place in a footnote shows at the foot of
  // a page, every other in the text over it)
  {
    await editor.go_to(await core.element_node(1));
    let steps = 0, wrong = 0, low_seen = 0, entered = 0, was = false, first_wrong = '';
    for (; steps < 20000; steps++) {
      const there = await state();
      if (there.caret) {
        if (there.noted !== there.low) { wrong++; first_wrong ||= JSON.stringify(there); }
        if (there.low) low_seen++;
        if (there.noted && !was) entered++;
        was = there.noted;
      }
      if (!await editor.step(1)) break;
    }
    walked += steps; at_foot += low_seen;
    check(steps > 2000 && steps < 20000, `${what}: the walk went through the document (${steps} steps)`);
    check(wrong === 0, `${what}: ${wrong} of ${steps} places on the walk are shown in the wrong flow, the first ${first_wrong}`);
    check(entered === calls && low_seen > 1000, `${what}: the walk went through ${entered} footnotes, ${low_seen} places at the foot of a page`);
    // ... and back
    let back = 0, wrong_back = 0;
    for (; back < 20000; back++) {
      const there = await state();
      if (there.caret && there.noted !== there.low) wrong_back++;
      if (!await editor.step(-1)) break;
    }
    check(wrong_back === 0 && Math.abs(back - steps) <= 8, `${what}: back the same way (${back} steps for ${steps}, ${wrong_back} places in the wrong flow)`);
  }

  // ---- behind a footnote, and before it ----
  {
    const note = first_notes[0], lines = g().notes.get(note), line = g().lines[lines[0]];
    await editor.click(line.page, line.x + Math.floor(line.width / 2), line.top + line.height / 2);
    await editor.line_edge(true);
    const end = await state();
    let steps = 0;
    do { await editor.step(1); steps++; } while ((await state()).noted && steps < 4);
    const behind = await state(), call = g().call(note), called = g().lines[call.line];
    check(end.noted && end.low && !behind.noted && !behind.low && behind.caret.top === called.top && behind.caret.x >= call.x - 1,
      `${what}: a step from the end of a footnote goes to behind where it is called: ${JSON.stringify(behind)}`);
    const before = await core.xml();
    check(await editor.insert('Z'), `${what}: text is typed behind a footnote`);
    const now = await core.xml();
    check(now.includes('</para></footnote>Z,') && !(await state()).low, `${what}: it is text of the line that calls the footnote`);
    await editor.undo();
    check(await core.xml() === before, `${what}: taken back`);
    // a click at the call: before it and behind it, both in the line
    const clicked_before = await editor.click(called.page, call.x - 1500, called.top + called.height / 2), left = await state();
    const clicked_behind = await editor.click(called.page, call.x + 300, called.top + called.height / 2), right = await state();
    check(clicked_before && clicked_behind && !left.noted && !left.low && !right.noted && !right.low && left.caret.x < right.caret.x,
      `${what}: a click at the call of a footnote is in the line: ${JSON.stringify([left, right])}`);
    // from the beginning of the footnote a step back: before the call
    await editor.click(line.page, line.x + Math.floor(line.width / 2), line.top + line.height / 2);
    await editor.line_edge(false);
    const begin = await state();
    steps = 0;
    do { await editor.step(-1); steps++; } while ((await state()).noted && steps < 4);
    const ahead = await state();
    check(begin.noted && begin.low && !ahead.noted && !ahead.low && ahead.caret.top === called.top && ahead.caret.x < call.x,
      `${what}: a step from the beginning of a footnote goes to before where it is called: ${JSON.stringify(ahead)}`);
  }

  // ---- what is selected ----
  {
    const note = first_notes[0], lines = () => g().notes.get(note), line = () => g().lines[lines()[0]];
    const call = g().call(note), called = g().lines[call.line];
    const in_foot = box => box.top >= foot(box.page), in_line = box => box.top === called.top && box.page === called.page;
    // in a footnote
    await editor.click(line().page, line().x + Math.floor(line().width / 2), line().top + line().height / 2);
    for (let i = 0; i < 5; i++) await editor.step(1, { extend: true });
    let boxes = await editor.selection_boxes();
    check(boxes.length === 1 && in_foot(boxes[0]) && boxes[0].width > 0, `${what}: a selection in a footnote: ${JSON.stringify(boxes)}`);
    // from the text over the whole footnote into the text
    await editor.click(called.page, call.x - 1500, called.top + called.height / 2);
    await editor.step(-1); await editor.step(-1);
    const from = await editor.selection();
    await editor.click(called.page, call.x + 300, called.top + called.height / 2);
    await editor.step(1); await editor.step(1);
    const to = await editor.selection();
    await core.keep(0, from.focus.holder, from.focus.at, true);
    boxes = await editor.selection_boxes();
    const selected = await core.selected_text();
    const whole = boxes.filter(in_foot), up = boxes.filter(in_line), foot_line = line();
    check(selected.includes('The first footnote, of a few words.') && up.length === 1 && whole.length === 1 && boxes.length === 2
      && whole[0].top === foot_line.top && whole[0].x <= g().line_start(lines()[0]).x && whole[0].x + whole[0].width >= g().line_end(lines()[0]).x
      && up[0].x < call.x && up[0].x + up[0].width > call.x,
      `${what}: a selection over a footnote, from text to text, shows the footnote whole: ${JSON.stringify(boxes)} of ${JSON.stringify(selected)}`);
    // (copied with its marks: the text before the footnote, the
    // footnote's paragraph, and what stands behind it in the line each a
    // paragraph -- not the last in the footnote's)
    const rich = await editor.copy_rich(), said = rich.map(paragraph => paragraph.runs.map(run => run.text ?? '').join(''));
    check(rich.length === 3 && said[1] === 'The first footnote, of a few words.' && said[0].length > 0 && said[2].length > 0 && selected.startsWith(said[0]) && selected.endsWith(said[2]),
      `${what}: a selection over a footnote is copied as three paragraphs: ${JSON.stringify(said)}`);
    // (the other way round: the same boxes)
    await core.keep(0, to.focus.holder, to.focus.at, true);
    await core.keep(1, from.focus.holder, from.focus.at, true);
    check(JSON.stringify(await editor.selection_boxes()) === JSON.stringify(boxes), `${what}: ... and with its ends the other way round`);
    // from the text into the footnote
    await editor.click(foot_line.page, foot_line.x + Math.floor(foot_line.width / 2), foot_line.top + foot_line.height / 2);
    const inside = await editor.selection(), inside_x = (await editor.caret()).x;
    await core.keep(0, from.focus.holder, from.focus.at, true);
    boxes = await editor.selection_boxes();
    let low_boxes = boxes.filter(in_foot), text_boxes = boxes.filter(in_line);
    check(boxes.length === 2 && low_boxes.length === 1 && text_boxes.length === 1 && Math.abs(low_boxes[0].x + low_boxes[0].width - inside_x) <= 1
      && low_boxes[0].x <= g().line_start(lines()[0]).x && text_boxes[0].x + text_boxes[0].width <= call.x + 1,
      `${what}: a selection from the text into a footnote: up to where it is called, and the footnote from its beginning: ${JSON.stringify(boxes)}`);
    check((await editor.step(1)) && (await state()).noted, `${what}: a step on from it: the caret, which is its end`);
    // out of the footnote into the text behind
    await core.keep(0, inside.focus.holder, inside.focus.at, true);
    await core.keep(1, to.focus.holder, to.focus.at, true);
    boxes = await editor.selection_boxes();
    low_boxes = boxes.filter(in_foot); text_boxes = boxes.filter(in_line);
    check(boxes.length === 2 && low_boxes.length === 1 && text_boxes.length === 1 && Math.abs(low_boxes[0].x - inside_x) <= 1
      && low_boxes[0].x + low_boxes[0].width >= g().line_end(lines()[0]).x && text_boxes[0].x >= call.x - 1,
      `${what}: a selection out of a footnote into the text: the footnote to its end, and from where it is called: ${JSON.stringify(boxes)}`);
    await editor.step(1);
    check(!(await state()).noted, `${what}: a step on from it: the caret, in the text`);
    // the footnote over two pages: its frame, and the frame of the
    // paragraph that calls it
    const long = await core.element_node(parted);
    const frame = await editor.extent(long), pages_of = [...new Set(frame.map(b => b.page))];
    check(pages_of.length === 2 && frame.every(in_foot), `${what}: the frame of the footnote over two pages is at the foot of both: ${JSON.stringify(frame)}`);
    const around = await editor.extent(await core.parent(long));
    check(around.length >= 3 && around.some(b => !in_foot(b)) && around.every(b => in_foot(b) || b.top + b.height <= foot(b.page) + 1),
      `${what}: the frame of the paragraph that calls it: its lines, and the footnote by itself: ${JSON.stringify(around)}`);
    // every line of it selected, on both pages
    const all = g().notes.get(parted);
    await editor.click(g().lines[all[0]].page, g().lines[all[0]].x + 20000, g().lines[all[0]].top + 2000);
    await editor.select_paragraph(g().lines[all[0]].page, g().lines[all[0]].x + 20000, g().lines[all[0]].top + 2000);
    boxes = await editor.selection_boxes();
    check(boxes.length === all.length && boxes.every(in_foot) && new Set(boxes.map(b => b.page)).size === 2,
      `${what}: its paragraph selected: ${boxes.length} boxes for ${all.length} lines, at the foot of two pages`);
  }

  // ---- between the paragraphs of a footnote ----
  {
    const two = [...g().notes].find(([, lines]) => new Set(lines.map(l => g().lines[l].paragraph)).size === 2);
    check(!!two, `${what}: a footnote of two paragraphs`);
    if (two) {
      const [, lines] = two, line = g().lines[lines[0]];
      await editor.click(line.page, line.x + Math.floor(line.width / 2), line.top + line.height / 2);
      check(await editor.leave(1), `${what}: out of the first paragraph of a footnote`);
      const between = await editor.between(), caret = await editor.caret(), second = g().lines[lines[lines.length - 1]];
      check(!!between && caret && caret.between && low(caret) && caret.top >= line.top + line.height - 1 && caret.top <= second.top + 1,
        `${what}: the place between the paragraphs of a footnote is between their lines: ${JSON.stringify(caret)}`);
      // ... and out of the paragraph that calls it: in the text
      const call = g().call(two[0]), called = g().lines[call.line];
      await editor.click(called.page, call.x + 300, called.top + called.height / 2);
      check(await editor.leave(1), `${what}: out of the paragraph that calls a footnote`);
      const out = await editor.caret();
      check(out && out.between && !low(out), `${what}: the place behind that paragraph is in the text: ${JSON.stringify(out)}`);
    }
  }

  // ---- a footnote comes in, is typed into, and goes ----
  {
    await editor.fresh();
    const count = g().notes.size, before = await core.xml();
    // (into the note of the first chapter: a paragraph of some words)
    const target = g().lines.find(l => l.note === undefined && l.runs.length > 0 && l.page === 1 && l.paragraph > 12);
    await editor.click(target.page, target.x + Math.floor(target.width / 2), target.top + target.height / 2);
    const offered = (await editor.catalogue()).some(e => e.name === 'footnote');
    check(offered, `${what}: the catalogue offers a footnote in a paragraph`);
    check(await editor.make('footnote'), `${what}: a footnote comes in`);
    await editor.fresh();
    const came = await state();
    check(g().notes.size === count + 1 && came.noted && came.low && came.caret.page === target.page, `${what}: it is at the foot of its page, empty, and the caret in it: ${JSON.stringify(came)}`);
    for (const ch of 'Typed') check(await editor.insert(ch), `${what}: typed into the new footnote`);
    const typed = await state();
    check(typed.noted && typed.low && typed.caret.x > came.caret.x && (await core.xml()).includes('<footnote><para>Typed</para></footnote>'), `${what}: what is typed is in it: ${JSON.stringify(typed)}`);
    // it goes: as an element
    const here = (await editor.path()).find(e => e.name === 'footnote');
    check(here && await editor.erase_element(here.node), `${what}: the footnote goes`);
    await editor.fresh();
    const gone = await state();
    check(g().notes.size === count && await core.xml() === before && !gone.noted && !gone.low, `${what}: the document and the foot of the page are as they were: ${JSON.stringify(gone)}`);
  }

  // ---- text typed above a call: the footnote goes with its line ----
  {
    await editor.fresh();
    // (the footnote called in the cell of a table: paragraphs come in
    // before the table, in the paragraph the page begins with)
    const which = 3, note = [...g().notes.keys()][which], lines = g().notes.get(note), was = g().lines[lines[0]].page, call = g().call(note), called = g().lines[call.line];
    const top = g().lines.find(l => l.page === called.page && l.note === undefined && l.runs.length > 0 && l.paragraph >= 0 && l.moded < 0);
    check(top && top.paragraph !== called.paragraph && top.top < called.top, `${what}: a paragraph stands over the line that calls the footnote`);
    await editor.click(top.page, top.x + 2000, top.top + top.height / 2);
    await editor.line_edge(true);
    let entered = 0, moved = false;
    for (; entered < 40 && !moved; entered++) {
      if (!await editor.enter()) break;
      await editor.insert('x');
      await editor.fresh();
      // (elements came in before it: the footnote's element is another)
      const now = [...g().notes.keys()][which], at = g().call(now);
      moved = g().lines[g().notes.get(now)[0]].page > was;
      check(at && g().lines[at.line].page === g().lines[g().notes.get(now)[0]].page, `${what}: after ${entered + 1} paragraphs more the footnote is on the page of its call`);
    }
    check(moved, `${what}: the footnote went to the next page with the line that calls it (${entered} paragraphs more)`);
    await editor.settle();
    const now = [...g().notes.keys()][which], line = g().lines[g().notes.get(now)[0]];
    await editor.click(line.page, line.x + Math.floor(line.width / 2), line.top + line.height / 2);
    const there = await state();
    check(there.noted && there.low && there.caret.page === was + 1, `${what}: and is edited there: ${JSON.stringify(there)}`);
  }
}

await round(false);
await round(true);

if (failed) { console.log(`dazy-notes: FAIL -- ${failed} of ${checks}\n${failures.join('\n')}`); process.exit(1); }
console.log(`dazy-notes: PASS (${checks} checks: ${calls} footnotes at the foot of their pages, one over two pages, as a host has the editor and with every place its own -- a click in each and what is typed there; ${walked} steps through the document and back, ${at_foot} of the places at the foot of a page and those the places in a footnote; what is typed behind a footnote is text of the line that calls it; a selection in a footnote, over one, into one and out of one, the frame of a footnote over two pages; a place between its paragraphs; a footnote come in, typed into and gone; a footnote gone to the next page with its line)`);
