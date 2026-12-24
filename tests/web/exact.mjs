// tests/web/exact.mjs -- every place is its own: where an element in a
// line of text begins or ends, a point of the page is more than one place
// of the document, and an editor that is told so (`exact`) puts the caret
// at each of them with the keys, shows by the caret's shape which it is
// at, and types where the caret is.
//
//   node exact.mjs <core-dir> <engine-dir> <data-dir> <handles.json>
//
// The book of DocBook's shape: "water is H<subscript>2</subscript>O".
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const [core_dir, engine_dir, root, handles_path] = process.argv.slice(2, 6).map(p => resolve(p));
if (!handles_path) {
  console.log('usage: node exact.mjs <core-dir> <engine-dir> <data-dir> <handles.json>');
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
const handles = JSON.parse(readFileSync(handles_path, 'utf8'));
const source = new TextDecoder().decode(files['/work/docbook.xml']);
const core_module = await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm')));
const engine_module = await WebAssembly.compile(readFileSync(join(engine_dir, 'engine.wasm')));
async function editor_given(given) {
  const core = new Core(core_module, { cwd: '/work', files: new core_wasi.MemoryFiles(files) });
  const engine = new Engine(engine_module, { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work', files: new engine_wasi.MemoryFiles(files) });
  const editor = new Editor({ core, engine, prolog: prolog_of(source), stylesheet: 'docbook.dsl', declaration: 'xml.dcl', ...given });
  const opened = await editor.open('docbook.xml');
  if (opened.status !== 0) {
    console.log(`dazy-exact: FAIL -- docbook.xml is not opened: status ${opened.status}\n${opened.messages}`);
    process.exit(1);
  }
  return editor;
}
const editor = await editor_given({ ...handles, exact: true }), core = editor.core;


// the paragraph with H<subscript>2</subscript>O, and the places in it
async function water(of) {
  for (let e = 0, n = await of.core.elements(); e < n; e++) {
    const node = await of.core.element_node(e);
    if (await of.core.name(node) === 'para' && (await of.core.xml(node)).includes('H<subscript>2</subscript>O')) return node;
  }
  return -1;
}
const para = await water(editor), sub = (await core.children(para)).find(c => c.name === 'subscript').node;
const before = await core.offset(sub), whole = await core.xml(para);
const put = async (of, holder, at, bound = 'after') => { await of.core.keep(0, holder, at, true); await of.core.keep(1, holder, at, true); of.bound = bound; };
const at = async of => { const { focus } = await of.selection(); return `${await of.core.name(focus.holder)}@${focus.holder === para ? focus.at - before : focus.at}`; };
const walk = async (of, direction, steps) => { const seen = []; for (let i = 0; i < steps; i++) { await of.step(direction); seen.push(await at(of)); } return seen.join(' '); };
const tail = async (of, node = para) => (await of.core.xml(node)).slice(-70);

// ---- a step rests at every tag ----
await put(editor, para, before);
let seen = await walk(editor, 1, 4);
check(seen === 'subscript@0 subscript@1 para@1 para@2', `behind the H, four steps on: into the subscript, over the 2, out of it, over the O -- ${seen}`);
seen = await walk(editor, -1, 4);
check(seen === 'para@1 subscript@1 subscript@0 para@0', `and back the same places: ${seen}`);
// (a step that extends the selection takes a character every time)
await put(editor, para, before);
await editor.step(1, { extend: true });
check(await at(editor) === 'subscript@1' && await editor.copy() === '2', `a step with the Shift key takes the 2: ${await at(editor)}`);

// ---- the element's button says where the caret is, and the caret shows it ----
const shape = async (holder, place, bound) => { await put(editor, holder, place, bound); return { ...(await editor.caret()), sub: (await editor.marks_named(['subscript'])).subscript }; };
const inside = await shape(sub, 1, 'before'), outside = await shape(para, before + 1, 'before');
check(inside.sub === true && outside.sub === false, 'behind the 2 in the subscript, and before the O outside of it: two places');
check(inside.x === outside.x && inside.ink && outside.ink && inside.ink.height < outside.ink.height && outside.ink.height < outside.height,
  `one point of the page, and the caret as high as the text of where it is: ${JSON.stringify(inside.ink)} ${JSON.stringify(outside.ink)}`);
const begins = await shape(sub, 0, 'after'), stands = await shape(para, before, 'after');
check(begins.sub === true && stands.sub === false && begins.x === stands.x && begins.ink.height < stands.ink.height, 'and so before the 2 in the subscript, and behind the H outside of it');
{
  // slanted in an emphasis the stylesheet sets so, upright beside it
  let emphasis = -1;
  for (let e = 0, n = await core.elements(); e < n && emphasis < 0; e++) { const node = await core.element_node(e); if (await core.name(node) === 'emphasis' && await core.attribute(node, 'role') === null && await core.name(await core.parent(node)) === 'para') emphasis = node; }
  const around = await core.parent(emphasis);
  const slanted = await shape(emphasis, await core.units(emphasis), 'before'), upright = await shape(around, await core.offset(emphasis) + 1, 'before');
  check(slanted.ink?.slant === true && upright.ink?.slant === false, `the caret is slanted where the text is: ${JSON.stringify(slanted.ink)} ${JSON.stringify(upright.ink)}`);
}

// ---- what is typed stands where the caret is ----
const typed = async (holder, place, text) => { await put(editor, holder, place); await editor.insert(text); const now = await tail(editor); await editor.undo(); return now; };
check((await typed(para, before, 'a')).includes('Ha<subscript>2</subscript>O'), 'behind the H');
check((await typed(sub, 0, 'b')).includes('H<subscript>b2</subscript>O'), 'at the beginning of the subscript');
check((await typed(sub, 1, 'c')).includes('H<subscript>2c</subscript>O'), 'at its end');
check((await typed(para, before + 1, 'd')).includes('H<subscript>2</subscript>dO'), 'before the O');
check(await core.xml(para) === whole, 'each taken back');
// reached by the keys, and typed
await put(editor, para, before);
await walk(editor, 1, 3);
await editor.insert('x'); await editor.insert('y');
check((await tail(editor)).includes('H<subscript>2</subscript>xyO') && await at(editor) === 'para@3', `three steps on from behind the H, then typed: ${await tail(editor)}`);
await editor.undo();
// an element switched on with nothing selected: everything typed from then
// on is in it, not its first character alone -- and out of it with a step
await put(editor, para, before);
await editor.mark_element('emphasis');
await editor.insert('e'); await editor.insert('m'); await editor.insert('p');
check((await tail(editor)).includes('H<emphasis>emp</emphasis><subscript>2</subscript>O') && await at(editor) === 'emphasis@3' && (await editor.marks_named(['emphasis'])).emphasis === true,
  `an element switched on, then three characters typed: ${await tail(editor)} ${await at(editor)}`);
await editor.step(1);
await editor.insert('x');
check((await tail(editor)).includes('<emphasis>emp</emphasis>x<subscript>'), `a step out of it, and typed: ${await tail(editor)}`);
await editor.undo(); await editor.undo();
check(await core.xml(para) === whole, 'taken back');
// and one switched off at its end: what is typed is behind it, all of it
await put(editor, sub, 1, 'before');
await editor.mark_element('subscript');
await editor.insert('x'); await editor.insert('y');
check((await tail(editor)).includes('H<subscript>2</subscript>xyO') && await at(editor) === 'para@3', `an element switched off at its end, then typed: ${await tail(editor)} ${await at(editor)}`);
await editor.undo();
check(await core.xml(para) === whole, 'taken back');
// ---- an element switched on with nothing selected comes in empty ----
// behind the H: the caret is in it, and shows how its text will be set
{
  await put(editor, para, before);
  const plain = await editor.caret();
  check(await editor.mark_element('emphasis') && (await core.xml(para)).includes('H<emphasis/><subscript>2</subscript>O') && await at(editor) === 'emphasis@0',
    `an emphasis switched on with nothing selected is there, empty, the caret in it: ${await tail(editor)} ${await at(editor)}`);
  const slanted = await editor.caret();
  check(slanted && slanted.ink && slanted.ink.slant === true && plain.ink.slant === false && slanted.x === plain.x && (await editor.marks_named(['emphasis'])).emphasis === true,
    `the caret is slanted at once, where it stood: ${JSON.stringify(slanted)} ${JSON.stringify(plain)}`);
  // the caret goes elsewhere: the element goes as if it had never come
  await editor.step(1);
  check(await core.xml(para) === whole && await at(editor) === 'para@0' && !await core.can_undo() && !await core.can_redo(), `a step, and it is gone: ${await tail(editor)} ${await at(editor)}`);
  // pressed again, it goes at once
  await put(editor, para, before);
  await editor.mark_element('emphasis');
  check(await editor.mark_element('emphasis') && await core.xml(para) === whole && !await core.can_redo() && !(await editor.marks_named(['emphasis'])).emphasis, 'switched off again, it is gone');
  // a click elsewhere
  await editor.mark_element('emphasis');
  const g = editor.geometry, line = g.lines[g.runs.get(await core.element_index(para)).find(r => r.op).line];
  await editor.click(line.page, line.x + 2000, line.top + line.height / 2);
  check(await core.xml(para) === whole && !await core.can_redo(), 'a click elsewhere, and it is gone');
  // typed into, it is the document's, and one thing to take back with its text
  await put(editor, para, before);
  await editor.mark_element('emphasis');
  await editor.insert('e'); await editor.insert('m');
  check((await core.xml(para)).includes('H<emphasis>em</emphasis><subscript>') && await at(editor) === 'emphasis@2' && (await editor.caret()).ink.slant === true, `typed into: ${await tail(editor)}`);
  await editor.undo();
  check(await core.xml(para) === whole, 'taken back in one');
  // a key that changes the document takes it away first
  await put(editor, para, before);
  await editor.mark_element('emphasis');
  await editor.erase(-1);
  check((await core.xml(para)).includes('is <subscript>2</subscript>O') && !(await core.xml(para)).includes('<emphasis/>'), `the key that erases: the element goes, then the H: ${await tail(editor)}`);
  await editor.undo();
  check(await core.xml(para) === whole && !await core.can_undo(), 'taken back, and nothing more to take back');
  // TAKEN BACK WHILE IT LIES it goes as if it had never come: nothing is
  // left to take again -- taken again it would be an element of the
  // document, and what is typed next would stand beside an empty one
  await put(editor, para, before);
  await editor.mark_element('emphasis');
  check(await editor.undo() && await core.xml(para) === whole && !await core.can_undo() && !await core.can_redo(), `taken back while it lies: gone, and nothing to take again -- ${await tail(editor)}`);
  check(!await editor.redo() && await core.xml(para) === whole, '"again" brings nothing back');
  await editor.insert('q');
  check(!(await core.xml(para)).includes('<emphasis/>') && (await core.xml(para)).replace('q', '') === whole, `and what is typed then stands beside no empty element: ${await tail(editor)}`);
  await editor.undo();
  check(await core.xml(para) === whole, 'taken back');
  // IT IS NOTHING TO WRITE: before a document is saved the hand rests,
  // and the bytes of its files are those they were
  const bytes = async () => { const all = []; for (let i = 0, n = await core.file_count(); i < n; i++) all.push(new TextDecoder().decode(await core.file_bytes(i))); return all.join('\u0000'); };
  const lying = await bytes();
  await put(editor, para, before);
  await editor.mark_element('emphasis');
  const with_it = await bytes();
  check(await editor.rest() && await core.xml(para) === whole && !await core.can_undo() && !await core.can_redo() && await bytes() === lying && with_it !== lying,
    `the hand rests: the empty element goes, and the files are what they were (${with_it.includes('<emphasis/>') ? 'they held it while it lay' : 'they did not hold it'})`);
  check(!await editor.rest(), 'and there is nothing more to rest from');
  // A COMMAND REVOKED -- one that left what the stylesheet does not set --
  // is taken back as if it had not been given: nothing to take again, the
  // selection what it was
  await put(editor, para, before);
  await core.keep(0, para, before - 1, true);
  const was = await editor.selection();
  await editor.insert('Z');
  check((await core.xml(para)) !== whole && await editor.revoke(was, 'after') && await core.xml(para) === whole && !await core.can_redo()
    && JSON.stringify(await editor.selection()) === JSON.stringify(was) && editor.bound === 'after', `a command revoked: the document and the selection as before, nothing to take again -- ${JSON.stringify(await editor.selection())}`);
  check(!await core.can_undo() && !await editor.revoke(was), 'and nothing more to revoke');
  // one small and low
  await put(editor, para, before + 2);
  const full = await editor.caret();
  await editor.mark_element('subscript');
  const low = await editor.caret();
  check(low.ink && full.ink && low.ink.height < full.ink.height && low.x === full.x && (await core.xml(para)).includes('O<subscript/>.'), `a subscript switched on behind the O: ${JSON.stringify(low.ink)} ${JSON.stringify(full.ink)}`);
  await editor.step(-1);
  check(await core.xml(para) === whole, 'and gone with a step');
}

// ---- and so a mark of the handles, switched as a key switches it ----
{
  await put(editor, para, before);
  check(await editor.toggle('italic') && (await core.xml(para)).includes('H<emphasis/><subscript>') && (await editor.caret()).ink?.slant === true && (await editor.marks_now()).italic === true,
    `"italic" switched on with nothing selected: its element, empty, and the caret slanted -- ${await tail(editor)}`);
  check(await editor.toggle('italic') && await core.xml(para) === whole && !await core.can_undo(), 'switched off again, it is gone');
  await editor.toggle('bold');
  const heavy = await editor.caret(), marks = await editor.marks_now();
  check((await core.xml(para)).includes('H<emphasis role="strong"/><subscript>') && heavy.ink?.bold === true && heavy.ink.slant === false && marks.bold === true && marks.italic === false,
    `"bold": the element with the attribute that makes it bold, and the caret heavier -- ${await tail(editor)} ${JSON.stringify(heavy.ink)}`);
  await editor.insert('b'); await editor.insert('o');
  check((await core.xml(para)).includes('H<emphasis role="strong">bo</emphasis><subscript>') && (await editor.caret()).ink.bold === true, `typed into: ${await tail(editor)}`);
  // in it, the other mark comes in inside of it
  await editor.toggle('italic');
  check((await core.xml(para)).includes('<emphasis role="strong">bo<emphasis/></emphasis>') && (await editor.caret()).ink?.slant === true, `"italic" in the bold: ${await tail(editor)}`);
  await editor.step(-1);
  check((await core.xml(para)).includes('H<emphasis role="strong">bo</emphasis><subscript>'), 'gone with a step');
  await editor.undo();
  check(await core.xml(para) === whole, 'taken back');
}

// ---- bold and italic together, and a mark switched off in a text ----
// Two marks that are one element -- italic an emphasis, bold an emphasis
// with its role -- are one in the other, each switched by itself; and the
// place for what is typed next is made in the document, so that caret,
// marks and the place the caret is kept at say the same.
{
  const E = '<emphasis>', B = '<emphasis role="strong">', C = '</emphasis>';
  // what stands between the H and the subscript, the place of the caret,
  // its shape, and what the marks say
  const state = async () => {
    const caret = await editor.caret(), now = await editor.marks_now();
    return `${(await core.xml(para)).match(/H(.*)<subscript>2/)[1]} ${await at(editor)} ${caret?.ink?.slant ? 'slanted' : 'upright'} ${caret?.ink?.bold ? 'heavy' : 'light'} ${now.bold ? 'bold' : '-'} ${now.italic ? 'italic' : '-'}`;
  };
  const holds = async (wanted, what) => { const is = await state(); check(is === wanted, `${what}: ${is} -- not ${wanted}`); };
  const written = async xml => { for (let e = 0, n = await core.elements(); e < n; e++) { const node = await core.element_node(e); if (await core.xml(node) === xml) return node; } return -1; };
  const none = ' para@0 upright light - -', both = `${E}<emphasis role="strong"/>${C} emphasis@0 slanted heavy bold italic`;
  await put(editor, para, before);
  await editor.toggle('bold'); await editor.toggle('italic');
  await holds(both, 'bold, then italic, with nothing selected: one empty emphasis in the other, the caret slanted and heavy');
  await editor.toggle('bold');
  await holds('<emphasis/> emphasis@0 slanted light - italic', 'bold off by itself');
  await editor.toggle('bold');
  await holds(both, 'bold on again');
  await editor.toggle('italic');
  await holds('<emphasis role="strong"/> emphasis@0 upright heavy bold -', 'italic off by itself');
  await editor.toggle('italic');
  await holds(both, 'italic on again: the same two elements, whichever came first');
  await editor.toggle('italic'); await editor.toggle('bold');
  await holds(none, 'both off');
  check(await core.xml(para) === whole && !await core.can_undo() && !await core.can_redo(), 'and the document is what it was, with nothing to take back or again');
  // left without a character, or taken back while it lies
  await editor.toggle('italic'); await editor.toggle('bold');
  await editor.step(1);
  await holds(none, 'both, and a step: gone');
  check(!await core.can_undo() && !await core.can_redo(), '... as if it had never come');
  await editor.toggle('italic'); await editor.toggle('bold');
  check(await editor.undo() && await state() === none && !await core.can_undo() && !await core.can_redo(), `both, taken back while they lie: ${await state()}`);
  // typed into: one thing with its text
  await editor.toggle('italic'); await editor.toggle('bold');
  await editor.insert('x'); await editor.insert('y');
  await holds(`${E}${B}xy${C}${C} emphasis@2 slanted heavy bold italic`, 'typed into both');
  // BOLD SWITCHED OFF BEHIND IT: the caret shows at once what is typed
  // next -- slanted, no longer heavy --, in an emphasis laid for it,
  // which is one with the first as soon as it holds text
  await editor.toggle('bold');
  await holds(`${E}${B}xy${C}${C}<emphasis/> emphasis@0 slanted light - italic`, 'bold off behind the text');
  await editor.insert('z');
  await holds(`${E}${B}xy${C}z${C} emphasis@2 slanted light - italic`, 'and typed on');
  // ... AND IN THE MIDDLE OF IT: parted where the caret stands
  const strong = await written(`${B}xy${C}`), lying = `${E}${B}xy${C}z${C} emphasis@1 slanted heavy bold italic`;
  await put(editor, strong, 1);
  await holds(lying, 'the caret between the x and the y');
  await editor.toggle('bold');
  await holds(`${E}${B}x${C}${B}y${C}z${C} emphasis@1 slanted light - italic`, 'bold off there: the bold parted, the caret between its halves and no longer heavy');
  check((await editor.selection()).focus.holder !== strong, 'the caret is kept in the emphasis around them');
  await editor.step(1);
  await holds(lying, 'a step, and the halves are one again');
  check(!await core.can_redo(), '... with nothing to take again');
  await editor.toggle('bold'); await editor.toggle('bold');
  await holds(lying, 'off and on again: as it was');
  await editor.toggle('bold');
  check(await editor.undo() && await state() === lying && !await core.can_redo(), `off, and taken back while it lies: ${await state()}`);
  await editor.toggle('bold');
  check(await editor.rest() && await state() === lying && !await core.can_redo(), `off, and the hand rests: ${await state()}`);
  await editor.toggle('bold');
  await editor.insert('q'); await editor.insert('r');
  await holds(`${E}${B}x${C}qr${B}y${C}z${C} emphasis@3 slanted light - italic`, 'off, and typed: between the halves');
  await editor.undo();
  await holds(lying, 'one thing to take back');
  // italic off in the middle: the bold it is in besides is laid there again
  await editor.toggle('italic');
  await holds(`${E}${B}x${C}${C}<emphasis role="strong"/>${E}${B}y${C}z${C} emphasis@0 upright heavy bold -`, 'italic off there: heavy and upright');
  await editor.insert('w');
  await holds(`${E}${B}x${C}${C}${B}w${C}${E}${B}y${C}z${C} emphasis@1 upright heavy bold -`, 'and typed');
  await editor.undo();
  // both off, in either order
  await editor.toggle('bold'); await editor.toggle('italic');
  const bare = `${E}${B}x${C}${C}${E}${B}y${C}z${C} para@1 upright light - -`;
  await holds(bare, 'both off there: the caret in the paragraph, between the halves');
  await editor.toggle('italic'); await editor.toggle('bold');
  await holds(lying, 'both on again');
  await editor.toggle('italic'); await editor.toggle('bold');
  await holds(bare, 'both off in the other order');
  await editor.insert('v');
  await holds(`${E}${B}x${C}${C}v${E}${B}y${C}z${C} para@2 upright light - -`, 'and typed');
  await editor.undo(); await editor.undo();
  // an emphasis that has no text of its own says nothing a caret could
  // be shaped by: it is parted too, and laid again empty
  const filled = await written(`${B}xy${C}`);
  await put(editor, filled, 1);
  await editor.toggle('bold');
  await holds(`${E}${B}x${C}${C}<emphasis/>${E}${B}y${C}${C} emphasis@0 slanted light - italic`, 'bold off in an emphasis that it fills');
  await editor.insert('m');
  await holds(`${E}${B}x${C}m${B}y${C}${C} emphasis@2 slanted light - italic`, 'typed: one emphasis again');
  await editor.undo(); await editor.undo();
  check(await core.xml(para) === whole && !await core.can_undo(), 'all of it taken back');
  // a mark switched on right behind such a mark goes on in it
  const slanted = await written('<emphasis>emphasis</emphasis>'), around = await core.parent(slanted), was = await core.xml(around);
  await put(editor, slanted, 8);
  await editor.toggle('italic');
  let now = await editor.selection(), shape = (await editor.caret()).ink;
  check(await core.xml(around) === was && now.focus.holder === around && shape.slant === false && (await editor.marks_now()).italic === false && !await core.can_undo(),
    `italic off at the end of an emphasis: the caret out of it, upright, and the document as it was -- ${JSON.stringify(now.focus)} ${JSON.stringify(shape)}`);
  await editor.toggle('italic');
  now = await editor.selection(); shape = (await editor.caret()).ink;
  check(await core.xml(around) === was && now.focus.holder === slanted && now.focus.at === 8 && shape.slant === true && !await core.can_undo(), `and on again: into it, no second emphasis beside it -- ${JSON.stringify(now.focus)}`);
  // an element by its name alone is parted the same way
  await put(editor, slanted, 3);
  check(await editor.mark_element('emphasis') && (await core.xml(around)).includes('<emphasis>emp</emphasis><emphasis>hasis</emphasis>') && (await editor.caret()).ink.slant === false
    && (await editor.marks_named(['emphasis'])).emphasis === false && (await editor.selection()).focus.holder === around, `an element switched off by its name in the middle of its text: ${(await core.xml(around)).slice(0, 80)}`);
  await editor.insert('Z');
  check((await core.xml(around)).includes('<emphasis>emp</emphasis>Z<emphasis>hasis</emphasis>'), 'and typed between the halves');
  await editor.undo();
  check(await core.xml(around) === was && !await core.can_undo(), 'taken back');
}

// a click: in the half of a character that is the character's
{
  const g = editor.geometry, text = await core.own_text(para);
  const two = g.runs.get(await core.element_index(sub))[0], o = g.runs.get(await core.element_index(para)).find(r => r.op && text.slice(r.own, r.own + r.count).startsWith('O.')), line = g.lines[two.line];
  const y = line.top + line.height / 2;
  await editor.click(line.page, two.xs[1] - 300, y);
  const first = await at(editor);
  await editor.click(line.page, o.xs[0] + 300, y);
  check(first === 'subscript@1' && await at(editor) === 'para@1', `a click in the right half of the 2, and one in the left half of the O: ${first} ${await at(editor)}`);
  await editor.insert('z');
  check((await tail(editor)).includes('</subscript>zO'), `typed where the click put the caret: ${await tail(editor)}`);
  await editor.undo();
}

// ---- an editor that is not told so is what it was ----
{
  const plain = await editor_given(handles), p = await water(plain), s = (await plain.core.children(p)).find(c => c.name === 'subscript').node, b = await plain.core.offset(s);
  const where = async () => { const { focus } = await plain.selection(); return `${await plain.core.name(focus.holder)}@${focus.holder === p ? focus.at - b : focus.at}`; };
  await put(plain, p, b);
  await plain.step(1); const one = await where();
  await plain.step(1); const two = await where();
  check(one === 'subscript@1' && two === 'para@2', `two steps over the 2 and the O: ${one} ${two}`);
  await plain.step(-1);
  await plain.insert('q');
  check((await tail(plain, p)).includes('<subscript>2q</subscript>O') && !(await plain.caret()).ink, `typed before the O it is as the character before it: ${await tail(plain, p)}`);
  await plain.undo();
  await put(plain, p, b);
  check(await plain.mark_element('emphasis') && !(await plain.core.xml(p)).includes('H<emphasis') && !await plain.core.can_undo(), 'and an element switched on there is no element until a character is typed');
  check(await plain.toggle('italic') && await plain.toggle('bold') && !(await plain.core.xml(p)).includes('H<emphasis') && !await plain.core.can_undo(), '(nor is a mark of the handles)');
  await plain.toggle('bold'); await plain.toggle('italic');
  await plain.insert('q');
  check((await tail(plain, p)).includes('H<emphasis>q</emphasis><subscript>2</subscript>O') && !(await plain.caret()).ink, `typed, it is there: ${await tail(plain, p)}`);
}

// ---- the caret in a paragraph without content ----
//
// The engine makes no line for a paragraph without content. One that says
// with the paragraph's mark what line it would have (ten numbers) is
// taken at its word: the line shown for it is that line, the caret in it
// as high and of the shape it has when the first character is typed, and
// that character stands where the caret stood. Of an engine that says six
// numbers the line is as high as the line beside it -- which may be a
// heading's, or as here a line of a listing --, and the caret as high as
// a line of a paragraph like it.
let says_line = 0;
for (const exact of [true, false]) {
  const of = await editor_given({ ...handles, exact }), kind = exact ? 'every place its own' : 'as a host has it';
  let said = -1;
  for (let e = 0, n = await of.core.elements(); e < n && said < 0; e++) {
    const node = await of.core.element_node(e);
    if (await of.core.name(node) === 'para' && (await of.core.xml(node)).includes('Its only paragraph.')) said = node;
  }
  await of.core.keep(0, said, await of.core.units(said), true); await of.core.keep(1, said, await of.core.units(said), true);
  const text_line = (await of.caret()).height;
  check(await of.enter(), `(${kind}) the Enter key at the end of the last paragraph before the listing`);
  await of.fresh();
  const { focus } = await of.selection(), empty = await of.core.element_index(focus.holder);
  const made = of.geometry.lines.find(l => l.made && l.empty === empty), caret = await of.caret();
  const told = !!made?.shape, was = made && { top: made.top, height: made.height, baseline: made.baseline };
  if (told) {
    says_line++;
    check(made.sized && made.height === text_line && made.baseline > made.top && made.baseline <= made.top + made.height, `(${kind}) the paragraph that came in has no line of the engine's, and its mark says the line it would have: ${JSON.stringify(was)}, a line of a paragraph ${text_line}`);
  } else
    check(made && made.height > 0 && made.height !== text_line, `(${kind}) the paragraph that came in has no line of the engine's, and is as high as a line of another kind beside it: ${made?.height}, a line of a paragraph ${text_line}`);
  check(caret && caret.height === text_line && caret.top === made?.top, `(${kind}) the caret in it is as high as a line of the paragraph before it (${text_line}): ${caret?.height}`);
  check(!exact || !told || (caret.ink && caret.ink.height > 0 && caret.ink.top >= caret.top && caret.ink.top + caret.ink.height <= caret.top + caret.height + caret.ink.height / 4), `(${kind}) and has the shape of the text that would stand there: ${JSON.stringify(caret)}`);
  await of.insert('x');
  await of.fresh();
  const typed = await of.caret(), line = of.geometry.lines.find(l => !l.made && l.paragraph === empty);
  check(typed.height === text_line, `(${kind}) and as high when a character is typed`);
  if (told) {
    check(line && line.top === was.top && line.height === was.height && line.baseline === was.baseline, `(${kind}) the line the engine makes for the character is the line its mark said: ${JSON.stringify(line && { top: line.top, height: line.height, baseline: line.baseline })}, said ${JSON.stringify(was)}`);
    check(line && line.x === caret.x && typed.top === caret.top, `(${kind}) the character stands where the caret stood: the line at ${line?.x}, the caret at ${caret.x}`);
    check(!exact || JSON.stringify(typed.ink) === JSON.stringify(caret.ink), `(${kind}) and the caret has the shape it had: ${JSON.stringify(typed.ink)}, in the paragraph without content ${JSON.stringify(caret.ink)}`);
  }
  await of.undo(); await of.undo();
}

// ---- a paragraph without content at the foot of a page that is full ----
//
// A paragraph without content makes no page. Behind the last line a page
// has room for, at the end of the document, the engine marks it on that
// page and says that its line has no room there (an eleventh number): the
// caret stands under the last line and says so too, and the character
// typed there is the first line of a page more. (An engine that says no
// line with such a mark is not asked; one that says the line and not that
// it has no room marks the paragraph on that page all the same, and the
// caret says nothing.)
let says_over = 0;
if (says_line > 0) {
  const of = await editor_given({ ...handles, exact: true });
  let last = -1;
  for (let e = 0, n = await of.core.elements(); e < n; e++) {
    const node = await of.core.element_node(e);
    if (await of.core.name(node) === 'para') last = node;
  }
  await of.core.keep(0, last, await of.core.units(last), true); await of.core.keep(1, last, await of.core.units(last), true);
  await of.fresh();
  const pages = of.description.pages.length;
  // paragraphs of a letter behind it, until one of them is on a page more
  let more = 0;
  while (more < 120 && of.description.pages.length === pages) {
    await of.enter(); await of.insert('x'); await of.fresh();
    more++;
  }
  check(of.description.pages.length === pages + 1, `paragraphs typed behind the last one of the book: ${more}, and ${of.description.pages.length} pages of ${pages}`);
  // the letter of the last of them taken back: it has no content, and the page it was on is gone
  await of.undo(); await of.fresh();
  const { focus } = await of.selection(), empty = await of.core.element_index(focus.holder);
  const made = of.geometry.lines.find(l => l.made && l.empty === empty), caret = await of.caret();
  const above = made ? of.geometry.lines.filter(l => !l.made && l.page === made.page && l.runs.length > 0 && l.note === undefined).map(l => l.top + l.height) : [];
  check(of.description.pages.length === pages && made && made.page === pages - 1, `the paragraph without content behind a full page makes no page: ${of.description.pages.length} pages, marked on page ${made ? made.page + 1 : '-'}`);
  check(made?.shape && above.length > 0 && made.top >= Math.max(...above) - 1, `under its last line: ${JSON.stringify(made && { top: made.top, height: made.height, over: made.over })}, the lines end at ${Math.max(...above)}`);
  check(caret && caret.page === pages - 1 && caret.top === made?.top && caret.over === (made?.over ? true : undefined), `the caret is there, and says that the line has no room where the engine says it: ${JSON.stringify(caret)}`);
  if (made?.over) says_over++;
  await of.insert('x'); await of.fresh();
  const typed = await of.caret(), line = of.geometry.lines.find(l => !l.made && l.paragraph === empty);
  check(of.description.pages.length === pages + 1 && line && line.page === pages && typed.page === pages && !typed.over, `the character typed is the first line of a page more: page ${line ? line.page + 1 : '-'} of ${of.description.pages.length}, the caret ${JSON.stringify(typed)}`);
  // and a paragraph without content that has room says nothing of it
  check(of.geometry.lines.every(l => !l.over), 'no other line says it has no room');
}

// ---- found over the end of a line of the file ----
//
// "with\n      <code>code" in the file is "with code" on the page: it is
// found so and replaced, by an editor of either kind, with capitals as they
// are or not; the lines of the file that are not in what is replaced stay.
for (const exact of [true, false]) {
  const of = await editor_given({ ...handles, exact }), kind = exact ? 'every place its own' : 'as a host has it';
  const first = await (async () => {
    for (let e = 0, n = await of.core.elements(); e < n; e++) {
      const node = await of.core.element_node(e);
      if (await of.core.name(node) === 'para') return node;
    }
  })();
  const was = await of.core.xml(first), lines = text => text.replace(/\r/g, '');
  check(/, with\n +<code>code and a /.test(lines(was)), `the first paragraph of the book is broken behind "with": ${was.slice(0, 120)}`);
  for (const capitals of [false, true]) {
    const how = `${kind}, ${capitals ? 'capitals as they are' : 'capitals or not'}`, options = { exact: capitals };
    await of.go_to(await of.core.element_node(0));
    let found = await of.find('with code', options);
    let boxes = await of.selection_boxes();
    check(found === 1 && /^with\s+code$/.test(await of.copy()) && boxes.length > 0, `(${how}) "with code" over the end of a line: ${found} ${JSON.stringify(await of.copy())}, ${boxes.length} boxes`);
    // (the next place is none: once round, the same)
    found = await of.find('with code', options);
    check(found === 2 && /^with\s+code$/.test(await of.copy()), `(${how}) and again, round the end of the book: ${found}`);
    // on from there, back to it
    found = await of.find('with a literal', options);
    const back = await of.find('with code', { ...options, backward: true });
    check(found === 1 && back === 1 && /^with\s+code$/.test(await of.copy()), `(${how}) "with a literal" behind it, and back: ${found} ${back} ${JSON.stringify(await of.copy())}`);
    // replaced: what was found goes with the end of the line in it, the
    // next line end of the file stays
    let done = await of.replace('with code', 'with the code', options);
    let now = lines(await of.core.xml(first));
    check(done.replaced && now.includes('</emphasis>, with the code<code> and a <replaceable>') && /, with a\n +<literal>/.test(now), `(${how}) replaced: ${JSON.stringify(done)} ${now.slice(0, 160)}`);
    await of.undo();
    check(await of.core.xml(first) === was, `(${how}) taken back`);
    // capitals
    await of.go_to(await of.core.element_node(0));
    found = await of.find('WITH Code', options);
    check(found === (capitals ? 0 : 1), `(${how}) "WITH Code": ${found}`);
    // all of them: "with <emphasis>", "with\n <code>", "with a\n <literal>"
    const many = await of.replace_all(', with', '; with', options);
    now = lines(await of.core.xml(first));
    check(many === 2 && /<\/emphasis>; with\n +<code>/.test(now) && /<\/code>; with a\n +<literal>/.test(now), `(${how}) every ", with" of the paragraph, the lines of the file as they were: ${many} ${now.slice(0, 200)}`);
    await of.undo();
    const run = await of.replace_all('with a literal', 'with a word', options);
    now = lines(await of.core.xml(first));
    check(run === 1 && /, with\n +<code>/.test(now) && now.includes('</code>, with a word and a reference'), `(${how}) one over a line end, all of them: ${run} ${now.slice(60, 260)}`);
    await of.undo();
    check(await of.core.xml(first) === was && !await of.core.can_undo(), `(${how}) all taken back`);
    // in text that keeps its lines a blank is one blank
    await of.go_to(await of.core.element_node(0));
    check(await of.find('before, three', options) === 1 && await of.find('x)) ;', options) === 0 && await of.find('x)   ;', options) === 0 && await of.find('twice x) (*', options) === 0,
      `(${how}) in a listing: one blank is one blank, and a line ends where it ends`);
  }
}

if (failed) { console.log(`dazy-exact: FAIL -- ${failed} of ${checks}\n${failures.join('\n')}`); process.exit(1); }
console.log(`dazy-exact: PASS (${checks} checks: a step of the caret rests at every tag in a line; the caret as high as the text of where it is, and slanted with it; what is typed stands where the caret is, put there by the keys or by a click; an element switched on with nothing selected comes in empty, the caret slanted in an emphasis at once, and goes again where nothing is typed into it; a mark of the handles likewise, \"bold\" with its attribute and a heavier caret; bold and italic together one emphasis in the other, each switched by itself, the caret slanted and heavy; a mark switched off behind a text or in the middle of it parts it there, the caret between the halves in the shape of what is typed next, and the halves are one again where nothing is typed; switched on or off it holds for all that is typed; an editor that is not told so is what it was; the caret in a paragraph without content is as high as a line of a paragraph like it, whatever stands beside it${says_line ? ', and of the line and the shape the engine says with the mark of that paragraph: the first character typed stands in that line' : ' (the engine says no line with the mark of such a paragraph)'}${says_over ? '; behind a page that is full it makes no page, the caret under the last line says that the line has no room there, and what is typed begins a page more' : says_line ? '; behind a page that is full it makes no page and what is typed begins a page more (the engine does not say that the line has no room there)' : ''}; a text is found and replaced over the end of a line of the file, by either editor)`);
