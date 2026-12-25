// The words of a listing in colours: a listing that says its language,
// made a page -- each piece that has a class, with its class; the same
// listing without a language and in a language the stylesheets do not
// know; and whether the text of the page is the document's listing.
import { site, command, DIR } from './html.mjs';

const RULE = `;; A paragraph, in the size of the text.
(element para
  (make paragraph
    font-size: %bf-size% space-before: 6pt
    (if (attribute-string "role") (literal "* ") (empty-sosofo))
    (process-children)))`;
const TIDE = `&lt;tide port="Norddeich" high="08:14">&lt;!-- today -->
  &lt;height unit="m">3.1&lt;/height> &amp;amp; rising
&lt;/tide>`;
const listing = (language, text) => `<programlisting${language ? ` language="${language}"` : ''}>${text}</programlisting>`;
const document = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE article PUBLIC "-//dazy//DTD DocBook V5.2.1-Based Variant dazy V1.0//EN" "docbook/dazy.dtd">
<article xmlns="http://docbook.org/ns/docbook" version="5.2"><title>Listings</title>
${listing('dsssl', RULE)}
${listing('xml', TIDE)}
${listing('', RULE)}
${listing('cobol', RULE)}
</article>
`;
const WORD = { c: 'comment', s: 'string', k: 'keyword', n: 'number', t: 'tag', a: 'attribute', e: 'reference', d: 'declaration' };
const listings = page => [...page.matchAll(/<pre class="programlisting">\n?(<code[^>]*>)([\s\S]*?)<\/code><\/pre>/g)].map(m => [m[1], m[2]]);
// the text of a piece of a page: its elements away, its references read
const read_of = html => html.replace(/<[^>]+>/g, '').replace(/&(?:#(\d+)|(lt|gt|amp));/g, (all, number, name) => number ? String.fromCharCode(Number(number)) : { lt: '<', gt: '>', amp: '&' }[name]);
const shown = text => text.replace(/\n/g, ' ');
for (const given of [DIR, [...DIR, '-V', '(define %html-code-colors% #f)']]) {
  const { status, said, files } = await site(given, { document, name: 'listings.xml' });
  if (status !== 0 || said !== '') throw new Error(`not made: status ${status} ${said}`);
  console.log(command(given, { name: 'listings.xml' }));
  const all = listings(files['site/index.html']);
  for (const [code, inside] of all) {
    const pieces = [...inside.matchAll(/<span class="([a-z])">([\s\S]*?)<\/span>/g)].map(m => `${WORD[m[1]]} ${shown(read_of(m[2]))}`);
    console.log(`  ${code}: ${pieces.length} pieces in colours${pieces.length ? ':' : ''}`);
    for (let n = 0; n < pieces.length; n += 4) console.log(`      ${pieces.slice(n, n + 4).join(' | ')}`);
  }
  console.log(`  the text of each listing is the document's, character for character: ${all.every(([, inside], n) => read_of(inside) === read_of([RULE, TIDE, RULE, RULE][n]))}`);
}
