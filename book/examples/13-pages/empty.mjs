// Where the caret shows in a paragraph that is still empty: a plain one,
// and the first of a new list item (db/small.xml, the print stylesheets
// for DocBook).
import { docbook, read, flat, path_of } from './lab.mjs';

const { core, editor } = await docbook('small.xml', { 'small.xml': read('db/small.xml') });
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
