// book/examples/lib/lab.mjs -- what the checks of The dazy Book share: an
// editor without a screen over the files of a directory.
//
//   const { core, engine, editor, opened, files } = await lab('memo', 'memo.xml', 'memo.dsl', handles);
//
// run.sh lays this file beside the built pieces (core.mjs, engine.mjs,
// editor.mjs ...) and beside the directories of the examples' documents
// (memo/, notice/ ...), each with xml.dcl in it; every path here is taken
// from where this file lies.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { MemoryFiles } from './wasi.mjs';
import { Core } from './core.mjs';
import { Engine, Session } from './engine.mjs';
import { Editor, prolog_of } from './editor.mjs';

export const read = name => readFileSync(new URL(name, import.meta.url));
export const text_of = name => read(name).toString();
// a document on one line, to print it
export const flat = xml => xml.replace(/\s*\n\s*/g, ' ');

const core_module = await WebAssembly.compile(read('core.wasm'));
const engine_module = await WebAssembly.compile(read('engine.wasm'));
const ENV = { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' };

// the files of a directory, and of those in it, as the two libraries are given them
export function files_of(dir, under = '') {
  const files = {};
  const at = new URL(dir.endsWith('/') ? dir : dir + '/', import.meta.url);
  for (const name of readdirSync(at)) {
    if (name.startsWith('.')) continue;
    if (statSync(new URL(name, at)).isDirectory()) Object.assign(files, files_of(dir.replace(/\/$/, '') + '/' + name, under + name + '/'));
    else files['/work/' + under + name] = readFileSync(new URL(name, at));
  }
  return files;
}

// A core over files ({ '/work/name': bytes }).
export const core_of = files => new Core(core_module, { cwd: '/work', files: new MemoryFiles(files) });

// An editor over the files of `dir`, with `more` laid over them
// ({ name: text or bytes }); `keeps`: with an engine that keeps what it
// made (dazzle's Session).
export async function lab(dir, doc, dsl, options = {}, { keeps = false, more = {} } = {}) {
  const files = typeof dir === 'string' ? files_of(dir) : dir;
  for (const [name, content] of Object.entries(more)) files['/work/' + name] = typeof content === 'string' ? new TextEncoder().encode(content) : content;
  const core = core_of(files);
  const engine = new (keeps ? Session : Engine)(engine_module, { env: ENV, cwd: '/work', files: new MemoryFiles(files) });
  const text = new TextDecoder().decode(files['/work/' + doc]);
  const editor = new Editor({ core, engine, prolog: prolog_of(text), stylesheet: dsl, declaration: 'xml.dcl', ...options });
  const opened = await editor.open(doc);
  return { files, core, engine, editor, opened };
}

// What a line of a page says: its runs as text (a space for white space).
export const said = (page, line) => line[5].map(run => run[2] < 0 ? ' ' : page.ops[run[2]][6].slice(run[3], run[3] + run[4])).join('');
// The names of the elements the caret is in.
export const path_of = async editor => (await editor.path()).map(step => step.name).join(' > ');
// The first element of a name (the `nth` of them), its node.
export async function node_of(core, name, nth = 0) {
  for (let e = 0, n = await core.elements(), seen = 0; e < n; e++) {
    const node = await core.element_node(e);
    if (await core.name(node) === name && seen++ === nth) return node;
  }
  return -1;
}

// DocBook as the book itself is set: its document type and the stylesheets
// lie beside the book (not in the repository); run.sh says where in
// DAZY_BOOK, and skips what needs them where they are not.
export function docbook_files(more = {}) {
  const book = process.env.DAZY_BOOK;
  if (!book) throw new Error('DAZY_BOOK is not set (run.sh sets it)');
  const files = {};
  const walk = (dir, under) => {
    for (const name of readdirSync(dir)) {
      if (name.startsWith('.')) continue;
      const path = dir + '/' + name;
      if (statSync(path).isDirectory()) walk(path, under + name + '/');
      else files['/work/' + under + name] = readFileSync(path);
    }
  };
  for (const name of ['docbook.dtd', 'xml.dcl', 'catalog']) files['/work/' + name] = readFileSync(book + '/' + name);
  walk(book + '/iso8879', 'iso8879/');
  walk(book + '/dsssl-stylesheets', 'dsssl-stylesheets/');
  for (const [name, content] of Object.entries(more)) files['/work/' + name] = typeof content === 'string' ? new TextEncoder().encode(content) : content;
  return files;
}
// An editor as the application makes one for a DocBook document: DocBook's
// handles, every place its own, the arrow keys resting between elements,
// an engine that keeps -- over `doc` of `more`.
export async function docbook(doc, more, options = {}) {
  const handles = JSON.parse(text_of('docbook.json'));
  return lab(docbook_files(more), doc, 'dsssl-stylesheets/print/docbook.dsl', { stops: true, exact: true, ...handles, ...options }, { keeps: true });
}
