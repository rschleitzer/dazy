// Where the text of a footnote stands: the chapter of the guide made
// longer than a page, its footnote on the first of its pages -- with the
// stylesheets as they are, with bop-footnotes defined the other way, and
// with the address of a link said in a footnote.
import { dazy_files, set_alone, read, text_of, over } from './lab.mjs';
import { lines } from './facts.mjs';
import { feet } from './laid.mjs';

const guide = new TextDecoder().decode(read('guide/guide.xml'));
const more = Array.from({ length: 60 }, (_, n) => `<para>Paragraph ${n + 1} of sixty, so that the chapter is longer than a page: the tide tables of the west port, read from the top.</para>`).join('\n');
const longer = guide.replace('<section xml:id="tables">', more + '\n<section xml:id="tables">');
const param = text_of('docbook/dsssl/param.dsl');
const is = name => new RegExp(`^\\(define ${name} (#[tf])\\)`, 'm').exec(param)?.[1];

async function asked(define) {
  const { status, said, description } = await set_alone(dazy_files({ 'guide.xml': longer, 'plan.svg': read('guide/plan.svg'), 'over.dsl': over(define) }), 'guide.xml', 'over.dsl');
  if (status !== 0 || said !== '') return `not set: ${said.split('\n')[0]}`;
  const all = lines(description);
  const mark = all.find(l => /twice a day ?1/.test(l.text)), note = all.find(l => /Nearly: a tidal day/.test(l.text));
  const chapter = all.filter(l => /^Paragraph \d+ of sixty/.test(l.text) || l === mark || /^tides --port/.test(l.text));
  const last = chapter.at(-1).number;
  // (a page is said by the number it prints at its foot)
  const printed = feet(description);
  const body_after = all.some(l => l.number === note.number && l.line[1] > note.line[1] && l.page.lines[0] !== l.line && /Paragraph|tides --port|Tide Tables/.test(l.text));
  return `the chapter on pages ${printed[chapter[0].number - 1]} to ${printed[last - 1]}, the number of the footnote in the text on page ${printed[mark.number - 1]}, its text ("${note.text}") on page ${printed[note.number - 1]}: `
    + (note.number === mark.number && last > mark.number ? 'at the foot of the page its number is on' : note.number === last && !body_after ? 'behind the text of its chapter' : 'elsewhere');
}
const now = is('bop-footnotes');
if (!now) console.log('bop-footnotes: param.dsl does not define it');
else {
  console.log(`bop-footnotes is ${now}: ${await asked('')}`);
  const other = now === '#t' ? '#f' : '#t';
  console.log(`    defined ${other}: ${await asked(`(define bop-footnotes ${other})`)}`);
}

// the address of a link, said in a footnote
const links = is('%footnote-ulinks%');
if (!links) console.log('%footnote-ulinks%: param.dsl does not define it');
else for (const value of [links, links === '#t' ? '#f' : '#t']) {
  const { status, said, description } = await set_alone(dazy_files({ 'guide.xml': guide, 'plan.svg': read('guide/plan.svg'), 'over.dsl': over(`(define %footnote-ulinks% ${value})`) }), 'guide.xml', 'over.dsl');
  const notes = status === 0 ? lines(description).filter(l => /^\d+\.(?!\d)/.test(l.text)).map(l => `"${l.text}"`) : [said.split('\n')[0]];
  console.log(`%footnote-ulinks% ${value}${value === links ? ' (as it is)' : ''}: the footnotes of the guide are ${notes.join(', ')}`);
}
