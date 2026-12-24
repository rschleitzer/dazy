import { MemoryFiles } from './wasi.mjs';
import { Core, ATOMIC } from './core.mjs';
import { Session } from './engine.mjs';
import { Editor, prolog_of } from './editor.mjs';
import { View } from './view.mjs';
import { hints_of } from './hints.mjs';
import { bar } from './bar.mjs';
import { path_bar } from './path.mjs';

const said = document.getElementById('said');
const files = {};
for (const name of ['xml.dcl', 'memo.dtd', 'memo.ed', 'memo.xml', 'memo.dsl']) {
  const answer = await fetch('hinted/' + name);
  if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
  files['/work/' + name] = new Uint8Array(await answer.arrayBuffer());
}
const core = new Core(await WebAssembly.compileStreaming(fetch('core.wasm')),
  { cwd: '/work', files: new MemoryFiles(files) });
// an engine that keeps what it made: a key is set from its pages
const engine = new Session(await WebAssembly.compileStreaming(fetch('engine.wasm')),
  { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work', files: new MemoryFiles(files) });

// the hints of the document type are known after a parse: the document
// is opened once for them, and the editor opens it again
if ((await core.open('memo.xml', { declaration: 'xml.dcl' })).status !== 0) throw new Error('memo.xml is not opened');
const hints = await hints_of(core);
for (const line of [...hints.errors, ...hints.warnings]) console.warn('hint: ' + line);
const handles = { ...hints.handles, references: { element: 'see', attribute: 'to' } };

const text = new TextDecoder().decode(files['/work/memo.xml']);
const editor = new Editor({ core, engine, prolog: prolog_of(text), stylesheet: 'memo.dsl', declaration: 'xml.dcl', ...handles });
const opened = await editor.open('memo.xml');
if (opened.status !== 0) throw new Error(`memo.xml is not opened (${opened.status})\n${opened.messages}`);
// a reference comes and goes as a whole
await core.protect(ATOMIC, 'see');

const view = new View(editor, document.getElementById('pages'), { label: 'Memo', roles: handles.roles });
await view.refresh();

// whoever shows what the selection has is told after every command
const told = [];
let why = '', resting = 0;
view.on_change = async () => {
  for (const tell of told) await tell();
  said.textContent = why;
  why = '';
  // when the hand rests, the whole document is set
  clearTimeout(resting);
  if (editor.loose) resting = setTimeout(() => { if (editor.loose && view.waiting === 0) view.run(() => editor.settle()); }, 700);
};
view.on_refused = ({ missed }) => {
  why = missed && missed.how === 'element' ? `not done: no ${missed.name} there` : 'not done';
};
view.on_unset = ({ messages }) => { why = 'not done: the stylesheet does not set that -- ' + messages.split('\n')[0]; };
view.links = true;

bar(document.getElementById('bar'), editor, view, handles, told);
path_bar(document.getElementById('path'), editor, view, told);
await view.on_change();

globalThis.dazy = { core, engine, editor, view };
