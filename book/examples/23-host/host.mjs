// What a host does with a document of its own: rules, fields, an island,
// and the files written back (the notice, notice/).
import { lab, flat, text_of } from './lab.mjs';
import { LOCKED, ATOMIC, REFUSED } from './core.mjs';
import { prolog_of } from './editor.mjs';

const { core, editor, opened, files } = await lab('notice', 'notice.xml', 'notice.dsl', { paragraph: 'p', line_break: 'br', islands: ['body'], dissolving: ['field'] });
console.log('opened:', opened.status, '| the prolog ends with', JSON.stringify(prolog_of(text_of('notice/notice.xml')).slice(-5)));

console.log('-- rules');
console.log('protect:', await core.protect(LOCKED, 'head'), await core.protect(LOCKED, 'foot'), await core.protect(LOCKED, 'p', 'fixed', 'yes'), await core.protect(ATOMIC, 'field'));
const nodes = {};
for (let e = 0, n = await core.elements(); e < n; e++) {
  const node = await core.element_node(e), name = await core.name(node);
  nodes[name === 'field' ? await core.attribute(node, 'name') : name] ??= node;
}
console.log('locked: the head', await core.locked(nodes.head), '| a field in it', await core.locked(nodes.tenant), '| a field in the body', await core.locked(nodes.day), '| a field is the whole it is:', await core.atom(nodes.day) === nodes.day);
await editor.find('Notice to', { exact: true });
console.log('the user types in the head:', await editor.insert('x'), '| protected:', (await core.refusal()).reason === REFUSED.PROTECTED, '| what is selected there is copied:', JSON.stringify(await editor.copy()));
await editor.find('section 4', { exact: true });
console.log('... in the paragraph that is fixed:', await editor.insert('x'));
await editor.find('We are', { exact: true });
console.log('... in the other:', await editor.insert('Truly'), flat(await core.xml(nodes.body)).match(/named<\/field>[^<]*/)[0]);
await editor.undo();
console.log('a step of the core as the user:', await core.replace_text(nodes.head, 0, 6, 'Word'), '| as the host:', await core.replace_text(nodes.head, 0, 6, 'Word', true), await core.xml(nodes.head));
await editor.set();

console.log('-- fields');
const box = (await editor.extent(nodes.day))[0];
const at = [box.page, box.x + box.width / 2, box.top + box.height / 2];
console.log('atom_at is the field:', await editor.atom_at(...at) === nodes.day);
await editor.click(...at);
console.log('a click on it:', JSON.stringify((await editor.element_selected()).name), JSON.stringify(await editor.copy()));
const { name, text, attributes, selected } = (await editor.standing()).atom;
console.log('standing().atom:', JSON.stringify({ name, text, attributes, selected }));
await editor.select_word(box.page, box.x + 4000, box.top + box.height / 2);
console.log('a double click on it:', JSON.stringify(await editor.copy()));
console.log('fill:', await editor.fill(nodes.day, 'Monday,\n3 March', { state: 'filled' }), await core.xml(nodes.day));
console.log('fill, in the locked head:', await editor.fill(nodes.tenant, 'Ada Lovelace'), await core.xml(nodes.tenant), '| the same again:', await editor.fill(nodes.tenant, 'Ada Lovelace'));
await editor.find('We are sorry', { exact: true }); await editor.step(1);
console.log('place:', await editor.place('field', 'the office', { name: 'contact' }), flat(await core.xml(nodes.body)).match(/We are sorry[^]*?<\/p>/)[0]);
console.log('Backspace behind it (dissolving):', await editor.erase(-1), flat(await core.xml(nodes.body)).match(/We are sorry[^]*?<\/p>/)[0]);
console.log('dissolve, in the locked head:', await editor.dissolve(nodes.tenant), '| in the body:', await editor.dissolve(nodes.day), flat(await core.xml(nodes.body)).match(/off on [^]*?\./)[0]);

console.log('-- an island');
await editor.find('heating', { exact: true }); await editor.select_all();
console.log('everything, with the caret in the body:', JSON.stringify(await editor.copy()));

console.log('-- the files');
console.log('rest:', await editor.rest(), '| source:', JSON.stringify(await core.source()), '| files:', await core.file_count());
for (let file = 0, count = await core.file_count(); file < count; file++)
  console.log(`file ${file}: ${await core.file_name(file)} | changed ${await core.file_changed(file)} | live ${await core.file_live(file)}`);
console.log('terms.xml is the bytes it was read as:', Buffer.compare(Buffer.from(await core.file_bytes(1)), Buffer.from(files['/work/terms.xml'])) === 0);
console.log('-- notice.xml as it is written');
process.stdout.write(new TextDecoder().decode(await core.file_bytes(0)));
console.log('-- opened again');
console.log('can_undo:', await core.can_undo(), '| open:', (await editor.open('notice.xml')).status, '| can_undo:', await core.can_undo(), '| the head locked:', await core.locked(await core.element_node(1)));
