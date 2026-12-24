// What a stylesheet made from the document type makes of the roles that
// are no marks and no paragraphs: the handbook (handbook/), no stylesheet
// in its directory -- its rules, and its pages line by line.
import { lab, made_for, rules_of, shown_of } from './lab.mjs';

const { files, made } = await made_for('handbook', 'handbook.xml', 'handbook.dsl');
console.log(`made for the document type ${made.doctype}: ${made.made.roles} elements by a role, ${made.made.text} that hold text, ${made.made.elements} that hold elements, ${made.made.nothing} that hold nothing; left over: ${made.left.length}`);
console.log('its rules:');
for (const rule of rules_of(made.text).filter(rule => rule.startsWith('(element'))) console.log('  ' + rule);

const { editor, opened } = await lab(files, 'handbook.xml', 'handbook.dsl', made.hints.handles, { keeps: true });
const pages = editor.description.pages;
console.log(`set with it: status ${opened.status}, ${pages.length} pages`);
// (a line of the contents: its dots as three)
const dotted = text => text.replace(/( \.){5,}/, ' ...');
pages.forEach((page, n) => {
  console.log(`page ${n + 1}:`);
  for (const line of shown_of({ ...editor.description, pages: [page] })) console.log(`  ${dotted(line.text)}   [${line.faces}; ${line.whose}]`);
});
// where the cells of the table stand: the left and the right edge of their texts, in millimetres
const mm = length => Math.round(length / 1000 / 72 * 25.4 * 10) / 10;
const cells = shown_of(editor.description).filter(line => ['Shelf', 'Boxes', 'For', 'North', '12', 'texts'].includes(line.text));
console.log('the cells of the head and of the first row, from the left edge of the paper:');
for (const cell of cells) console.log(`  ${cell.text}: ${mm(cell.line[0])} to ${mm(cell.line[0] + cell.line[2])} mm`);
