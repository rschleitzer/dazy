// The stylesheet made from the memo's document type, kept as a file and
// written on: how it begins, a size changed, a rule written out for the
// note -- and what the language server for DSSSL says of it before and
// after.
import { lab, made_for, shown_of, path_of } from './lab.mjs';
import { MemoryFiles } from './wasi.mjs';
import { Server } from './dssslls.mjs';
import { Sheets } from './sheets.mjs';
import { read } from './lab.mjs';

const { files, made } = await made_for('hinted', 'memo.xml', 'memo.dsl');
const lines = made.text.split('\n');
console.log('it begins:');
for (const line of lines.slice(lines.indexOf('<!--'), lines.indexOf('-->') + 1)) console.log('  ' + line);
console.log('its parts:');
for (const line of lines.filter(line => /^;; -{10,} /.test(line))) console.log('  ' + line.replace(/^;; -+ /, ''));
console.log('what it defines first:');
for (const line of lines.filter(line => /^\(define %[a-z-]+% [^(]/.test(line))) console.log('  ' + line);

const pages = async text => {
  const { core, editor, opened } = await lab({ ...files, '/work/memo.dsl': new TextEncoder().encode(text) }, 'memo.xml', 'memo.dsl', {}, { keeps: true });
  if (opened.status !== 0) throw new Error(opened.messages);
  return { core, editor, shown: shown_of(editor.description) };
};
// (a heading may have its number before it: the made stylesheet counts them)
const told = shown => ['Moving the archive', 'Before the move', 'The archive moves', 'Do not open it'].map(start => { const l = shown.find(l => l.text.replace(/^[0-9.]+ /, '').startsWith(start)); return `"${start}" ${l.faces.split(', ')[0].split(' ')[1]} pt, ${Math.round(l.x / 72 * 25.4)} mm from the left`; }).join('; ');
console.log('as it was made:', told((await pages(made.text)).shown));

// a size, and a rule written out as the stylesheet says how
const sized = made.text.replace('(define %text-size% 10.5pt)', '(define %text-size% 12pt)');
const ruled = sized.replace('(element note (process-children))', `(element note
  (make display-group
    start-indent: (+ (inherited-start-indent) 8mm)
    font-posture: 'italic
    (process-children)))`);
if (sized === made.text || ruled === sized) throw new Error('the stylesheet has not the lines this check changes');
const after = await pages(ruled);
console.log('with the text 12pt and a rule for the note:', told(after.shown));
await after.editor.find('the hour is over.', { exact: true }); await after.editor.step(1);
await after.editor.enter();
console.log('Enter at the end of the note:', await path_of(after.editor), '|', await after.editor.caret() === null ? 'no place on the page' : 'a place on the page');

// what the language server says of the two texts
for (const [what, text] of [['as it was made', made.text], ['written on', ruled], ['with a name written wrong', ruled.replace('(element subject (heading 1))', '(element subject (hedding 1))')]]) {
  const held = { ...files, '/work/memo.dsl': new TextEncoder().encode(text) };
  const sheets = new Sheets(new Server(await WebAssembly.compile(read('dssslls.wasm')), { files: new MemoryFiles(held), cwd: '/work' }), { read: path => (held['/work/' + path] ? new TextDecoder().decode(held['/work/' + path]) : null) });
  await sheets.begin('memo.dsl', { document: 'memo.xml', declaration: 'xml.dcl' });
  await sheets.files();
  const found = sheets.problems('memo.dsl');
  console.log(`the language server, of the stylesheet ${what}: ${found.length === 0 ? 'nothing to look at' : found.map(p => p.message).join('; ')}`);
}
