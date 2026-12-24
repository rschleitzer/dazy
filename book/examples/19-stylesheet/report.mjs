// What the engine reports with the memo's page, and what the editor does
// with it: lines and runs, marks, the link, clicks on text the stylesheet
// made.
import { lab, text_of, said, path_of } from './lab.mjs';

const handles = JSON.parse(text_of('memo/all.json'));
const { core, editor, opened } = await lab('memo', 'memo.xml', 'memo.dsl', { ...handles, exact: true });
const page = editor.description.pages[0];
const name_of = async element => core.name(await core.element_node(element));
console.log('opened:', opened.status, '| pages:', editor.description.pages.length, '| lines of the page:', page.lines.length);

// a line: the subject
const subject = page.lines[1];
console.log('the line of the subject:', JSON.stringify(subject));
console.log('  its paragraph was made for element', subject[6], 'which is', await name_of(subject[6]));
console.log('  its runs say:', subject[5].map(run => run[2] < 0 ? '(space)' : JSON.stringify(page.ops[run[2]][6].slice(run[3], run[3] + run[4]))).join(' '));
// marks: the first em, in a line
const mark = page.marks.find(m => m.length > 6);
console.log('the mark of the first element in a line:', JSON.stringify(mark), 'which is', await name_of(mark[0]));
// the link
const link = page.ops.find(op => op[0] === 'link');
console.log('the link:', JSON.stringify(link));
// the footer is a line set again
console.log('the page number:', JSON.stringify(page.lines[0]));

// text the stylesheet makes: runs of no element
const item = page.lines.find(line => line[5][0][5] === -1 && line[6] >= 0);
console.log('the line of the first item begins:', JSON.stringify(item[5].slice(0, 3)), '| it says', JSON.stringify(said(page, item)));
const click = async (x, y) => { await editor.click(0, x, y); return `${await path_of(editor)} at ${(await editor.selection()).focus.at}`; };
console.log('a click on the bullet:', await click(item[0] + 1000, item[1] + item[3] / 2));
const warning = page.lines.find(line => said(page, line) === 'WARNING');
console.log('a click on WARNING:', await click(warning[0] + 500, warning[1] + warning[3] / 2));
// ... changes with what it is made from
await editor.find('Do not open', { exact: true });
const note = (await editor.path()).find(step => step.name === 'note').node;
console.log('type="remark":', await editor.set_attribute_of(note, 'type', 'remark'), JSON.stringify(editor.description.pages[0].lines.map(line => said(editor.description.pages[0], line)).filter(text => /^[A-Z]+$/.test(text))));
await editor.undo();

// the link followed
console.log('link_at:', JSON.stringify(await editor.link_at(0, link[1] + 2000, link[2] + 2000)), '| in a line of the document\'s text:', editor.geometry.in_text(0, link[1] + 2000, link[2] + 2000));
console.log('follow:', await editor.follow(0, link[1] + 2000, link[2] + 2000), await path_of(editor));
