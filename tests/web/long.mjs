// What a stroke of a key costs in a long document, and where the time goes.
//
//   node tests/web/long.mjs <core-dir> <engine-dir> <data-dir> [paragraphs ...]
//     core-dir     what web/build.sh built (core.wasm, core.mjs, editor.mjs, ...)
//     engine-dir   dazzle's engine as a library (engine.wasm, engine.mjs, ...)
//     data-dir     tests/data: letter.dtd, letter.dsl, xml.dcl
//     paragraphs   sizes to measure (default: 10 50 200 1000)
//
// No test: it prints, for a letter of so many paragraphs, the median of
// thirty strokes -- the whole of one (the editor's `insert`), and its parts
// taken alone: the step in the core, the XML written, the engine setting
// it, the page description read, the paragraphs told to the core, the
// geometry --, what the pages say block by block (not part of a stroke: a
// view writes it a moment later), and what a step of the caret, a line
// down and copying everything cost. The page is set anew for every stroke, all of it; that
// is what this is here to watch.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { join, resolve } from 'node:path';
import process from 'node:process';

const [core_dir, engine_dir, data] = process.argv.slice(2, 5).map(p => resolve(p));
if (!data) {
  console.log('usage: node long.mjs <core-dir> <engine-dir> <data-dir> [paragraphs ...]');
  process.exit(2);
}
const sizes = process.argv.slice(5).map(Number);
if (sizes.length === 0) sizes.push(10, 50, 200, 1000);
const load = (dir, name) => import(pathToFileURL(join(dir, name)).href);
const { Core } = await load(core_dir, 'core.mjs');
const core_wasi = await load(core_dir, 'wasi.mjs');
const { Engine } = await load(engine_dir, 'engine.mjs');
const { Geometry } = await load(core_dir, 'geometry.mjs');
const { page_blocks } = await load(core_dir, 'blocks.mjs');
const { Editor, prolog_of } = await load(core_dir, 'editor.mjs');
const engine_wasi = await load(engine_dir, 'wasi.mjs');
const declaration = readFileSync(join(data, 'xml.dcl')), dtd = readFileSync(join(data, 'letter.dtd')), stylesheet = readFileSync(join(data, 'letter.dsl'));
const sentence = 'It goes on for a while, so that the paragraph is broken into lines more than once and a <b>word</b> typed into it moves what <i>stands</i> behind it. ';
const median = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
const STROKES = 30;

for (const n of sizes) {
  let body = '';
  for (let i = 0; i < n; i++) body += `<p id="p${i + 1}">Paragraph ${i + 1}. ${sentence}${sentence}</p>\n`;
  const letter = `<?xml version="1.0"?>\n<!DOCTYPE letter SYSTEM "letter.dtd">\n<letter><head>Greetings</head>\n${body}</letter>\n`;
  const core_files = new core_wasi.MemoryFiles({ '/work/xml.dcl': declaration, '/work/letter.dtd': dtd, '/work/letter.xml': letter });
  const core = new Core(await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm'))), { cwd: '/work', files: core_files });
  const engine_files = new engine_wasi.MemoryFiles({ '/work/xml.dcl': declaration, '/work/letter.dtd': dtd, '/work/letter.dsl': stylesheet });
  const engine = new Engine(await WebAssembly.compile(readFileSync(join(engine_dir, 'engine.wasm'))),
    { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work', files: engine_files });
  const editor = new Editor({ core, engine, prolog: prolog_of(letter), stylesheet: 'letter.dsl', declaration: 'xml.dcl' });
  let t = performance.now();
  if ((await editor.open('letter.xml')).status !== 0) { console.log(`${n} paragraphs: the letter is not opened`); continue; }
  const opened = performance.now() - t;
  const pages = editor.description.pages.length, lines = editor.geometry.lines.length;
  // the caret into the middle of the document
  const middle = editor.geometry.lines[lines >> 1];
  await editor.click(middle.page, middle.x + 30000, middle.top + 1);

  const parts = { core: [], xml: [], engine: [], read: [], blocks: [], geometry: [], said: [], stroke: [], step: [], line: [] };
  for (let i = 0; i < STROKES; i++) {
    const t0 = performance.now();
    await core.group();
    await core.type('a');
    const t1 = performance.now();
    const xml = await core.xml();
    const t2 = performance.now();
    engine_files.write('/work/long.xml', editor.prolog + xml + '\n');
    await engine.run(['-t', 'canvas', '--origins', '-o', 'long.json', '-d', 'letter.dsl', 'xml.dcl', 'long.xml']);
    const t3 = performance.now();
    const description = JSON.parse(engine_files.text('/work/long.json'));
    const t4 = performance.now();
    const bare = new Set(), seen = new Set();
    for (const page of description.pages)
      for (const [element, , , paragraph] of page.marks || []) {
        if (paragraph !== 1 || seen.has(element)) continue;
        seen.add(element);
        if (await core.block_at(element)) bare.add(element);
      }
    const t5 = performance.now();
    new Geometry(description, { bare });
    const t6 = performance.now();
    parts.core.push(t1 - t0); parts.xml.push(t2 - t1); parts.engine.push(t3 - t2);
    // what the pages say to whoever cannot see them (blocks.mjs); a view does that a moment after the stroke, not with it
    page_blocks(description);
    const t7 = performance.now();
    parts.read.push(t4 - t3); parts.blocks.push(t5 - t4); parts.geometry.push(t6 - t5); parts.said.push(t7 - t6);
  }
  for (let i = 0; i < STROKES; i++) {
    const t0 = performance.now();
    await editor.insert('b');
    await editor.caret();
    const t1 = performance.now();
    await editor.step(1);
    await editor.caret();
    const t2 = performance.now();
    await editor.line(1);
    await editor.caret();
    const t3 = performance.now();
    parts.stroke.push(t1 - t0); parts.step.push(t2 - t1); parts.line.push(t3 - t2);
  }
  t = performance.now();
  await editor.select_all();
  const text = await editor.copy();
  const copied = performance.now() - t;
  const ms = k => median(parts[k]).toFixed(2);
  console.log(`${n} paragraphs, ${pages} pages, ${lines} lines, ${letter.length} characters of XML: opened in ${opened.toFixed(0)} ms; ` +
    `a stroke ${ms('stroke')} ms (the core ${ms('core')}, its XML ${ms('xml')}, the engine ${ms('engine')}, the description read ${ms('read')}, ` +
    `the paragraphs told ${ms('blocks')}, the geometry ${ms('geometry')}); what the pages say ${ms('said')} ms; a step of the caret ${ms('step')} ms, a line down ${ms('line')} ms; ` +
    `everything selected and copied in ${copied.toFixed(1)} ms (${text.length} characters); memory: the core ${core.memory_bytes()} bytes, the engine ${engine.memory_bytes()}`);
}
