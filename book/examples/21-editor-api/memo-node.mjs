import { readFileSync, writeFileSync } from 'node:fs';
import { MemoryFiles } from './wasi.mjs';
import { Core, REFUSED } from './core.mjs';
import { Engine } from './engine.mjs';
import { Editor, prolog_of } from './editor.mjs';

const read = name => readFileSync(new URL(name, import.meta.url));
const files = {};
for (const name of ['xml.dcl', 'memo.dtd', 'memo.xml', 'memo.dsl']) files['/work/' + name] = read('memo/' + name);

const core = new Core(await WebAssembly.compile(read('core.wasm')),
  { cwd: '/work', files: new MemoryFiles(files) });
const engine = new Engine(await WebAssembly.compile(read('engine.wasm')),
  { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work', files: new MemoryFiles(files) });
const editor = new Editor({
  core, engine, prolog: prolog_of(read('memo/memo.xml').toString()), stylesheet: 'memo.dsl', declaration: 'xml.dcl',
  paragraph: 'p',
  marks: { italic: 'em', bold: { element: 'em', attribute: 'kind', values: ['strong'] } },
});

const { status, messages } = await editor.open('memo.xml');
if (status !== 0) throw new Error(messages);
console.log('pages:', editor.description.pages.length);

// a click on the subject: the second line of the first page (the first is the page number)
const [x, top, , height] = editor.description.pages[0].lines[1];
await editor.click(0, x, top + height / 2);
console.log('the caret is in:', (await editor.path()).map(step => step.name).join(' > '));

// typing, a step with the Shift key, a mark
await editor.insert('Re: ');
await editor.step(1, { word: true, extend: true });
console.log('selected:', JSON.stringify(await editor.copy()));
console.log('italic:', await editor.toggle('italic'));

// the document type decides: a subject takes no emphasis
const { reason, missed } = await core.refusal();
console.log('refused:', reason === REFUSED.INVALID, JSON.stringify(missed));
console.log((await core.xml()).slice(0, 44));

// taken back, and the page as a PDF
await editor.undo();
console.log((await core.xml()).slice(0, 40));
writeFileSync(new URL('memo.pdf', import.meta.url), await editor.pdf());
