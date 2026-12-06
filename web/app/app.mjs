// The editor's page: a document, its DTD and a stylesheet out of sample/,
// opened in the core, set by the engine, and edited.
//
//   web/app/build.sh <dir> && python3 -m http.server -d <dir>
//
// ?document=...&stylesheet=...&also=a,b names other files of sample/ (the
// document, its stylesheet, and what they refer to: a DTD, entities).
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
  const editor = new Editor({ core, engine, prolog: prolog_of(text), stylesheet, declaration: 'xml.dcl', line_break: 'br', marks: { bold: 'b', italic: 'i' } });
  const opened = await editor.open(name);
  if (opened.status !== 0) throw new Error(`${name} is not opened (${opened.status})\n${opened.messages}`);
  const view = new View(editor, document.getElementById('pages'));
  await view.refresh();
  said.textContent = `${name}, set by ${stylesheet}: click into the text and type`;
  // for a look from the console
  globalThis.dazy = { editor, view, core, engine };
} catch (error) {
  said.textContent = String(error && error.message || error);
  throw error;
}
