// How the pages are numbered: the guide with a preface, its chapter made
// longer than a page, a second chapter and an appendix -- the number each
// page prints, and the pages the contents name, with the stylesheets as
// they are and with two parameters defined the other way.
import { text_of } from './lab.mjs';
import { GUIDE, paragraphs, pages_of, feet, lines_like } from './laid.mjs';

const book = GUIDE
  .replace('<chapter xml:id="tides">', '<preface><title>Before You Sail</title><para>Read the tables first.</para></preface>\n<chapter xml:id="tides">')
  .replace('<section xml:id="tables">', paragraphs(30) + '\n<section xml:id="tables">')
  .replace('</book>', '<chapter><title>Winds</title><para>The wind comes from the west.</para></chapter>\n<appendix><title>Lights</title><para>The light at the mole is green.</para></appendix>\n</book>');
const param = text_of('docbook/dsssl/param.dsl');
const is = name => new RegExp(`^\\(define ${name} (#[tf])\\)`, 'm').exec(param)?.[1];
const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'];
async function numbered(define) {
  const description = await pages_of(book, define), printed = feet(description);
  const contents = lines_like(description, / \.\.\. /).map(l => l.text.replace(/^(?:Chapter \d+\. |Appendix [A-Z]\. |\d+\.\d+\. )?(.*) \.\.\. (\S+)$/, '$1 $2'));
  // (the page the first chapter begins on: the one with its first paragraph)
  const first = lines_like(description, /^The tide/)[0].number;
  return [`${description.pages.length} pages, numbered ${printed.join(', ')}`,
    `the contents name ${contents.join(', ')}`,
    `the first chapter begins on the ${ORDINALS[first - 1] ?? first + 'th'} page of the book, which prints ${printed[first - 1]}`];
}
const names = ['%page-numbers-begin-with-text%', '%page-number-restart%'];
if (names.some(name => !is(name))) console.log(`param.dsl does not define ${names.filter(name => !is(name)).join(' and ')}`);
else {
  console.log(`as the stylesheets are, ${names.map(name => `${name} ${is(name)}`).join(' and ')}:`);
  for (const line of await numbered('')) console.log(`    ${line}`);
  for (const name of names) {
    const other = is(name) === '#t' ? '#f' : '#t';
    console.log(`${name} defined ${other}:`);
    for (const line of await numbered(`(define ${name} ${other})`)) console.log(`    ${line}`);
  }
}
