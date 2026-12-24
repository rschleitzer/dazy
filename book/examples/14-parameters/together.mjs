// What stays on one page: a listing of no more lines than
// %verbatim-keep-lines%, a heading with the paragraph under it, a figure
// with its title -- the guide with paragraphs of one line before each,
// so that it comes to stand at the foot of the chapter's first page.
import { text_of } from './lab.mjs';
import { GUIDE, guide_with, paragraphs, pages_of, feet, lines_like, pt } from './laid.mjs';

const param = text_of('docbook/dsssl/param.dsl');
const kept = /^\(define %verbatim-keep-lines% (\S+)\)/m.exec(param)?.[1];
const listing = count => `<programlisting>${Array.from({ length: count }, (_, n) => `line ${n + 1} of ${count}`).join('\n')}</programlisting>`;
// where the lines of a listing stand: "all of it on page 2", or "lines 1 to 6 on page 1, 7 to 11 on page 2"
async function listed(before, count, define = '') {
  const description = await pages_of(guide_with(paragraphs(before) + listing(count)), define);
  const printed = feet(description), found = lines_like(description, /^line \d+ of \d+$/);
  const on = [...new Set(found.map(l => l.number))].map(number => [printed[number - 1], found.filter(l => l.number === number).map(l => Number(/\d+/.exec(l.text)[0]))]);
  return { on, said: on.length === 1 ? `all of it on page ${on[0][0]}` : on.map(([page, of], n) => `${n === 0 ? 'lines ' : ''}${of[0]} to ${of.at(-1)} on page ${page}`).join(', ') };
}
if (!kept || !/^\d+$/.test(kept)) console.log(`%verbatim-keep-lines%: param.dsl defines it as ${kept ?? 'nothing'}, not as a number of lines`);
else {
  const most = Number(kept);
  // so many paragraphs that a listing one line longer is divided near its middle
  let before = 0;
  for (let n = 1; n < 40 && before === 0; n++) { const { on } = await listed(n, most + 1); if (on.length === 2 && on[0][1].length <= (most + 1) / 2 + 1) before = n; }
  console.log(`%verbatim-keep-lines% is ${most}; a listing behind ${before} paragraphs of one line:`);
  console.log(`  of ${most + 1} lines: ${(await listed(before, most + 1)).said}`);
  console.log(`  of ${most} lines: ${(await listed(before, most)).said}`);
  console.log(`    defined #f, of ${most} lines: ${(await listed(before, most, '(define %verbatim-keep-lines% #f)')).said}`);
  console.log(`    defined ${most + 1}, of ${most + 1} lines: ${(await listed(before, most + 1, `(define %verbatim-keep-lines% ${most + 1})`)).said}`);
}

// a heading: the guide's "Tide Tables", pushed down a paragraph at a time
{
  const tried = [], cases = [];
  let needs = null;
  for (let before = 1; before <= 30; before++) {
    const description = await pages_of(guide_with(paragraphs(before))), printed = feet(description);
    const heading = lines_like(description, /^1\.1\. Tide Tables$/).at(-1), under = lines_like(description, /^A table is read/)[0];
    const last = lines_like(description, /^Paragraph \d+\.$/).at(-1);
    tried.push(heading.number === under.number);
    // (what a heading takes with the room over it, where it stands behind a paragraph on its page)
    if (heading.number === last.number && needs === null) needs = heading.line[1] + heading.line[3] - (last.line[1] + last.line[3]);
    if (heading.number > last.number) {
      // the room the page before had: down to the rule over its footnote
      const page = description.pages[last.number - 1], rule = page.ops.find(op => op[0] === 'line' && op[2] === op[4] && op[2] > last.line[1] && op[3] - op[1] < page.width / 2);
      if (rule) cases.push({ before, left: rule[2] - (last.line[1] + last.line[3]), from: printed[last.number - 1], to: printed[heading.number - 1], first: description.pages[heading.number - 1].lines.filter(line => line[5].length > 0)[2] === heading.line });
    }
  }
  console.log(`the heading of a section behind 1 to ${tried.length} paragraphs: on the page of the paragraph under it ${tried.filter(same => same).length} times of ${tried.length}`);
  const told = cases.find(c => needs !== null && c.left > needs);
  if (told) console.log(`  behind ${told.before} paragraphs page ${told.from} has ${pt(told.left)} pt left over the rule of its footnote, and a heading takes ${pt(needs)} pt with the room over it: the heading is ${told.first ? 'the first line of the text' : 'not the first line of the text'} on page ${told.to}, its paragraph under it`);
  else console.log('  in none of them had the page before room for the heading alone');
}

// a figure and its title: the guide's, pushed down the same way
{
  const tried = [];
  let moved = null;
  for (let before = 1; before <= 30; before++) {
    const description = await pages_of(GUIDE.replace('<figure ', paragraphs(before) + '\n<figure ')), printed = feet(description);
    const title = lines_like(description, /^Figure 1\.1\. The harbour at low water$/)[0];
    const picture = description.pages.findIndex(page => page.ops.some(op => op[0] === 'circle')) + 1;
    tried.push(title.number === picture);
    if (moved === null && title.number === picture && printed[picture - 1] !== '1') moved = `behind ${before} paragraphs both are on page ${printed[picture - 1]}`;
  }
  console.log(`the picture of a figure and its title behind 1 to ${tried.length} paragraphs: on one page ${tried.filter(same => same).length} times of ${tried.length}${moved ? '; ' + moved : ''}`);
}
