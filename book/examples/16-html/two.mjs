// Two books in one directory: the book of tide tables and the same book
// said to be German, set one after the other into the same directory --
// the second with something before the ending of every name --, and
// what each has of its own there; and a first page that ends otherwise
// than the pages beside it.
import { site, command, DIR, names, ways_of } from './html.mjs';
import { finished } from './tides.mjs';

const GERMAN = ['-V', '(define %html-name-suffix% ".de")'];
const german = finished().replace('xml:lang="en"', 'xml:lang="de"');
if (german === finished()) throw new Error('the book of tide tables does not begin as it did');
const first = await site(DIR), second = await site([...DIR, ...GERMAN], { document: german, name: 'gezeiten.xml' });
for (const [run, given, name] of [[first, DIR, 'tides.xml'], [second, [...DIR, ...GERMAN], 'gezeiten.xml']]) {
  if (run.status !== 0 || run.said !== '') throw new Error(`not made: status ${run.status} ${run.said}`);
  console.log(command(given, { name }));
  console.log(`  written: ${names(run.files)}`);
}
const both = { ...first.files, ...second.files };
console.log(`in the directory after both: ${Object.keys(both).length} files; written by both runs, and the same: ${Object.keys(first.files).filter(name => name in second.files && first.files[name] === second.files[name]).map(name => name.slice(5)).join(' ')}`);
for (const name of ['site/reading.html', 'site/reading.de.html']) {
  const page = both[name], ways = ways_of(page);
  console.log(`${name.slice(5)}: "${/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(page)[1].replace(/<[^>]+>/g, '')}", lang ${/<html lang="([^"]+)"/.exec(page)[1]}`);
  console.log(`  before it ${ways.prev} | behind it ${ways.next} | the first ${ways.home} | the index ${ways.index}`);
  console.log(`  the style sheet ${/<link rel="stylesheet" href="([^"]+)"/.exec(page)[1]} | the script ${/<script src="([^"]+)"/.exec(page)[1]} | the file of the search ${/data-source="([^"]+)"/.exec(page)[1]}`);
}
console.log(`the places in dazy-index.de.js lead to: ${[...new Set([...both['site/dazy-index.de.js'].matchAll(/"([\w.-]+\.html)#/g)].map(m => m[1]))].sort().join(' ')}`);
// a first page that ends otherwise
const given = [...DIR, '-V', '(define %html-ext% ".htm")', '-V', '(define %html-root-ext% ".html")'];
const ended = await site(given);
console.log(command(given));
console.log(`  ${ended.status === 0 && ended.said === '' ? '' : `status ${ended.status} ${ended.said} -- `}written: ${names(ended.files)}`);
