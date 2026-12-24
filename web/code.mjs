// web/code.mjs -- a text of code on a screen: a text area, and under it the
// same text in its colours.
//
// THE TEXT AREA IS THE EDITOR. The caret, the selection, typing in any
// input method, the clipboard, taking back and again, a screen reader: the
// browser's, for a text of any length. Its letters are not seen -- they
// have no colour --; what is seen is the layer under it, the same text in
// the same font at the same places, in the colours a caller says (`paint`),
// with what is wrong underlined and what is marked laid under it. Of the
// layer only the lines in sight are made: a text of five thousand lines is
// a text area of five thousand lines, and some fifty lines of coloured
// spans.
//
// So the two must set every letter at the same place: one font of fixed
// pitch, one size, one height of a line in whole pixels, no ligatures, tabs
// of eight. A letter that is wider than the pitch (an ideograph) is where
// the browser puts it in both -- what is COUNTED here in columns, the place
// of the caret for a list under it and the letter under the pointer, is off
// behind such a letter in its line.
//
//   const surface = new Surface(root, {
//     on_input: ({ from, to, text, line, went, again }) => ...,   // the text from `from` to `to` (as it was) is now `text`
//     on_caret: offset => ...,                 // the caret, or the selection, is another
//     on_key: event => handled,                // a key before the text area takes it
//     on_point: ({ offset, x, y, command }) => ...,   // a click (`command`: with the command key)
//     on_hover: at => ...,                     // { offset, x, y } where the pointer rests, null where it left
//   });
//   surface.set(text);                          // another text: nothing to take back
//   surface.put(from, to, text);                // a part replaced, as if typed: taken back with the rest
//   surface.paint = line => [{ from, to, kind }];        // the colours of a line, by columns of its text
//   surface.wrong = [{ from, to, severity }];            // offsets: underlined
//   surface.marked = [{ from, to }];                     // offsets: laid under
//   surface.draw();
//   surface.go(from, to = from);                // the selection, brought into sight
//   surface.place(offset)                       // { x, y, height } in the window
const LINE = 19, FONT = '13px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', PAD = 6, TAB = 8;

const STYLE = `
.dazy-code { position: relative; overflow: auto; background: #fff; font: ${FONT}; line-height: ${LINE}px; font-variant-ligatures: none; tab-size: ${TAB}; }
.dazy-code-size { position: relative; min-width: 100%; min-height: 100%; }
.dazy-code-layer { position: absolute; left: 0; top: 0; right: 0; bottom: 0; pointer-events: none; }
.dazy-code-line { position: absolute; left: ${PAD}px; height: ${LINE}px; white-space: pre; color: #24292f; }
.dazy-code-under { position: absolute; height: ${LINE}px; background: #fff3b0; }
.dazy-code textarea { position: absolute; left: 0; top: 0; width: 100%; height: 100%; box-sizing: border-box; margin: 0; padding: 0 ${PAD}px; border: 0; outline: none; resize: none; overflow: hidden;
  background: transparent; color: transparent; caret-color: #000; font: inherit; line-height: inherit; font-variant-ligatures: none; tab-size: ${TAB}; white-space: pre; letter-spacing: 0; }
.dazy-code textarea::selection { background: rgba(50, 110, 240, .28); color: transparent; }
.dazy-code .k-keyword { color: #cf222e; }
.dazy-code .k-function { color: #6639ba; }
.dazy-code .k-variable { color: #24292f; }
.dazy-code .k-parameter { color: #953800; }
.dazy-code .k-class { color: #0550ae; font-weight: 600; }
.dazy-code .k-property { color: #0a6b62; }
.dazy-code .k-namespace { color: #8250df; font-style: italic; }
.dazy-code .k-type { color: #0550ae; }
.dazy-code .k-macro { color: #6e7781; }
.dazy-code .k-string { color: #0a3069; }
.dazy-code .k-number { color: #0550ae; }
.dazy-code .k-comment { color: #6e7781; font-style: italic; }
.dazy-code .m-declaration { text-decoration: underline; text-decoration-color: #d0d7de; text-underline-offset: 3px; }
.dazy-code .w-1 { text-decoration: underline wavy #cf222e; text-decoration-skip-ink: none; text-underline-offset: 3px; }
.dazy-code .w-2 { text-decoration: underline wavy #bf8700; text-decoration-skip-ink: none; text-underline-offset: 3px; }
.dazy-code .w-3, .dazy-code .w-4 { text-decoration: underline dotted #8c959f; text-underline-offset: 3px; }
`;

// where each line of a text begins (and one entry behind the last: its length + 1)
export function lines_of(text) {
  const starts = [0];
  for (let at = text.indexOf('\n'); at >= 0; at = text.indexOf('\n', at + 1)) starts.push(at + 1);
  return starts;
}

// the line an offset is in
export function line_at(starts, offset) {
  let lo = 0, hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= offset) lo = mid; else hi = mid - 1;
  }
  return lo;
}

// what is other between two texts: { from, to, text } -- the stretch of the
// old one that went, and what stands there now. `near`: an offset the
// change is at or before (the caret behind it), to look there first.
export function changed(before, now) {
  const short = Math.min(before.length, now.length);
  let from = 0;
  while (from < short && before.charCodeAt(from) === now.charCodeAt(from)) from++;
  let back = 0;
  while (back < short - from && before.charCodeAt(before.length - 1 - back) === now.charCodeAt(now.length - 1 - back)) back++;
  return { from, to: before.length - back, text: now.slice(from, now.length - back) };
}

export class Surface {
  constructor(root, { on_input = null, on_caret = null, on_key = null, on_point = null, on_hover = null, label = 'Text' } = {}) {
    const doc = root.ownerDocument;
    if (!doc.getElementById('dazy-code-style')) {
      const style = doc.createElement('style');
      style.id = 'dazy-code-style';
      style.textContent = STYLE;
      doc.head.appendChild(style);
    }
    this.root = root;
    root.classList.add('dazy-code');
    this.size = doc.createElement('div');
    this.size.className = 'dazy-code-size';
    this.layer = doc.createElement('div');
    this.layer.className = 'dazy-code-layer';
    this.label = label;
    // the text areas kept, one a text that was shown under a key (see `set`)
    this.areas = new Map();
    this.key = null;
    // what was changed in the text shown, to take back and to take again
    // (see `undo`): the surface's own, a text's by itself
    this.history = { done: [], undone: [] };
    this.replaying = false;
    this.together = null;
    this.last = '';
    this.resting = 0;
    this.on_input = on_input;
    this.on_caret = on_caret;
    this.on_key = on_key;
    this.on_point = on_point;
    this.on_hover = on_hover;
    this.text = '';
    this.starts = [0];
    this.paint = null;
    this.wrong = [];
    this.marked = [];
    this.drawn = '';
    this.wide = 0;
    // the width of a letter: measured, and again when the window's scale is another
    this.pitch = 0;
    this.area = this.#area();
    this.size.appendChild(this.layer);
    this.size.appendChild(this.area);
    root.replaceChildren(this.size);
    this.#measure();
    doc.addEventListener('selectionchange', () => { if (doc.activeElement === this.area) this.#caret(); });
    root.addEventListener('scroll', () => this.draw());
    if (typeof ResizeObserver === 'function') new ResizeObserver(() => { this.#measure(); this.draw(); }).observe(root);
  }

  #caret() {
    const now = `${this.area.selectionStart} ${this.area.selectionEnd}`;
    if (now === this.last) return;
    this.last = now;
    this.on_caret?.(this.area.selectionStart);
  }

  // a text area: the browser's own, with what it takes back
  #area() {
    const area = this.root.ownerDocument.createElement('textarea');
    area.setAttribute('wrap', 'off');
    area.setAttribute('spellcheck', 'false');
    area.setAttribute('autocapitalize', 'off');
    area.setAttribute('autocomplete', 'off');
    area.setAttribute('autocorrect', 'off');
    area.setAttribute('aria-label', this.label);
    area.addEventListener('input', () => { if (area === this.area) this.#typed(); });
    // (taking back is the surface's: the browser's own is one for the whole
    // page, and takes back in a text that is not shown)
    area.addEventListener('beforeinput', event => {
      if (event.inputType !== 'historyUndo' && event.inputType !== 'historyRedo') return;
      event.preventDefault();
      if (area === this.area) { if (event.inputType === 'historyUndo') this.undo(); else this.redo(); }
    });
    area.addEventListener('compositionstart', () => { if (area === this.area && !this.together) this.together = { changes: [], time: Date.now(), typing: false, composed: true }; });
    area.addEventListener('compositionend', () => { if (this.together?.composed) this.#close(); });
    area.addEventListener('keydown', event => {
      const command = event.metaKey || event.ctrlKey, letter = event.key.toLowerCase();
      if (!event.isComposing && command && !event.altKey && (letter === 'z' || letter === 'y' && event.ctrlKey && !event.metaKey)) {
        event.preventDefault();
        if (letter === 'y' || event.shiftKey) this.redo(); else this.undo();
        return;
      }
      if (this.on_key && this.on_key(event)) event.preventDefault();
    });
    for (const what of ['keyup', 'mouseup', 'select', 'focus']) area.addEventListener(what, () => { if (area === this.area) this.#caret(); });
    area.addEventListener('click', event => {
      this.on_point?.({ offset: area.selectionStart, x: event.clientX, y: event.clientY, command: event.metaKey || event.ctrlKey });
    });
    area.addEventListener('mousemove', event => {
      clearTimeout(this.resting);
      if (event.buttons !== 0) return;
      const x = event.clientX, y = event.clientY;
      this.resting = setTimeout(() => { const offset = this.at(x, y); this.on_hover?.(offset < 0 ? null : { offset, x, y }); }, 350);
    });
    area.addEventListener('mouseleave', () => { clearTimeout(this.resting); this.on_hover?.(null); });
    return area;
  }

  #measure() {
    const probe = this.root.ownerDocument.createElement('span');
    probe.className = 'dazy-code-line';
    probe.style.visibility = 'hidden';
    probe.textContent = 'M'.repeat(200);
    this.layer.appendChild(probe);
    const width = probe.getBoundingClientRect().width / 200;
    probe.remove();
    if (width > 0 && width !== this.pitch) { this.pitch = width; this.drawn = ''; }
  }

  // The text is another one. With a `key` (the name of a file) the text
  // area of the text shown before is KEPT under its key, and a text shown
  // again under a key -- the same text -- has what can be taken back of
  // it, its selection and where it was scrolled to: every text has a
  // history of its own, and none is taken back into another. A text that
  // is not what its area held has a new area: nothing of the old one to
  // take back.
  set(text, key = null) {
    const focused = this.root.ownerDocument.activeElement === this.area;
    if (this.together) this.#close();
    if (this.key !== null) this.areas.set(this.key, { area: this.area, top: this.root.scrollTop, left: this.root.scrollLeft, history: this.history });
    const kept = key !== null ? this.areas.get(key) : null;
    const again = kept && kept.area.value === text;
    const area = again ? kept.area : this.#area();
    if (!again) { area.value = text; area.setSelectionRange(0, 0); }
    if (key !== null) {
      // (the one shown last is the last to go: no more than two dozen are kept)
      this.areas.delete(key);
      this.areas.set(key, { area, top: again ? kept.top : 0, left: again ? kept.left : 0, history: null });
      for (const old of this.areas.keys()) { if (this.areas.size <= 24) break; if (old !== key) this.areas.delete(old); }
    }
    if (area !== this.area) { this.area.replaceWith(area); this.area = area; }
    this.key = key;
    this.history = again ? kept.history : { done: [], undone: [] };
    this.last = '';
    this.#taken(text);
    this.root.scrollTop = again ? kept.top : 0;
    this.root.scrollLeft = again ? kept.left : 0;
    if (focused) area.focus({ preventScroll: true });
    this.draw();
  }

  #taken(text) {
    this.text = text;
    this.starts = lines_of(text);
    let wide = 0;
    for (let i = 0; i < this.starts.length; i++) {
      const length = (i + 1 < this.starts.length ? this.starts[i + 1] - 1 : text.length) - this.starts[i];
      if (length > wide) wide = length;
    }
    this.wide = wide;
    this.size.style.height = this.starts.length * LINE + 2 * LINE + 'px';
    // (wide enough for its longest line, tabs counted as wide as they can be)
    this.size.style.width = Math.ceil((wide + 8) * (this.pitch || 8) * 1.02) + 2 * PAD + 'px';
    this.drawn = '';
  }

  #typed() {
    const now = this.area.value;
    if (now === this.text) return;
    const change = changed(this.text, now);
    // (among its like a letter came in, or went, where the caret is: a
    // line end typed at the end of a line is that line's, and is taken
    // back to there)
    const caret = this.area.selectionStart, came = change.text.length, went = change.to - change.from;
    if (went === 0 && came > 0) {
      const p = caret - came;
      if (p >= 0 && p < change.from && now.slice(p, change.from) === now.slice(p + came, change.from + came)) { change.from = change.to = p; change.text = now.slice(p, p + came); }
    } else if (came === 0 && went > 0 && caret < change.from && this.text.slice(caret, change.from) === this.text.slice(caret + went, change.from + went)) {
      change.from = caret;
      change.to = caret + went;
    }
    // (the line the change begins in, and how many line ends went with it)
    const gone = this.text.slice(change.from, change.to);
    change.line = line_at(this.starts, change.from);
    change.went = gone.split('\n').length - 1;
    // (taken back or taken again: not typed)
    change.again = this.replaying;
    if (!this.replaying) this.#record({ from: change.from, gone, text: change.text });
    this.#taken(now);
    this.on_input?.(change);
    this.draw();
  }

  // ---- what is taken back ---------------------------------------------------------

  // A change that is taken back by itself, or with the one before it: the
  // letters of a word typed one after the other within a moment are one
  // step, and so are letters erased one after the other.
  #record(c) {
    const h = this.history, now = Date.now();
    h.undone.length = 0;
    if (this.together) { this.together.changes.push(c); return; }
    const last = h.done[h.done.length - 1];
    if (last && last.typing && now - last.time < 1200) {
      const p = last.changes[0];
      if (c.gone === '' && p.gone === '' && p.text !== '' && c.text.length === 1 && c.text !== '\n' && c.from === p.from + p.text.length && !(/\s/.test(p.text[p.text.length - 1]) && !/\s/.test(c.text))) {
        p.text += c.text;
        last.time = now;
        return;
      }
      if (c.text === '' && p.text === '' && c.gone.length === 1 && (c.from + 1 === p.from || c.from === p.from)) {
        p.gone = c.from === p.from ? p.gone + c.gone : c.gone + p.gone;
        p.from = c.from;
        last.time = now;
        return;
      }
    }
    h.done.push({ changes: [c], time: now, typing: c.text.length === 1 && c.gone === '' && c.text !== '\n' || c.text === '' && c.gone.length === 1 });
    if (h.done.length > 5000) h.done.shift();
  }

  #close() {
    const step = this.together;
    this.together = null;
    if (step && step.changes.length > 0) this.history.done.push(step);
  }

  // What `change` puts into the text is ONE step to take back.
  group(change) {
    if (this.together) { change(); return; }
    this.together = { changes: [], time: Date.now(), typing: false };
    try { change(); } finally { this.#close(); }
  }

  // What `change` puts into the text is taken back WITH the step before it
  // (the white space of a line with the line end that began it).
  join(change) {
    const last = this.together ? null : this.history.done.pop();
    if (!last) { this.group(change); return; }
    this.together = { changes: last.changes, time: last.time, typing: false };
    try { change(); } finally { this.#close(); }
  }

  // The last change taken back, and taken again: true where there was one.
  // What comes back is selected; `on_input` is told as of any change.
  undo() {
    if (this.together) this.#close();
    const step = this.history.done.pop();
    if (!step) return false;
    this.history.undone.push(step);
    let shown = null;
    this.replaying = true;
    try {
      for (let i = step.changes.length - 1; i >= 0; i--) {
        const c = step.changes[i];
        this.area.setRangeText(c.gone, c.from, c.from + c.text.length, 'end');
        shown = [c.from, c.from + c.gone.length];
        this.#typed();
      }
    } finally { this.replaying = false; }
    if (shown) this.go(shown[0], shown[1]);
    return true;
  }

  redo() {
    if (this.together) this.#close();
    const step = this.history.undone.pop();
    if (!step) return false;
    this.history.done.push(step);
    let shown = null;
    this.replaying = true;
    try {
      for (const c of step.changes) {
        this.area.setRangeText(c.text, c.from, c.from + c.gone.length, 'end');
        shown = c.from + c.text.length;
        this.#typed();
      }
    } finally { this.replaying = false; }
    if (shown !== null) this.go(shown, shown);
    return true;
  }

  // A part of the text replaced as if it were typed: it is taken back as
  // what was typed is. The caret stands behind what came in, or where
  // `caret` says (an offset in the text as it is then); with `keep` the
  // selection stays where it is in the text.
  put(from, to, text, caret = -1, keep = false) {
    this.area.setRangeText(text, from, to, keep ? 'preserve' : 'end');
    if (caret >= 0) this.area.setSelectionRange(caret, caret);
    this.#typed();
  }

  get caret() { return this.area.selectionStart; }
  get selection() { return [this.area.selectionStart, this.area.selectionEnd]; }
  focus() { this.area.focus({ preventScroll: true }); }

  // the column on the screen of a place in a line: a tab goes to the next
  // multiple of eight
  #column(line, character) {
    const from = this.starts[line];
    let column = 0;
    for (let i = 0; i < character; i++) column = this.text.charCodeAt(from + i) === 9 ? column + TAB - column % TAB : column + 1;
    return column;
  }

  // where an offset is in the window: the left edge of its letter, the
  // top of its line
  place(offset) {
    const line = line_at(this.starts, offset), box = this.size.getBoundingClientRect();
    return { x: box.left + PAD + this.#column(line, offset - this.starts[line]) * this.pitch, y: box.top + line * LINE, height: LINE };
  }

  // the offset of the letter at a point of the window; -1 where no letter is
  at(x, y) {
    const box = this.size.getBoundingClientRect();
    const line = Math.floor((y - box.top) / LINE);
    if (line < 0 || line >= this.starts.length) return -1;
    const from = this.starts[line], end = line + 1 < this.starts.length ? this.starts[line + 1] - 1 : this.text.length;
    const wanted = (x - box.left - PAD) / this.pitch;
    if (wanted < 0) return -1;
    let column = 0;
    for (let i = from; i < end; i++) {
      const next = this.text.charCodeAt(i) === 9 ? column + TAB - column % TAB : column + 1;
      if (wanted < next) return i;
      column = next;
    }
    return -1;
  }

  // the selection, and the caret in sight (a third of the window from its edges where it was out of it)
  go(from, to = from) {
    this.area.focus({ preventScroll: true });
    this.area.setSelectionRange(from, to);
    const line = line_at(this.starts, from), top = line * LINE, left = this.#column(line, from - this.starts[line]) * this.pitch;
    const r = this.root;
    if (top < r.scrollTop || top + LINE > r.scrollTop + r.clientHeight) r.scrollTop = Math.max(0, top - Math.floor(r.clientHeight / 3));
    if (left < r.scrollLeft || left + 40 > r.scrollLeft + r.clientWidth) r.scrollLeft = Math.max(0, left - Math.floor(r.clientWidth / 3));
    this.draw();
    this.on_caret?.(from);
  }

  // The lines in sight, in their colours. What a line is made of is kept
  // while nothing it is made of changed (`again`: all of them anew).
  draw(again = false) {
    if (again) this.drawn = '';
    const r = this.root;
    const first = Math.max(0, Math.floor(r.scrollTop / LINE) - 10);
    const last = Math.min(this.starts.length - 1, Math.ceil((r.scrollTop + (r.clientHeight || 600)) / LINE) + 10);
    const key = `${first} ${last}`;
    if (key === this.drawn) return;
    this.drawn = key;
    const doc = r.ownerDocument, made = [];
    const from = this.starts[first], to = last + 1 < this.starts.length ? this.starts[last + 1] : this.text.length + 1;
    const wrong = this.wrong.filter(w => w.to > from && w.from < to), marked = this.marked.filter(m => m.to > from && m.from < to);
    for (let line = first; line <= last; line++) {
      const start = this.starts[line], end = line + 1 < this.starts.length ? this.starts[line + 1] - 1 : this.text.length;
      const text = this.text.slice(start, end);
      for (const m of marked) {
        if (m.to <= start || m.from > end) continue;
        const a = Math.max(m.from, start) - start, b = Math.min(m.to, end) - start;
        const under = doc.createElement('div');
        under.className = 'dazy-code-under';
        under.style.top = line * LINE + 'px';
        under.style.left = PAD + this.#column(line, a) * this.pitch + 'px';
        under.style.width = Math.max(2, (this.#column(line, b) - this.#column(line, a)) * this.pitch) + 'px';
        made.push(under);
      }
      const row = doc.createElement('div');
      row.className = 'dazy-code-line';
      row.style.top = line * LINE + 'px';
      // the stretches of the line: where a colour or an underline begins or ends
      const colours = this.paint ? this.paint(line) : [];
      const under = wrong.filter(w => w.to > start && w.from <= end).map(w => ({ from: Math.max(0, w.from - start), to: Math.max(Math.min(w.to, end) - start, Math.max(0, w.from - start) + 1), severity: w.severity }));
      const cuts = new Set([0, text.length]);
      for (const c of colours) { cuts.add(Math.min(c.from, text.length)); cuts.add(Math.min(c.to, text.length)); }
      for (const u of under) { cuts.add(Math.min(u.from, text.length)); cuts.add(Math.min(u.to, text.length)); }
      const at = [...cuts].sort((a, b) => a - b);
      for (let i = 0; i + 1 < at.length; i++) {
        const a = at[i], b = at[i + 1];
        const colour = colours.find(c => c.from <= a && c.to >= b), flaw = under.filter(u => u.from <= a && u.to >= b).sort((p, q) => p.severity - q.severity)[0];
        if (!colour && !flaw) { row.appendChild(doc.createTextNode(text.slice(a, b))); continue; }
        const span = doc.createElement('span');
        span.className = [colour ? `k-${colour.kind}` : '', colour && colour.declared ? 'm-declaration' : '', flaw ? `w-${flaw.severity}` : ''].filter(c => c).join(' ');
        span.textContent = text.slice(a, b);
        row.appendChild(span);
      }
      // (a flaw at the end of a line, behind its last letter)
      if (under.some(u => u.from >= text.length)) {
        const span = doc.createElement('span');
        span.className = `w-${under.find(u => u.from >= text.length).severity}`;
        span.textContent = ' ';
        row.appendChild(span);
      }
      made.push(row);
    }
    this.layer.replaceChildren(...made);
  }
}
