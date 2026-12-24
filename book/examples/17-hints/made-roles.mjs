// What a stylesheet made from the document type makes of the roles: the
// memo whose document type has its hints (memo-hinted.dtd), no stylesheet
// in its directory.
import { lab, made_for, rules_of, shown_of, core_of } from './lab.mjs';
import { hints_of } from './hints.mjs';

const { files, made } = await made_for('hinted', 'memo.xml', 'memo.dsl');
console.log(`made for the document type ${made.doctype}: ${made.made.roles} elements by a role, ${made.made.text} that holds text, ${made.made.elements} that hold elements, ${made.made.nothing} that holds nothing; left over: ${made.left.length}`);
console.log('its rules:');
for (const rule of rules_of(made.text)) console.log('  ' + rule);
// (the handles the hints make, as the application gives them to its editor)
const asked = core_of(files);
await asked.open('memo.xml', { declaration: 'xml.dcl' });
const { core, editor, opened } = await lab(files, 'memo.xml', 'memo.dsl', (await hints_of(asked)).handles, { keeps: true });
console.log(`set with it: status ${opened.status}, ${editor.description.pages.length} page`);
for (const line of shown_of(editor.description)) console.log(`  ${line.text}   [${line.faces}; ${line.whose}]`);
// a new item
await editor.find('Pictures are copied last.', { exact: true }); await editor.step(1);
await editor.enter();
await editor.settle();
const caret = await editor.caret(), bullets = shown_of(editor.description).filter(line => line.text.startsWith('\u2022'));
console.log(`Enter at the end of the second item: ${bullets.length} bullets on the page, the caret ${caret === null ? 'has no place' : caret.x / 1000 > bullets.at(-1).x && caret.top === bullets.at(-1).line[1] ? 'behind the third' : 'elsewhere'}`);
