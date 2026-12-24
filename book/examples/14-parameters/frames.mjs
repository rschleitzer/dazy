// A shade behind a listing, a frame around a sidebar and around an
// admonition: the guide, with a warning behind its note, asked what is
// drawn around the lines of each -- as the stylesheets are and with the
// parameters defined otherwise.
import { text_of } from './lab.mjs';
import { GUIDE, pages_of, line_of, level, shades, frame_around, pt, mm } from './laid.mjs';

const book = GUIDE.replace('</note>', '</note>\n<warning><para>Do not anchor in the fairway.</para></warning>');
const param = text_of('docbook/dsssl/param.dsl');
const is = name => new RegExp(`^\\(define ${name} (.+)\\)$`, 'm').exec(param)?.[1];
const LISTING = 'tides --port', SIDEBAR = 'The east port', NOTE = 'The west port falls dry', WARNING = 'Do not anchor';

// the filled rectangle a line stands on
const shade_of = l => shades(l.page).find(op => op[1] <= l.line[0] && l.line[0] < op[1] + op[3] && op[2] <= l.line[1] && l.line[1] + l.line[3] <= op[2] + op[4]);
function shade_said(description, what = 'the listing') {
  const l = line_of(description, LISTING), shade = shade_of(l);
  return shade ? `${what}: on a rectangle filled with ${shade[5]}, ${mm(shade[3])} mm wide and ${pt(shade[4])} pt high, ${pt(l.line[0] - shade[1])} pt from its left edge and ${pt(l.line[1] - shade[2])} pt from its upper one` : `${what}: nothing is drawn behind it`;
}
function frame_said(description, start, what) {
  const l = line_of(description, start), frame = frame_around(l);
  if (frame) return `${what}: in a frame of four lines ${pt(frame.thickness)} pt thick, its text ${pt(l.line[0] - frame.left[1])} pt from the left one and ${pt(l.line[1] - frame.over[2])} pt from the upper one`;
  // no frame: the level lines of its width right over and under it, where it has some
  const wide = level(l.page).filter(op => op[3] - op[1] > l.page.width / 2), middle = l.line[1] + l.line[3] / 2;
  const over = wide.filter(op => op[2] < middle).sort((a, b) => b[2] - a[2])[0], under = wide.filter(op => op[2] > middle).sort((a, b) => a[2] - b[2])[0];
  const near = over && under && middle - over[2] < 3 * l.line[3] && under[2] - middle < 3 * l.line[3];
  return `${what}: no frame` + (near ? `; a line of ${pt(over[5])} pt in ${over[6]} over it and one under it` : ', and no line over or under it');
}
const numbered = book.replace('<programlisting>', '<programlisting linenumbering="numbered">');

// each switch as it is and the other way: what the pages say, a line each
const SWITCHES = [
  ['%shade-verbatim%', async define => [shade_said(await pages_of(book, define)),
    // (a listing whose lines are numbered is a table with its numbers)
    ...(define === '' ? [] : [shade_said(await pages_of(numbered, define), 'the listing with its lines numbered')])]],
  ['%sidebar-frame%', async define => [frame_said(await pages_of(book, define), SIDEBAR, 'the sidebar')]],
  ['%admon-frame%', async define => { const description = await pages_of(book, define); return [frame_said(description, NOTE, 'the note'), frame_said(description, WARNING, 'the warning')]; }],
];
for (const [name, told] of SWITCHES) {
  const now = is(name);
  if (!now) { console.log(`${name}: param.dsl does not define it`); continue; }
  const other = now === '#t' ? '#f' : '#t';
  console.log(`${name} is ${now}:`);
  for (const line of await told('')) console.log(`    ${line}`);
  console.log(`${name} defined ${other}:`);
  for (const line of await told(`(define ${name} ${other})`)) console.log(`    ${line}`);
}
// the three together, and what they are made of defined otherwise
const all = '(define %shade-verbatim% #t) (define %sidebar-frame% #t) (define %admon-frame% #t)';
for (const [name, value] of [['%shade-verbatim-color-rgb%', "'(1 0.96 0.8)"], ['%frame-thickness%', '1pt'], ['%frame-margin%', '8pt']]) {
  if (!is(name)) { console.log(`${name}: param.dsl does not define it`); continue; }
  const description = await pages_of(book, `${all} (define ${name} ${value})`);
  const told = name === '%frame-thickness%' ? [frame_said(description, SIDEBAR, 'the sidebar'), frame_said(description, WARNING, 'the warning')]
    : name === '%frame-margin%' ? [shade_said(description), frame_said(description, SIDEBAR, 'the sidebar')] : [shade_said(description)];
  console.log(`all three switched on, ${name} is ${is(name)}; defined ${value}:`);
  for (const line of told) console.log(`    ${line}`);
}
