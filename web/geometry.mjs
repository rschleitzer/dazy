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
//   const g = new Geometry(description);
//   g.left(element, own)     // the left edge of that character
//   g.right(element, own)    // its right edge
//   g.hit(page, x, y)        // the character edge nearest to a point
//
// An EDGE is { page, line, x, element, own, side }: `own` the character,
// `side` 'left' or 'right' of it. Lengths are the description's (thousandths
// of a point from the top left corner of the page, y downwards).
//
// Not every character has a place: the white space a line was broken at, a
// soft hyphen and the white space the layout collapsed are set by no run.
// `left` and `right` answer null for them; who asks goes to a neighbour.
// Text the document does not have (a literal of the stylesheet, a page
// number) and text set a second time in a mode (a running head) is on the
// page but is no place of the document: no edge is ever in it.

// the advance of the first n characters of a text operation
function advance(description, op, n) {
  const units = description.fonts[op[3]].units, spacing = op[8] || 0;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += op[7][i];
  return Math.trunc(sum * op[4] / units) + spacing * n;
}

export class Geometry {
  constructor(description) {
    this.description = description;
    // the lines in reading order: { page, line, x, top, width, height, baseline, runs }
    this.lines = [];
    // element -> its runs, in the order of its own characters:
    // { own, count, line (index into this.lines), xs: the count + 1 edges }
    this.runs = new Map();
    // element -> where it begins: { page, x, y }
    this.marks = new Map();
    description.pages.forEach((page, p) => {
      for (const [element, x, y] of page.marks || [])
        if (!this.marks.has(element)) this.marks.set(element, { page: p, x, y });
      (page.lines || []).forEach((l, index) => {
        const [x, top, width, height, baseline, runs] = l;
        const line = { page: p, line: index, x, top, width, height, baseline, runs: [] };
        const at = this.lines.length;
        this.lines.push(line);
        for (const [rx, rwidth, op, char, count, element, offset, mode] of runs) {
          if (element < 0 || mode || count < 1) continue;
          const xs = [];
          if (op >= 0) {
            const o = page.ops[op], base = advance(description, o, char);
            for (let i = 0; i <= count; i++) xs.push(rx + advance(description, o, char + i) - base);
          } else {
            for (let i = 0; i <= count; i++) xs.push(rx + Math.round(rwidth * i / count));
          }
          const run = { element, own: offset, count, line: at, xs };
          line.runs.push(run);
          if (!this.runs.has(element)) this.runs.set(element, []);
          this.runs.get(element).push(run);
        }
      });
    });
    for (const runs of this.runs.values()) runs.sort((a, b) => a.own - b.own);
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

  // the box of a line (an index into the lines in reading order)
  box(line) {
    const l = this.lines[line];
    return l ? { page: l.page, x: l.x, top: l.top, width: l.width, height: l.height, baseline: l.baseline } : null;
  }

  // the line of a page nearest to a height that has characters of the
  // document, -1 for a page without one
  line_at(page, y) {
    let best = -1, distance = Infinity;
    this.lines.forEach((l, i) => {
      if (l.page !== page || l.runs.length === 0) return;
      const d = y < l.top ? l.top - y : y > l.top + l.height ? y - (l.top + l.height) : 0;
      if (d < distance) { distance = d; best = i; }
    });
    return best;
  }

  // the edge of a line nearest to x: of the character x is in the half it
  // is in, of the first or last character for an x beside the text
  edge_at(line, x) {
    const l = this.lines[line];
    if (!l || l.runs.length === 0) return null;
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
    const line = this.line_at(page, y);
    return line < 0 ? null : this.edge_at(line, x);
  }

  // the first and the last edge of a line
  line_start(line) {
    const l = this.lines[line];
    if (!l || l.runs.length === 0) return null;
    const r = l.runs.reduce((a, b) => (b.xs[0] < a.xs[0] ? b : a));
    return { page: l.page, line, x: r.xs[0], element: r.element, own: r.own, side: 'left' };
  }
  line_end(line) {
    const l = this.lines[line];
    if (!l || l.runs.length === 0) return null;
    const r = l.runs.reduce((a, b) => (b.xs[b.count] > a.xs[a.count] ? b : a));
    return { page: l.page, line, x: r.xs[r.count], element: r.element, own: r.own + r.count - 1, side: 'right' };
  }

  // the next line with characters of the document in a direction (+1, -1),
  // -1 at the end
  line_beside(line, direction) {
    for (let i = line + direction; i >= 0 && i < this.lines.length; i += direction)
      if (this.lines[i].runs.length > 0) return i;
    return -1;
  }
}
