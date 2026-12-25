// Where a line may end in a long name, in HTML: a paragraph of names
// made a page, and each name as the page lays it -- | where a line may
// end, [..] around what is held together so that no line ends in it --,
// as it comes and with the parameters of the printed page defined
// otherwise; and what a reader copies.
import { site, command, DIR, laid, text_of } from './html.mjs';

const NAMES = ['docbook/dsssl/html-verbatim.dsl', '%html-search-titles-shown%', 'attribute-string', 'line-height', 'book.xml', '-t', '--fonts', '0.2.38', 'https://example.org/books/tides'];
const document = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE article PUBLIC "-//dazy//DTD DocBook V5.2.1-Based Variant dazy V1.0//EN" "docbook/dazy.dtd">
<article xmlns="http://docbook.org/ns/docbook" version="5.2"><title>Names</title>
<para>${NAMES.map(name => `<code>${name}</code>`).join(', ')}, the option <option>-t pdf</option> and the command
<command>dazzle -t sgml-html</command>.</para>
<programlisting>cp docbook/dsssl/html-verbatim.dsl line-height</programlisting>
</article>
`;
const names_of = page => [...page.matchAll(/<(code|b) class="(?:code|option|command)">([\s\S]*?)<\/\1>/g)].map(m => m[2]);
for (const given of [DIR, [...DIR, '-V', '(define %name-wrap-min% 3)'], [...DIR, '-V', '(define %name-wrap-before% "")'], [...DIR, '-V', '(define %name-wrap% #f)', '-V', '(define %name-keep-blanks% #f)']]) {
  const { status, said, files } = await site(given, { document, name: 'names.xml' });
  if (status !== 0 || said !== '') throw new Error(`not made: status ${status} ${said}`);
  console.log(command(given, { name: 'names.xml' }));
  const page = files['site/index.html'];
  for (const name of names_of(page)) console.log(`    ${laid(name)}`);
  if (given === DIR) {
    console.log(`  what a reader copies of each is the name: ${names_of(page).every((name, n) => text_of(name) === [...NAMES, '-t pdf', 'dazzle -t sgml-html'][n])}`);
    console.log(`  the listing has nothing put in: ${!/<wbr>|class="nb"/.test(/<pre[\s\S]*?<\/pre>/.exec(page)[0])}`);
  }
}
