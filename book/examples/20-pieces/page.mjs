import { MemoryFiles } from './wasi.mjs';
import { Core } from './core.mjs';
import { Engine } from './engine.mjs';
import { Editor, prolog_of } from './editor.mjs';
import { View } from './view.mjs';

const said = document.getElementById('said');

// the files of the document, in memory: what the two libraries read
const files = {};
for (const name of ['xml.dcl', 'memo.dtd', 'memo.xml', 'memo.dsl']) {
  const answer = await fetch('memo/' + name);
  if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
  files['/work/' + name] = new Uint8Array(await answer.arrayBuffer());
}

// the core holds the document, the engine sets it
const core = new Core(await WebAssembly.compileStreaming(fetch('core.wasm')),
  { cwd: '/work', files: new MemoryFiles(files) });
const engine = new Engine(await WebAssembly.compileStreaming(fetch('engine.wasm')),
  { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work', files: new MemoryFiles(files) });

// the editor: the two, the stylesheet, and what a key means
const text = new TextDecoder().decode(files['/work/memo.xml']);
const editor = new Editor({
  core, engine, prolog: prolog_of(text), stylesheet: 'memo.dsl', declaration: 'xml.dcl',
  paragraph: 'p',
  marks: { italic: 'em', bold: { element: 'em', attribute: 'kind', values: ['strong'] } },
});
const opened = await editor.open('memo.xml');
if (opened.status !== 0) throw new Error(`memo.xml is not opened (${opened.status})\n${opened.messages}`);

// the view: pages, caret, keys and pointer
const view = new View(editor, document.getElementById('pages'), { label: 'Memo' });
await view.refresh();
view.on_change = async () => {
  said.textContent = (await editor.path()).map(step => step.name).join(' > ');
};
view.on_refused = () => { said.textContent = 'the document type does not take that here'; };
await view.on_change();

// for a look from the console
globalThis.dazy = { core, engine, editor, view };
