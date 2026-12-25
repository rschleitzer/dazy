// An index page for a book that has index terms and no index element:
// the book of tide tables without its <index/>, made pages as it comes
// and with the page named.
import { site, command, DIR, names, ways_of, trail_of, text_of, title_of } from './html.mjs';
import { finished } from './tides.mjs';

const document = finished().replace(/\s*<index\/>/, '');
if (document === finished()) throw new Error('the book has no <index/> to take out');
for (const given of [DIR, [...DIR, '-V', '(define %html-generated-index% "genindex")']]) {
  const { status, said, files } = await site(given, { document });
  if (status !== 0 || said !== '') throw new Error(`not made: status ${status} ${said}`);
  console.log(command(given));
  console.log(`written: ${names(files)}`);
  const last = files['site/tables-chapter-2.html'], ways = ways_of(last);
  console.log(`  tables-chapter-2.html: behind it ${ways.next ?? '-'} | the index ${ways.index ?? '-'} | the box without scripts leads to ${/<div class="search"[^>]*><a href="([^"]+)"/.exec(last)[1]}`);
  const page = files['site/genindex.html'];
  if (!page) continue;
  console.log(`  genindex.html: "${title_of(page)}", it stands in: ${trail_of(page)}; before it ${ways_of(page).prev}`);
  console.log(`  its letters: ${[...page.matchAll(/<h2 id="genindex-[^"]+">([^<]+)<\/h2>/g)].map(m => m[1]).join(' ')}; ${[...page.matchAll(/<li id="genindex-entry-\d+">/g)].length} entries, the first: ${text_of(/<li id="genindex-entry-1">([\s\S]*?)<\/li>/.exec(page)[1])}`);
  console.log(`  the file of the search names it: ${/^index: (.*),$/m.exec(files['site/dazy-index.js'])[1]}`);
}
