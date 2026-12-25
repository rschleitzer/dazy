// What the examples of the chapter on HTML share: a document of the
// examples made pages of HTML by the engine, as the command line of the
// chapter makes them -- started in a directory of its own beside the
// document, with the copy of the outfit one directory up --, and what a
// page says of itself. Nothing is fetched and no browser is asked.
import { read, dazy_files } from './lab.mjs';
import { finished } from './tides.mjs';
import { MemoryFiles } from './wasi.mjs';
import { Engine } from './engine.mjs';

const engine_module = await WebAssembly.compile(read('engine.wasm'));
export const SHEET = 'docbook/dsssl/html.dsl';
// what names the directory of the pages for one run
export const DIR = ['-V', '(define %html-dir% "site")'];

// The book of tide tables as it stands when its index is done
// (tides/tides.xml with the terms of the chapter on indexing: tides.mjs),
// or `document` under `name`, with `more` beside it ({ name: text }),
// made pages by `sheet` with `given` before it on the command line. The
// engine is started where the book lies, or in `from`, a directory under
// that one, made before. { status, said, out, files } -- `files` what was
// written, by its name from where the book lies, as text (`bytes`: as it
// is).
export async function site(given = DIR, { sheet = SHEET, more = {}, document = null, name = 'tides.xml', from = '' } = {}) {
  const held = new MemoryFiles(dazy_files({ [name]: document ?? finished(), ...more }));
  if (from) held.dirs.add('/work/' + from);
  const engine = new Engine(engine_module, { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: from ? '/work/' + from : '/work', files: held });
  const up = from ? '../' : '';
  const { status, stderr, stdout } = await engine.run(['-t', 'sgml-html', ...given, '-d', up + sheet, `${up}docbook/xml.dcl`, up + name]);
  const files = {}, bytes = {};
  for (const path of held.written) {
    if (!path.startsWith('/work/')) continue;
    bytes[path.slice('/work/'.length)] = held.read(path);
    files[path.slice('/work/'.length)] = new TextDecoder().decode(held.read(path));
  }
  return { status, said: stderr.trim(), out: stdout, files, bytes };
}
// the command as the chapter writes it
export const command = (given = DIR, { sheet = SHEET, name = 'tides.xml', from = '' } = {}) => {
  const up = from ? '../' : '';
  return `$ dazzle -t sgml-html ${given.map(a => (/^-/.test(a) ? a : `'${a}'`)).join(' ')}${given.length ? ' ' : ''}-d ${up}${sheet} ${up}docbook/xml.dcl ${up}${name}`;
};
export const names = files => Object.keys(files).sort().join(' ');

// ---- what a page says ----
const plain = html => html.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
export const text_of = plain;
export const title_of = page => plain(/<title>([\s\S]*?)<\/title>/.exec(page)?.[1] ?? '');
// the links of its head, by what they are: { home, up, prev, next, index }
export const ways_of = page => Object.fromEntries([...page.matchAll(/<link rel="(home|up|prev|next|index)" href="([^"]+)"/g)].map(m => [m[1], m[2]]));
// the line of the pages it stands in
export const trail_of = page => [...(/<nav class="trail"[\s\S]*?<\/nav>/.exec(page)?.[0] ?? '').matchAll(/<li>([\s\S]*?)<\/li>/g)].map(m => plain(m[1])).join(' > ');
// the lines of a list of contents: [text, address]
export const contents_of = (page, which = 'toc') => {
  const nav = new RegExp(`<nav class="${which}"[\\s\\S]*?</nav>`).exec(page)?.[0] ?? '';
  return [...nav.matchAll(/<a href="([^"]+)">([\s\S]*?)<\/a>/g)].map(m => [plain(m[2]), m[1]]);
};
// A piece of a line as the page lays it: | where a line may end (a wbr),
// [..] around what is held together, and nothing else of its markup.
export const laid = html => plain(html.replace(/<wbr>/g, '|').replace(/<span class="nb">([^<]*)<\/span>/g, '[$1]'));
// its text: what stands in <main>, tags and all
export const main_of = page => /<main[^>]*>([\s\S]*?)<\/main>/.exec(page)?.[1] ?? '';
