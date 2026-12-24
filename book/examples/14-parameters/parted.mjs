// Words parted where a line ends, by the patterns of a language: the
// guide with three paragraphs of long words -- one in the language of the
// book, one that says another, one that says a third --, and two pattern
// files this example writes itself, a few patterns each, in the form the
// engine reads (a pattern a line: letters, and a number where a word may
// be parted). No pattern file of a language comes with the stylesheets or
// with the engine.
import { text_of } from './lab.mjs';
import { guide_with, pages_of, all_lines } from './laid.mjs';

const PATTERNS = {
  'patterns/hyph-en.pat.txt': '% written for this example\nhar1bour\nwa1ter\nr1line\nr1mas\n',
  'patterns/hyph-de.pat.txt': '% written for this example\nhafen1meis\nwasser1stand\nniedrig1was\n',
};
const many = words => Array.from({ length: 12 }, () => words).join(' ');
const book = guide_with([
  `<para>English ${many('harbourmaster waterline')}</para>`,
  `<para xml:lang="de">Deutsch ${many('Hafenmeister Wasserstand Niedrigwasser')}</para>`,
  `<para xml:lang="fr">Français ${many('capitainerie embarcadère')}</para>`,
  `<para>Again <phrase xml:lang="de">${many('Hafenmeister Wasserstand Niedrigwasser')}</phrase></para>`,
  `<programlisting>Listed ${many('harbourmaster waterline')}</programlisting>`,
].join('\n'));
const param = text_of('docbook/dsssl/param.dsl');
const now = /^\(define %hyphenation% (#[tf])\)/m.exec(param)?.[1];

// the words parted at the end of a line, paragraph by paragraph: "water-line"
async function parted(define, env, more) {
  const all = all_lines(await pages_of(book, define, { env, more }));
  const starts = ['English', 'Deutsch', 'Français', 'Again', 'Listed', 'Note'].map(start => all.findIndex(l => l.text.startsWith(start)));
  return starts.slice(0, -1).map((from, n) => {
    const lines = all.slice(from, starts[n + 1]);
    const words = lines.flatMap((l, k) => l.text.endsWith('-') && lines[k + 1] ? [l.text.split(' ').at(-1) + lines[k + 1].text.split(' ')[0]] : []);
    return words.length === 0 ? 'none' : [...new Set(words)].join(', ');
  });
}
const WHERE = ['in the paragraph of the book\'s language, en', 'in the paragraph that says xml:lang="de"', 'in the paragraph that says xml:lang="fr"', 'in the phrase that says xml:lang="de"', 'in the listing'];
function said(found) {
  if (found.every(words => words === 'none')) console.log('    none: every word is whole');
  else found.forEach((words, n) => console.log(`    ${WHERE[n]}: ${words}`));
}

if (!now) console.log('%hyphenation%: param.dsl does not define it');
else {
  for (const [name, text] of Object.entries(PATTERNS)) console.log(`${name}: ${text.trim().split('\n').slice(1).join(' ')}`);
  const there = { DAZZLE_HYPHENATION: 'patterns' }, other = now === '#t' ? '#f' : '#t';
  console.log(`%hyphenation% is ${now}, the directory of the patterns named; words parted at the end of a line:`);
  said(await parted('', there, PATTERNS));
  console.log(`%hyphenation% defined ${other}, the directory named:`);
  said(await parted(`(define %hyphenation% ${other})`, there, PATTERNS));
  console.log('%hyphenation% defined #t, no directory named:');
  said(await parted('(define %hyphenation% #t)', {}, {}));
}
