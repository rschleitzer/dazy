// Where the characters of a document stand on its pages, and which
// character stands at a point.
//
// The engine's page description with origins (`dazzle -t canvas --origins`)
// says for every line of text where it is, and for every run in it which
// characters of the document it sets: an element (its index in the order of
// the document) and an offset in that element's OWN characters. This module
// turns that into the two questions an editor asks, and nothing else -- it
// knows no tree and draws nothing:
//
//   const g = new Geometry(description);       // or (description, { bare }), see below
//   g.left(element, own)     // the left edge of that character
//   g.right(element, own)    // its right edge
//   g.hit(page, x, y)        // the character edge nearest to a point
//   g.extent(first, last)    // the boxes an element takes on the pages
//
// An EDGE is { page, line, x, element, own, side }: `own` the character,
// `side` 'left' or 'right' of it. Lengths are the description's (thousandths
// of a point from the top left corner of the page, y downwards).
//
// A PARAGRAPH WITHOUT CONTENT is a place too: a caret stands in it. Which
// elements those are the document knows, not the page: `bare` is their set
// (indexes in the order of the document). The engine marks the elements a
// paragraph was made for; one of them that is bare is a line here all the
// same, with one edge, { ..., element, empty: true } -- at the end of what
// the stylesheet put into it (the number of a list item), or, where the
// engine made no line for it at all, where it begins, as high as the line
// beside it. A line the engine did not make takes no room on the page: a
// point is in it only where no line with text is nearer.
//
// And a paragraph without content that has no paragraph of its own on the
// page, because the rule of the element it is in set one and it had nothing
// to put there (a note that holds an empty paragraph): `stood` says for
// such an element which empty element shows in its paragraph -- at the end
// of the last of its lines, behind what the stylesheet wrote, or where the
// element begins if it has no line.
//
// And a paragraph made IN A MODE for an element without content -- the
// first paragraph of a list item, which the rule of the item sets behind
// its bullet; a heading, which the rule of a section sets -- has no mark of
// its own: the engine names the element with the line, and the line holds
// no character of the document. `lone` is the set of such elements that
// have no content; the line is theirs, with one edge behind what the
// stylesheet set there.
//
// PARAGRAPHS SIDE BY SIDE (the cells of a row of a table) begin at one
// height and at different x: the marks say so. A point in the band of such
// a row is in the paragraph whose column it is in, however many lines its
// neighbours have; and a line up or down (`line_vertical`) stays in the
// column: out of a row into the row over or under it, not into the cell
// beside.
//
// Not every character has a place: the white space a line was broken at, a
// soft hyphen and the white space the layout collapsed are set by no run.
// `left` and `right` answer null for them; who asks goes to a neighbour.
// Text the document does not have (a literal of the stylesheet, a page
// number) is on the page but is no place of the document: no edge is ever
// in it.
//
// TEXT SHOWN MORE THAN ONCE -- a title in its heading, in a table of
// contents, in a running head and in a cross reference to it -- has ONE
// place, and its other showings are like text the document does not have.
// A showing is the runs of an element as long as its own characters go on;
// where they begin again, another showing begins. Which one is the place:
//  - not one in a line the engine says is set again (a header, a footer, a
//    decoration area, the head of a table on a later page), if there is
//    another; text that is shown nowhere else has its place in the first;
//  - of those left, the one not set in a mode, if it is the only such one;
//  - else the one that stands where the document has it: behind where what
//    comes before it in the document begins and before where what comes
//    behind it begins -- of several there the first; with none there (a
//    title set under its figure), the nearest to what comes behind it.
//    Where an element begins the engine's marks say (in which line, or
//    before which), and without a mark its own place does.
// That a run was set in a mode says nothing by itself: a stylesheet may set
// the first paragraph of a list item or a title in a mode and nowhere else.
//
// FOOTNOTES AT THE FOOT OF A PAGE (an engine that sets them there says with
// a page which of its lines are a footnote's: "notes"). The lines are in
// the order a page is read in, the text of the page and under it its
// footnotes -- but the document has a footnote's text where it is called,
// before the text that follows that place. So the lines are in FLOWS: the
// text of the pages is one, every footnote one of its own (a footnote the
// page could not hold goes on at the foot of the next). A line says its
// footnote (`note`: the element the footnote was made for); `notes` has
// the lines of each, `line_on` the next line of a flow, `call` where a
// footnote is called (the page says that too: "calls"). Which of two
// places in two flows comes first is the document's to say. Up and down,
// and the line nearest to a point, go by the page as it is seen.

// the advance of the first n characters of a text operation
function advance(description, op, n) {
  const units = description.fonts[op[3]].units, spacing = op[8] || 0;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += op[7][i];
  return Math.trunc(sum * op[4] / units) + spacing * n;
}

// WHAT A PAGE GIVES BY ITSELF IS KEPT WITH THE PAGE. An editor whose engine
// says only the pages that are other than they were (dazzle's Session)
// hands the same page objects again for the pages that stayed; what such a
// page gives -- its lines, the runs in them with the edges of their
// characters, its marks -- was worked out when it was first seen and is
// taken again (`PARTS`, by the page object). What is decided across pages
// is decided anew every time, from those parts: which showing of a text is
// its place, the lines an element has, the rows. So a Geometry made for a
// key costs what one page costs and a walk over the others. A geometry
// made before from the same page objects is not to be asked any more: the
// lines are the same objects. `fresh` works every page out and keeps
// nothing (a second geometry beside the first, to hold it against).
const PARTS = new WeakMap();
// (and the links of a page, by the page object: the operations themselves,
// so one that `shift_page` writes anew is read as it is now)
const LINKS = new WeakMap();

// A page that is as it was BUT FOR THE INDEXES of its elements: where
// `now` elements stand from the element `at` on in place of `was`, an
// engine that keeps its pages says only the pages that are other, and of
// every other page an element of the index `at + was` or more has
// `now - was` more -- in the marks, in the lines (the element of the
// paragraph, and of one made in a mode), in the runs, and in a link that
// names where it goes by its element. (One of those that went is on no
// such page; a link alone can name it, and names none then: -1.) What
// was kept of the page's places (`PARTS`) is moved with it: everything
// in a part that is an element.
const LINE_ELEMENTS = ['paragraph', 'made_for_paragraph', 'moded', 'empty', 'made_for', 'bare', 'stood', 'lone', 'note'];
// (the highest index of an element a page names, kept by the page object
// since it was last looked through: a page that names none at or behind
// where elements came or went is not looked through for them -- in a
// book, every page before the paragraph that was split)
const HIGHEST = new WeakMap();
export function shift_page(page, { at, was, now }) {
  const from = at + was, by = now - was;
  const highest = HIGHEST.get(page);
  if (highest !== undefined && highest < at) return;
  let touched = false, gone = false, top = -1;
  const moved = e => {
    if (e >= from) { touched = true; e += by; }
    else if (e >= at) { touched = gone = true; return -1; }
    if (e > top) top = e;
    return e;
  };
  for (const mark of page.marks || []) mark[0] = moved(mark[0]);
  for (const note of page.notes || []) note[0] = moved(note[0]);
  for (const call of page.calls || []) call[0] = moved(call[0]);
  for (const line of page.lines || []) {
    line[6] = moved(line[6]);
    if (line.length > 8) line[8] = moved(line[8]);
    for (const run of line[5]) run[5] = moved(run[5]);
  }
  const places = touched, went = gone;
  for (const op of page.ops) {
    if (op[0] !== 'link') continue;
    const name = op[op.length - 1];
    if (typeof name === 'string' && /^#e:\d+$/.test(name)) op[op.length - 1] = '#e:' + moved(Number(name.slice(3)));
  }
  HIGHEST.set(page, top);
  const part = PARTS.get(page);
  if (!part || !places) return;
  // (an element that went, on a page that was not said: not to be -- the
  // part is made anew of what the page says now)
  if (went) { PARTS.delete(page); return; }
  const on = e => typeof e === 'number' && e >= from ? e + by : e;
  for (const line of part.lines) for (const name of LINE_ELEMENTS) line[name] = on(line[name]);
  for (const run of part.runs) run.element = on(run.element);
  part.shown = new Map(Array.from(part.shown, ([element, runs]) => [on(element), runs]));
  for (const cells of part.begun.values()) for (const cell of cells) cell.element = on(cell.element);
  part.begins = new Map(Array.from(part.begins, ([element, where]) => [on(element), where]));
  for (const start of part.starts) start[0] = on(start[0]);
  for (const call of part.calls) call[0] = on(call[0]);
  const asked = part.asked;
  for (let i = 0; i < asked.length; i += 3) {
    asked[i + 1] = on(asked[i + 1]);
    if (asked[i] === 1) asked[i + 2] = on(asked[i + 2]);
  }
}

// What page p gives. The questions it asks of what is not the page's --
// whether an element is a paragraph without content (`bare`), which empty
// element shows in its paragraph (`stood`), whether that one had its place
// on a page before (`placed`) -- are kept with their answers (`asked`):
// the part is that page's as long as they are answered so.
function part_of(page, p, bare, stood, placed) {
  const asked = [];
  const is_bare = element => { const answer = bare.has(element); asked.push(0, element, answer ? 1 : 0); return answer; };
  const inner_of = element => { const answer = stood.get(element); asked.push(1, element, answer ?? -1); return answer; };
  const was_placed = element => { const answer = placed.has(element); asked.push(2, element, answer ? 1 : 0); return answer; };
  const lines_of = page.lines || [], marks = page.marks || [];
  // the parts of footnotes at the foot of the page: which of its lines and
  // of its marks are a footnote's (the element it was made for; one made
  // for none is told from the text by nothing, and is text here)
  const noted = [], mark_noted = [], parts = [];
  for (const [element, , , , , from, to, mark_from, mark_to] of page.notes || []) {
    if (!(element >= 0)) continue;
    parts.push({ element, to, last: -1 });
    for (let l = from; l < to; l++) noted[l] = element;
    for (let m = mark_from; m < mark_to; m++) mark_noted[m] = element;
  }
  // the paragraphs that begin at one height: cells of a row, if they begin
  // at more than one x (which of them are in a row already is another
  // page's to say)
  const begun = new Map();
  for (const [element, x, y, paragraph] of marks) {
    if (paragraph !== 1) continue;
    if (!begun.has(y)) begun.set(y, []);
    if (!begun.get(y).some(c => c.element === element)) begun.get(y).push({ element, x });
  }
  // the bare paragraphs of this page the engine made no line for, in the
  // order of the document -- those of the text, and those of the footnotes
  const waiting = [], waiting_notes = [];
  marks.forEach(([element, x, y, paragraph, , , size, baseline, how, high, over], m) => {
    const note = mark_noted[m], into = note === undefined ? waiting : waiting_notes;
    // (`size`, `baseline`, `how`, `high`: how the paragraph would set its
    // text and how high its line would be, where the engine says that
    // with the mark of a paragraph that set nothing -- ten numbers; and
    // `over`, an eleventh, 1: that line has no room on this page, the
    // paragraph is marked at its foot and a character typed into it
    // begins the next)
    if (paragraph === 1 && is_bare(element) && !lines_of.some(l => l[6] === element)
      && !into.some(b => b.element === element)) into.push({ element, x, y, note, size, baseline, how, high, over });
    // (an element whose paragraph an empty one in it shows in, and no line of it)
    const inner = paragraph === 1 ? inner_of(element) : undefined;
    if (inner !== undefined && !was_placed(inner) && !lines_of.some(l => l[6] === element)
      && !into.some(b => b.element === inner)) into.push({ element: inner, x, y, note });
  });
  const lines = [], runs = [], shown = new Map();
  // one of them becomes a line: before the first line of a paragraph that
  // comes behind it in the document
  // (as high as the line beside it, which may be a heading's -- or, where
  // the engine says with the mark what line the paragraph would have, as
  // that line: `sized`, with the baseline in it and `shape`, how its text
  // would be set: { size, baseline, how }; `over` where the engine says
  // that this line has no room on the page any more)
  const put = (b, beside) => {
    const said = b.size > 0 && b.high > 0 && b.baseline > b.y;
    const sized = b.size > 0, height = said ? b.high : sized ? Math.round(b.size * 1.2) : beside;
    lines.push({ page: p, line: -1, x: b.x, top: b.y, width: 0, height, baseline: said ? b.baseline : b.y + height, shape: said ? { size: b.size, baseline: b.baseline, how: b.how } : undefined, over: said && b.over === 1, runs: [], others: [], literal: 0, paragraph: b.element, made_for_paragraph: b.element, moded: -1, empty: b.element, at: b.x, made: true, made_for: b.element, beside: height < 0, bare: undefined, stood: undefined, lone: undefined, note: b.note, sized });
  };
  // (those of a footnote: among its lines, or behind the last line of its
  // part -- and those of the text before the first line of a footnote)
  const put_noted = (index, height) => {
    for (const part of parts) {
      if (part.to > index || part.done) continue;
      part.done = true;
      for (let i = 0; i < waiting_notes.length; i++)
        if (waiting_notes[i].note === part.element) put(waiting_notes.splice(i--, 1)[0], height);
    }
  };
  let text_ended = false;
  lines_of.forEach((l, index) => {
    const [x, top, width, height, baseline, line_runs, paragraph, , moded = -1] = l;
    const note = noted[index];
    if (parts.length > 0) {
      const before = lines.length > 0 ? lines[lines.length - 1].height : height;
      put_noted(index, before);
      if (note !== undefined && !text_ended) {
        text_ended = true;
        while (waiting.length > 0) put(waiting.shift(), before);
      }
    }
    if (note === undefined) while (waiting.length > 0 && paragraph >= 0 && waiting[0].element < paragraph) put(waiting.shift(), height);
    else for (let i = 0; i < waiting_notes.length; i++)
      if (waiting_notes[i].note === note && paragraph >= 0 && waiting_notes[i].element < paragraph) put(waiting_notes.splice(i--, 1)[0], height);
    // (`others`: what is set in it that is no place of the document --
    // text the stylesheet wrote, and the showings of a text that are
    // not its place: { x, width }; the first `literal` of them the
    // stylesheet's)
    // (every line has every field: a line's are written again for every
    // geometry it is in)
    const line = { page: p, line: index, x, top, width, height, baseline, shape: undefined, over: false, runs: [], others: [], literal: 0, paragraph, made_for_paragraph: paragraph, moded, empty: undefined, at: undefined, made: false, made_for: -1, beside: false, bare: undefined, stood: undefined, lone: undefined, note, sized: false };
    const at = lines.length;
    lines.push(line);
    // a bare paragraph with a line: the caret stands behind what the
    // stylesheet set there (in the first such line it has)
    if (paragraph >= 0 && is_bare(paragraph)) line.bare = paragraph;
    // the last line of a paragraph an empty element shows in, where
    // that line sets no character of the document
    const inner = paragraph >= 0 ? inner_of(paragraph) : undefined;
    if (inner !== undefined && line_runs.every(r => r[5] < 0 || r[4] < 1)) line.stood = inner;
    // a paragraph made IN A MODE for an element without content -- the
    // first paragraph of an item that just came in, behind its bullet; a
    // heading still to be written: no character of the document is in
    // the line, and the engine names the element with it. Which of such
    // lines is the element's place (a heading has one in the contents
    // too) is not this page's to say: `lone`
    if (paragraph < 0 && moded >= 0 && l[7] !== 1 && line_runs.every(r => r[5] < 0 || r[4] < 1) && is_bare(moded)) line.lone = moded;
    for (const [rx, rwidth, op, char, count, element, offset, mode] of line_runs) {
      if (element < 0 || count < 1) { line.others.push({ x: rx, width: rwidth, text: op < 0 ? ' ' : count > 0 && typeof page.ops[op][6] === 'string' ? page.ops[op][6].slice(char, char + count) : '' }); continue; }
      const run = { element, own: offset, count, line: at, local: at, x: rx, width: rwidth, op: op >= 0 ? page.ops[op] : null, char, mode: mode === 1, again: l[7] === 1, xs: null, taken: 0, place: false };
      runs.push(run);
      if (!shown.has(element)) shown.set(element, []);
      shown.get(element).push(run);
    }
    line.literal = line.others.length;
  });
  // (behind the last line: as high as the line beside them -- the last of
  // this page, or of the pages before, which those say)
  const beside = lines.length > 0 ? lines[lines.length - 1].height : -1;
  if (parts.length > 0) put_noted(lines_of.length, beside);
  while (waiting.length > 0) put(waiting.shift(), beside);
  while (waiting_notes.length > 0) put(waiting_notes.shift(), beside);
  // where the elements begin in the reading order, as the marks say: in a
  // line of this page (its place among `lines`), or behind the last
  const here = [];
  lines.forEach((l, i) => { if (l.line >= 0) here[l.line] = i; });
  const starts = [];
  for (const [element, x, , , line, within] of marks) {
    if (line === undefined) continue;
    starts.push([element, x, line < here.length ? here[line] : -1, within === 1]);
  }
  // where an element begins on this page: { page, x, y }, as its first mark says
  const begins = new Map();
  // (a mark in a line says how its element sets its text: the size, the
  // baseline of that text, 1 for slanted and 2 for bold)
  for (const [element, x, y, , , , size, baseline, how] of marks)
    if (!begins.has(element)) begins.set(element, size > 0 ? { page: p, x, y, size, baseline, how } : { page: p, x, y });
  // where footnotes are called: the element each was made for, the line
  // (its place among `lines`) and where in it
  const calls = [];
  for (const [element, line, x] of page.calls || []) if (element >= 0 && here[line] !== undefined) calls.push([element, here[line], x]);
  // (`fresh`: the runs of its lines are still to be put into them)
  return { p, lines, runs, shown, begun, begins, starts, calls, asked, base: -1, fresh: true };
}

// whether what a part asked is answered as it was
function still(part, bare, stood, placed) {
  const asked = part.asked;
  for (let i = 0; i < asked.length; i += 3) {
    const element = asked[i + 1];
    const answer = asked[i] === 0 ? (bare.has(element) ? 1 : 0) : asked[i] === 1 ? (stood.get(element) ?? -1) : (placed.has(element) ? 1 : 0);
    if (answer !== asked[i + 2]) return false;
  }
  return true;
}

export class Geometry {
  constructor(description, { bare = new Set(), stood = new Map(), lone = null, fresh = false } = {}) {
    this.description = description;
    // (`lone`: the elements without content a paragraph was made for IN A
    // MODE -- no mark says them, the line does; without content as the
    // bare ones are)
    if (lone && lone.size > 0) bare = new Set([...bare, ...lone]);
    // the lines in reading order: { page, line, x, top, width, height, baseline, runs }
    // (the runs of a line are those that are places: of text shown more
    // than once, the runs of its one place)
    // (and of a paragraph without a character: empty its element, at the x
    // of its one edge, made if the engine has no such line)
    this.lines = [];
    // (the lines made in a mode for an element without content: `lone`)
    const alone = [];
    // element -> its runs, in the order of its own characters:
    // { own, count, line (index into this.lines), xs: the count + 1 edges }
    this.runs = new Map();
    // element -> where it begins: { page, x, y }
    this.marks = new Map();
    // element -> the line (an index) it begins within
    this.within = new Map();
    // element -> the line (an index) of a paragraph without a character
    this.empties = new Map();
    // element -> the lines (indexes) of the paragraph made for it
    this.block_lines = new Map();
    // the footnotes at the foot of pages: the element each was made for ->
    // its lines (indexes), in their order over the pages
    this.notes = new Map();
    // ... and where each is called: { line, x }
    this.calls = new Map();
    // the rows of paragraphs side by side: { page, top, cells: [{ element,
    // x }] by x, first and last (indexes of lines), bottom }; and for the
    // element of each such paragraph its row
    this.rows = [];
    this.row_of = new Map();
    // element -> every run that shows it, in reading order
    const shown = new Map();
    // element -> where it begins in the reading order, as its first mark
    // says: { line, x } -- a line of this.lines, or half a line before it
    const starts = new Map();
    // (the edges of a run's characters follow from the units of its font)
    const units = description.fonts.map(font => font.units).join();
    // how many pages were worked out, and how many taken as they were
    this.worked = 0;
    this.kept = 0;
    // (a run is taken as a place in THIS geometry)
    this.taking = {};
    // WHICH RUNS ARE PLACES IS KEPT WITH THE RUNS (`place`), and a line's
    // runs are put into it anew only on a page where one of them became a
    // place or stopped being one -- or that is new: a book has hundreds
    // of thousands of runs, a key changes those of a page, and to go
    // through all of them for it is most of what a key cost. `dirty`:
    // those pages; `filled`: how many pages had their lines filled.
    this.dirty = new Set();
    this.filled = 0;
    const parts = [];
    description.pages.forEach((page, p) => {
      let part = fresh ? null : PARTS.get(page);
      if (part && (part.p !== p || part.units !== units || !still(part, bare, stood, this.empties))) part = null;
      if (part) this.kept++;
      else {
        part = part_of(page, p, bare, stood, this.empties);
        part.units = units;
        if (!fresh) PARTS.set(page, part);
        this.worked++;
      }
      parts.push(part);
      // the cells of rows: those that are in no row of a page before
      const rows = [];
      for (const [top, all] of part.begun) {
        const cells = all.filter(c => !this.row_of.has(c.element));
        if (new Set(cells.map(c => c.x)).size < 2) continue;
        rows.push({ page: p, top, cells: cells.sort((a, b) => a.x - b.x), first: -1, last: -1, bottom: top });
      }
      for (const row of rows) {
        this.rows.push(row);
        for (const c of row.cells) this.row_of.set(c.element, row);
      }
      for (const [element, mark] of part.begins) if (!this.marks.has(element)) this.marks.set(element, mark);
      // its lines among all, and what of them is said across pages
      const base = this.lines.length;
      const height_before = base > 0 ? this.lines[base - 1].height : 12000;
      for (const line of part.lines) {
        const at = this.lines.length;
        this.lines.push(line);
        if (line.note !== undefined) {
          if (!this.notes.has(line.note)) this.notes.set(line.note, []);
          this.notes.get(line.note).push(at);
        }
        line.paragraph = line.made_for_paragraph;
        if (line.made) {
          // (a line the engine did not make, on a page without a line: as
          // high as the last line before the page)
          if (line.beside) { line.height = height_before; line.baseline = line.top + height_before; }
          line.empty = line.made_for;
          line.at = line.x;
          this.empties.set(line.made_for, at);
          continue;
        }
        line.empty = undefined;
        line.at = undefined;
        if (line.lone !== undefined) alone.push(at);
        if (line.bare !== undefined && !this.empties.has(line.bare)) {
          line.empty = line.bare;
          line.at = line.x + line.width;
          this.empties.set(line.bare, at);
        }
        if (line.stood !== undefined) {
          const before = this.empties.get(line.stood);
          if (before !== undefined) { this.lines[before].empty = undefined; this.lines[before].at = undefined; }
          line.empty = line.stood;
          line.at = line.x + line.width;
          this.empties.set(line.stood, at);
        }
      }
      if (part.base !== base) {
        part.base = base;
        for (const run of part.runs) run.line = base + run.local;
      }
      for (const [element, runs] of part.shown) {
        const all = shown.get(element);
        if (!all) shown.set(element, runs);
        // (an element on a second page: a list of its own, the pages' stay
        // -- and what a page kept of its showings while it had the
        // element alone holds no longer)
        else if (all.joined) { for (const run of runs) all.push(run); runs.placed = undefined; }
        else { const joined = all.concat(runs); joined.joined = true; shown.set(element, joined); all.placed = undefined; runs.placed = undefined; }
      }
      for (const [element, local, x] of part.calls) if (!this.calls.has(element)) this.calls.set(element, { line: base + local, x });
      for (const [element, x, local, within] of part.starts) {
        if (starts.has(element)) continue;
        const at = local >= 0 ? base + local : this.lines.length;
        if (within && at < this.lines.length) this.within.set(element, at);
        starts.set(element, within ? { line: at, x } : { line: at - 0.5, x: 0 });
      }
    });
    this.#place(shown, starts);
    // the runs of the lines, in the order they are set in: those that are
    // places, and the others
    // (of a page that is new, or on which a run is a place that was none
    // or the other way round: the others are as they were filled)
    const lines = this.lines;
    for (const part of parts) {
      if (!part.fresh && !this.dirty.has(part.p)) continue;
      part.fresh = false;
      this.filled++;
      for (const line of part.lines) { line.runs.length = 0; line.others.length = line.literal; }
      for (const run of part.runs) {
        if (run.place) lines[run.line].runs.push(run);
        else lines[run.line].others.push({ x: run.x, width: run.width, text: !run.op ? ' ' : typeof run.op[6] === 'string' ? run.op[6].slice(run.char, run.char + run.count) : '' });
      }
    }
    // A paragraph made in a mode (a heading, which a stylesheet for books
    // sets in its place and in the contents): the element it was made for
    // has it where characters of the document have their place in its
    // lines -- not in the contents, where none has. `moded`: those elements.
    this.moded = new Set();
    for (const line of this.lines) {
      if (line.paragraph >= 0 || !(line.moded >= 0) || line.runs.length === 0) continue;
      line.paragraph = line.moded;
      this.moded.add(line.moded);
    }
    // ... and one made in a mode for an element WITHOUT content is that
    // element's line, the caret behind what the stylesheet set there (the
    // bullet of an item, the number of a heading, "Figure 2.1." of a
    // caption). Of several such lines of one element -- its heading, and
    // its line in the contents -- the first at or behind where the element
    // before it in the document begins: a heading is behind where its
    // section begins, the line of contents that stand before the text is
    // not. (Contents BEHIND the text, of a heading the stylesheet makes
    // no line for while it is empty, would be taken: the page says no
    // more.) It is the element's place before a line made for it where an
    // element around it begins -- that one stood for want of this.
    if (alone.length > 0) {
      const of = new Map();
      for (const at of alone) {
        const element = this.lines[at].lone;
        if (!of.has(element)) of.set(element, []);
        of.get(element).push(at);
      }
      for (const [element, lines] of of) {
        const had = this.empties.get(element);
        if (had !== undefined && !this.lines[had].made) continue;
        let from = -1;
        for (let e = element - 1; e >= 0; e--) {
          const start = starts.get(e);
          if (start) { from = start.line; break; }
        }
        const at = lines.find(line => line >= from && this.lines[line].empty === undefined);
        if (at === undefined) continue;
        if (had !== undefined) { this.lines[had].empty = undefined; this.lines[had].at = undefined; }
        const line = this.lines[at];
        line.empty = element;
        line.at = line.x + line.width;
        line.paragraph = element;
        this.empties.set(element, at);
        this.moded.add(element);
      }
    }
    this.lines.forEach((l, i) => {
      if (!(l.paragraph >= 0) || !this.#has(l)) return;
      if (!this.block_lines.has(l.paragraph)) this.block_lines.set(l.paragraph, []);
      this.block_lines.get(l.paragraph).push(i);
      const row = this.row_of.get(l.paragraph);
      if (!row || row.page !== l.page) return;
      if (row.first < 0) row.first = i;
      row.last = i;
      row.bottom = Math.max(row.bottom, l.top + l.height);
    });
  }

  // Of the showings of every element, the one that is its place: its runs
  // become the runs of their lines and of the element.
  #place(shown, starts) {
    const before = (a, b) => a.line < b.line || (a.line === b.line && a.x < b.x);
    // (a run that becomes a place, or is none any more: its page's lines
    // are filled anew)
    const lines = this.lines, dirty = this.dirty, taking = this.taking;
    const be = (run, place) => { if (run.place !== place) { run.place = place; dirty.add(lines[run.line].page); } };
    // `all`: every run that shows the element -- those of its other
    // showings are no places. Answers the element's runs.
    const take = (showing, all) => {
      for (const run of showing.runs) {
        // the edges of its characters, the count + 1 of them (worked out
        // once for a run: they are the page's)
        if (!run.xs) {
          run.xs = [];
          if (run.op) {
            const base = advance(this.description, run.op, run.char);
            for (let i = 0; i <= run.count; i++) run.xs.push(run.x + advance(this.description, run.op, run.char + i) - base);
          } else {
            for (let i = 0; i <= run.count; i++) run.xs.push(run.x + Math.round(run.width * i / run.count));
          }
        }
        run.taken = taking;
        be(run, true);
      }
      for (const run of all) if (run.taken !== taking) be(run, false);
      // the element's runs, in the order of its own characters (as they
      // are set, most of the time: then they are the showing's)
      const runs = showing.runs;
      let ordered = true;
      for (let i = 1; i < runs.length && ordered; i++) ordered = runs[i - 1].own <= runs[i].own;
      const own = ordered ? runs : runs.slice().sort((a, b) => a.own - b.own);
      this.runs.set(runs[0].element, own);
      return own;
    };
    // how the places were found, in elements: shown once; shown again only
    // in lines set again; one showing not in a mode; the one between its
    // neighbours; the one nearest to them
    this.found = { once: 0, again: 0, plain: 0, between: 0, nearest: 0 };
    // element -> where its place begins; and the elements that wait for
    // their neighbours, with the showings one of which it is
    const begins = new Map(), waiting = new Map();
    for (const [element, runs] of shown) {
      // (of an element shown on one page alone, what its showings are is
      // that page's, and kept with it: `placed`)
      let placed = runs.joined ? undefined : runs.placed;
      if (placed) for (const showing of placed.left) showing.line = showing.runs[0].line;
      // (an element this page has alone, with one showing that can be its
      // place, taken before: its runs are places already and the others
      // none -- nothing is gone through for it)
      if (placed && placed.settled) {
        if (placed.how) this.found[placed.how]++;
        this.runs.set(element, placed.own);
        begins.set(element, placed.left[0]);
        continue;
      }
      if (!placed) {
        const showings = [];
        let last = null;
        for (const run of runs) {
          if (!last || run.own < last.own + last.count || run.again !== last.again)
            showings.push({ runs: [], again: run.again, mode: true, line: run.line, x: run.x });
          const showing = showings[showings.length - 1];
          showing.runs.push(run);
          if (!run.mode) showing.mode = false;
          last = run;
        }
        let left = showings.filter(s => !s.again);
        if (left.length === 0) left = [showings[0]];
        const plain = left.filter(s => !s.mode);
        const how = left.length === 1 ? (showings.length === 1 ? 'once' : 'again') : plain.length === 1 ? 'plain' : null;
        if (plain.length > 0) left = plain;
        placed = { left, how };
        if (!runs.joined) runs.placed = placed;
      }
      if (placed.how) this.found[placed.how]++;
      if (placed.left.length === 1) {
        placed.own = take(placed.left[0], runs);
        if (!runs.joined) placed.settled = true;
        begins.set(element, placed.left[0]);
      } else waiting.set(element, placed.left);
    }
    if (waiting.size === 0) return;
    // in the order of the document: where what stands before an element
    // begins, and where the next behind it does that does not wait itself
    // (elements are numbered in that order: the neighbours are looked for
    // from the element outward, among those that begin somewhere)
    let highest = -1;
    for (const element of starts.keys()) if (element > highest) highest = element;
    for (const element of shown.keys()) if (element > highest) highest = element;
    const begin = element => starts.get(element) ?? begins.get(element);
    // (a neighbour that begins in a footnote at the foot of a page says
    // nothing of where text of the pages stands, nor the other way round)
    const flow = at => this.notes.size === 0 ? undefined : this.lines[Math.ceil(at.line)]?.note;
    const chosen_for = new Map();
    for (const element of [...waiting.keys()].sort((a, b) => a - b)) {
      const showings = waiting.get(element), own = flow(showings[0]);
      let front = null, back = null;
      for (let e = element - 1; e >= 0; e--) {
        if (waiting.has(e)) { front = chosen_for.get(e); break; }
        const at = begin(e);
        if (at && flow(at) === own) { front = at; break; }
      }
      for (let e = element + 1; e <= highest; e++) {
        if (waiting.has(e)) continue;
        const at = begin(e);
        if (at && flow(at) === own) { back = at; break; }
      }
      const between = showings.filter(s => (!front || before(front, s)) && (!back || before(s, back)));
      this.found[between.length > 0 ? 'between' : 'nearest']++;
      let chosen;
      if (between.length > 0) chosen = between[0];
      else {
        const to = back || front;
        chosen = showings[0];
        if (to) for (const s of showings) if (Math.abs(s.line - to.line) < Math.abs(chosen.line - to.line)) chosen = s;
      }
      take(chosen, shown.get(element));
      begins.set(element, chosen);
      chosen_for.set(element, chosen);
    }
  }

  // the paragraph of a row whose column an x is in: the last that begins
  // at or before it, the first for an x before them all
  #cell(row, x) {
    let found = row.cells[0];
    for (const c of row.cells) if (c.x <= x) found = c;
    return found;
  }

  // of the lines of a paragraph the one nearest to a height, -1 without one
  #nearest(element, y) {
    let best = -1, distance = Infinity;
    for (const i of this.block_lines.get(element) ?? []) {
      const l = this.lines[i];
      const d = y < l.top ? l.top - y : y > l.top + l.height ? y - (l.top + l.height) : 0;
      if (d < distance) { distance = d; best = i; }
    }
    return best;
  }

  // the run that sets a character, or null
  #run(element, own) {
    const runs = this.runs.get(element);
    if (!runs) return null;
    let lo = 0, hi = runs.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1, r = runs[mid];
      if (own < r.own) hi = mid - 1;
      else if (own >= r.own + r.count) lo = mid + 1;
      else return r;
    }
    return null;
  }

  #edge(element, own, side) {
    const r = this.#run(element, own);
    if (!r) return null;
    const l = this.lines[r.line];
    return { page: l.page, line: r.line, x: r.xs[own - r.own + (side === 'right' ? 1 : 0)], element, own, side };
  }

  // the left and the right edge of a character of the document, null for
  // one that no run sets
  left(element, own) { return this.#edge(element, own, 'left'); }
  right(element, own) { return this.#edge(element, own, 'right'); }

  // how many own characters of an element are set, counted to the end of
  // the last run (characters behind it have no place)
  set_to(element) {
    const runs = this.runs.get(element);
    if (!runs || runs.length === 0) return 0;
    const last = runs[runs.length - 1];
    return last.own + last.count;
  }

  // where an element begins, for one that sets no character: { page, x, y }
  mark(element) { return this.marks.get(element) ?? null; }

  // whether a line has a place of the document
  #has(l) { return l.runs.length > 0 || l.empty !== undefined; }

  // the one edge of a line without a character
  #bare(line) {
    const l = this.lines[line];
    return { page: l.page, line, x: l.at, element: l.empty, empty: true };
  }

  // the edge of a paragraph without a character, null for another element
  empty(element) {
    const line = this.empties.get(element);
    return line === undefined ? null : this.#bare(line);
  }

  // THE EXTENT of an element with those in it -- their indexes run from
  // `first` to `last` in the order of the document: the boxes it takes on
  // the pages, { page, x, top, width, height }. Of an element that has
  // lines to itself (a paragraph, a list, a section) one box a page, around
  // its lines as wide as they are; of one that shares a line with others
  // (a mark in a paragraph) a box for every line it is in, around its
  // characters there. None for an element no character of which is set
  // and that is no paragraph.
  extent(first, last) {
    const inside = element => element >= first && element <= last;
    const pieces = [];
    let alone = true;
    for (const l of this.lines) {
      if (!this.#has(l)) continue;
      const own = l.runs.filter(r => inside(r.element));
      if (own.length === 0 && !(l.empty !== undefined && inside(l.empty))) continue;
      if (own.length === l.runs.length) {
        const piece = { page: l.page, x: Math.min(l.x, l.at ?? l.x), top: l.top, width: l.width, height: l.height };
        // (the lines of a footnote at the foot of the page: a box of their own)
        if (l.note !== undefined) piece.note = l.note;
        pieces.push(piece);
        continue;
      }
      alone = false;
      const from = Math.min(...own.map(r => r.xs[0])), to = Math.max(...own.map(r => r.xs[r.count]));
      pieces.push({ page: l.page, x: from, top: l.top, width: to - from, height: l.height });
    }
    if (!alone) return pieces;
    const boxes = [];
    for (const p of pieces) {
      const box = boxes.find(b => b.page === p.page && b.note === p.note);
      if (!box) { boxes.push({ ...p }); continue; }
      const right = Math.max(box.x + box.width, p.x + p.width), bottom = Math.max(box.top + box.height, p.top + p.height);
      box.x = Math.min(box.x, p.x);
      box.top = Math.min(box.top, p.top);
      box.width = right - box.x;
      box.height = bottom - box.top;
    }
    return boxes;
  }

  // What a stylesheet wrote where an element begins that sets no character
  // of its own (a reference: the number or the title of what it refers
  // to): the box from where the element begins over what follows in that
  // line that is no place of the document, as far as the next character
  // that is one -- of no width where nothing is written there. null for an
  // element that does not begin within a line.
  made(element) {
    const at = this.within.get(element), mark = this.marks.get(element);
    if (at === undefined || !mark) return null;
    const l = this.lines[at];
    let stop = Infinity, to = mark.x;
    for (const r of l.runs) if (r.xs[0] >= mark.x - 1) stop = Math.min(stop, r.xs[0]);
    for (const o of l.others) if (o.x >= mark.x - 1 && o.x < stop) to = Math.max(to, Math.min(stop, o.x + o.width));
    return { page: l.page, x: mark.x, top: l.top, width: to - mark.x, height: l.height };
  }

  // ... and that text itself: what the page shows for an element that
  // sets no character of its own ('' where nothing is written for it).
  written(element) {
    const box = this.made(element);
    if (!box || box.width <= 0) return '';
    const l = this.lines[this.within.get(element)];
    return l.others.filter(o => o.x >= box.x - 1 && o.x < box.x + box.width).sort((a, b) => a.x - b.x).map(o => o.text ?? '').join('').trim();
  }

  // ... and the elements whose such text a point is in, the innermost
  // last: an element in another may begin where that one begins.
  made_at(page, x, y) {
    const line = this.line_at(page, y, x), found = [];
    if (line < 0 || y < this.lines[line].top || y >= this.lines[line].top + this.lines[line].height) return found;
    for (const [element, at] of this.within) {
      if (at !== line) continue;
      const box = this.made(element);
      if (box && box.width > 0 && x >= box.x && x < box.x + box.width) found.push(element);
    }
    return found.sort((a, b) => a - b);
  }

  // WHERE A PLACE BETWEEN ELEMENTS HAS ROOM. The page shows no such place:
  // it is where a tag would stand. The elements of an index below `next`
  // stand before it, those from `next` on behind it; so it lies between
  // the last line that shows one of the first and the first line that
  // shows one of the others -- in the white between the two, and there as
  // many parts down as tags stand before the place (`before`) of all that
  // stand between the two lines (`before` + `behind`): of the places that
  // share one white, each has its own height, in the order of the
  // document (a white too narrow for them is taken to be wider). Where
  // the two lines are not one under the other (a page ends between them,
  // they stand side by side), the place is under the one or over the
  // other: as `side` says ('under' for the end of an element, 'over' for
  // its beginning), else whichever fewer tags part it from. Across the
  // page it is as wide as the element it is in (`first` to `last`, the
  // indexes of that element and of those in it) is on that page. A place
  // in a footnote at the foot of a page (`note`: the element the footnote
  // was made for) lies among the lines of that footnote, every other
  // among the lines of the text.
  // { page, x, top, width }; null for pages without a line.
  gap(next, { before = 1, behind = 1, first = -1, last = -1, side = null, note = undefined } = {}) {
    const lines = this.lines, STEP = 1500, LEAST = 800;
    const shows = (l, from, to) => (l.empty !== undefined && l.empty >= from && l.empty < to) || l.runs.some(r => r.element >= from && r.element < to);
    // (A place in a footnote that stands at the foot of a page lies among
    // the lines of that footnote -- `note`, the element it was made for
    // --, any other place among the lines of the text: a footnote's lines
    // stand under text the document has behind them.)
    const mine = l => l.note === note;
    let below = -1;
    for (let i = 0; i < lines.length && below < 0; i++) if (this.#has(lines[i]) && mine(lines[i]) && shows(lines[i], next, Infinity)) below = i;
    let above = -1;
    for (let i = (below < 0 ? lines.length : below) - 1; i >= 0 && above < 0; i--) if (this.#has(lines[i]) && mine(lines[i]) && shows(lines[i], -Infinity, next)) above = i;
    if (above < 0 && below < 0) return null;
    // (a line of a row of paragraphs side by side: the row's band)
    const band = i => {
      const l = lines[i], row = this.row_of.get(l.paragraph);
      return row && row.page === l.page && row.first >= 0 ? { page: l.page, top: row.top, bottom: row.bottom, row } : { page: l.page, top: l.top, bottom: l.top + l.height, row: null };
    };
    const a = above < 0 ? null : band(above), b = below < 0 ? null : band(below);
    const ka = Math.max(1, before), kb = Math.max(1, behind);
    const one_row = !!a && !!b && a.row !== null && a.row === b.row;
    let page, top, beside;
    if (a && b && a.page === b.page && !one_row && b.top >= a.bottom) {
      page = a.page;
      const white = Math.max(b.top - a.bottom, LEAST * (ka + kb));
      top = (a.bottom + b.top - white) / 2 + white * ka / (ka + kb);
      beside = ka <= kb ? above : below;
    } else if (a && !one_row && (!b || side === 'under' || (side !== 'over' && ka <= kb))) {
      page = a.page;
      top = a.bottom + STEP * ka;
      beside = above;
    } else {
      page = b.page;
      top = b.top - STEP * kb;
      beside = below;
    }
    top = Math.max(0, Math.min(this.description.pages[page].height, top));
    // (as wide as the lines of that page that are the element's alone)
    let x = lines[beside].x, width = lines[beside].width;
    if (first >= 0 && !one_row) {
      let left = Infinity, right = -Infinity;
      const take = l => {
        if (!this.#has(l) || !mine(l) || !shows(l, first, last + 1) || shows(l, -Infinity, first) || shows(l, last + 1, Infinity)) return;
        left = Math.min(left, l.x, l.at ?? l.x);
        right = Math.max(right, l.x + l.width);
      };
      for (let i = beside; i >= 0 && lines[i].page === page; i--) take(lines[i]);
      for (let i = beside + 1; i < lines.length && lines[i].page === page; i++) take(lines[i]);
      if (right > left) { x = left; width = right - left; }
    }
    return { page, x, top, width: Math.max(width, 24000) };
  }

  // the box of a line (an index into the lines in reading order)
  box(line) {
    const l = this.lines[line];
    return l ? { page: l.page, x: l.x, top: l.top, width: l.width, height: l.height, baseline: l.baseline } : null;
  }

  // the line of a page nearest to a height that has characters of the
  // document, -1 for a page without one; of several as near (lines side by
  // side, in the cells of a row) the one nearest to x, where an x is given
  line_at(page, y, x) {
    let best = -1, distance = Infinity, beside = Infinity;
    this.lines.forEach((l, i) => {
      if (l.page !== page || !this.#has(l)) return;
      // (a line made for a paragraph the engine made none for takes no room)
      const d = l.made ? Math.abs(y - l.top) + 1 : y < l.top ? l.top - y : y > l.top + l.height ? y - (l.top + l.height) : 0;
      const b = x === undefined ? 0 : x < l.x ? l.x - x : x > l.x + l.width ? x - (l.x + l.width) : 0;
      if (d < distance || (d === distance && b < beside)) { distance = d; beside = b; best = i; }
    });
    return best;
  }

  // the edge of a line nearest to x: of the character x is in the half it
  // is in, of the first or last character for an x beside the text
  edge_at(line, x) {
    const l = this.lines[line];
    if (!l || !this.#has(l)) return null;
    if (l.runs.length === 0) return this.#bare(line);
    let best = null, distance = Infinity, holds = false;
    for (const r of l.runs)
      for (let i = 0; i <= r.count; i++) {
        const d = Math.abs(r.xs[i] - x);
        // an edge between two characters of a run is the left one of the
        // character behind it; the last edge the right one of the last
        const left = i < r.count;
        // where one run ends another begins, at the same point: of the two
        // edges there, the one of the character the point is in
        const in_it = left ? x >= r.xs[i] : x <= r.xs[i];
        if (d < distance || (d === distance && in_it && !holds)) {
          distance = d;
          holds = in_it;
          best = left
            ? { page: l.page, line, x: r.xs[i], element: r.element, own: r.own + i, side: 'left' }
            : { page: l.page, line, x: r.xs[i], element: r.element, own: r.own + i - 1, side: 'right' };
        }
      }
    return best;
  }

  // the character edge nearest to a point of a page, null for a page
  // without text of the document
  hit(page, x, y) {
    // (in the band of a row of paragraphs side by side: in the one whose
    // column the point is in)
    for (const row of this.rows) {
      if (row.page !== page || y < row.top || y >= row.bottom) continue;
      const line = this.#nearest(this.#cell(row, x).element, y);
      if (line >= 0) return this.edge_at(line, x);
    }
    const line = this.line_at(page, y, x);
    return line < 0 ? null : this.edge_at(line, x);
  }

  // THE LINK at a point of a page, as the stylesheet made it: { x, top,
  // width, height, to } -- `to` as the engine names where it goes: "#e:"
  // and the index of an element, "#" and the ID of one, or an address that
  // leaves the document --, null where none is. Of several over one point
  // the last the page says (the innermost).
  link_at(page, x, y) {
    const of = this.description.pages[page];
    if (!of) return null;
    let links = LINKS.get(of);
    if (!links) LINKS.set(of, links = of.ops.filter(op => op[0] === 'link'));
    let found = null;
    for (const op of links)
      if (x >= op[1] && x <= op[1] + op[3] && y >= op[2] && y <= op[2] + op[4]) found = op;
    return found ? { x: found[1], top: found[2], width: found[3], height: found[4], to: found[found.length - 1] } : null;
  }

  // the run that sets an own character of an element at its place, null
  // for a character no run sets
  run_of(element, own) {
    return (this.runs.get(element) ?? []).find(r => own >= r.own && own < r.own + r.count) ?? null;
  }

  // THE CHARACTER of the document a point of a page is in: { element, own }
  // -- the element whose own character it is, and which of them --, null
  // where the point is in none (white, text the document does not have).
  character_at(page, x, y) {
    for (const l of this.lines) {
      if (l.page !== page || y < l.top || y > l.top + l.height) continue;
      for (const r of l.runs) {
        if (r.count === 0 || x < r.xs[0] || x >= r.xs[r.count]) continue;
        let i = 0;
        while (i + 1 < r.count && x >= r.xs[i + 1]) i++;
        return { element: r.element, own: r.own + i };
      }
    }
    return null;
  }

  // whether a point is in a line that holds text of the document: a click
  // there puts the caret into that line
  in_text(page, x, y) {
    return this.lines.some(l => l.page === page && this.#has(l) && !l.made && y >= l.top && y <= l.top + l.height && x >= l.x && x <= l.x + l.width);
  }

  // the first and the last edge of a line
  line_start(line) {
    const l = this.lines[line];
    if (!l || !this.#has(l)) return null;
    if (l.runs.length === 0) return this.#bare(line);
    const r = l.runs.reduce((a, b) => (b.xs[0] < a.xs[0] ? b : a));
    return { page: l.page, line, x: r.xs[0], element: r.element, own: r.own, side: 'left' };
  }
  line_end(line) {
    const l = this.lines[line];
    if (!l || !this.#has(l)) return null;
    if (l.runs.length === 0) return this.#bare(line);
    const r = l.runs.reduce((a, b) => (b.xs[b.count] > a.xs[a.count] ? b : a));
    return { page: l.page, line, x: r.xs[r.count], element: r.element, own: r.own + r.count - 1, side: 'right' };
  }

  // the next line with a place of the document in a direction (+1, -1),
  // -1 at the end
  line_beside(line, direction) {
    for (let i = line + direction; i >= 0 && i < this.lines.length; i += direction)
      if (this.#has(this.lines[i])) return i;
    return -1;
  }

  // THE FLOWS (see the head of this file). The footnote a line is of: the
  // element it was made for, undefined for a line of the text.
  note_of(line) { return this.lines[line]?.note; }

  // the next line with a place of the document in the flow a line is in --
  // the text of the pages, or the footnote it is a line of --, -1 at the
  // end of the flow
  line_on(line, direction) {
    const from = this.lines[line];
    if (!from) return -1;
    for (let i = line + direction; i >= 0 && i < this.lines.length; i += direction)
      if (this.lines[i].note === from.note && this.#has(this.lines[i])) return i;
    return -1;
  }

  // where a footnote is called: { line, x } -- as its page says, else
  // where the element it was made for begins in a line; null for one of
  // which neither is known
  call(note) {
    const said = this.calls.get(note);
    if (said) return said;
    const at = this.within.get(note), mark = this.marks.get(note);
    return at === undefined || !mark ? null : { line: at, x: mark.x };
  }

  // the first and the last edge of a footnote, null for one without a line
  note_start(note) {
    for (const line of this.notes.get(note) ?? []) { const edge = this.line_start(line); if (edge) return edge; }
    return null;
  }
  note_end(note) {
    const lines = this.notes.get(note) ?? [];
    for (let i = lines.length - 1; i >= 0; i--) { const edge = this.line_end(lines[i]); if (edge) return edge; }
    return null;
  }

  // The next line up or down in the FLOW a line is in, where a page has
  // footnotes at its foot: from the last line of the text of a page to the
  // first of the next page's text, not into the footnotes under it; and
  // out of a footnote as the document goes on -- up from its first line
  // to the line that calls it, down from its last to the line under that.
  // Without footnotes on the pages, the next line with a place.
  #beyond(line, direction) {
    if (this.notes.size === 0) return this.line_beside(line, direction);
    const next = this.line_on(line, direction), note = this.lines[line].note;
    if (next >= 0 || note === undefined) return next;
    const call = this.call(note);
    if (!call) return -1;
    return direction < 0 ? call.line : this.line_on(call.line, 1);
  }

  // The line over (-1) or under (+1) a line for a caret that keeps the
  // column x: the next line in reading order, but among paragraphs side
  // by side the next line of the same paragraph, then the line beyond
  // their row -- and where that is in a row again, the line of the
  // paragraph whose column x is in. -1 at the end.
  line_vertical(line, direction, x) {
    const from = this.lines[line];
    if (!from) return -1;
    const row = this.row_of.get(from.paragraph);
    let next;
    if (row && row.first >= 0) {
      const own = this.block_lines.get(from.paragraph) ?? [], at = own.indexOf(line);
      if (at >= 0 && own[at + direction] !== undefined) return own[at + direction];
      next = this.#beyond(direction > 0 ? row.last : row.first, direction);
    } else next = this.#beyond(line, direction);
    if (next < 0) return -1;
    const there = this.row_of.get(this.lines[next].paragraph);
    if (there && there !== row) {
      const own = this.block_lines.get(this.#cell(there, x).element) ?? [];
      if (own.length > 0) return direction > 0 ? own[0] : own[own.length - 1];
    }
    return next;
  }

  // WHICH RULE OF THE STYLESHEET MADE A PART OF A PAGE. An engine that
  // says it (a dazzle whose `--origins` names the rules) gives a page
  // "by", "rules" and "taken": for every line, every mark and every run
  // set by another rule than its line's, how its rule was come to -- the
  // rule, and from there
  // the rules it was come to from (the rule of the element around, the
  // one that asked for the element in a mode), up to the root. With an
  // engine that does not say it nothing is known here: `says_rules` is
  // false, and the two questions answer nothing.
  //
  // A RULE is { file, line, character, mode, kind, within } as the engine
  // says it: the file as its parser resolved the entity, the line and the
  // character from 0, the mode the rule is of ('' the initial one), kind
  // 'element', 'default', 'id', 'root' or 'none' (no rule matched: the
  // children were processed), `within` the mode the element was
  // processed in where that has no rule for it ('' else). A CHAIN is the
  // rule and those it was come to from, the nearest first.
  get says_rules() { return this.description.pages.some(page => Array.isArray(page.by)); }

  #chain(page, taken) {
    const out = [];
    for (let t = taken; t >= 0 && page.taken[t]; t = page.taken[t][1]) {
      const [file, line, character, mode, kind, within = ''] = page.rules[page.taken[t][0]];
      out.push({ file, line, character, mode, kind, within });
    }
    return out;
  }

  // The rules that set an element where it stands: [{ what, page, chain }]
  // -- 'paragraph': the rule that made the paragraph whose lines are the
  // element's (its own rule; the rule of a mode, of a heading its section
  // sets; the rule of the row that made a cell's); 'text': the rule that
  // set its own text in a line, where that is another; 'mark': the rule
  // taken for it in the initial mode, where that is yet another -- one
  // that set nothing there itself (a section, whose content has rules of
  // its own; a title set by another rule in a mode). Empty where the
  // engine does not say, or the element is on no page.
  rules_of(element) {
    const pages = this.description.pages, out = [], seen = new Set();
    const say = (what, p, taken) => {
      if (!(taken >= 0)) return;
      const chain = this.#chain(pages[p], taken), key = JSON.stringify(chain);
      if (chain.length === 0 || seen.has(key)) return;
      seen.add(key);
      out.push({ what, page: p, chain });
    };
    for (const at of this.block_lines.get(element) ?? []) {
      const l = this.lines[at], page = pages[l.page];
      if (l.line < 0 || !page.by) continue;
      say('paragraph', l.page, page.by[0][l.line]);
      break;
    }
    const run = (this.runs.get(element) ?? [])[0];
    if (run) {
      const l = this.lines[run.line], page = pages[l.page];
      if (l.line >= 0 && page.by) {
        // (its place among the runs of its line, as the page counts them)
        const nth = page.lines[l.line][5].findIndex(r => r[5] === element && r[6] === run.own && r[0] === run.x);
        const own = page.by[2].find(([line, r]) => line === l.line && r === nth);
        say('text', l.page, own ? own[2] : page.by[0][l.line]);
      }
    }
    const mark = this.marks.get(element);
    if (mark && pages[mark.page].by) {
      const page = pages[mark.page], m = page.marks.findIndex(one => one[0] === element);
      if (m >= 0) say('mark', mark.page, page.by[1][m]);
    }
    return out;
  }

  // What a rule set: `is(rule)` says of a rule whether it is the one.
  // { boxes, elements, taken } -- `boxes` [{ page, x, top, width, height,
  // element }]: the lines of the paragraphs it made, those of one
  // paragraph on a page as one box, and where it set text in a line of
  // another rule's, that text; `elements` the elements those are
  // (indexes, in the order of the pages); `taken` the elements it was
  // taken for in the initial mode (their marks say so), whether it set
  // anything there or not. The rule itself is meant, not what it was
  // come to from: what a rule for a section set is not what the rules of
  // its paragraphs set.
  set_by(is) {
    const boxes = [], elements = new Set(), taken = new Set();
    this.description.pages.forEach((page, p) => {
      if (!page.by) return;
      const yes = page.rules.map(([file, line, character, mode, kind, within = '']) => !!is({ file, line, character, mode, kind, within }));
      if (!yes.includes(true)) return;
      const hit = page.taken.map(([rule]) => yes[rule]);
      const [of_lines, of_marks, of_runs] = page.by;
      let last = null;
      page.lines.forEach((line, l) => {
        if (!hit[of_lines[l]]) { last = null; return; }
        const [x, top, width, height] = line, element = line[6] >= 0 ? line[6] : line[8] ?? -1;
        if (element >= 0) elements.add(element);
        // (the next line of the same paragraph, under the one before)
        if (last && last.element === element && element >= 0 && top >= last.top && top <= last.top + last.height + height) {
          const right = Math.max(last.x + last.width, x + width);
          last.x = Math.min(last.x, x);
          last.width = right - last.x;
          last.height = top + height - last.top;
          return;
        }
        last = { page: p, x, top, width, height, element };
        boxes.push(last);
      });
      let before = null;
      for (const [l, r, t] of of_runs) {
        if (!hit[t] || hit[of_lines[l]]) continue;
        const line = page.lines[l], run = line[5][r];
        if (!run) continue;
        if (run[5] >= 0) elements.add(run[5]);
        // (the run behind the one before it, in the same line: one box)
        if (before && before.line === l && before.run === r - 1 && before.element === run[5]) {
          before.box.width = run[0] + run[1] - before.box.x;
          before.run = r;
          continue;
        }
        const box = { page: p, x: run[0], top: line[1], width: run[1], height: line[3], element: run[5] };
        boxes.push(box);
        before = { line: l, run: r, element: run[5], box };
      }
      page.marks.forEach((mark, m) => { if (hit[of_marks[m]]) taken.add(mark[0]); });
    });
    return { boxes, elements: [...elements], taken: [...taken] };
  }
}
