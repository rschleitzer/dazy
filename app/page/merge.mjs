// app/page/merge.mjs -- two hands on one text: what each made of what both
// began with, brought together line by line.
//
//   const { text, conflicts } = merge3(base, mine, theirs);
//   const { text, conflicts } = merge3(base, mine, theirs, 'theirs');
//
// A line both left alone holds the others in place. Between two such
// lines: what one hand left as it was is taken as the other has it, what
// both made the same is that -- and what both changed, each its own way,
// is a conflict: `conflicts` counts them, and `text` has mine there -- or,
// asked so, theirs.
// Knows no document and no page.

// the lines of a text, each with its end
const lines = text => text === '' ? [] : text.split(/(?<=\n)/);

// The lines two texts have in common, in their order: [[i, j], ...] -- a
// longest such sequence, found as Myers finds it (the cost grows with what
// differs, not with the texts). Texts that differ in more than `limit`
// lines are held together by their common beginning and end alone.
export function common(a, b, limit = 6000) {
  const pairs = [];
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) { pairs.push([head, head]); head++; }
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const n = a.length - head - tail, m = b.length - head - tail;
  if (n > 0 && m > 0) {
    const max = Math.min(n + m, limit), trace = [];
    let v = new Int32Array(2 * max + 2), found = -1;
    for (let d = 0; d <= max && found < 0; d++) {
      trace.push(v.slice(max - d, max + d + 2));
      for (let k = -d; k <= d; k += 2) {
        let x = k === -d || (k !== d && v[max + k - 1] < v[max + k + 1]) ? v[max + k + 1] : v[max + k - 1] + 1;
        let y = x - k;
        while (x < n && y < m && a[head + x] === b[head + y]) { x++; y++; }
        v[max + k] = x;
        if (x >= n && y >= m) { found = d; break; }
      }
    }
    if (found >= 0) {
      // back along the way that was gone: every step along a diagonal is a line in common
      const middle = [];
      let x = n, y = m;
      for (let d = found; d > 0; d--) {
        const before = trace[d], at = k => before[k + d];   // (the row kept for d holds k = -d .. d + 1 of the round before)
        const k = x - y;
        const from = k === -d || (k !== d && at(k - 1) < at(k + 1)) ? k + 1 : k - 1;
        const px = at(from), py = px - from;
        while (x > px && y > py) { x--; y--; middle.push([head + x, head + y]); }
        x = px; y = py;
      }
      while (x > 0 && y > 0) { x--; y--; middle.push([head + x, head + y]); }
      pairs.push(...middle.reverse());
    }
  }
  for (let t = tail; t > 0; t--) pairs.push([a.length - t, b.length - t]);
  return pairs;
}

const same = (p, q) => p.length === q.length && p.every((line, i) => line === q[i]);

export function merge3(base, mine, theirs, prefer = 'mine') {
  const o = lines(base), a = lines(mine), b = lines(theirs);
  const in_mine = new Map(common(o, a)), in_theirs = new Map(common(o, b));
  const out = [];
  let conflicts = 0, io = 0, ia = 0, ib = 0;
  const between = (eo, ea, eb) => {
    const was = o.slice(io, eo), here = a.slice(ia, ea), there = b.slice(ib, eb);
    if (same(here, was)) out.push(...there);
    else if (same(there, was) || same(here, there)) out.push(...here);
    else { conflicts++; out.push(...(prefer === 'theirs' ? there : here)); }
  };
  for (let i = 0; i < o.length; i++) {
    const ja = in_mine.get(i), jb = in_theirs.get(i);
    if (ja === undefined || jb === undefined) continue;
    between(i, ja, jb);
    out.push(o[i]);
    io = i + 1; ia = ja + 1; ib = jb + 1;
  }
  between(o.length, a.length, b.length);
  return { text: out.join(''), conflicts };
}
