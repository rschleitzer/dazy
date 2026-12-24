// Why some things follow when the hand rests: a word typed into a title,
// a section begun, and the whole book set (db/small.xml).
import { docbook, read, said, path_of } from './lab.mjs';

const { core, editor } = await docbook('small.xml', { 'small.xml': read('db/small.xml') });
const lines = () => editor.description.pages.flatMap((page, number) => page.lines.map(line => `${number + 1}: ${said(page, line).replace(/\.{5,}/, ' ... ')}`));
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
const contents = editor.description.pages[2], line = contents.lines[2];
const [x, y] = [line[0] + 20000, line[1] + 5000];
console.log('a line of the contents:', JSON.stringify(said(contents, line).replace(/\.{5,}/, ' ... ')), '| in a line of the document\'s text:', editor.geometry.in_text(2, x, y), '| link_at', JSON.stringify(await editor.link_at(2, x, y)));
console.log('followed:', await editor.follow(2, x, y), await path_of(editor), 'on page', (await editor.caret()).page + 1);
const pdf = await editor.pdf();
console.log('the PDF begins', JSON.stringify(new TextDecoder().decode(pdf.slice(0, 5))));
