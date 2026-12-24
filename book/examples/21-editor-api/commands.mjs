// The editor's commands by group, on the memo: what each answers.
import { lab, flat, text_of, path_of, node_of } from './lab.mjs';
import { REFUSED, INVALID } from './core.mjs';

const handles = JSON.parse(text_of('memo/all.json'));
const { core, editor } = await lab('memo', 'memo.xml', 'memo.dsl', handles);
const J = JSON.stringify;
const part = async pattern => (flat(await core.xml()).match(pattern) ?? ['(no match)'])[0];

console.log('-- the caret and the selection');
console.log('outline:', J((await editor.outline()).slice(0, 3)));
await editor.find('Texts are', { exact: true });
console.log('path:', J(await editor.path()));
console.log('selection:', J(await editor.selection()), '| selected:', await editor.selected());
console.log('selection_boxes:', J(await editor.selection_boxes()));
console.log('caret:', J(await editor.caret()));
console.log('reading:', J(await editor.reading()));
console.log('standing:', J(await editor.standing()));
console.log('block_here is the paragraph:', await editor.block_here() === (await editor.path()).at(-1).node, '| in_item', await editor.in_item(), '| in_section', await editor.in_section(), '| in_table', await editor.in_table());

console.log('-- between elements');
console.log('between, in text:', J(await editor.between()));
console.log('leave(1):', await editor.leave(1), J(await editor.between()));
console.log('caret:', J(await editor.caret()));
console.log('catalogue:', J(await editor.catalogue()));
console.log('text typed there:', await editor.insert('x'), J((await core.refusal()).missed));
console.log('a step:', await editor.step(1), J(await editor.between()));
const ul = await node_of(core, 'ul');
console.log('go_between(ul, 1):', await editor.go_between(ul, 1), J(await editor.between()));

console.log('-- elements as wholes');
const item = await node_of(core, 'item', 1);
console.log('select_element:', await editor.select_element(item), J(await editor.elements_selected()), J(await editor.copy()));
const p = await node_of(core, 'p', 1);
await editor.select_element(p);
console.log('wrappers of a paragraph:', (await editor.wrappers()).map(found => found.name + (found.before.length ? ' + ' + found.before.join(',') : '')).join(' | '));
console.log('wrap_in:', await editor.wrap_in('note', { attributes: { type: 'warning' } }), await part(/<note type="warning"><p>Close[^]*?<\/note>/));
console.log('unwrap_element:', await editor.unwrap_element(await node_of(core, 'note')), J(await editor.elements_selected()));
console.log('erase_element, a title:', await editor.erase_element(await node_of(core, 'title')), J((await core.refusal()).missed));
console.log('erase_element, an item:', await editor.erase_element(item), await part(/<ul>[^]*?<\/ul>/));
await editor.undo();
console.log('extent of the list:', J(await editor.extent(ul)));

console.log('-- attributes');
const [before, after] = [await node_of(core, 'section', 0), await node_of(core, 'section', 1)];
console.log('attributes_of:', J(await editor.attributes_of(before)));
console.log('declared_named:', J(await editor.declared_named('see')));
const why = async () => { const { reason, detail } = await core.refusal(); return `${Object.keys(REFUSED).find(key => REFUSED[key] === reason)}${reason === REFUSED.INVALID ? ' ' + Object.keys(INVALID).find(key => INVALID[key] === detail) : ''}`; };
console.log('an ID that is referred to, taken away:', await editor.set_attribute_of(before, 'id', null), await why());
console.log('an ID nothing refers to, taken away:', await editor.set_attribute_of(after, 'id', null));
await editor.undo();
const note = await node_of(core, 'note');
console.log('a value not declared:', await editor.set_attribute_of(note, 'type', 'danger'), await why());
console.log('an attribute not declared:', await editor.set_attribute_of(note, 'colour', 'red'), await why());

console.log('-- finding and replacing');
console.log('find:', await editor.find('archive'), await editor.find('archive'), await editor.find('zebra'));
console.log('replace:', J(await editor.replace('archive', 'store')), '| replace_all:', await editor.replace_all('archive', 'store'), await part(/<subject>[^<]*/));
console.log('undo, undo:', await editor.undo(), await editor.undo(), await part(/<subject>[^<]*/), '| redo:', await editor.redo());

console.log('-- the clipboard');
await editor.find('nothing can be saved', { exact: true });
console.log('copy:', J(await editor.copy()));
console.log('copy_html:', await editor.copy_html());
console.log('copy_rich:', J(await editor.copy_rich()));
await editor.find('once.', { exact: true }); await editor.step(1);
console.log('paste_html:', await editor.paste_html(' and <b>twice</b>'), await part(/once\.[^]*?<\/p>/));
await editor.find('twice', { exact: true });
console.log('cut:', J(await editor.cut()), '| paste:', await editor.paste('thrice'), await part(/once\.[^]*?<\/p>/));

console.log('-- refusals');
const counted = await core.refusals();
await editor.find('Before the', { exact: true });
console.log('a mark the title takes:', await editor.toggle('italic'), '| refusals counted:', await core.refusals() - counted);
await editor.find('Moving', { exact: true });
console.log('a mark the subject does not take:', await editor.toggle('italic'), '| refusals counted:', await core.refusals() - counted, J(await core.refusal()));
console.log('valid:', await core.valid());
