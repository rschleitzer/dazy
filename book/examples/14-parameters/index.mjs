// An index made of the index terms: the guide with a second term and an
// empty index at its end, set with the dazy stylesheets -- the page of
// the index, where its numbers lead, and whose its text is.
import { dazy, read, path_of } from './lab.mjs';
import { lines } from './facts.mjs';
import { feet } from './laid.mjs';

const guide = new TextDecoder().decode(read('guide/guide.xml'))
  .replace('falls dry', 'falls dry<indexterm><primary>ports</primary><secondary>west</secondary></indexterm>')
  .replace('</book>', '<index/>\n</book>');
const { core, editor, opened } = await dazy('guide.xml', { 'guide.xml': guide, 'plan.svg': read('guide/plan.svg') });
console.log(`opened: ${opened.status}${opened.messages.trim() === '' ? '' : ' ' + opened.messages.trim()}`);
const all = lines(editor.description), index = all.find(l => l.text === 'Index').number;
const shown = all.filter(l => /‹/.test(l.text)).length;
// (a page is said by the number it prints at its foot)
const printed = feet(editor.description);
console.log(`index terms shown where they stand: ${shown}; the index is on the last of ${editor.description.pages.length} pages, numbered ${printed[index - 1]}:`);
const page = editor.description.pages[index - 1], links = page.ops.filter(op => op[0] === 'link');
for (const l of all.filter(l => l.number === index && l.line !== l.page.lines[0])) {
  // (the link at the line's height and in its column: an index is set in columns)
  const link = links.find(op => op[2] >= l.line[1] - 1000 && op[2] < l.line[1] + l.line[3] / 2 && op[1] >= l.line[0] - 1000 && op[1] < l.line[0] + l.line[2] + 1000);
  let to = '';
  if (link) {
    await editor.follow(index - 1, link[1] + 1000, link[2] + 2000);
    to = `   [its number leads into ${(await path_of(editor)).replace(/^book > chapter > /, '')}]`;
  }
  console.log(`  ${l.text}${to}`);
}
// the words of the index are the document's: a click in one
const term = all.find(l => l.number === index && l.text === 'ports');
await editor.click(index - 1, term.line[0] + 2000, term.line[1] + 5000);
console.log('a click on "ports" in the index: the caret is in', await path_of(editor));
