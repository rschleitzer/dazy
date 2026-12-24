// The handles the memo has no elements for, on the documents of the
// editor's own tests (data/): a line break, items that ARE paragraphs, a
// table with a border, islands (the letter); terms, a table as CALS has
// it, a ladder of sections, the list of marks (a book of DocBook's shape).
import { lab, flat, text_of, path_of } from './lab.mjs';

{
  const handles = JSON.parse(text_of('data/letter.json'));
  const { core, editor } = await lab('data', 'letter.xml', 'letter.dsl', handles);
  const part = async pattern => (flat(await core.xml()).match(pattern) ?? ['(no match)'])[0];
  await editor.find('Grüße'); await editor.step(1);
  console.log('a line break:', await editor.break_line(), await part(/<p role[^]*?<\/p>/));
  await editor.undo();
  console.log('bullets:', await editor.toggle_list('bullets'), await part(/<ul>[^]*?<\/ul>/));
  console.log('Enter in the item:', await editor.enter(), await part(/<ul>[^]*?<\/ul>/));
  console.log('a table:', await editor.insert_table(2, 2), await part(/<table>[^]*?<\/table>/));
  console.log('its border:', await editor.toggle_border(), await editor.border_now(), await part(/<table[^>]*>/));
  await editor.insert('a'); console.log('Tab:', await editor.tab(1)); await editor.insert('b');
  console.log('a column, a row:', await editor.insert_column(1), await editor.insert_row(1), await part(/<table[^]*?<\/table>/));
  console.log('valid:', await core.valid());
}
{
  const handles = JSON.parse(text_of('data/letter.json'));
  const { editor } = await lab('data', 'letter.xml', 'letter.dsl', { ...handles, islands: ['list', 'head'] });
  await editor.find('two', { exact: true }); await editor.step(1);
  console.log('everything, in an island:', await editor.select_all(), JSON.stringify(await editor.copy()));
  await editor.find('Hello', { exact: true }); await editor.step(1); await editor.select_all();
  const all = await editor.copy();
  console.log('everything, outside of one:', JSON.stringify(all.slice(0, 28)), '...', JSON.stringify(all.slice(-8)));
}
{
  const handles = JSON.parse(text_of('docbook.json'));
  const { core, editor, opened } = await lab('data', 'docbook.xml', 'docbook.dsl', handles);
  const part = async pattern => (flat(await core.xml()).match(pattern) ?? ['(no match)'])[0];
  console.log('the book of DocBook\'s shape:', opened.status);
  await editor.find('Its only paragraph', { exact: true }); await editor.step(-1);
  console.log('names of a section, in a sect2:', JSON.stringify(await editor.section_names()));
  console.log('a term:', await editor.entry(), await part(/<variablelist><varlistentry><term>Its only[^]*?<\/variablelist>/));
  console.log('Enter in the term:', await editor.enter(), await path_of(editor));
  await editor.insert('Said of it.');
  console.log('a second entry:', await editor.entry(), await part(/<variablelist><varlistentry><term>Its only[^]*?<\/variablelist>/));
  console.log('and left:', await editor.leave_entry(), await part(/<variablelist><varlistentry><term>Its only[^]*?<\/variablelist>/));
  await editor.find('Before the list', { exact: true });
  console.log('a table of 2 rows and 3 columns:', await editor.insert_table(2, 3), await part(/<informaltable>[^]*?<\/informaltable>/));
  console.log('a column:', await editor.insert_column(1), await part(/<tgroup[^>]*>/));
  await editor.find('first item', { exact: true });
  console.log('filename over two words:', await editor.toggle('filename'), await part(/<para>The <filename>[^]*?<\/para>/));
  await editor.find('Before the list', { exact: true }); await editor.step(-1);
  console.log('a section in a sect1:', await editor.section(), await part(/<sect1 id="lists">[^]*?<\/title>\s*<\/sect2>|<sect1 id="lists">[^]*?<sect2>[^]*?<\/title>/));
  console.log('valid:', await core.valid());
}
