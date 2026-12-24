// A stylesheet that stops at a document the DTD takes, a stylesheet
// changed under the editor, and a mistake in one.
import { lab, text_of } from './lab.mjs';

const handles = JSON.parse(text_of('memo/all.json'));
const sheet = text_of('memo/memo.dsl');
const write = (engine, text) => engine.files.write('/work/memo.dsl', new TextEncoder().encode(text));
const first_lines = error => error.message.split('\n').filter(line => line.trim()).slice(0, 2).join(' / ');
{
  const { core, editor, engine } = await lab('memo', 'memo.xml', 'memo.dsl', handles);
  write(engine, sheet.replace('(element pre', '(element (item pre) (error "this stylesheet sets no listing in an item"))\n(element pre'));
  await editor.restyle();
  await editor.find('copied last.', { exact: true });
  const p = (await editor.path()).find(step => step.name === 'p').node;
  const was = await editor.selection();
  try { await editor.make('pre', { where: { node: p, side: 'behind' } }); console.log('a pre in an item was set'); }
  catch (error) {
    console.log('a pre in an item:', first_lines(error));
    console.log('taken back as if it had not been given:', await editor.revoke(was), '| something to take again:', await core.can_redo(), '| the pre is gone:', !(await core.xml()).includes('<pre/>'));
  }
}
{
  const { editor, engine } = await lab('memo', 'memo.xml', 'memo.dsl', handles);
  const before = editor.description.pages[0].lines.length;
  write(engine, sheet.replace('font-size: 10pt line-spacing: 13pt', 'font-size: 14pt line-spacing: 18pt'));
  await editor.restyle();
  console.log('a larger type written and read again: lines on the page', before, '->', editor.description.pages[0].lines.length);
  write(engine, sheet.replace('(element p (make paragraph', '(element p (make paragraf'));
  try { await editor.restyle(); console.log('a mistake was set'); } catch (error) { console.log('a mistake:', first_lines(error)); }
}
