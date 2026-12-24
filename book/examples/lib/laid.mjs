// book/examples/lib/laid.mjs -- what the examples of the parameters share
// where they ask how the pages were laid out: the harbour guide
// (guide/guide.xml) made longer or given more, set by the engine alone
// with parameters defined in a stylesheet over the copy's, and what a page
// says of its lines, its numbers and what is drawn on it. Lengths of a
// page description are thousandths of a point.
import { read, dazy_files, set_alone, over, DECLARATION } from './lab.mjs';
import { lines } from './facts.mjs';
import { MemoryFiles } from './wasi.mjs';
import { Engine } from './engine.mjs';

export const GUIDE = new TextDecoder().decode(read('guide/guide.xml'));
export const mm = length => Math.round(length / 1000 / 72 * 25.4 * 10) / 10;
export const pt = length => Math.round(length / 10) / 100;

// The guide with `before` laid before its section and `behind` before
// its end (text of the document).
export const guide_with = (before = '', behind = '') => GUIDE.replace('<section xml:id="tables">', before + '\n<section xml:id="tables">').replace('</book>', behind + '\n</book>');
// So many paragraphs of one line each.
export const paragraphs = (count, said = 'Paragraph') => Array.from({ length: count }, (_, n) => `<para>${said} ${n + 1}.</para>`).join('\n');

// The pages of `document` (text) set with `define` said over the dazy
// stylesheets; whatever the engine says is an error. `more`: files beside
// the document, `env`: what the engine finds in its environment beside
// what every example sets with.
export async function pages_of(document, define = '', { more = {}, env = null } = {}) {
  const files = dazy_files({ 'guide.xml': document, 'plan.svg': read('guide/plan.svg'), 'over.dsl': over(define), ...more });
  const { status, said, description } = env === null ? await set_alone(files, 'guide.xml', 'over.dsl') : await set_with(files, env);
  if (status !== 0 || said !== '') throw new Error(`not set with ${define}: status ${status} ${said}`);
  return description;
}
// The same with an environment of its own (set_alone has that of all
// examples, which names no directory of patterns).
const engine_module = await WebAssembly.compile(read('engine.wasm'));
async function set_with(files, env) {
  const held = new MemoryFiles({ ...files });
  const engine = new Engine(engine_module, { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML', ...env }, cwd: '/work', files: held });
  const { status, stderr } = await engine.run(['-t', 'canvas', '--origins', '-o', 'pages.json', '-d', 'over.dsl', DECLARATION, 'guide.xml']);
  return { status, said: stderr.trim(), description: status === 0 ? JSON.parse(held.text('/work/pages.json')) : null };
}

// The number each page prints at its foot, page by page.
export const feet = description => description.pages.map(page => lines({ pages: [page] })[0]?.text ?? '');
// The lines with a text, each with the place of its page in the book
// (`number`, from 1), and the first of them that begins with `start` /
// all that match.
export const all_lines = lines;
export const line_of = (description, start) => lines(description).find(l => l.text.startsWith(start));
export const lines_like = (description, pattern) => lines(description).filter(l => pattern.test(l.text));
// What is drawn on a page beside its text: the straight lines that are
// level or upright, and the filled rectangles.
export const level = page => page.ops.filter(op => op[0] === 'line' && op[2] === op[4]);
const upright = page => page.ops.filter(op => op[0] === 'line' && op[1] === op[3]);
export const shades = page => page.ops.filter(op => op[0] === 'rect');
// The frame around a line of a page: the nearest level line over it and
// under it and the nearest upright one at each side, where all four are
// there; null where one is missing.
export function frame_around(l) {
  const [x, y] = [l.line[0] + 1000, l.line[1] + l.line[3] / 2];
  const within = (a, b, v) => Math.min(a, b) <= v && v <= Math.max(a, b);
  const over_ = level(l.page).filter(op => op[2] < y && within(op[1], op[3], x)).sort((a, b) => b[2] - a[2])[0];
  const under = level(l.page).filter(op => op[2] > y && within(op[1], op[3], x)).sort((a, b) => a[2] - b[2])[0];
  const left = upright(l.page).filter(op => op[1] < x && within(op[2], op[4], y)).sort((a, b) => b[1] - a[1])[0];
  const right = upright(l.page).filter(op => op[1] > x && within(op[2], op[4], y)).sort((a, b) => a[1] - b[1])[0];
  return over_ && under && left && right ? { over: over_, under, left, right, thickness: over_[5], colour: over_[6] } : null;
}
// The columns a set of lines stands in: the lines sorted by where they
// begin, a new column where one begins more than `apart` further right
// than the one before it -- [{ x, lines }], x the leftmost beginning.
export function columns_of(found, apart = 40000) {
  const out = [];
  for (const l of [...found].sort((a, b) => a.line[0] - b.line[0])) {
    const column = out.at(-1);
    if (column && l.line[0] - column.most <= apart) { column.lines.push(l); column.most = l.line[0]; }
    else out.push({ x: l.line[0], most: l.line[0], lines: [l] });
  }
  for (const column of out) column.lines.sort((a, b) => a.line[1] - b.line[1]);
  return out;
}
