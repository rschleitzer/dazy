// The editor's page: a document, its DTD and a stylesheet out of sample/,
// opened in the core, set by the engine, and edited.
//
//   web/app/build.sh <dir> && python3 -m http.server -d <dir>
//
// ?document=...&stylesheet=...&also=a,b names other files of sample/ (the
// document, its stylesheet, and what they refer to: a DTD, entities), and
// &handles=... the file that says what a hand calls the elements and
// attributes of these documents (see Editor): the marks, the attributes of
// paragraphs, the element that breaks a line. The bar of buttons is made
// from it; without the file there is none.
import { MemoryFiles } from './wasi.mjs';
import { Core } from './core.mjs';
import { Engine } from './engine.mjs';
import { Editor, prolog_of } from './editor.mjs';
import { View } from './view.mjs';

const said = document.getElementById('said');
const asked = new URLSearchParams(location.search);
const name = asked.get('document') ?? 'letter.xml';
const stylesheet = asked.get('stylesheet') ?? 'letter.dsl';
const also = (asked.get('also') ?? 'letter.dtd').split(',').filter(n => n);
const handles_name = asked.get('handles') ?? 'letter.json';

// A bar of buttons out of the handles: one for every mark and every list, one for every
// value of an attribute, those of a table, two for an attribute that goes in steps. A button
// keeps the keys where they are (it takes no focus) and shows what the
// selection has.
function bar(element, editor, view, handles) {
  const shown = [];
  const button = (label, command, pressed) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.addEventListener('mousedown', event => event.preventDefault());
    b.addEventListener('click', () => { view.run(command); view.input.focus({ preventScroll: true }); });
    if (pressed) shown.push(async () => b.setAttribute('aria-pressed', String(await pressed())));
    element.appendChild(b);
  };
  button('undo', () => editor.undo());
  button('redo', () => editor.redo());
  for (const handle of Object.keys(handles.marks ?? {}))
    button(handle, () => editor.toggle(handle), async () => (await editor.marks_now())[handle]);
  for (const handle of Object.keys(handles.lists ?? {}))
    button(handle, () => editor.toggle_list(handle), async () => (await editor.lists_now())[handle]);
  for (const [handle, known] of Object.entries(handles.attributes ?? {})) {
    for (const value of known.values ?? [])
      button(value, async () => editor.set_attribute(handle, await editor.attribute_now(handle) === value ? null : value),
        async () => await editor.attribute_now(handle) === value);
    if (known.steps) {
      button(handle + ' −', () => editor.step_attribute(handle, -1));
      button(handle + ' +', () => editor.step_attribute(handle, 1));
    }
  }
  // a table comes in by its size; its tools are there in a table only
  const tools = [];
  if (handles.table) {
    button('table 2\u00d73', () => editor.insert_table(2, 3));
    const tool = (label, command, pressed) => { button(label, command, pressed); tools.push(element.lastChild); };
    tool('row \u2191', () => editor.insert_row(-1));
    tool('row \u2193', () => editor.insert_row(1));
    tool('column \u2190', () => editor.insert_column(-1));
    tool('column \u2192', () => editor.insert_column(1));
    tool('row \u00d7', () => editor.delete_row());
    tool('column \u00d7', () => editor.delete_column());
    if (handles.table.border) tool('borders', () => editor.toggle_border(), () => editor.border_now());
  }
  view.on_change = async () => {
    for (const show of shown) await show();
    const inside = tools.length > 0 && await editor.in_table();
    for (const b of tools) b.hidden = !inside;
  };
  view.on_change();
}

async function bytes(path) {
  const answer = await fetch(path);
  if (!answer.ok) throw new Error(`${path}: ${answer.status}`);
  return new Uint8Array(await answer.arrayBuffer());
}

try {
  const files = {};
  for (const n of ['xml.dcl', name, stylesheet, ...also]) files['/work/' + n] = await bytes('sample/' + n);
  const core = new Core(await WebAssembly.compileStreaming(fetch('core.wasm')), { cwd: '/work', files: new MemoryFiles(files) });
  const engine = new Engine(await WebAssembly.compileStreaming(fetch('engine.wasm')),
    { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work', files: new MemoryFiles(files) });
  const text = new TextDecoder().decode(files['/work/' + name]);
  const answer = await fetch('sample/' + handles_name);
  const handles = answer.ok ? await answer.json() : {};
  const editor = new Editor({ core, engine, prolog: prolog_of(text), stylesheet, declaration: 'xml.dcl', ...handles });
  const opened = await editor.open(name);
  if (opened.status !== 0) throw new Error(`${name} is not opened (${opened.status})\n${opened.messages}`);
  const view = new View(editor, document.getElementById('pages'));
  await view.refresh();
  bar(document.getElementById('bar'), editor, view, handles);
  said.textContent = `${name}, set by ${stylesheet}: click into the text and type`;
  // for a look from the console
  globalThis.dazy = { editor, view, core, engine };
} catch (error) {
  said.textContent = String(error && error.message || error);
  throw error;
}
