// What stays on one page: a paragraph that ends with a colon with the
// listing it announces, a listing divided with no fewer lines at the foot
// of a page and at the head of the next than %verbatim-min-lines%, a
// heading with the paragraph under it, a figure with its title -- the
// guide with paragraphs of one line before each, one more at a time, so
// that it comes to stand at the foot of the chapter's first page.
import { text_of } from './lab.mjs';
import { GUIDE, guide_with, paragraphs, pages_of, feet, lines_like, pt } from './laid.mjs';

const param = text_of('docbook/dsssl/param.dsl');
const defined = name => new RegExp(`^\\(define ${name.replace(/[%?]/g, '\\$&')} (\\S+)\\)`, 'm').exec(param)?.[1] ?? 'nothing';
const listing = count => `<programlisting>${Array.from({ length: count }, (_, n) => `line ${n + 1} of ${count}`).join('\n')}</programlisting>`;
const TRIED = 30;
const times = n => n === 1 ? 'once' : `${n} times`;
const span = found => { const [least, most] = [Math.min(...found), Math.max(...found)]; return least === most ? `${least}` : `${least} to ${most}`; };

// A listing of `count` lines behind 1 to TRIED paragraphs: how often it is
// divided, and with how many lines at the foot of its first page and at
// the head of the next.
async function divided(count, define = '') {
  const feet_ = [], heads = [];
  for (let before = 1; before <= TRIED; before++) {
    const description = await pages_of(guide_with(paragraphs(before) + listing(count)), define);
    const found = lines_like(description, /^line \d+ of \d+$/), first = found.filter(l => l.number === found[0].number).length;
    if (first < found.length) { feet_.push(first); heads.push(found.length - first); }
  }
  return feet_.length === 0 ? 'never divided' : `divided ${times(feet_.length)}, with ${span(feet_)} lines at the foot of a page and ${span(heads)} at the head of the next`;
}
{
  const least = defined('%verbatim-min-lines%'), kept = defined('%verbatim-keep-lines%');
  console.log(`%verbatim-min-lines% is ${least}, %verbatim-keep-lines% is ${kept}; a listing behind 1 to ${TRIED} paragraphs of one line:`);
  if (!/^\d+$/.test(least)) console.log(`  param.dsl defines %verbatim-min-lines% as ${least}, not as a number of lines`);
  else {
    const n = Number(least), long = 4 * n;
    console.log(`  of ${2 * n - 1} lines: ${await divided(2 * n - 1)}`);
    console.log(`  of ${2 * n} lines: ${await divided(2 * n)}`);
    console.log(`  of ${long} lines: ${await divided(long)}`);
    console.log(`    %verbatim-min-lines% defined #f, of ${long} lines: ${await divided(long, '(define %verbatim-min-lines% #f)')}`);
    console.log(`    %verbatim-keep-lines% defined ${long}, of ${long} lines: ${await divided(long, `(define %verbatim-keep-lines% ${long})`)}`);
  }
}

// A paragraph before something displayed, behind 1 to TRIED paragraphs: how
// often it is the last line of the text on its page while what it
// announces begins the next.
async function parted(lead, display, shown, define = '') {
  let alone = 0, went = null;
  for (let before = 1; before <= TRIED; before++) {
    const description = await pages_of(guide_with(paragraphs(before) + `<para>${lead}</para>` + display), define), printed = feet(description);
    const said = lines_like(description, new RegExp('^' + lead.replace(/[.?]/g, '\\$&') + '$'))[0], first = lines_like(description, shown)[0];
    const last = lines_like(description, /^Paragraph \d+\.$/).at(-1);
    if (said.number !== first.number) alone++;
    // (the paragraph went to the next page though the page before had room for it)
    else if (went === null && said.number > last.number) went = `behind ${before} paragraphs both begin page ${printed[said.number - 1]}`;
  }
  return { alone, went };
}
{
  const colon = defined('%lead-in-colon%'), short = defined('%lead-in-max-length%');
  const five = listing(5), list = '<itemizedlist><listitem><para>the first of the list</para></listitem><listitem><para>its second</para></listitem><listitem><para>its third</para></listitem></itemizedlist>';
  console.log(`%lead-in-colon% is ${colon}; "The lines are these:" before a listing of five lines, behind 1 to ${TRIED} paragraphs:`);
  const kept = await parted('The lines are these:', five, /^line 1 of 5$/);
  console.log(`  the last of its page with the listing on the next: ${times(kept.alone)}${kept.went ? '; ' + kept.went : ''}`);
  console.log(`    defined #f: ${times((await parted('The lines are these:', five, /^line 1 of 5$/, '(define %lead-in-colon% #f)')).alone)}`);
  const listed = await parted('The things are these:', list, /the first of the list$/);
  console.log(`  "The things are these:" before a list, the last of its page with the list on the next: ${times(listed.alone)}`);
  console.log(`    defined #f: ${times((await parted('The things are these:', list, /the first of the list$/, '(define %lead-in-colon% #f)')).alone)}`);
  console.log(`%lead-in-max-length% is ${short}; "Here are the lines." before the listing, the last of its page: ${times((await parted('Here are the lines.', five, /^line 1 of 5$/)).alone)}`);
  console.log(`    defined 40: ${times((await parted('Here are the lines.', five, /^line 1 of 5$/, '(define %lead-in-max-length% 40)')).alone)}`);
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
