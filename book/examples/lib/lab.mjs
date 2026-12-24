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
  // (`declaration` among the options: another one than xml.dcl beside the document)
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

// DocBook as it was set for many years, and what also works: the document
// type of DocBook 5.0 and the DocBook DSSSL Stylesheets 1.79, where they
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

// DocBook as a book has it: a copy of the outfit for DocBook in docbook/
// beside the document -- the document type, the SGML declaration, the
// dazy stylesheets for DocBook, the hints, the stamp --, as
// docbook/outfit.py writes it (run.sh lays one into docbook/ here), with
// `more` beside it.
export function dazy_files(more = {}) {
  const files = files_of('docbook', 'docbook/');
  for (const [name, content] of Object.entries(more)) files['/work/' + name] = typeof content === 'string' ? new TextEncoder().encode(content) : content;
  return files;
}
export const SHEET = 'docbook/dsssl/dazy.dsl', DECLARATION = 'docbook/xml.dcl';
// A document written against another DocBook document type, held against
// the copy's: the system identifier in its document type declaration is
// another.
export const as_dazy = bytes => new TextDecoder().decode(bytes).replace(/(<!DOCTYPE\s+\S+\s+SYSTEM\s+")[^"]*"/, '$1docbook/dazy.dtd"');
// An editor as the application makes one for a DocBook document, over
// `doc` of `more`, set by `sheet` (the copy's stylesheet, or one over it
// that `more` holds).
export async function dazy(doc, more, options = {}, sheet = SHEET) {
  const handles = JSON.parse(text_of('docbook.json'));
  return lab(dazy_files(more), doc, sheet, { stops: true, exact: true, declaration: DECLARATION, ...handles, ...options }, { keeps: true });
}
// What the engine makes of `doc` by itself, as a command line would have
// it: the pages' description, or what it said. `more`: arguments before
// the stylesheet (-V "(define ...)").
export async function set_alone(files, doc, sheet = SHEET, more = [], declaration = DECLARATION) {
  const held = new MemoryFiles({ ...files });
  const engine = new Engine(engine_module, { env: ENV, cwd: '/work', files: held });
  const { status, stderr } = await engine.run(['-t', 'canvas', '--origins', '-o', 'pages.json', ...more, '-d', sheet, declaration, doc]);
  return { status, said: stderr.trim(), description: status === 0 ? JSON.parse(held.text('/work/pages.json')) : null };
}
// The lines of all pages as text, each with the number of its page.
export const lines_of = description => description.pages.flatMap((page, number) => page.lines.map(line => ({ page: number + 1, line, text: said(page, line) })));
// A stylesheet over the copy's that says `body` again -- a parameter
// defined, a rule --, as a file beside the document would.
export const over = body => `<!DOCTYPE style-sheet PUBLIC "-//James Clark//DTD DSSSL Style Sheet//EN" [
<!ENTITY dazy.dsl SYSTEM "docbook/dsssl/dazy.dsl" CDATA DSSSL>
]>
<style-sheet>
<style-specification use="dazy">
<style-specification-body>
${body}
</style-specification-body>
</style-specification>
<external-specification id="dazy" document="dazy.dsl">
</style-sheet>
`;

// A STYLESHEET MADE FROM THE DOCUMENT TYPE (plain.mjs), for `doc` of a
// directory as the application makes one where the directory has no
// stylesheet: { files, made } -- `made.text` the stylesheet, laid into
// `files` under `name` (a file of that name the directory has is not
// taken). The document type's hints are read where it has some.
export async function made_for(dir, doc, name) {
  const { plain_of } = await import('./plain.mjs');
  const files = files_of(dir);
  for (const path of Object.keys(files)) if (/\.(dsl|dsssl)$/.test(path)) delete files[path];
  const core = core_of(files);
  const opened = await core.open(doc, { declaration: 'xml.dcl' });
  if (opened.status !== 0) throw new Error(`${doc} is not opened: ${opened.messages}`);
  const made = await plain_of(core);
  files['/work/' + name] = new TextEncoder().encode(made.text);
  return { files, made };
}
// The rules of a stylesheet's text, a line each: what begins a rule, to
// the end of its line (a rule over several lines by its first).
export const rules_of = text => text.split('\n').filter(line => /^\((element|mode|default)\b/.test(line)).map(line => line.replace(/\s+$/, ''));
// The lines of all pages with a text, each with the faces and sizes of its
// pieces: [{ text, faces, x }], lengths in points.
export function shown_of(description) {
  const out = [];
  for (const page of description.pages) for (const line of page.lines) {
    const pieces = line[5].filter(run => run[2] >= 0);
    if (pieces.length === 0) continue;
    let text = '', end = null;
    for (const run of line[5]) {
      if (run[2] >= 0 && end !== null && run[0] - end > 500 && !text.endsWith(' ')) text += ' ';
      text += run[2] < 0 ? ' ' : page.ops[run[2]][6].slice(run[3], run[3] + run[4]);
      end = run[0] + run[1];
    }
    const faces = [...new Set(pieces.map(run => { const op = page.ops[run[2]]; return `${description.fonts[op[3]].standard} ${op[4] / 1000}`; }))];
    out.push({ text: text.replace(/\s+/g, ' ').trim(), faces: faces.join(', '), x: line[0] / 1000, whose: pieces.every(run => run[5] < 0) ? "the stylesheet's" : pieces.some(run => run[5] < 0) ? 'both' : "the document's", line, page });
  }
  return out;
}
