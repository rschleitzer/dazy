// A set of two books made pages: what is written and where, how a page
// of a book names what all pages share, a reference and an olink from
// one book into the other, and what the box of the search shows on a
// page of each book -- what was found in the book that is read first,
// the other book's behind it under its title.
import { site, command, DIR, names, ways_of, trail_of, text_of, main_of } from './html.mjs';

const document = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE set PUBLIC "-//dazy//DTD DocBook V5.2.1-Based Variant dazy V1.0//EN" "docbook/dazy.dtd">
<set xmlns="http://docbook.org/ns/docbook" version="5.2" xml:lang="en"><title>The Coast</title>
<book xml:id="tides"><title>Tide Tables</title>
<chapter xml:id="reading"><title>Reading a Table</title>
<para>High water<indexterm><primary>high water</primary></indexterm> and low
water<indexterm><primary>low water</primary></indexterm> for each day. The lights of the harbour are in
<olink targetdoc="lights" targetptr="leading"/>, in <olink targetdoc="lights">the other book</olink>; see also
<xref linkend="leading"/> and <olink targetdoc="charts" targetptr="leading"/>.</para></chapter>
</book>
<book xml:id="lights"><title>Lights and Marks</title>
<chapter xml:id="leading"><title>Leading Lights</title>
<para>Two lights in line<indexterm><primary>leading lights</primary></indexterm> lead in at high
water<indexterm><primary>high water</primary><secondary>entering at</secondary></indexterm>.</para></chapter>
<chapter><title>High Marks</title><para>Beacons<indexterm><primary>beacon</primary></indexterm>.</para></chapter>
</book>
</set>
`;
for (const given of [DIR, [...DIR, '-V', '(define %html-book-dirs% #f)']]) {
  const { status, said, files } = await site(given, { document, name: 'coast.xml' });
  if (status !== 0 || said !== '') throw new Error(`not made: status ${status} ${said}`);
  console.log(command(given, { name: 'coast.xml' }));
  console.log(`written: ${names(files)}`);
  if (given !== DIR) continue;
  const page = files['site/tides/reading.html'];
  console.log('site/tides/reading.html:');
  console.log(`  it stands in: ${trail_of(page)}`);
  console.log(`  the style sheet ${/<link rel="stylesheet" href="([^"]+)"/.exec(page)[1]} | the script ${/<script src="([^"]+)"/.exec(page)[1]} | the file of the search ${/data-source="([^"]+)"/.exec(page)[1]} | its book: number ${/data-book="([^"]+)"/.exec(page)[1]} of the set`);
  const ways = ways_of(page);
  console.log(`  before it ${ways.prev} | above it ${ways.up} | behind it ${ways.next} | the first ${ways.home}`);
  for (const [, tag, attributes, inside] of main_of(page).matchAll(/<(a|span)([^>]*class="(?:olink|xref)"[^>]*)>([\s\S]*?)<\/\1>/g)) {
    const to = /href="([^"]+)"/.exec(attributes)?.[1];
    console.log(`  ${/class="(\w+)"/.exec(attributes)[1]}: "${text_of(inside)}"${to ? ` -> ${to}` : ', no link'}`);
  }
  // the box, asked as it asks: the script and the file the pages name
  const scope = {}, holder = {};
  new Function('window', 'globalThis', files['site/dazy-search.js'])(undefined, scope);
  new Function('window', files['site/dazy-index.js'])(holder);
  const data = holder.dazyIndex, index = new scope.dazySearch.Index(data);
  console.log(`dazy-index.js: one file for the set, ${data.entries.length} entries, ${data.titles.length} titles, the books ${JSON.stringify(data.books)} at ${JSON.stringify(data.bookPages)}; of another book ${data.most[2]} entries and ${data.most[2]} titles at most`);
  for (const [where, here] of [['a page of Tide Tables', 0], ['a page of Lights and Marks', 1], ['the first page of the set', null]]) {
    console.log(`"high" typed on ${where}:`);
    for (const group of index.grouped(index.search('high'), here)) {
      console.log(`  ${group.here ? 'the book that is read' : `under "${data.books[group.book]}"`}:`);
      for (const hit of group.entries) console.log(`      ${hit.entry[0]}${hit.entry[1].length ? '   [' + hit.entry[1].map(place => `${place[0]} -> ${place[1]}`).join(' | ') + ']' : ''}${hit.entry[4].map(under => `\n          ${under[0]}   [${under[1].map(place => `${place[0]} -> ${place[1]}`).join(' | ')}]`).join('')}`);
      for (const hit of group.titles) console.log(`      in titles: ${hit.title[0]}${hit.title[1]} -> ${hit.title[2]}`);
    }
  }
}
