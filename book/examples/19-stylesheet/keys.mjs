// What the page shows between two keys, with an engine that keeps what it
// made: a key set from the pages kept, a change with what was kept, and
// the whole when the hand rests.
import { lab, text_of, said } from './lab.mjs';

const handles = JSON.parse(text_of('memo/all.json'));
const { core, editor } = await lab('memo', 'memo.xml', 'memo.dsl', handles, { keeps: true });
const count = () => `settings ${editor.settings} keys ${editor.keys} changes ${editor.changes} loose ${editor.loose}`;
const reference = () => { const page = editor.description.pages[0]; return JSON.stringify(said(page, page.lines.find(line => said(page, line).includes('again as')))); };
console.log('opened:', count());
await editor.find('Before the', { exact: true }); await editor.step(1);
await editor.insert(' big');
console.log('typed into a heading:', count(), '| the reference says', reference());
await editor.settle();
console.log('settled:', count(), '| the reference says', reference());
await editor.find('Close what', { exact: true }); await editor.step(1);
await editor.enter();
console.log('the Enter key:', count());
await editor.find('have open', { exact: true }); await editor.toggle('bold');
console.log('a mark:', count());
await editor.settle();
console.log('settled:', count());
