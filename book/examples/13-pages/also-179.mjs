// The same small book (db/small.xml) with the document type of DocBook
// 5.0 and the DocBook DSSSL Stylesheets 1.79, for print, which lie beside
// the book: what its pages say then, and the same keys.
import { docbook, read, flat, path_of } from './lab.mjs';
import { spaced } from './facts.mjs';

const { core, editor, opened } = await docbook('small.xml', { 'small.xml': read('db/small.xml') });
console.log('opened:', opened.status, '| pages:', editor.description.pages.length);
const shown = () => editor.description.pages.flatMap((page, number) => page.lines.filter(line => line[5].length > 0).map(line => `${number + 1}: ${spaced(page, line)}`));
for (const line of shown()) console.log(line);
await editor.find('First of two.', { exact: true }); await editor.step(1);
await editor.enter();
console.log('Enter at the end of a list item:', await path_of(editor), '|', await editor.caret() === null ? 'no place on the page' : 'a place on the page');
await editor.undo();
// the cells of a new table
await editor.find('Its paragraph', { exact: true }); await editor.step(1);
await editor.insert_table(2, 3);
const cells = [await editor.caret()];
for (let i = 0; i < 2; i++) { await editor.tab(1); cells.push(await editor.caret()); }
console.log('a new table of three columns, the caret in each cell of its first row:', cells.map(caret => caret === null ? 'no place on the page' : 'a place on the page').join(' | '));
await editor.undo();
await editor.find('Its paragraph', { exact: true }); await editor.step(-1);
console.log('"Its paragraph." the heading of a new section:', await editor.section());
await editor.settle();
console.log('the whole book set:', JSON.stringify(shown().filter(line => /Section|2\.\d/.test(line))));
// a footnote
await editor.undo();
await editor.find('A paragraph in a section', { exact: true }); await editor.step(1);
const made = await editor.make('footnote');
if (made) await editor.insert('Said below.');
await editor.settle();
const call = shown().find(line => /A paragraph in a section ?\d/.test(line)), text = shown().find(line => /Said below\./.test(line));
console.log(`a footnote behind "section": ${made ? 'taken' : 'refused'}; its number in the line: ${call ? 'yes' : 'no'}; its text: ${text ? 'on page ' + text.split(':')[0] : 'on no page'}`);
