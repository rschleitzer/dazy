// The memo with its document type and NO stylesheet: the stylesheet made
// from the document type (plain.mjs), what it is made of, the page it
// sets, and that page edited.
import { lab, made_for, rules_of, shown_of, flat, path_of } from './lab.mjs';

const { files, made } = await made_for('memo', 'memo.xml', 'memo.dsl');
console.log('the memo and its document type; stylesheets in the directory:', Object.keys(files).filter(path => /\.(dsl|dsssl)$/.test(path) && path !== '/work/memo.dsl').length);
console.log(`made for the document type ${made.doctype}: ${made.made.roles} elements by a role, ${made.made.text} that hold text, ${made.made.elements} that hold elements, ${made.made.nothing} that holds nothing; left over: ${made.left.length}`);
console.log('the stylesheet is plain ASCII:', /^[\x00-\x7f]*$/.test(made.text));
console.log('its rules:');
for (const rule of rules_of(made.text)) console.log('  ' + rule);

const { core, editor, opened } = await lab(files, 'memo.xml', 'memo.dsl', {}, { keeps: true });
console.log(`set with it: status ${opened.status}, the engine said ${opened.messages.trim() === '' ? 'nothing' : opened.messages.trim()}, ${editor.description.pages.length} page`);
for (const line of shown_of(editor.description)) console.log(`  ${line.text}   [${line.faces}; ${line.whose}]`);

// edited on that page
await editor.find('Friday', { exact: true }); await editor.step(1);
await editor.insert(' at noon');
console.log('typed behind "Friday":', flat(await core.xml()).match(/on <em>[^<]*<\/em>/)[0], '| in', await path_of(editor));
await editor.find('Pictures are copied last.', { exact: true }); await editor.step(1);
await editor.enter();
console.log('Enter at the end of the second item:', await path_of(editor), '|', await editor.caret() === null ? 'no place on the page' : 'a place on the page');
await editor.insert('Then the index.');
console.log('typed:', flat((await core.xml()).match(/<item>\s*<p>Pictures[^]*?<\/item>/)[0]).replace(/> </g, '><'));
console.log('valid:', await core.valid());
