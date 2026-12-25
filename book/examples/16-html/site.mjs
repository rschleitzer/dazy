// A small book made a site: the book of tide tables set by html.dsl of
// its copy of the outfit, the pages into site/ beside it -- what is
// written, what each page is and what stands around its text, a footnote
// with its two links, and the pages a reader without the script has.
import { site, command, names, title_of, ways_of, trail_of, contents_of, main_of, text_of } from './html.mjs';

console.log(command());
const { status, said, out, files } = await site();
console.log(`  (status ${status}; the engine said ${said === '' ? 'nothing' : JSON.stringify(said)}, and wrote ${out === '' ? 'nothing' : JSON.stringify(out.slice(0, 60))} to the standard output)`);
console.log('written:', names(files));
const pages = Object.keys(files).filter(name => name.endsWith('.html'));
// the pages in the order a reader goes through them: from the first, by "next"
const order = [];
for (let name = 'site/index.html'; name && !order.includes(name); name = ways_of(files[name]).next ? 'site/' + ways_of(files[name]).next : null) order.push(name);
console.log(`the pages, from the first by its "next": ${order.length} of ${pages.length}`);
for (const name of order) {
  const page = files[name], ways = ways_of(page);
  console.log(`${name.slice(5)}: "${title_of(page)}"`);
  console.log(`  it stands in: ${trail_of(page)}`);
  console.log(`  before it ${ways.prev ?? '-'} | above it ${ways.up ?? '-'} | behind it ${ways.next ?? '-'} | the first ${ways.home ?? '-'} | the index ${ways.index ?? '-'}`);
  const contents = contents_of(page, name === 'site/index.html' ? 'toc' : 'toc page-toc');
  if (contents.length > 0) console.log(`  ${name === 'site/index.html' ? 'its contents' : 'on this page'}: ${contents.map(([text, to]) => `${text} -> ${to}`).join(' | ')}`);
}
// the first paragraph of the first chapter, as it is written
const reading = main_of(files['site/reading.html']);
console.log('the heading of the chapter:');
console.log('  ' + /<h1[\s\S]*?<\/h1>/.exec(reading)[0]);
console.log('a section without an ID:');
console.log('  ' + /<section id="reading-section-2"[^>]*>\n<h2[\s\S]*?<\/h2>/.exec(reading)[0].replace(/\n/g, '\n  '));
console.log('the footnote, where it is called:');
console.log('  ' + /<sup class="footnote-call">[\s\S]*?<\/sup>/.exec(reading)[0]);
console.log('and at the end of the page, with a link back to', /<a class="footnote-back" href="([^"]+)"/.exec(reading)[1] + ':');
console.log('  ' + /<li id="reading-footnote-1"[^>]*>.*/.exec(reading)[0]);
// every address a page says: a file that was written, and an id it has
let said_addresses = 0, lost = [];
for (const name of pages) for (const m of files[name].matchAll(/(?:href|src)="([^"]+)"/g)) {
  const [file, id] = m[1].split('#');
  said_addresses++;
  const target = file === '' ? files[name] : files['site/' + file];
  if (target === undefined || (id && !new RegExp(`id="${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`).test(target))) lost.push(`${name}: ${m[1]}`);
  if (/^[a-z]+:|^\//.test(m[1])) lost.push(`${name}: ${m[1]} is no address from where the page lies`);
}
console.log(`addresses the pages say: ${said_addresses}, all of them from where the page lies; that lead nowhere: ${lost.length === 0 ? 'none' : lost.join(', ')}`);
// what the pages name of other files
const head = files['site/reading.html'];
console.log('a page names:', [...head.matchAll(/<(?:link rel="stylesheet" href|script src)="([^"]+)"/g)].map(m => m[1]).join(', '), '-- and the box of the search, without scripts:');
console.log('  ' + /<div class="search"[\s\S]*?<\/div>/.exec(head)[0]);
