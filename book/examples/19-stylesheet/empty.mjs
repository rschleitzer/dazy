// Elements without content, and where the caret shows in them.
import { lab, flat, text_of, said } from './lab.mjs';

const handles = JSON.parse(text_of('memo/all.json'));
const shown = caret => caret === null ? 'no place on the page' : JSON.stringify(caret);

{ // an empty paragraph made by its own rule: no line, and the caret from its mark
  const { core, editor } = await lab('memo', 'memo.xml', 'memo.dsl', handles, { keeps: true });
  await editor.find('once.', { exact: true });
  const p = (await editor.path()).find(step => step.name === 'p').node;
  const before = editor.description.pages[0].lines.length;
  console.log('a paragraph made behind another:', await editor.make('p', { where: { node: p, side: 'behind' } }), '| lines', before, '->', editor.description.pages[0].lines.length, '| caret', shown(await editor.caret()));
  await editor.insert('x');
  console.log('  a character typed: lines', editor.description.pages[0].lines.length, '| caret', shown(await editor.caret()));
}
// a new item of a list, three ways to write its rule: the paragraph made
// by the rule of the item's paragraph, with the bullet in it (memo.dsl);
// by the rule of the item, the paragraph processed in a mode alone
// (memo5.dsl); the same with a rule in the initial mode that makes
// nothing (memo6.dsl)
for (const sheet of ['memo.dsl', 'memo5.dsl', 'memo6.dsl']) {
  const { core, editor } = await lab('memo', 'memo.xml', sheet, handles, { keeps: true });
  await editor.find('copied as they are.', { exact: true }); await editor.step(1);
  const text = shown(await editor.caret());
  await editor.enter();
  const empty = shown(await editor.caret());
  await editor.insert('x');
  console.log(`${sheet}: at the end of an item ${text} | in the new item ${empty} | a character typed ${shown(await editor.caret())}`);
}
{ // a title made in a mode by its section (memo3.dsl), emptied
  const { core, editor } = await lab('memo', 'memo.xml', 'memo3.dsl', handles, { keeps: true });
  await editor.find('After the move', { exact: true });
  const box = (await editor.selection_boxes())[0];
  console.log('memo3.dsl: the heading stands at', box.top, '| emptied:', await editor.erase(-1), flat(await core.xml()).includes('<title/>'), '| caret', shown(await editor.caret()));
  await editor.insert('Then');
  console.log('  typed into:', flat(await core.xml()).match(/<section id="after"><title>[^<]*<\/title>/)[0], '| caret', shown(await editor.caret()));
}
{ // an element in a line: the mark says how its text is set, and the caret has that shape
  const { core, editor } = await lab('memo', 'memo.xml', 'memo.dsl', { ...handles, exact: true }, { keeps: true });
  await editor.find('Close what', { exact: true }); await editor.step(1);
  console.log('in plain text:', JSON.stringify((await editor.caret()).ink));
  console.log('italic switched on:', await editor.toggle('italic'), JSON.stringify((await editor.caret()).ink), '| an empty em lies there:', (await core.xml()).includes('<em/>'));
  console.log('bold too:', await editor.toggle('bold'), JSON.stringify((await editor.caret()).ink));
  await editor.insert('!');
  console.log('typed:', flat(await core.xml()).match(/<p>Close what[^]*?<\/p>/)[0]);
  // (an element whose rule makes no sequence -- here: no rule at all)
  const { editor: plain, engine, files } = await lab('memo', 'memo.xml', 'memo.dsl', { ...handles, exact: true });
  engine.files.write('/work/memo.dsl', new TextEncoder().encode(new TextDecoder().decode(files['/work/memo.dsl']).replace(/\(element code [^\n]*\n/, '')));
  await plain.restyle();
  await plain.find('sync', { exact: true }); await plain.step(-1); await plain.step(1);
  console.log('in a code without a rule:', (await plain.path()).at(-1).name, JSON.stringify((await plain.caret()).ink));
}
