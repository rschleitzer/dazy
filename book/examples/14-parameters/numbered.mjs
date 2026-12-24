// A listing with numbered lines that is longer than a page: the guide
// with a listing of ninety lines before its section -- which lines stand
// on which page, and which numbers beside them.
import { text_of } from './lab.mjs';
import { guide_with, pages_of, feet, all_lines, mm } from './laid.mjs';

const COUNT = 90;
const listing = `<programlisting linenumbering="numbered">${Array.from({ length: COUNT }, (_, n) => `tides --port west --day ${n + 1}`).join('\n')}</programlisting>`;
const book = guide_with(listing);
const param = text_of('docbook/dsssl/param.dsl');
const is = name => new RegExp(`^\\(define ${name} (.+)\\)$`, 'm').exec(param)?.[1];

// page by page: the lines of the listing, and the numbers that stand
// left of them, each with whether it is on the baseline of its line
function listed(description) {
  const printed = feet(description), all = all_lines(description), pages = [];
  description.pages.forEach((page, n) => {
    const lines = all.filter(l => l.number === n + 1 && /--day \d+$/.test(l.text));
    if (lines.length === 0) return;
    const of = l => Number(/\d+$/.exec(l.text)[0]);
    const numbers = all.filter(l => l.number === n + 1 && /^\d+$/.test(l.text) && l.line[0] < lines[0].line[0] && l.line[1] >= lines[0].line[1] - 1000 && l.line[1] <= lines.at(-1).line[1] + 1000);
    const beside = numbers.filter(number => lines.some(l => of(l) === Number(number.text) && Math.abs(l.line[4] - number.line[4]) < 100));
    pages.push({ printed: printed[n], from: of(lines[0]), to: of(lines.at(-1)), x: lines[0].line[0], numbers: numbers.map(l => l.text), beside: beside.length === numbers.length, at: numbers[0]?.line[0] });
  });
  return pages;
}
const short = numbers => numbers.length > 5 ? `${numbers.slice(0, 3).join(', ')} ... ${numbers.at(-1)}` : numbers.join(', ');
function said(pages) {
  for (const page of pages) console.log(`  page ${page.printed}: lines ${page.from} to ${page.to}, ${mm(page.x)} mm from the left edge; `
    + (page.numbers.length === 0 ? 'no numbers' : `the number${page.numbers.length > 1 ? 's' : ''} ${short(page.numbers)} at ${mm(page.at)} mm, ${page.beside ? '' : 'NOT '}${page.numbers.length > 1 ? 'each ' : ''}on the baseline of its line`));
}
console.log(`a listing of ${COUNT} lines that asks for numbers, as the stylesheets are (%linenumber-mod% is ${is('%linenumber-mod%')}, %linenumber-max-lines% is ${is('%linenumber-max-lines%')}):`);
said(listed(await pages_of(book)));
console.log('%linenumber-max-lines% defined 45:');
said(listed(await pages_of(book, '(define %linenumber-max-lines% 45)')));
const every = listed(await pages_of(book, '(define %linenumber-mod% 1)'));
console.log(`%linenumber-mod% defined 1: ${every.map(page => `${page.numbers.length} numbers beside the ${page.to - page.from + 1} lines of page ${page.printed}`).join(', ')}`);
