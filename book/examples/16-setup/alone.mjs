// What an editor does that is given the memo, its DTD and its stylesheet
// and nothing else ("How Far the Document Type Alone Carries").
import { lab, flat, path_of } from './lab.mjs';

const { core, editor, opened } = await lab('memo', 'memo.xml', 'memo.dsl');
const cut = async (from, n) => { const xml = flat(await core.xml()); const at = xml.indexOf(from); return xml.slice(at, at + n); };
console.log('opened:', opened.status);

// the Enter key, as far as the DTD has one answer
await editor.find('Close what', { exact: true }); await editor.step(1);
console.log('Enter in a paragraph:', await editor.enter(), '|', await cut('<p>Close', 62));
await editor.undo();
await editor.find('Texts are', { exact: true }); await editor.step(1);
console.log('Enter in the paragraph of an item:', await editor.enter(), '|', await cut('<ul>', 68));
await editor.undo();
await editor.find('ready', { exact: true }); await editor.step(1);
console.log('Enter in a pre:', await editor.enter(), '|', await cut('<pre>', 40));
await editor.undo();
await editor.find('Before the', { exact: true }); await editor.step(1);
console.log('Enter in a title:', await editor.enter(), '|', JSON.stringify((await core.refusal()).missed));

// what nothing in a DTD says
console.log('bold:', await editor.toggle('bold'), '| a list:', await editor.toggle_list('bullets'), '| a section:', await editor.section(),
  '| a table:', await editor.insert_table(2, 2), '| a term:', await editor.entry());

// an element laid over text by its name
await editor.find('Friday', { exact: true });
console.log('code over a word:', await editor.mark_named('code'), '|', await cut('machine on', 44));
await editor.undo();

// the catalogue of a place, and an element made with the least it must hold
await editor.find('The archive', { exact: true }); await editor.step(-1);
console.log('at a caret in a paragraph:', (await editor.catalogue()).map(found => found.name).join(' '));
const p = (await editor.path()).at(-1).node;
console.log('behind that paragraph:', (await editor.catalogue({ node: p, side: 'behind' })).map(found => found.name).join(' '));
console.log('a note made there:', await editor.make('note', { where: { node: p, side: 'behind' } }), '|', await cut('<note>', 20), '| the caret in:', await path_of(editor));
console.log('out of it:', await editor.leave(1), JSON.stringify(await editor.between()));
console.log('Enter between elements:', await editor.enter());
await editor.undo();

// a link by what the stylesheet made and by what the DTD declares
const link = editor.description.pages[0].ops.find(op => op[0] === 'link');
console.log('the reference leads:', JSON.stringify(await editor.leads_at(0, link[1] + 3000, link[2] + 6000)));
console.log('valid:', await core.valid());
