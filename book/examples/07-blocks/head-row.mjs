// A head row for a table has no command; the catalogue of the place
// before tbody has it (a small DocBook book, with the outfit for DocBook).
import { dazy, as_dazy, read, flat, path_of, said } from './lab.mjs';

const { core, editor } = await dazy('small.xml', { 'small.xml': as_dazy(read('db/small.xml')) });
await editor.find('Its paragraph', { exact: true }); await editor.step(1);
console.log('a table:', await editor.insert_table(2, 2), (await path_of(editor)).replace(/^.* > tgroup/, 'tgroup'));
console.log('out of the cell, three times:', await editor.leave(-1), await editor.leave(-1), await editor.leave(-1), JSON.stringify(await editor.between()).replace(/"holder":\d+,/, ''));
console.log('the catalogue there:', (await editor.catalogue()).map(found => found.name).join(' '));
console.log('thead:', await editor.make('thead'), (await path_of(editor)).replace(/^.* > tgroup/, 'tgroup'));
await editor.insert('Name');
const entry = (await editor.path()).at(-1).node;
console.log('behind the cell:', (await editor.catalogue({ node: entry, side: 'behind' })).map(found => found.name).join(' '));
console.log('entry:', await editor.make('entry', { where: { node: entry, side: 'behind' } }));
await editor.insert('Meaning');
console.log(flat(await core.xml()).match(/<informaltable>[^]*?<\/informaltable>/)[0].replace(/> </g, '><'));
await editor.settle();
const page = editor.description.pages.at(-1);
console.log('on the page:', JSON.stringify(page.lines.map(line => said(page, line)).filter(text => /Name|Meaning/.test(text))), '| valid:', await core.valid());
