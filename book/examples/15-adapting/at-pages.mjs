// The stylesheet beside its pages, without a screen: own.dsl of the guide
// with the language server for DSSSL as the application keeps it, the
// texts coupled to the document they set (sheet.mjs) -- the files of the
// specification, what is offered at a place, where a name is defined, the
// rules for an element; a rule changed and the pages other; a mistake the
// server finds, one only the engine finds; and the file saved.
import { dazy, dazy_files, read, text_of } from './lab.mjs';
import { MemoryFiles } from './wasi.mjs';
import { Server } from './dssslls.mjs';
import { Coupled } from './sheet.mjs';
import { changed } from './code.mjs';
import { lines } from './facts.mjs';

const OWN = 'own.dsl';
const more = { 'guide.xml': read('guide/guide.xml'), 'plan.svg': read('guide/plan.svg'), [OWN]: read('guide/own.dsl') };
const { files, core, engine, editor } = await dazy('guide.xml', more, {}, OWN);
// the directory: what lies there, and what was written
const disk = new Map(Object.entries(files).map(([path, bytes]) => [path.slice('/work/'.length), bytes]));
const server = new Server(await WebAssembly.compile(read('dssslls.wasm')), { files: new MemoryFiles({ ...files }), cwd: '/work' });
const coupled = new Coupled(server, {
  lying: path => files['/work/' + path] ?? null, engine, editor,
  read: async path => disk.get(path) ?? null,
  write: async (path, bytes) => { disk.set(path, bytes); return true; },
  wrote: (path, bytes) => { files['/work/' + path] = bytes; },
});
const sheets = coupled.sheets;
await sheets.begin(OWN, { document: 'guide.xml', declaration: 'docbook/xml.dcl' });

// ---- the files
const paths = await sheets.files();
console.log(`the files of the specification: the first ${paths.slice(0, 3).join(', ')}; more than twenty (${paths.length > 20}), all but the first under docbook/dsssl/ (${paths.slice(1).every(path => path.startsWith('docbook/dsssl/'))})`);
for (const path of paths) await sheets.open(path);
const counted = paths.map(path => sheets.problems(path).filter(p => p.severity <= 2).length).reduce((a, b) => a + b, 0);
console.log(`errors and warnings in them: ${counted}`);

// a place in a text, and a text typed over another
const at = (path, what, into = 0) => { const i = sheets.text(path).indexOf(what); if (i < 0) throw new Error(`"${what}" is not in ${path}`); return i + into; };
const typed = async (path, what, by) => {
  const before = sheets.text(path), i = at(path, what), c = changed(before, before.slice(0, i) + by + before.slice(i + what.length));
  await sheets.edit(path, c.from, c.to, c.text);
};
// (a place in own.dsl with its line; one in the dazy stylesheets by its file)
const where = place => place.path === OWN ? `${place.path}:${sheets.line(place.path, place.from).number}` : place.path;

// ---- at a place
let offered = await sheets.completion(OWN, at(OWN, '(element command', '(element '.length));
console.log(`behind "(element ": the elements of the document type, among them ${['sidebar', 'command', 'tides'].filter(name => offered.some(o => o.label === name)).join(', ')}`);
await typed(OWN, '(define %bf-size% 10pt)', '(define %bf-size% 10pt)\n(define %show-');
offered = await sheets.completion(OWN, at(OWN, '(define %show-', '(define %show-'.length));
console.log(`behind "(define %show-": ${offered.filter(o => /^%show-.+%$/.test(o.label)).map(o => o.label).sort().join(' ')}`);
await typed(OWN, '\n(define %show-', '');
// a parameter's name written wrong is a name of one's own
await typed(OWN, '(define %bf-size% 10pt)', '(define %bf-sise% 10pt)');
const hints = sheets.problems(OWN);
console.log(`"%bf-sise%" defined: ${hints.filter(p => p.severity === 1).length} errors; the server says ${hints.length === 0 ? 'nothing' : hints.map(p => JSON.stringify(p.message)).join('; ')}`);
await typed(OWN, '(define %bf-sise% 10pt)', '(define %bf-size% 10pt)');
const said = await sheets.hover(OWN, at(OWN, '(mono-bold)', 3));
console.log(`the pointer on mono-bold: ${JSON.stringify(said.text.split('\n').filter(line => line.trim() !== '')[0])}`);
const defined = await sheets.definition(OWN, at(OWN, '(mono-bold)', 3));
console.log(`mono-bold is defined in ${defined.map(where).join(', ')}`);
const word = await sheets.definition(OWN, at(OWN, '(element-word nd)', 3));
console.log(`element-word is defined in ${word.map(where).join(', ')}`);

// ---- the rules for an element
for (const name of ['command', 'sidebar']) {
  const rules = await sheets.rules(name);
  console.log(`the rules that name ${name}: ${rules.map(r => `${r.path === OWN ? `${r.path}:${r.line.number}` : r.path}${r.mode ? ` (mode ${r.mode})` : ''}${r.pattern.length > 1 ? ` (${r.pattern.join(' ')})` : ''}`).join(', ')}`);
}
const titles = await sheets.rules('title');
console.log(`the rules that name title: more than one (${titles.length > 1}), in modes among them: ${['again', 'run-in'].filter(mode => titles.some(r => r.mode === mode)).join(', ')}`);
const rule = await sheets.rule_at(OWN, at(OWN, '(with-mode log-line'));
console.log(`the rule the place of "(with-mode log-line" is in: ${rule ? `${rule.mode ? `mode ${rule.mode}, ` : ''}${rule.pattern.join(' ')}` : 'none'}`);

// ---- which rule set what, as the engine says it
if (!editor.geometry.says_rules) console.log('the engine does not say which rule set what');
else {
  const { rule_lines } = await import('./sheet.mjs');
  const one = async (name, nth) => { for (let e = 0, n = await core.elements(), seen = 0; e < n; e++) { const node = await core.element_node(e); if (await core.name(node) === name && seen++ === nth) return node; } throw new Error(`no ${name}`); };
  const within = async node => { const out = []; for (let up = await core.parent(node); up >= 0 && await core.kind(up) === 1; up = await core.parent(up)) out.unshift(await core.name(up)); return out; };
  const listed = async (what, name, node) => {
    const rows = rule_lines(name, await within(node), await coupled.made_for(node), await sheets.rules(name));
    console.log(`${what} -- ${rows.title}:`);
    for (const row of rows.where) {
      const rule = row.path === null ? row.text : row.line ? `${where(row)}: ${row.line.text.trim()}` : `${where(row)}: the rule of ${sheets.text(row.path).slice(row.from, row.to)}`;
      console.log(`  ${row.lead.replace(/\u00a0/g, ' ').replace('\u21b3', '<-')} ${rule}${row.mode ? ` (mode ${row.mode})` : ''}`);
    }
  };
  await listed('the command', 'command', await one('command', 0));
  const entry = (await editor.find('12:31.', { exact: true }), (await editor.path()).at(-1).node);
  await listed('the entry of the log', 'para', entry);
  const other = (await editor.find('closed in winter.', { exact: true }), (await editor.path()).at(-1).node);
  await listed('the paragraph of the other sidebar', 'para', other);
  const parts = made => `${made.boxes.length} part${made.boxes.length === 1 ? '' : 's'} of the pages, of ${made.elements.length} element${made.elements.length === 1 ? '' : 's'}; taken for ${made.taken.length}`;
  console.log(`what the rule of command in ${OWN} set: ${parts(await coupled.made_by({ path: OWN, offset: at(OWN, '(element command', 3) }))}`);
  console.log(`what the rule of sidebar in ${OWN} set: ${parts(await coupled.made_by({ path: OWN, offset: at(OWN, '(element sidebar', 3) }))}`);
}

// ---- the pages follow
const fonts = editor.description.fonts;
const command = () => {
  const l = lines(editor.description).find(l => l.text.startsWith('A table is read'));
  const op = l.page.ops[l.line[5].find(run => run[2] >= 0 && l.page.ops[run[2]][6] === 'tides')[2]];
  return `${fonts[op[3]].standard} ${op[4] / 1000} pt`;
};
console.log(`the command on the page: ${command()}; settings so far: ${editor.settings}`);
await typed(OWN, '(element command (mono-bold))', '(element command (mono))');
let applied = await coupled.apply();
console.log(`"(mono-bold)" typed over with "(mono)": ${applied.set ? 'the document is set again' : 'NOT set'} (${applied.paths?.join(', ')}); the command on the page: ${command()}; settings: ${editor.settings}`);

// a mistake the server finds
await typed(OWN, '(element command (mono))', '(element command (mono-bolt))');
let found = sheets.problems(OWN).filter(p => p.severity === 1);
console.log(`"(mono-bolt)": ${found.length} error -- ${OWN}:${sheets.line(OWN, found[0].from).number} ${JSON.stringify(found[0].message)} at "${sheets.text(OWN).slice(found[0].from, found[0].to)}"`);
applied = await coupled.apply();
console.log(`the engine is ${applied.held ? 'not asked' : 'asked'}; the command on the page: ${command()}; settings: ${editor.settings}`);
await typed(OWN, '(mono-bolt)', '(mono)');

// a mistake only the engine finds
await typed(OWN, 'font-size: (* %bf-size% 0.8)\n      keep-with-next?: #t\n      (literal "FROM THE LOG")', 'font-size: "small"\n      keep-with-next?: #t\n      (literal "FROM THE LOG")');
console.log(`font-size: "small": the server finds ${sheets.problems(OWN).filter(p => p.severity === 1).length} errors`);
const before = JSON.stringify(editor.description.pages);
applied = await coupled.apply();
found = sheets.problems(OWN).filter(p => p.source === 'dazzle');
console.log(`the engine ${applied.failed ? 'does not set the document with it' : 'sets it'}: ${found.map(p => `${OWN}:${sheets.line(OWN, p.from).number} ${JSON.stringify(p.message)}`).join('; ')}`);
console.log(`the pages are ${JSON.stringify(editor.description.pages) === before ? 'as they were' : 'OTHER'}`);
await editor.find('falls dry', { exact: true }); await editor.step(1);
await editor.insert(' quite');
console.log(`typed into the note meanwhile: ${lines(editor.description).find(l => l.text.startsWith('The west port')).text}`);
await typed(OWN, 'font-size: "small"', 'font-size: (* %bf-size% 0.7)');
applied = await coupled.apply();
const log = lines(editor.description).find(l => l.text === 'FROM THE LOG');
console.log(`put right: ${applied.set ? 'set again' : 'NOT set'}; "FROM THE LOG" in ${log.page.ops[log.line[5][0][2]][4] / 1000} pt; errors: ${sheets.problems(OWN).filter(p => p.severity === 1).length}`);

// ---- saved
console.log(`changed and not saved: ${sheets.changed().join(', ')}`);
const saved = await coupled.save();
console.log(`saved: ${saved.written.join(', ')}; the file in the directory says "(element command (mono))": ${new TextDecoder().decode(disk.get(OWN)).includes('(element command (mono))')}; changed and not saved: ${sheets.changed().length}`);
