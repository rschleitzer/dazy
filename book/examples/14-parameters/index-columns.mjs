// The index in columns: the guide with a hundred index terms more and an
// empty index at its end -- where the lines of the index begin, how many
// stand in each column, a page said once, and the parameters of the
// index defined otherwise.
import { text_of } from './lab.mjs';
import { guide_with, pages_of, feet, all_lines, columns_of, mm } from './laid.mjs';

const WORDS = ['anchor', 'buoy', 'chart', 'dock', 'ebb', 'flood', 'groyne', 'harbour', 'inlet', 'jetty', 'knot', 'lock', 'mole', 'neap', 'ooze', 'pier', 'quay', 'reef', 'slip', 'tide'];
const filed = WORDS.flatMap(word => [1, 2, 3, 4, 5].map(berth => `<para>The ${word} of berth ${berth}.<indexterm><primary>${word}</primary><secondary>berth ${berth}</secondary></indexterm></para>`)).join('\n');
// (a second term "tides" in the paragraph that has one, and a range that begins and ends in it)
const book = guide_with(filed, '<index/>').replace('goes out again', 'goes<indexterm><primary>tides</primary></indexterm> out<indexterm xml:id="ebbing" class="startofrange"><primary>low water</primary></indexterm> again<indexterm class="endofrange" startref="ebbing"/>');
const param = text_of('docbook/dsssl/param.dsl');
const is = name => new RegExp(`^\\(define ${name.replace('?', '\\?')} (\\S+)\\)`, 'm').exec(param)?.[1];

// the index of a setting: its heading, and page by page the columns of its lines
function index_of(description) {
  const printed = feet(description), all = all_lines(description);
  const heading = all.find(l => l.text === 'Index' && l.line[5].every(run => run[5] < 0) && l.number > 2);
  const pages = [];
  for (let number = heading.number; number <= description.pages.length; number++) {
    // (not the number at the foot, the head of the page, the heading)
    const on = all.filter(l => l.number === number && l !== heading && l.line[1] > heading.page.height * 0.08 && l.line[1] < heading.page.height * 0.9 && !(number === heading.number && l.line[1] < heading.line[1]));
    pages.push({ printed: printed[number - 1], columns: columns_of(on) });
  }
  return { heading, pages, lines: all.filter(l => l.number >= heading.number) };
}
const columns_said = page => page.columns.map(column => `${column.lines.length} lines at ${mm(column.x)} mm`).join(', ');

const now = index_of(await pages_of(book));
console.log(`the index as the stylesheets are: it begins a page, numbered ${now.pages[0].printed}, and has ${now.pages.length} pages; its heading stands ${mm(now.heading.line[0])} mm from the left edge`);
// (the letters over the groups of a column: "A to F")
const letters = column => { const found = column.lines.filter(l => /^[A-Z]$/.test(l.text)).map(l => l.text); return found.length === 0 ? 'no letter' : found.length === 1 ? found[0] : `${found[0]} to ${found.at(-1)}`; };
for (const page of now.pages) console.log(`  page ${page.printed}: ${page.columns.map(column => `${column.lines.length} lines at ${mm(column.x)} mm (${letters(column)})`).join(', ')}`);
// (where the columns of its first page begin under the heading)
{
  const tops = now.pages[0].columns.map(column => mm(column.lines[0].line[1]));
  console.log(`  on page ${now.pages[0].printed} the first line of ${tops.every(top => top === tops[0]) ? `each column begins ${tops[0]} mm` : `the columns begin ${tops.join(' mm and ')} mm`} from the upper edge`);
}
const once = name => now.lines.find(l => l.text.startsWith(name + ','))?.text ?? `no line for ${name}`;
console.log(`"tides" is filed twice in one paragraph, and "low water" is a range that begins and ends in it: the index says "${once('tides')}" and "${once('low water')}"`);

for (const [name, values] of [['%index-balance-columns%', ['#f']], ['%index-columns%', ['3', '1']], ['%index-column-sep%', ['10mm']]]) {
  if (!is(name)) { console.log(`${name}: param.dsl does not define it`); continue; }
  console.log(`${name} is ${is(name)}`);
  for (const value of values) {
    const other = index_of(await pages_of(book, `(define ${name} ${value})`));
    console.log(`    defined ${value}: ${other.pages.length} pages; ${name === '%index-balance-columns%' ? 'the last: ' + columns_said(other.pages.at(-1)) : 'the first: ' + columns_said(other.pages[0])}`);
  }
}

// an entry longer than a page is high: its word where its lines go on
{
  const long = guide_with('', '<index/>').replace('falls dry', 'falls dry' + Array.from({ length: 60 }, (_, n) => `<indexterm><primary>berths</primary><secondary>north ${String(n + 1).padStart(2, '0')}</secondary></indexterm>`).join(''));
  const name = '%index-repeat-primary%';
  if (!is(name)) console.log(`${name}: param.dsl does not define it`);
  else for (const [said, define] of [['in two columns', ''], ['%index-columns% 1', '(define %index-columns% 1)'], [`%index-columns% 1 and ${name} #t`, `(define %index-columns% 1) (define ${name} #t)`]]) {
    const index = index_of(await pages_of(long, define));
    const word = index.lines.filter(l => l.text === 'berths'), under = index.lines.filter(l => /^north \d+,/.test(l.text));
    const places = index.pages.flatMap(page => page.columns.filter(column => column.lines.some(l => under.includes(l))).map(column => `${column.lines.filter(l => under.includes(l)).length} at ${mm(column.x)} mm on page ${page.printed}`));
    console.log(`an entry with sixty lines under it, ${said}: the lines are ${places.join(', ')}; its word is said ${word.length === 1 ? 'once' : word.length + ' times'}${word.length > 1 ? ', on page ' + word.map(l => feet({ pages: [l.page] })[0]).join(' and on page ') : ''}`);
  }
}
