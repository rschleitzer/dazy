// Why some things follow when the hand rests: a word typed into a title,
// a section begun, and the whole book set (db/small.xml).
import { dazy, read, as_dazy, path_of } from './lab.mjs';
import { spaced } from './facts.mjs';

const { core, editor } = await dazy('small.xml', { 'small.xml': as_dazy(read('db/small.xml')) });
const lines = () => editor.description.pages.flatMap((page, number) => page.lines.filter(line => line[5].length > 0).map(line => `${number + 1}: ${spaced(page, line)}`));
const with_ = pattern => JSON.stringify(lines().filter(line => pattern.test(line)));
const count = () => `settings ${editor.settings} keys ${editor.keys} changes ${editor.changes} loose ${editor.loose}`;

await editor.find('More of It', { exact: true }); await editor.step(1);
await editor.insert(' Still');
console.log('typed behind "More of It":', count());
console.log('  ', with_(/More of It/));
await editor.settle();

await editor.find('Its paragraph', { exact: true }); await editor.step(-1);
console.log('"Its paragraph." the heading of a new section:', await editor.section(), count());
console.log('  ', with_(/Section|2\.\d/));
await editor.settle();
console.log('the whole book set:', count());
console.log('  ', with_(/Section|2\.\d/));

// a line of the contents is a link the stylesheet made
const at = editor.description.pages.findIndex(page => page.lines.some(line => spaced(page, line).startsWith('Chapter 1. The First Chapter ...')));
const contents = editor.description.pages[at], line = contents.lines.find(line => spaced(contents, line).startsWith('Chapter 1. The First Chapter ...'));
const [x, y] = [line[0] + 20000, line[1] + 5000];
console.log('a line of the contents:', JSON.stringify(spaced(contents, line)), '| in a line of the document\'s text:', editor.geometry.in_text(at, x, y), '| link_at', JSON.stringify(await editor.link_at(at, x, y)));
console.log('followed:', await editor.follow(at, x, y), await path_of(editor), 'on page', (await editor.caret()).page + 1);
const pdf = await editor.pdf();
console.log('the PDF begins', JSON.stringify(new TextDecoder().decode(pdf.slice(0, 5))));
