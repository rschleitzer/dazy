// Where the caret shows in a paragraph that is still empty: a plain one,
// and the first of a new list item (db/small.xml, the dazy stylesheets
// for DocBook).
import { dazy, read, as_dazy, flat, path_of } from './lab.mjs';

const { core, editor } = await dazy('small.xml', { 'small.xml': as_dazy(read('db/small.xml')) });
const shown = caret => caret === null ? 'no place on the page' : 'a place on the page';
await editor.find('Its paragraph.', { exact: true }); await editor.step(1);
await editor.enter();
console.log('Enter at the end of a paragraph:', await path_of(editor), '|', shown(await editor.caret()));
await editor.undo();
await editor.find('First of two.', { exact: true }); await editor.step(1);
await editor.enter();
console.log('Enter at the end of a list item:', await path_of(editor), '|', shown(await editor.caret()));
await editor.insert('Typed.');
console.log('a character typed:', shown(await editor.caret()), '|', flat(await core.xml()).match(/<orderedlist>[^]*?<\/orderedlist>/)[0].replace(/> </g, '><'));
await editor.undo(); await editor.undo();
// the cells of a new table
await editor.find('Its paragraph', { exact: true }); await editor.step(1);
await editor.insert_table(2, 3);
const cells = [shown(await editor.caret())];
for (let i = 0; i < 2; i++) { await editor.tab(1); cells.push(shown(await editor.caret())); }
console.log('a new table of three columns, the caret in each cell of its first row:', cells.join(' | '));
// how high the caret is in an empty paragraph right before a heading
await editor.undo();
{
  const { lines } = await import('./facts.mjs');
  const high = text => lines(editor.description).filter(l => l.text.includes(text)).at(-1).line[3];
  const para = high('Its paragraph.'), heading = high('More of It');
  await editor.find('Its paragraph.', { exact: true }); await editor.step(1);
  await editor.enter();
  const caret = await editor.caret();
  console.log(`a new paragraph before the heading of a section: a line of a paragraph is ${para / 1000} pt high, a line of the heading ${heading / 1000} pt, the caret in the empty paragraph ${caret.height / 1000} pt`);
}
