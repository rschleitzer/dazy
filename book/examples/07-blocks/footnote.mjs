// A footnote edited at the foot of its page (the harbour guide, set with
// the dazy stylesheets for DocBook): a click into it, the arrow keys
// through its call and back, what is typed behind it, a new one from the
// catalogue, and one taken away.
import { dazy, read, flat, path_of } from './lab.mjs';
import { lines } from './facts.mjs';

const { core, editor } = await dazy('guide.xml', { 'guide.xml': read('guide/guide.xml'), 'plan.svg': read('guide/plan.svg') });
const all = () => lines(editor.description);
const xml = async pattern => flat(await core.xml()).match(pattern)[0].replace(/> </g, '><');
const where = l => `page ${l.number}, ${Math.round(l.line[1] / 1000 / 72 * 25.4)} mm from the top of ${Math.round(l.page.height / 1000 / 72 * 25.4)}`;

const call = all().find(l => /twice a day ?1/.test(l.text)), note = all().find(l => /^1\. ?Nearly/.test(l.text));
console.log(`the line that calls the footnote: ${where(call)}; its text: ${where(note)}`);
await editor.click(note.number - 1, note.line[0] + 60000, note.line[1] + 5000);
console.log('a click in its text:', await path_of(editor));
await editor.find('a tidal day', { exact: true }); await editor.step(1);
await editor.insert(', the time between two moonrises,');
console.log('typed into it:', await xml(/<footnote>[^]*?<\/footnote>/));
await editor.undo();
await editor.find('50 minutes.', { exact: true }); await editor.step(1);
await editor.enter(); await editor.insert('More.');
console.log('Enter at its end, and typed:', await xml(/<footnote>[^]*?<\/footnote>/));
await editor.undo(); await editor.undo();

// with the arrow keys: from the line through the call, and back
await editor.find('twice a day', { exact: true }); await editor.step(1);
const walk = [];
for (let i = 0; i < 3; i++) { await editor.step(1); walk.push(`${(await path_of(editor)).replace('book > chapter > ', '')} (${Math.round((await editor.caret()).top / 1000 / 72 * 25.4)} mm)`); }
console.log('three steps to the right from behind "day":', walk.join(' -> '));
await editor.find('50 minutes.', { exact: true }); await editor.step(1);
const back = [];
for (let i = 0; i < 3; i++) { await editor.step(1); back.push(`${(await path_of(editor)).replace('book > chapter > ', '')} (${Math.round((await editor.caret()).top / 1000 / 72 * 25.4)} mm)`); }
console.log('three steps to the right from the end of the footnote:', back.join(' -> '));

// behind the call: the text of the line
await editor.find('50 minutes.', { exact: true }); await editor.step(1); await editor.step(1); await editor.step(1);
await editor.insert('!');
console.log('typed behind the call:', (await xml(/twice a day<footnote>[^]*?<\/footnote>.{0,12}/)).replace(/<footnote>[^]*<\/footnote>/, '<footnote>...</footnote>'));
await editor.undo();

// a new footnote
await editor.find('falls dry', { exact: true }); await editor.step(1);
console.log('"footnote" taken from the catalogue behind "falls dry":', await editor.make('footnote'), '| the caret is in', (await path_of(editor)).replace('book > chapter > section > ', ''), `(${Math.round((await editor.caret()).top / 1000 / 72 * 25.4)} mm)`);
await editor.insert('At spring tides.');
await editor.settle();
for (const l of all().filter(l => /falls dry|^\d\. ?(Nearly|At spring)/.test(l.text))) console.log(`  ${l.text}   [${where(l)}]`);
console.log('in the document:', await xml(/<note>[^]*?<\/note>/));

// taken away: selected as an element, and erased
const path = await editor.path(), footnote = path.find(step => step.name === 'footnote').node;
await editor.select_element(footnote);
console.log('the footnote selected as a whole and Backspace:', await editor.erase(-1), '|', await xml(/<note>[^]*?<\/note>/), '| valid:', await core.valid());
