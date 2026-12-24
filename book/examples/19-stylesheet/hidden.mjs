// An element the stylesheet does not show (memo4.dsl: the subject makes
// nothing): the editor does not hide it.
import { lab, flat, text_of, path_of, node_of } from './lab.mjs';

const handles = JSON.parse(text_of('memo/all.json'));
const { core, editor, opened } = await lab('memo', 'memo.xml', 'memo4.dsl', handles, { keeps: true });
console.log('opened:', opened.status, '| the first line of the page begins the first paragraph:', (await core.name(await core.element_node(editor.description.pages[0].lines[1][6]))));
console.log('its text is found:', await editor.find('Moving', { exact: true }) > 0, await path_of(editor));
await editor.document_edge(false);
console.log('the beginning of the document:', await path_of(editor));
await editor.step(-1);
console.log('a step left:', await path_of(editor), 'at', (await editor.selection()).focus.at, '| caret', JSON.stringify(await editor.caret()));
console.log('typed there:', await editor.insert('x'), flat(await core.xml(await node_of(core, 'subject'))));
