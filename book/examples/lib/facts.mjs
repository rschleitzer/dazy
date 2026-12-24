// What the pages of the guide (guide/guide.xml) say of the stylesheet that
// set them: the paper, the margins, the type, the labels. Lengths of a
// page description are thousandths of a point.
import { said } from './lab.mjs';

const mm = length => Math.round(length / 1000 / 72 * 25.4 * 10) / 10;
const pt = length => Math.round(length / 10) / 100;
// a line of a page as text, a space where two pieces stand apart
export const spaced = (page, line) => {
  let text = '', end = null;
  for (const run of line[5]) {
    if (run[2] >= 0 && end !== null && run[0] - end > 500 && !text.endsWith(' ')) text += ' ';
    text += run[2] < 0 ? ' ' : page.ops[run[2]][6].slice(run[3], run[3] + run[4]);
    end = run[0] + run[1];
  }
  return text.replace(/( \.){5,}/, ' ...').replace(/\s*\.{5,}\s*/, ' ... ').replace(/\s+/g, ' ').trim();
};
// every line with a text, with its page
export const lines = description => description.pages.flatMap((page, number) =>
  page.lines.map(line => ({ page, number: number + 1, line, text: spaced(page, line) })).filter(l => l.text !== ''));
// the first piece of a line that is the document's (or, with `made`, the stylesheet's): its text operation
const piece = (l, made = false) => { const run = l.line[5].find(run => run[2] >= 0 && (run[5] < 0) === made); return run ? l.page.ops[run[2]] : null; };

export function facts(description) {
  const all = lines(description), fonts = description.fonts;
  const face = op => fonts[op[3]].standard ?? fonts[op[3]].name ?? fonts[op[3]].family;
  const first = description.pages[0];
  const begins = start => all.find(l => l.text.startsWith(start));
  const body = begins('The tide'), under = all[all.indexOf(body) + 1];
  const chapter = all.findLast(l => /Tides$/.test(l.text) && !/Tables/.test(l.text)), section = all.findLast(l => /Tide Tables$/.test(l.text));
  const figure = all.find(l => /The harbour at low water$/.test(l.text)), listing = begins('tides --port');
  const reference = body.line[5].map(run => run[2] >= 0 && run[5] < 0 ? body.page.ops[run[2]] : null).find(op => op && op[6] === 'Figure')
    ?? under.line[5].map(run => run[2] >= 0 && run[5] < 0 ? under.page.ops[run[2]] : null).find(op => op && op[6] === 'Figure');
  const feet = description.pages.map(page => spaced(page, page.lines[0]));
  return [
    `the paper: ${mm(first.width)} x ${mm(first.height)} mm`,
    `the text begins ${mm(body.line[0])} mm from the left edge and is ${mm(body.page.width - 2 * body.line[0])} mm wide; the heading of the chapter ${mm(chapter.line[1])} mm from the top`,
    `the text: ${pt(piece(body)[4])} pt in ${face(piece(body))}, its lines ${pt(under.line[1] - body.line[1])} pt apart`,
    `the heading of the chapter: "${chapter.text}", ${pt(piece(chapter)[4])} pt in ${face(piece(chapter))}`,
    `the heading of the section: "${section.text}", ${pt(piece(section)[4])} pt`,
    `the title of the figure: "${figure.text}"`,
    `the listing: ${pt(piece(listing)[4])} pt in ${face(piece(listing))}`,
    `the reference to the figure: "${/Figure \d+(\.\d+)*/.exec(body.text + ' ' + under.text)?.[0] ?? ''}" in ${reference[5]}`,
    `the pages: ${description.pages.length}, numbered ${feet.join(', ')}`,
    ...all.filter(l => / \.\.\. /.test(l.text)).map(l => `a line of the contents: "${l.text}"`),
  ];
}
