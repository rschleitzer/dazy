// The memo's hints read with its document type, what the editor makes of
// them, and an editor that has nothing but that.
import { lab, flat, text_of, core_of, files_of } from './lab.mjs';
import { hints_of, tips_of } from './hints.mjs';
import { icons_of } from './icons.mjs';

// (the document type with the hints taken in as a parameter entity is the
// memo's own and one line)
const hinted = text_of('memo/memo-hinted.dtd');
console.log('memo-hinted.dtd is memo.dtd and one line:', hinted === text_of('memo/memo.dtd') + '<!ENTITY % ed SYSTEM "memo.ed"> %ed;\n');

// the hints are known after a parse: the document is opened once for them
const files = files_of('memo');
files['/work/memo.dtd'] = new TextEncoder().encode(hinted);
const first = core_of(files);
console.log('opened:', (await first.open('memo.xml', { declaration: 'xml.dcl' })).status, '| hints:', (await first.hints()).length);
const hints = await hints_of(first);
console.log('version', hints.version, '| the document type\'s own:', hints.own);
console.log('errors', JSON.stringify(hints.errors), 'warnings', JSON.stringify(hints.warnings), 'left', JSON.stringify(hints.left));
for (const [name, handle] of Object.entries(hints.handles)) console.log(`"${name}": ${JSON.stringify(handle)}`);

const tips = tips_of(hints);
console.log('note:', tips.element('note'));
console.log('item:', tips.element('item'), '| in ol:', tips.element('item', 'ol'), '| in ul:', tips.element('item', 'ul'));
console.log('type of note:', tips.attribute('note', 'type'), '| remark:', tips.value('note', 'type', 'remark'), '| warning:', tips.value('note', 'type', 'warning'));
console.log('icons:', JSON.stringify(icons_of(hints, hints.handles).marks.map(mark => mark.title)));

// an editor with the handles the hints made
const { core, editor } = await lab('memo', 'memo.xml', 'memo.dsl', hints.handles, { more: { 'memo.dtd': hinted } });
await editor.find('Friday', { exact: true });
console.log('bold over an italic word:', await editor.toggle('bold'), flat(await core.xml()).match(/machine on [^.]*\./)[0], JSON.stringify(await editor.marks_now()));
await editor.undo();
await editor.find('Close what', { exact: true });
console.log('numbers:', await editor.toggle_list('numbers'), flat(await core.xml()).match(/<ol>[^]*?<\/ol>/)[0]);
await editor.undo();
await editor.find('Before the', { exact: true }); await editor.step(1);
console.log('Enter in a heading:', await editor.enter(), flat(await core.xml()).match(/<title>Before[^]*?<\/p>/)[0]);
await editor.undo();
await editor.find('ready', { exact: true }); await editor.step(1);
console.log('Enter in a pre:', await editor.enter(), JSON.stringify((await core.xml()).match(/<pre>[^]*?<\/pre>/g)));

// a hint in the internal subset of a document's own declaration is read
const subset = text_of('memo/memo.xml').replace('<!DOCTYPE memo SYSTEM "memo.dtd">', '<!DOCTYPE memo SYSTEM "memo.dtd" [\n  <?ed element="p" tip="A paragraph, said in the subset"?>\n]>');
const own = core_of({ ...files_of('memo'), '/work/memo.xml': new TextEncoder().encode(subset) });
console.log('in the internal subset:', (await own.open('memo.xml', { declaration: 'xml.dcl' })).status, JSON.stringify(await own.hints()));
// another icon asked for
const icon = core_of({ ...files_of('memo'), '/work/memo.dtd': new TextEncoder().encode(text_of('memo/memo.dtd') + '<?ed element="code" role="code" icon="codeblock"?>\n') });
await icon.open('memo.xml', { declaration: 'xml.dcl' });
const asked = await hints_of(icon);
console.log('icon="codeblock":', JSON.stringify(asked.errors), JSON.stringify(asked.handles));
