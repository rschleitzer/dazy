// The box of the search, asked without a browser: the script html.dsl
// writes beside the pages of the book of tide tables, with the file of
// entries it reads, run here as the box runs it -- what a few letters
// find, in the order the box shows it, and where each place leads.
import { site } from './html.mjs';

const { status, said, files } = await site();
if (status !== 0 || said !== '') throw new Error(`not made: status ${status} ${said}`);
// (the script sets `dazySearch` where there is no document, the file of
// the entries one variable of the window)
const scope = {}, holder = {};
new Function('window', 'globalThis', files['site/dazy-search.js'])(undefined, scope);
new Function('window', files['site/dazy-index.js'])(holder);
const data = holder.dazyIndex, index = new scope.dazySearch.Index(data);
console.log(`dazy-index.js: ${data.entries.length} entries of the index, ${data.titles.length} titles; the script: ${files['site/dazy-search.js'].split('\n').length > 700 ? 'some eight hundred lines' : 'short'}, and it asks for no other file: ${!/\b(fetch|XMLHttpRequest|import)\s*\(/.test(files['site/dazy-search.js'])}`);
const WHY = ['begins with it', 'a word begins with it', 'holds it', 'in a line under it'];
// an entry as the box shows it: its text, what it marks up between
// backticks, the lines under it, its places
const written = entry => {
  const marks = entry[5] ?? [];
  let text = entry[0], out = '', at = 0;
  // (from, to and kind of each stretch)
  for (let i = 0; i + 2 < marks.length; i += 3) { out += text.slice(at, marks[i]) + '`' + text.slice(marks[i], marks[i + 1]) + '`'; at = marks[i + 1]; }
  return out + text.slice(at);
};
const places = entry => entry[1].map(place => `${place[3] ? 'first: ' : ''}${place[0]} -> ${place[1]}`).join(' | ');
const words = found => JSON.stringify([found.entries.map(hit => [hit.entry[0], hit.rank]), found.titles.map(hit => hit.title)]);
for (const typed of ['ti', 'TI', 'neap', 'port', '--p', 'low', 'ebb', 'xyz']) {
  const found = index.search(typed);
  if (typed === 'TI') { console.log(`"TI": what "ti" finds: ${words(found) === words(index.search('ti'))}`); continue; }
  console.log(`"${typed}": ${found.entries.length} of the index, ${found.titles.length} of the titles`);
  for (const hit of found.entries) {
    const entry = hit.entry;
    console.log(`    ${written(entry)}  (${WHY[hit.rank] ?? hit.rank})${entry[1].length ? '   [' + places(entry) + ']' : ''}${entry[2].length ? `   [see ${entry[2].map(to => `${to}: ${index.entry(to) ? places(index.entry(to).entry) : 'no such entry'}`).join('; ')}]` : ''}`);
    for (const under of entry[4]) console.log(`        ${written(under)}   [${places(under)}]`);
  }
  for (const hit of found.titles) console.log(`    in titles: ${hit.title[0]}${hit.title[1]} -> ${hit.title[2]}`);
}
