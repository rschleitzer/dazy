// The printed index of the book of tide tables when its index is done,
// set with the dazy stylesheets: its lines in their two columns, the
// face of each piece -- the number of the place that defines in the
// heavy face, a name as the text sets it --, a range, a word that refers
// to another, and where the numbers lead.
import { dazy, shown_of } from './lab.mjs';
import { finished } from './tides.mjs';

const { editor, opened } = await dazy('tides.xml', { 'tides.xml': finished() });
console.log(`opened: ${opened.status}${opened.messages.trim() === '' ? '' : ' ' + opened.messages.trim()}`);
const description = editor.description, pages = description.pages;
const last = pages[pages.length - 1], lines = shown_of(description).filter(l => l.page === last);
const head = lines.find(l => l.text === 'Index');
console.log(`the index: page ${pages.length} of ${pages.length}, under its heading`);
// the columns: by where a line begins
const body = lines.filter(l => l !== head && l.line !== last.lines[0]);
const left = Math.min(...body.map(l => l.x)), columns = [...new Set(body.map(l => (l.x - left > 150 ? 2 : 1)))];
console.log(`its lines stand in ${columns.length} columns:`);
const face = (op) => description.fonts[op[3]].standard;
for (const column of [1, 2]) {
  console.log(`  column ${column}:`);
  for (const l of body.filter(l => (l.x - left > 150 ? 2 : 1) === column)) {
    // the pieces of the line by their face, where it has more than one
    const pieces = [];
    for (const run of l.line[5]) {
      if (run[2] < 0) { if (pieces.length) pieces[pieces.length - 1].text += ' '; continue; }
      const op = l.page.ops[run[2]], f = face(op), text = op[6].slice(run[3], run[3] + run[4]);
      if (pieces.length && pieces[pieces.length - 1].face === f) pieces[pieces.length - 1].text += text; else pieces.push({ face: f, text });
    }
    const other = pieces.filter(piece => piece.face !== 'Times-Roman');
    const indent = Math.round((l.x - Math.min(...body.filter(o => (o.x - left > 150 ? 2 : 1) === column).map(o => o.x))) / 6);
    console.log(`    ${' '.repeat(indent)}${l.text}${other.length === 0 ? '' : '   [' + other.map(piece => `"${piece.text.trim()}" in ${piece.face}`).join(', ') + ']'}`);
  }
}
// where the numbers lead
const links = last.ops.filter(op => op[0] === 'link');
console.log(`the numbers of pages on it, each a link to its term: ${links.length}`);
