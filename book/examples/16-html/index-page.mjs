// The index as a page: the index terms of the book of tide tables on the
// page html.dsl makes of its index -- the letters at its head, every
// line with its places, each place the title of the section its term
// stands in and a link to the term itself, the place that defines first
// and strong, a name in the element of HTML it is in the text.
import { site, main_of, text_of } from './html.mjs';

const { status, said, files } = await site();
if (status !== 0 || said !== '') throw new Error(`not made: status ${status} ${said}`);
const page = main_of(files['site/tables-index-1.html']);
console.log('tables-index-1.html, the letters at its head:', [...page.matchAll(/<a href="#tables-index-1-([A-Z])">/g)].map(m => m[1]).join(' '));
// a line: what it says, as it is written where it marks something up, and its places
const places = html => [...html.matchAll(/(<strong>)?<a href="([^"]+)">([\s\S]*?)<\/a>/g)].map(m => `${m[1] ? 'strong: ' : ''}${text_of(m[3])} -> ${m[2]}`);
const line = (kind, html, indent) => {
  const own = html.replace(/<ul>[\s\S]*$/, '');
  const word = new RegExp(`<span class="${kind}">([\\s\\S]*?)</span>(?=<span class="(?:places|refers)|<ul>|</li>|$)`).exec(own)?.[1] ?? '';
  const refers = [...own.matchAll(/<span class="refers">([\s\S]*?)<\/span>/g)].map(m => text_of(m[1]).replace(/^; /, '') + ` -> ${/href="([^"]+)"/.exec(m[1])?.[1] ?? 'nowhere'}`);
  const where = places(/<span class="places">[\s\S]*?<\/span>(?=<\/li>|<ul>|$)/.exec(own)?.[0] ?? '');
  console.log(`${indent}${word}${where.length ? '   [' + where.join(' | ') + ']' : ''}${refers.length ? '   [' + refers.join(' | ') + ']' : ''}`);
};
for (const entry of page.matchAll(/<li id="tables-index-1-entry-\d+">([\s\S]*?)<\/li>\n(?=<li id=|<\/ul>\n<\/div>)/g)) {
  line('primary', entry[1], '  ');
  for (const under of entry[1].matchAll(/<li>(<span class="secondary">[\s\S]*?)<\/li>/g)) line('secondary', under[1], '      ');
}
// where a place leads: the term itself, a place of its own on the page
const reading = files['site/reading.html'];
console.log('where the first of them leads, in reading.html:');
console.log('  ' + /<span id="reading-indexterm-2"[^>]*><\/span>[^<]{0,40}/.exec(reading)[0] + ' ...');
