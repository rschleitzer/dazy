// What the handles call bold and italic are one element in DocBook, told
// apart by an attribute: they nest, each switched by itself; and a mark
// switched off in the middle of its text parts its element at the caret.
// (A small DocBook book, with the outfit for DocBook.)
import { dazy, as_dazy, read, flat, path_of } from './lab.mjs';

const { core, editor } = await dazy('small.xml', { 'small.xml': as_dazy(read('db/small.xml')) });
const para = async () => flat(await core.xml()).match(/<para>A [^]*?<\/para>/)[0];
const marks = async () => Object.entries(await editor.marks_now()).filter(([, on]) => on).map(([name]) => name).join('+') || 'none';
const caret = async () => { const ink = (await editor.caret())?.ink; return ink ? `${ink.slant ? 'slanted' : 'upright'}, ${ink.bold ? 'heavy' : 'not heavy'}` : 'no shape'; };

await editor.find('paragraph', { exact: true });
console.log('bold:', await editor.toggle('bold'), await para());
console.log('italic too:', await editor.toggle('italic'), await para());
console.log('bold off:', await editor.toggle('bold'), await para());
console.log('italic off:', await editor.toggle('italic'), await para());
await editor.find('reference', { exact: true });
await editor.toggle('italic'); await editor.toggle('bold');
console.log('italic first, then bold:', await para());

// in the middle of the word that is both, with nothing selected
await editor.find('refer', { exact: true }); await editor.step(1);
console.log('the caret in the word:', await marks(), '|', await caret(), '|', (await path_of(editor)).replace(/^.* > para/, 'para'));
console.log('bold switched off:', await editor.toggle('bold'), await marks(), '|', await caret(), '|', (await path_of(editor)).replace(/^.* > para/, 'para'));
await editor.insert('X');
console.log('X typed:', await para());
await editor.undo();
console.log('taken back:', await para());
await editor.find('refer', { exact: true }); await editor.step(1); await editor.toggle('bold'); await editor.step(1);
console.log('switched off and left without typing:', await para());
// at the end of the mark's text nothing is parted
await editor.find('reference', { exact: true }); await editor.step(1);
console.log('at the end of the word, italic switched off:', await editor.toggle('italic'), await marks());
await editor.insert('Y');
console.log('Y typed:', await para());
console.log('valid:', await core.valid());
