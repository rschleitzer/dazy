// The names a catalogue has and cannot make, with the document type of
// DocBook 5.0 (a small DocBook book).
import { docbook, read } from './lab.mjs';

const { core, editor } = await docbook('small.xml', { 'small.xml': read('db/small.xml') });
await editor.find('Its paragraph', { exact: true }); await editor.step(1);
const here = await editor.catalogue();
console.log('at a caret in a paragraph:', here.length, 'elements; not made:', here.filter(found => !found.made).map(found => found.name).join(' '));
const para = (await editor.path()).at(-1).node;
const behind = await editor.catalogue({ node: para, side: 'behind' });
console.log('behind a paragraph:', behind.length, 'elements; not made:', behind.filter(found => !found.made).map(found => found.name).join(' '));
