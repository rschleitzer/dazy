// A heading made by the rule of its section, in a mode (memo3.dsl): the
// line the engine reports, and the heading edited.
import { lab, flat, text_of, said, path_of } from './lab.mjs';

const handles = JSON.parse(text_of('memo/all.json'));
const { core, editor, opened } = await lab('memo', 'memo.xml', 'memo3.dsl', handles, { keeps: true });
const page = editor.description.pages[0];
const head = page.lines.find(line => said(page, line).includes('Before the move'));
console.log('opened:', opened.status);
console.log('the heading:', JSON.stringify(said(page, head)), JSON.stringify(head));
await editor.click(0, head[0] + 30000, head[1] + 6000);
console.log('a click in it:', await path_of(editor), 'at', (await editor.selection()).focus.at);
console.log('typed:', await editor.insert('X'), flat(await core.xml()).match(/<title>[^<]*<\/title>/)[0]);
await editor.undo();
await editor.find('Before the', { exact: true }); await editor.step(1);
console.log('Enter:', await editor.enter(), flat(await core.xml()).match(/<title>Before[^]*?<\/p>/)[0]);
await editor.undo();
