// Text shown more than once (memo2.dsl: the subject at the head of every
// page, the sections listed before the first of them).
import { lab, text_of, said, path_of } from './lab.mjs';

const handles = JSON.parse(text_of('memo/all.json'));
const { core, editor, opened } = await lab('memo', 'memo.xml', 'memo2.dsl', handles, { keeps: true });
const page = editor.description.pages[0];
console.log('opened:', opened.status);
page.lines.slice(0, 5).forEach(line => console.log(`${JSON.stringify(said(page, line)).padEnd(24)} ${String(line[6]).padStart(3)}${line[7] ? '   set again' : ''}`));
console.log('links:', JSON.stringify(page.ops.filter(op => op[0] === 'link')));
console.log('"Before the move" is found:', await editor.find('Before the move', { exact: true }), 'in', await path_of(editor), '| and again:', await editor.find('Before the move', { exact: true }), '(2: after going round)');

// a line of the list of sections: the stylesheet's, and a link
const listed = page.lines[3];
const [x, y] = [listed[0] + 2000, listed[1] + 6000];
console.log('a line of the list: in a line of the document\'s text', editor.geometry.in_text(0, x, y), '| link_at', JSON.stringify(await editor.link_at(0, x, y)));
console.log('followed:', await editor.follow(0, x, y), await path_of(editor));
// a click on the running head
const head = page.lines[0];
await editor.click(0, head[0] + 2000, head[1] + 4000);
console.log('a click on the running head:', await path_of(editor), '| the caret at the top', (await editor.caret()).top, '(the head at', head[1] + ', the subject at', page.lines[2][1] + ')');
// a word typed into the subject is on the page wherever the subject shows
await editor.find('Moving', { exact: true }); await editor.insert('Copying');
const now = editor.description.pages[0];
console.log('typed:', `keys ${editor.keys} settings ${editor.settings}`, now.lines.slice(0, 3).map(line => JSON.stringify(said(now, line))).join(' '));
