// tests/web/walked.mjs -- what the application's editor does beyond a
// host's, each by a switch of its own: what is copied is as the page sets
// it, the clipboard carries code and what is set low, the Enter key goes
// on from a heading behind which no paragraph may stand, a command that
// goes a level deeper or less deep says which it was when it is refused
// -- and without the switches all of it is as it was.
//
//   node walked.mjs <core-dir> <engine-dir> <data-dir> <handles.json>
//
// The book of DocBook's shape, whose paragraphs are broken into lines in
// their file and indented, with DocBook's handles.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const [core_dir, engine_dir, root, handles_path] = process.argv.slice(2, 6).map(p => resolve(p));
if (!handles_path) {
  console.log('usage: node walked.mjs <core-dir> <engine-dir> <data-dir> <handles.json>');
  process.exit(2);
}
const load = (dir, name) => import(pathToFileURL(join(dir, name)).href);
const { Core, REFUSED } = await load(core_dir, 'core.mjs');
const core_wasi = await load(core_dir, 'wasi.mjs');
const { Engine } = await load(engine_dir, 'engine.mjs');
const engine_wasi = await load(engine_dir, 'wasi.mjs');
const { Editor, prolog_of } = await load(core_dir, 'editor.mjs');
const { from_html, to_html } = await load(core_dir, 'clipboard.mjs');

const failures = [];
let checks = 0, failed = 0;
const check = (held, text) => { checks++; if (!held) { failed++; if (failures.length < 12) failures.push(text); } };
const stop = text => { console.log(`dazy-walked: FAIL -- ${text}`); process.exit(1); };

const files = {};
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.')) continue;
    const path = join(dir, name), s = statSync(path);
    if (s.isDirectory()) walk(path);
    else files['/work/' + relative(root, path)] = readFileSync(path);
  }
})(root);
const handles = JSON.parse(readFileSync(handles_path, 'utf8'));
// (the book's document type has no element for an address: one is declared here, with what stands in a line in it)
{
  const inline = '<!ENTITY % inline "#PCDATA|';
  const dtd = new TextDecoder().decode(files['/work/docbook.dtd']);
  if (!dtd.includes(inline)) stop('the document type of the book has no entity for what stands in a line');
  files['/work/docbook.dtd'] = new TextEncoder().encode(dtd.replace(inline, inline + 'link|') + '<!ELEMENT link (#PCDATA|emphasis|code|subscript)*>\n<!ATTLIST link href CDATA #IMPLIED>\n');
}
const address = { element: 'link', attribute: 'href' };
const source = new TextDecoder().decode(files['/work/docbook.xml']);
const core_module = await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm'))), engine_module = await WebAssembly.compile(readFileSync(join(engine_dir, 'engine.wasm')));

// an editor at the book: a host's (`more` {}), or with the application's switches
async function editor_with(more) {
  const core = new Core(core_module, { cwd: '/work', files: new core_wasi.MemoryFiles({ ...files }) });
  const engine = new Engine(engine_module, { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work', files: new engine_wasi.MemoryFiles({ ...files }) });
  const editor = new Editor({ core, engine, prolog: prolog_of(source), stylesheet: 'docbook.dsl', declaration: 'xml.dcl', ...handles, ...more });
  const opened = await editor.open('docbook.xml');
  if (opened.status !== 0) stop(`docbook.xml is not opened: status ${opened.status}\n${opened.messages}`);
  for (const element of handles.atomic) await core.protect(2, element);
  const all = async name => { const out = []; for (let e = 0, n = await core.elements(); e < n; e++) { const node = await core.element_node(e); if (await core.name(node) === name) out.push(node); } return out; };
  const saying = async text => { for (let e = 0, n = await core.elements(); e < n; e++) { const node = await core.element_node(e); if ((await core.own_text(node)).includes(text)) return node; } return -1; };
  const select = async node => { await core.keep(0, node, 0, true); await core.keep(1, node, await core.units(node), true); };
  return { core, editor, all, saying, select };
}
// (the application's handles have a mark `sub` from the hints of the document type)
const host = await editor_with({}), app = await editor_with({ exact: true, stops: true, written: true, flowed: true, carries: true, onward: true, address, marks: { ...handles.marks, sub: 'subscript' } });
// (and an editor that carries more without every place being its own: text goes on as the character before it)
const loose = await editor_with({ carries: true, address });

// ---- what is copied: as the file has it, and as the page sets it ----
for (const [who, e] of [['a host', host], ['the application', app]]) {
  const para = await e.saying('A paragraph with');
  await e.select(para);
  const text = await e.editor.copy(), html = await e.editor.copy_html();
  if (e === host) {
    check(/with\r?\n\s+code and a part/.test(text) && /It is broken into lines in its file, and indented\.$/.test(text) && !text.includes('\uFFFC'),
      `${who} copies a paragraph as its file has it, the ends of its lines and their indentation in it: ${JSON.stringify(text)}`);
    check(/reference to\s*\.\s/.test(text), `and nothing for a reference: ${JSON.stringify(text)}`);
    check(/with\r?\n\s+<code>|with\s+code/.test(html) && !html.includes('<code>'), `its HTML has the three marks and no other: ${html}`);
  } else {
    const shown = e.editor.geometry.written(await e.core.element_index((await e.all('xref'))[0]));
    check(shown.length > 3, `the page shows a text for the reference: ${JSON.stringify(shown)}`);
    check(text === `A paragraph with emphasis, with code and a part of it, with a literal and a reference to ${shown}. It is broken into lines in its file, and indented.`,
      `${who} copies it as the page sets it -- one space for a run of white space, none at its ends, the reference as its text: ${JSON.stringify(text)}`);
    check(html === `<p>A paragraph with <i>emphasis</i>, with <code>code and a part of it</code>, with a literal and a reference to ${shown.replace(/&/g, '&amp;')}. It is broken into lines in its file, and indented.</p>`,
      `and its HTML says the same, code as code: ${html}`);
    // (text that keeps its lines keeps them)
    await e.select((await e.all('programlisting'))[0]);
    check((await e.editor.copy()).split(/\r?\n/).length === 2 && (await e.editor.copy()).includes('  (* 2 x))   ; two blanks'), `text that keeps its lines is copied with them: ${JSON.stringify(await e.editor.copy())}`);
    // (two paragraphs: a line each)
    const note = (await e.all('note'))[0];
    await e.select(note);
    check(await e.editor.copy() === 'A note\nWhat a note says is a paragraph in it.', `two paragraphs are a line each, with nothing of the file between them: ${JSON.stringify(await e.editor.copy())}`);
  }
}

// ---- what is put in: code and what is set low ----
const rich = '<p>Run <code>tool</code> with H<sub>2</sub>O and <a href="https://tool.example/help">the help</a>.</p>';
check(JSON.stringify(from_html(rich)) === JSON.stringify([{ list: null, runs: [{ text: 'Run tool with H2O and the help.', marks: [] }] }]), `read as ever, HTML has three marks and code is text: ${JSON.stringify(from_html(rich))}`);
{
  const read = from_html(rich, { more: true });
  check(read[0].runs.map(r => `${r.text}|${r.marks.join('+')}|${r.href ?? ''}`).join('/') === 'Run ||/tool|code|/ with H||/2|sub|/O and ||/the help||https://tool.example/help/.||', `read for an editor that carries more: ${JSON.stringify(read)}`);
  check(to_html(read, { more: true }) === '<p>Run <code>tool</code> with H<sub>2</sub>O and <a href="https://tool.example/help">the help</a>.</p>' && to_html(read) === '<p>Run tool with H2O and the help.</p>', `and written: ${to_html(read, { more: true })}`);
}
for (const [who, e] of [['a host', host], ['the application', app]]) {
  const para = await e.saying('Its only paragraph.');
  await e.core.keep(0, para, await e.core.units(para), true); await e.core.keep(1, para, await e.core.units(para), true);
  check(await e.editor.paste_html(rich), `${who} takes HTML`);
  const now = await e.core.xml(para);
  if (e === host) check(now === '<para>Its only paragraph.Run tool with H2O and the help.</para>', `as text: ${now}`);
  // (the text of a link is in the element for an address, behind the text before it)
  else check(now === '<para>Its only paragraph.Run <code>tool</code> with H<subscript>2</subscript>O and <link href="https://tool.example/help">the help</link>.</para>', `with code as code and what is set low as that: ${now}`);
  await e.editor.undo();
}

// ---- the text of a link with marks in it: ONE link over exactly that text ----
{
  const to = 'https://tool.example/a?b=1&c="d"', a = `<a href="${to.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}">`, at = `<link href="${to.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}">`;
  const strong = '<emphasis role="strong">', cases = [
    ['a mark that is all of it', `<p>one ${a}<b>bold</b></a> two</p>`, `one ${at}${strong}bold</emphasis></link> two`, `<p>one ${a}<b>bold</b></a> two</p>`],
    ['a mark behind plain text', `<p>${a}plain <b>bold</b></a></p>`, `${at}plain ${strong}bold</emphasis></link>`, `<p>${a}plain <b>bold</b></a></p>`],
    ['a mark before plain text', `<p>x ${a}<i>slanted</i> plain</a>.</p>`, `x ${at}<emphasis>slanted</emphasis> plain</link>.`, `<p>x ${a}<i>slanted</i> plain</a>.</p>`],
    ['two marks', `<p>one ${a}<b>bold</b> <i>both</i> <code>c</code></a> two</p>`, `one ${at}${strong}bold</emphasis> <emphasis>both</emphasis> <code>c</code></link> two`, `<p>one ${a}<b>bold</b> <i>both</i> <code>c</code></a> two</p>`],
    ['two links side by side', `<p>${a}first</a><a href="https://tool.example/b">second <b>b</b></a> end</p>`, `${at}first</link><link href="https://tool.example/b">second ${strong}b</emphasis></link> end`, `<p>${a}first</a><a href="https://tool.example/b">second <b>b</b></a> end</p>`],
  ];
  for (const [who, e] of [['every place its own', app], ['text going on as the character before it', loose]]) {
    for (const [what, html, linked, back] of cases) {
      // (where text goes on as the character before it, the text of a link is text, with its marks)
      const expected = e === app ? linked : linked.replace(/<link[^>]*>|<\/link>/g, '');
      const para = await e.saying('Its only paragraph.');
      await e.core.keep(0, para, await e.core.units(para), true); await e.core.keep(1, para, await e.core.units(para), true);
      await e.editor.enter();
      check(await e.editor.paste_html(html), `${who}, ${what}: taken`);
      const { focus } = await e.editor.selection(), made = await e.core.block_of(focus.holder), now = (await e.core.xml(made)).replace(/^<para>|<\/para>$/g, '');
      check(now === expected, `${who}, ${what}: one link over exactly its text, the marks in it: ${now}`);
      // (and what is copied of it says the address again)
      await e.select(made);
      if (e === app) check(await e.editor.copy_html() === back, `${who}, ${what}: copied, the link goes out with its address: ${await e.editor.copy_html()}`);
      await e.editor.undo(); await e.editor.undo();
      check((await e.core.xml(para)) === '<para>Its only paragraph.</para>' && !(await e.core.xml()).includes('<link'), `${who}, ${what}: taken back`);
    }
  }
  // (put into the text of a link that is there, plain text stays text of that link)
  {
    const e = loose, para = await e.saying('Its only paragraph.');
    await e.core.keep(0, para, await e.core.units(para), true); await e.core.keep(1, para, await e.core.units(para), true);
    await e.core.type(' there');
    await e.core.keep(0, para, await e.core.units(para) - 5, true);
    check(await e.core.mark('link'), 'a link laid by hand');
    const link = (await e.all('link'))[0];
    await e.core.keep(0, link, 2, true); await e.core.keep(1, link, 2, true);
    await e.editor.paste_html('<p>XY</p>');
    check((await e.core.xml(link)).includes('>thXYere</link>'), `plain text put into a link that is there is text of it: ${await e.core.xml(link)}`);
    while (await e.core.can_undo()) await e.editor.undo();
  }
}

// ---- the Enter key in a heading behind which no paragraph may stand ----
for (const [who, e] of [['a host', host], ['the application', app]]) {
  const title = (await e.all('title'))[0], was = await e.core.xml();
  await e.core.keep(0, title, await e.core.units(title), true); await e.core.keep(1, title, await e.core.units(title), true);
  const refusals = await e.core.refusals(), done = await e.editor.enter(), { focus } = await e.editor.selection();
  if (e === host) check(done === false && await e.core.refusals() > refusals && focus.holder === title, `${who}: the Enter key at the end of the book's title is refused`);
  else check(done === true && focus.holder === (await e.all('title'))[1] && focus.at === 0, `${who}: it goes on to the title of the first chapter (${await e.core.name(focus.holder)}@${focus.at})`);
  check(await e.core.xml() === was, 'and nothing is made');
}

// ---- a level deeper, less deep: which command it was ----
{
  const e = app, first = await e.saying('The first item.');
  await e.core.keep(0, first, 1, true); await e.core.keep(1, first, 1, true);
  e.editor.declined = null;
  check(await e.editor.item_level(1) === false && e.editor.declined === 'item deeper' && (await e.core.refusal()).reason === REFUSED.NODE && (await e.core.refusal()).node >= 0, `the first item does not go deeper, and the editor says which command it was: ${e.editor.declined}`);
  e.editor.declined = null;
  check(await e.editor.item_level(-1) === false && e.editor.declined === 'item out', `nor out of the outermost list: ${e.editor.declined}`);
  const heading = await e.saying('A section in a section');
  await e.core.keep(0, heading, 1, true); await e.core.keep(1, heading, 1, true);
  e.editor.declined = null;
  check(await e.editor.section_level(1) === false && e.editor.declined === 'section deeper', `a section with none before it does not go deeper: ${e.editor.declined}`);
  // (what a declaration takes at a place is said whole: more than eight names)
  const note = (await e.all('note'))[0], para = await e.core.first(note);
  const refusals = await e.core.refusals();
  await e.editor.erase_element(await e.saying('What a note says'));
  await e.editor.erase_element(await e.saying('A note'));
  const why = await e.core.refusal();
  check(await e.core.refusals() === refusals || (why.missed && why.missed.takes.length >= 1), `what is missed is said with all it takes there: ${JSON.stringify(why.missed)}`);
  while (await e.core.can_undo()) await e.editor.undo();
  void para;
}

if (failed > 0) {
  console.log(`dazy-walked: FAIL (${failed} of ${checks} checks)`);
  for (const text of failures) console.log(`  ${text}`);
  process.exit(1);
}
console.log(`dazy-walked: PASS (${checks} checks: a paragraph copied as its file has it by a host, and as the page sets it by an editor that is told to -- a run of white space one space, a reference the text the page shows for it, lines kept where text keeps them; HTML read and written with code and what is set low for an editor that carries them, and as ever for one that does not; the text of a link with one mark, with two and beside another link put in as one link over exactly that text, and copied with its address; the Enter key at the end of a book's title refused, or on to the title of the first chapter; a level command refused says which it was)`);
