// The names a catalogue has and cannot make, and the least an element
// comes in with, with DocBook's document type as the outfit has it (a
// small DocBook book).
import { dazy, as_dazy, read, flat, path_of } from './lab.mjs';

const { core, editor } = await dazy('small.xml', { 'small.xml': as_dazy(read('db/small.xml')) });
await editor.find('Its paragraph', { exact: true }); await editor.step(1);
const here = await editor.catalogue();
console.log('at a caret in a paragraph:', here.length, 'elements; not made:', here.filter(found => !found.made).map(found => found.name).join(' '));
const para = (await editor.path()).at(-1).node;
const behind = await editor.catalogue({ node: para, side: 'behind' });
console.log('behind a paragraph:', behind.length, 'elements; not made:', behind.filter(found => !found.made).map(found => found.name).join(' '));
// the least a section comes in with
console.log('a section from that catalogue:', await editor.make('section', { where: { node: para, side: 'behind' } }), flat(await core.xml()).match(/Its paragraph\.<\/para>\s*(<section>[^]*?<\/section>)/)[1].replace(/> </g, '><'), '| the caret in', (await path_of(editor)).replace(/^book > chapter > /, ''));
