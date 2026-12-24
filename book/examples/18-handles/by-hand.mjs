// Every entry of a handles file for the memo, written by hand (all.json),
// through an editor.
import { lab, flat, text_of, path_of, node_of } from './lab.mjs';
import { ATOMIC } from './core.mjs';

const handles = JSON.parse(text_of('memo/all.json'));
const fresh = async () => {
  const made = await lab('memo', 'memo.xml', 'memo.dsl', handles);
  for (const name of handles.atomic ?? []) await made.core.protect(ATOMIC, name);
  return made;
};
const part = async (core, pattern) => (flat(await core.xml()).match(pattern) ?? ['(no match)'])[0];

{ // marks: two of them one element, told apart by an attribute
  const { core, editor } = await fresh();
  await editor.find('Friday', { exact: true });
  console.log('bold over italic:', await editor.toggle('bold'), JSON.stringify(await editor.marks_now()), await part(core, /machine on [^.]*\./));
  console.log('italic off:', await editor.toggle('italic'), JSON.stringify(await editor.marks_now()), await part(core, /machine on [^.]*\./));
}
{ // lists whose items hold paragraphs
  const { core, editor } = await fresh();
  await editor.find('Close what', { exact: true });
  console.log('numbers:', await editor.toggle_list('numbers'), JSON.stringify(await editor.lists_now()), await part(core, /<ol>[^]*?<\/ol>/));
  await editor.undo();
  await editor.find('copied as they are.', { exact: true }); await editor.step(1);
  console.log('Enter in an item:', await editor.enter()); await editor.insert('Programs are not copied.');
  console.log('the item deeper:', await editor.item_level(1), await part(core, /<ul>[^]*<\/ul>/));
}
{ // sections
  const { core, editor } = await fresh();
  console.log('names of a section:', JSON.stringify(await editor.section_names()));
  await editor.find('Open the archive', { exact: true }); await editor.step(-1);
  console.log('section, in a paragraph with a reference:', await editor.section(), JSON.stringify((await core.refusal()).missed));
  await editor.find('Do not open', { exact: true }); await editor.step(-1);
  console.log('section, in a note:', await editor.section(), JSON.stringify((await core.refusal()).missed));
  await editor.find('Close what', { exact: true }); await editor.step(-1);
  console.log('section, in the first paragraph of a section:', await editor.section());
  console.log('  ', await part(core, /<section id="before">[^]*?<ul>/));
}
{ // the Enter key in a heading, in the subject, in text that keeps its lines
  const { core, editor } = await fresh();
  await editor.find('Before the', { exact: true }); await editor.step(1);
  console.log('Enter in a title:', await editor.enter(), await part(core, /<title>Before[^]*?<\/p>/));
  await editor.find('ready', { exact: true }); await editor.step(1);
  console.log('Enter in a pre, and "$ ":', await editor.enter(), await editor.insert('$ '), JSON.stringify(await core.xml(await node_of(core, 'pre'))));
  await editor.find('Moving the', { exact: true }); await editor.step(1);
  console.log('Enter in the subject:', await editor.enter(), await part(core, /<subject>[^]*?<\/p>/));
}
{ // a reference, which comes and goes as a whole
  const { core, editor } = await fresh();
  console.log('targets:', JSON.stringify(editor.targets()));
  await editor.find('once.', { exact: true }); await editor.step(1);
  console.log('refer:', await editor.refer('after'), await part(core, /<p>Close[^]*?<\/p>/));
  console.log('Backspace behind it:', await editor.erase(-1), await part(core, /<p>Close[^]*?<\/p>/));
  console.log('valid:', await core.valid());
}
