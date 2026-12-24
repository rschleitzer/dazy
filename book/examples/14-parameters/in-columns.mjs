// The text of a page in columns: the guide with its chapter made longer
// than a page -- where the lines of the chapter begin, what stays in one
// column, and the last page of the chapter with columns of one height.
import { text_of } from './lab.mjs';
import { guide_with, paragraphs, pages_of, feet, all_lines, lines_like, columns_of, mm } from './laid.mjs';

const book = guide_with(paragraphs(70));
const param = text_of('docbook/dsssl/param.dsl');
const is = name => new RegExp(`^\\(define ${name.replace('?', '\\?')} (.+)\\)$`, 'm').exec(param)?.[1];

// the pages of the chapter, each with the columns of its text (not the
// head of the page, its number, the heading of the chapter, a footnote)
function chapter_of(description) {
  const printed = feet(description), all = all_lines(description), pages = [];
  description.pages.forEach((page, n) => {
    const on = all.filter(l => l.number === n + 1 && /^(Paragraph \d+\.$|The tide|A table is read|tides --port|The (west|east) port|12 March|1\.1\. Tide Tables$|Note$)/.test(l.text));
    if (on.length > 0) pages.push({ printed: printed[n], columns: columns_of(on) });
  });
  return pages;
}
const column_said = column => `${column.lines.length} lines at ${mm(column.x)} mm`;
const pages_said = pages => `the chapter on page${pages.length > 1 ? 's' : ''} ${pages[0].printed}${pages.length > 2 ? ' to ' + pages.at(-1).printed : pages.length > 1 ? ' and ' + pages[1].printed : ''}`;
// the paragraphs of one line among the lines of a column: "paragraphs 1 to 19 at 25 mm"
const paragraphs_said = column => { const found = column.lines.filter(l => /^Paragraph \d+\.$/.test(l.text)).map(l => /\d+/.exec(l.text)[0]); return `paragraphs ${found[0]} to ${found.at(-1)} at ${mm(column.x)} mm`; };

const columns = is('%page-n-columns%');
if (!columns) console.log('%page-n-columns%: param.dsl does not define it');
else {
  const one = chapter_of(await pages_of(book));
  console.log(`%page-n-columns% is ${columns}: ${pages_said(one)}; on page ${one[0].printed} ${one[0].columns.map(paragraphs_said).join(', ')} from the left edge`);
  const description = await pages_of(book, '(define %page-n-columns% 2)'), two = chapter_of(description);
  const [left, right] = two[0].columns;
  console.log(`    defined 2: ${pages_said(two)}; on page ${two[0].printed} ${two[0].columns.map(paragraphs_said).join(', ')}`);
  const contents = lines_like(description, / \.\.\. /), heading = lines_like(description, /^Chapter 1\. Tides$/).find(l => l.line[3] > 20000);
  console.log(`    the lines of the contents: ${columns_of(contents).map(column_said).join(', ')}; the heading of the chapter ${mm(heading.line[0])} mm from the left edge, in the first column`);
  const three = chapter_of(await pages_of(book, '(define %page-n-columns% 3) (define %page-column-sep% 5mm)'));
  console.log(`%page-column-sep% is ${is('%page-column-sep%')}; three columns with 5mm between them: ${pages_said(three)}; ${three[0].columns.map(paragraphs_said).join(', ')}`);
  const balanced = chapter_of(await pages_of(book, '(define %page-n-columns% 2) (define %page-balance-columns?% #t)'));
  console.log(`%page-balance-columns?% is ${is('%page-balance-columns?%')}: the last page of the chapter in two columns has ${two.at(-1).columns.map(column_said).join(', ')}`);
  console.log(`    defined #t: ${balanced.at(-1).columns.map(column_said).join(', ')}`);
  // a picture is as wide as it says, or as its column (the
  // frame the guide's picture draws is 238 of its 240 units wide)
  const width = description => { const drawn = description.pages.flatMap(page => page.ops.filter(op => op[0] === 'line' && op[6] === '#333355')); return (Math.max(...drawn.map(op => Math.max(op[1], op[3]))) - Math.min(...drawn.map(op => Math.min(op[1], op[3])))) * 240 / 238; };
  const wide = description => mm(width(description));
  const narrow = await pages_of(book.replace('fileref="plan.svg"', 'fileref="plan.svg" width="70mm"'), '(define %page-n-columns% 2)');
  console.log(`the picture of the figure: ${wide(await pages_of(book))} mm wide in one column, ${Math.abs(width(description) - (right.x - left.x - 36000)) < 300 ? `${mm(right.x - left.x - 36000)} mm in two, which is the width of a column` : `${wide(description)} mm in two, where a column is ${mm(right.x - left.x - 36000)} mm wide`}; with width="70mm" on its imagedata ${wide(narrow)} mm`);
}
// a title page in columns
{
  const name = '%titlepage-n-columns%';
  if (!is(name)) console.log(`${name}: param.dsl does not define it`);
  else for (const value of [is(name), '2']) {
    const title = all_lines(await pages_of(book, `(define ${name} ${value})`)).filter(l => l.number === 1 && !/^[ivx]+$/.test(l.text));
    console.log(`${name} ${value}${value === is(name) ? ' (as it is)' : ''}: the title of the book is ${title.length === 1 ? 'one line' : title.length + ' lines'}, ${title.map(l => `"${l.text}"`).join(' and ')}`);
  }
}
