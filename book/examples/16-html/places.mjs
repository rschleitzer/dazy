// The places for what is a book's own: the harbour guide with a
// stylesheet over html.dsl that defines the three procedures again --
// a line under the title of the first page, a link at the head of every
// page, and a picture as an object -- held against the pages html.dsl
// makes of the same book.
import { read } from './lab.mjs';
import { site, command, names, main_of } from './html.mjs';

const guide = { document: new TextDecoder().decode(read('guide/guide.xml')), name: 'guide.xml', more: { 'plan.svg': read('guide/plan.svg'), 'places.dsl': read('guide/places.dsl') } };
const plainly = await site(['-V', '(define %html-dir% "site")'], guide);
const { status, said, files } = await site([], { ...guide, sheet: 'places.dsl' });
console.log(command([], { sheet: 'places.dsl', name: 'guide.xml' }));
console.log(`  ${status === 0 && said === '' ? '' : `status ${status} ${said} -- `}written: ${names(files)}`);
const under = page => /<p class="also">[\s\S]*?<\/p>/.exec(page)?.[0] ?? 'nothing';
const head = page => /<a class="as-pdf"[\s\S]*?<\/a>/.exec(/<header class="page-top">[\s\S]*?<\/header>/.exec(page)[0])?.[0] ?? 'nothing';
const picture = page => /<(img|object)[^>]*>(?:[^<]*<\/object>)?/.exec(main_of(page))[0];
const shown = Object.keys(files).find(name => /<object /.test(files[name]));
for (const [what, of, name] of [['under the title of the first page', under, 'site/index.html'], ['at the head of a page', head, shown], ['the picture', picture, shown]]) {
  console.log(`${what}:`);
  console.log(`  with html.dsl:   ${of(plainly.files[name])}`);
  console.log(`  with places.dsl: ${of(files[name])}`);
}
console.log(`at the head of every page: ${Object.keys(files).filter(name => name.endsWith('.html')).every(name => head(files[name]) !== 'nothing')}`);
