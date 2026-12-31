// web/code.mjs -- a text of code on a screen: a text area, and under it the
// same text in its colours.
//
// THE TEXT AREA IS THE EDITOR. The caret, the selection, typing in any
// input method, the clipboard, a screen reader: the browser's, for a text
// of any length. (Taking back and again is the surface's own: `undo`,
// `redo`.) Its letters are not seen -- they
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
//
// LINES FOLDED AWAY are not in the text area: it holds the text that is
// SHOWN, and the surface keeps the text that IS (`text`, `starts`) and
// which whole lines of it are away (`folds`). Every offset a caller gives
// or is given is one of the text that is -- the caret, a change told, a
// place, what is wrong and what is marked; where the text area counts
// otherwise is the surface's own affair. The line before lines folded away
// says so behind its end, and whoever sets `foldable` (the first and the
// last line of what can be folded) gets a mark before each such line to
// fold and unfold it with:
//
//   surface.foldable = new Map([[first, last], ...]);    // lines of the text, from 0
//   surface.fold(first); surface.unfold(first); surface.unfold_all();
//   surface.fold_all([[first, last], ...]);
//   surface.badges = new Map([[line, [{ kind, text, title }]]]);   // words behind the end of a line
//   on_badge: ({ line, kind }) => ...           // one of them clicked
//   on_fold: () => ...                          // what is folded is another
//   on_history: ({ again, changes }) => ...     // a step was taken back, or again
//
// What is typed where lines are folded away: in the line before them it is
// typed into that line, and they stay away; a line end typed or erased
// there, a selection erased that reaches into them, a change put into
// them and a jump into them (`go`) bring them back first -- but a
// selection over ALL of them that is erased or typed over takes them with
// it, as it takes what is seen.
const LINE = 19, FONT = '13px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', GUTTER = 14, PAD = 6 + GUTTER, TAB = 8;
// (the room before the text of a line: the marks of what can be folded, and a little air)
export const BEFORE = PAD;

const STYLE = `
.dazy-code { position: relative; overflow: auto; background: #fff; font: ${FONT}; line-height: ${LINE}px; font-variant-ligatures: none; tab-size: ${TAB}; }
.dazy-code-size { position: relative; min-width: 100%; min-height: 100%; }
.dazy-code-layer { position: absolute; left: 0; top: 0; right: 0; bottom: 0; pointer-events: none; }
.dazy-code-line { position: absolute; left: ${PAD}px; height: ${LINE}px; white-space: pre; color: #24292f; }
.dazy-code-under { position: absolute; height: ${LINE}px; background: #fff3b0; }
.dazy-code-under.u-found { background: #ffd9a8; }
.dazy-code-under.u-here { background: #ffb366; }
.dazy-code-under.u-pair { background: #dbe9ff; outline: 1px solid #6a9bea; outline-offset: -1px; }
.dazy-code-fold { position: absolute; left: 1px; width: ${GUTTER}px; height: ${LINE}px; text-align: center; color: #6e7781; font: 12px system-ui, sans-serif; line-height: ${LINE}px; }
.dazy-code-fold.away { color: #24292f; }
.dazy-code-badge { margin-left: 8px; padding: 0 5px; border-radius: 3px; background: #eaeef2; color: #57606a; font: 11px system-ui, sans-serif; }
.dazy-code-badge.b-fix { background: #fff8c5; color: #7d4e00; }
.dazy-code-badge.b-w-1 { background: #ffebe9; color: #cf222e; }
.dazy-code-badge.b-w-2 { background: #fff8c5; color: #9a6700; }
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

// The parenthesis that belongs to the one at a place, or before it: [at,
// its partner], null where no parenthesis is there or it has none. What
// stands in a string or behind a semicolon is no parenthesis.
export function pair_at(text, at) {
  const here = text[at] === '(' || text[at] === ')' ? at : at > 0 && (text[at - 1] === '(' || text[at - 1] === ')') ? at - 1 : -1;
  if (here < 0) return null;
  const open = [];
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c === 34) { for (i++; i < text.length && text.charCodeAt(i) !== 34; i++) if (text.charCodeAt(i) === 92) i++; continue; }
    if (c === 59) { const end = text.indexOf('\n', i); i = end < 0 ? text.length : end; continue; }
    // (a character named by its sign: #\( is none)
    if (c === 35 && text.charCodeAt(i + 1) === 92) { i += 2; continue; }
    if (c === 40) open.push(i);
    else if (c === 41) {
      const from = open.pop();
      if (from === undefined) { if (i === here) return null; continue; }
      if (i === here || from === here) return [here, i === here ? from : i];
    }
    if (i > here && open.indexOf(here) < 0 && text[here] === '(') return null;
  }
  return null;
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
  constructor(root, { on_input = null, on_caret = null, on_key = null, on_point = null, on_hover = null, on_badge = null, on_fold = null, on_history = null, label = 'Text' } = {}) {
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
    this.on_badge = on_badge;
    this.on_fold = on_fold;
    this.on_history = on_history;
    this.text = '';
    this.starts = [0];
    // the lines folded away: [{ from, to }], offsets of the text, each
    // whole lines, in their order -- and the text that is shown without
    // them, which is what the text area holds
    this.folds = [];
    this.shown = '';
    this.shown_starts = [0];
    this.foldable = new Map();
    this.badges = new Map();
    this.badged = [];
    this.erasing = '';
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
    this.on_caret?.(this.caret);
  }

  // ---- lines folded away ---------------------------------------------------------

  // the offset in the text of an offset in what is shown (where lines are
  // away before it: behind them), and back (of a place that is away: where
  // the line behind them begins)
  #inner(shown) {
    let at = shown;
    for (const f of this.folds) { if (at < f.from) break; at += f.to - f.from; }
    return at;
  }
  #outer(at) {
    let shown = at;
    for (const f of this.folds) {
      if (at >= f.to) { shown -= f.to - f.from; continue; }
      if (at > f.from) shown -= at - f.from;
      break;
    }
    return shown;
  }
  #view() {
    if (this.folds.length === 0) return this.text;
    let out = '', at = 0;
    for (const f of this.folds) { out += this.text.slice(at, f.from); at = f.to; }
    return out + this.text.slice(at);
  }
  // what is shown made anew of the text and what is folded; the selection
  // at `from`..`to` of the text
  #reshow(from, to = from) {
    const view = this.#view();
    if (this.area.value !== view) this.area.value = view;
    this.shown = view;
    this.shown_starts = this.folds.length === 0 ? this.starts : lines_of(view);
    this.area.setSelectionRange(this.#outer(from), this.#outer(to));
    this.#sized();
    this.drawn = '';
  }
  // the fold that hides a place, or begins behind the line a place is in
  #fold_at(at) { return this.folds.find(f => at >= f.from && at < f.to) ?? null; }
  // The folds a change reaches -- from..to of the text is `text` then --:
  // the line end before lines that are away, something of them, or a line
  // end put right before them.
  #reached(from, to, text) { return this.folds.filter(f => to > f.from - 1 && from < f.to || to === f.from - 1 && text.includes('\n')); }
  // lines folded away among `folds`: the folds then (what was folded in
  // them is folded with them; a fold whose own line goes away is none)
  #folded(folds, first, last) {
    if (!(last > first) || last + 1 >= this.starts.length) return null;
    const from = this.starts[first + 1], to = this.starts[last + 1];
    if (folds.some(f => f.from <= from && f.to >= to || this.starts[first] >= f.from && this.starts[first] < f.to)) return null;
    return [...folds.filter(f => f.to <= from || f.from > to), { from, to }].sort((p, q) => p.from - q.from);
  }

  // The lines behind line `first` up to line `last` folded away (lines of
  // the text, from 0). False where there is nothing to fold, or the last
  // of them is the end of a text that does not end with a line.
  fold(first, last = this.foldable.get(first)) {
    const folds = last === undefined ? null : this.#folded(this.folds, first, last);
    if (!folds) return false;
    if (this.together) this.#close();
    const [a, b] = this.selection;
    this.folds = folds;
    // (the caret in what goes: to the end of the line before it)
    const inside = at => { const f = this.#fold_at(at); return f ? f.from - 1 : at; };
    this.#reshow(inside(a), inside(b));
    this.draw();
    this.on_fold?.();
    return true;
  }
  // What is folded behind line `first` brought back (without a line: all
  // that is folded). True where something was.
  unfold(first = -1) {
    const before = this.folds.length;
    if (before === 0) return false;
    const [a, b] = this.selection;
    this.folds = first < 0 ? [] : this.folds.filter(f => f.from !== this.starts[first + 1]);
    if (this.folds.length === before) return false;
    this.#reshow(a, b);
    this.draw();
    this.on_fold?.();
    return true;
  }
  unfold_all() { return this.unfold(-1); }
  // several at once: [[first, last], ...]; answers how many are folded then
  fold_all(ranges) {
    if (this.together) this.#close();
    const [a, b] = this.selection;
    // (the outer ones first: what is in them is folded with them)
    for (const [first, last] of [...ranges].sort((p, q) => p[0] - q[0] || q[1] - p[1])) this.folds = this.#folded(this.folds, first, last) ?? this.folds;
    const inside = at => { const f = this.#fold_at(at); return f ? f.from - 1 : at; };
    this.#reshow(inside(a), inside(b));
    this.draw();
    this.on_fold?.();
    return this.folds.length;
  }
  // the lines behind which lines are folded away
  get folded() { return this.folds.map(f => line_at(this.starts, f.from) - 1); }
  // what is folded where a place is brought back; true where something was
  #open(...places) {
    const before = this.folds.length;
    this.folds = this.folds.filter(f => !places.some(at => at >= f.from && at < f.to));
    return this.folds.length !== before;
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
      // (which way a key erases: the line end before lines folded away is two)
      this.erasing = event.inputType ?? '';
      if (event.inputType !== 'historyUndo' && event.inputType !== 'historyRedo') return;
      event.preventDefault();
      if (area === this.area) { if (event.inputType === 'historyUndo') this.undo(); else this.redo(); }
    });
    // (what is selected over lines folded away is copied with them, and cut with them)
    for (const what of ['copy', 'cut']) area.addEventListener(what, event => {
      if (area !== this.area || this.folds.length === 0 || !event.clipboardData) return;
      const [from, to] = this.selection;
      if (from === to || !this.folds.some(f => from < f.to && to > f.from)) return;
      event.preventDefault();
      event.clipboardData.setData('text/plain', this.text.slice(from, to));
      if (what === 'cut' && !area.readOnly) this.put(from, to, '');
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
    // (a mark before a line, or a word behind its end: not a place for the caret)
    area.addEventListener('mousedown', event => {
      if (area !== this.area || event.button > 0) return;
      const hit = this.#marked_at(event.clientX, event.clientY);
      if (!hit) return;
      event.preventDefault();
      if (hit.kind === 'fold') { if (!this.unfold(hit.line)) this.fold(hit.line); } else this.on_badge?.(hit);
    });
    area.addEventListener('click', event => {
      if (this.#marked_at(event.clientX, event.clientY)) return;
      this.on_point?.({ offset: this.caret, x: event.clientX, y: event.clientY, command: event.metaKey || event.ctrlKey });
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
    if (this.key !== null) this.areas.set(this.key, { area: this.area, top: this.root.scrollTop, left: this.root.scrollLeft, history: this.history, text: this.text, folds: this.folds, selection: this.selection });
    const kept = key !== null ? this.areas.get(key) : null;
    const again = kept && kept.text === text;
    const area = again ? kept.area : this.#area();
    if (key !== null) {
      // (the one shown last is the last to go: no more than two dozen are kept)
      this.areas.delete(key);
      this.areas.set(key, { area, top: again ? kept.top : 0, left: again ? kept.left : 0, history: null, text, folds: [], selection: [0, 0] });
      for (const old of this.areas.keys()) { if (this.areas.size <= 24) break; if (old !== key) this.areas.delete(old); }
    }
    if (area !== this.area) { this.area.replaceWith(area); this.area = area; }
    this.key = key;
    this.history = again ? kept.history : { done: [], undone: [] };
    this.last = '';
    this.folds = again ? kept.folds : [];
    this.foldable = new Map();
    this.badges = new Map();
    this.#taken(text);
    // (the text area holds what is shown of it: what it held, or that made anew)
    this.#reshow(...(again ? kept.selection : [0, 0]));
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
    this.drawn = '';
  }
  #sized() {
    this.size.style.height = this.shown_starts.length * LINE + 2 * LINE + 'px';
    // (wide enough for its longest line, tabs counted as wide as they can be)
    this.size.style.width = Math.ceil((this.wide + 8) * (this.pitch || 8) * 1.02) + 2 * PAD + 'px';
  }

  // A text that is NOT shown is changed, as if it had been typed there:
  // `changes` [{ from, to, text }], each of the text as the one before it
  // left it, are one step to take back when the text is shown under its
  // key. `text`: the text as it is before them. Answers the text then.
  change_kept(key, text, changes) {
    // (the text that is shown: put in, as one step)
    if (key === this.key) { this.group(() => { for (const c of changes) this.put(c.from, c.to, c.text, -1, true); }); return this.text; }
    let kept = this.areas.get(key);
    if (!kept || kept.text !== text) kept = { area: this.#area(), top: 0, left: 0, history: { done: [], undone: [] }, text, folds: [], selection: [0, 0] };
    const step = { changes: [], time: Date.now(), typing: false };
    let now = text;
    for (const c of changes) {
      step.changes.push({ from: c.from, gone: now.slice(c.from, c.to), text: c.text });
      now = now.slice(0, c.from) + c.text + now.slice(c.to);
    }
    if (now === text) return text;
    kept.history.done.push(step);
    kept.history.undone.length = 0;
    // (what was folded in it is brought back: its lines are others)
    kept.text = now;
    kept.folds = [];
    kept.area.value = now;
    const last = step.changes[step.changes.length - 1];
    kept.selection = [last.from, last.from + last.text.length];
    this.areas.delete(key);
    // (not the last shown: it goes before the others where too many are kept)
    this.areas = new Map([[key, kept], ...this.areas]);
    return now;
  }
  // whether a text kept under a key has something to take back
  kept_history(key) { return key === this.key ? this.history : this.areas.get(key)?.history ?? null; }

  #typed() {
    const now = this.area.value;
    if (now === this.shown) return;
    // (the change in what is shown)
    const change = changed(this.shown, now);
    // (among its like a letter came in, or went, where the caret is: a
    // line end typed at the end of a line is that line's, and is taken
    // back to there)
    const caret = this.area.selectionStart, came = change.text.length, went = change.to - change.from;
    if (went === 0 && came > 0) {
      const p = caret - came;
      if (p >= 0 && p < change.from && now.slice(p, change.from) === now.slice(p + came, change.from + came)) { change.from = change.to = p; change.text = now.slice(p, p + came); }
    } else if (came === 0 && went > 0 && caret < change.from && this.shown.slice(caret, change.from) === this.shown.slice(caret + went, change.from + went)) {
      change.from = caret;
      change.to = caret + went;
    }
    // (... and in the text: where lines are folded away the two differ)
    let refold = false;
    if (this.folds.length > 0) {
      const shown_from = change.from;
      let from = this.#inner(change.from), to = went === 0 ? this.#inner(change.from) : this.#inner(change.to);
      // the one line end before lines folded away, erased by a key: the
      // line end the key stood at -- behind the line before them, or before
      // the line behind them
      const before = went === 1 && came === 0 ? this.folds.find(f => from === f.from - 1 && to === f.to) : null;
      if (before) { if (this.erasing === 'deleteContentBackward') { from = before.to - 1; to = before.to; } else to = from + 1; }
      // What the change reaches comes back: the line end before lines that
      // are away, something of them, or a line end put right before them.
      // (A selection over all of them took them with it: they are gone.)
      const reached = before ? [before, ...this.#reached(from, to, '')] : this.#reached(from, to, change.text);
      if (reached.length > 0) { this.folds = this.folds.filter(f => !reached.includes(f)); refold = true; }
      const by = change.text.length - (to - from);
      for (const f of this.folds) if (f.from > from) { f.from += by; f.to += by; }
      change.from = from;
      change.to = to;
      change.caret = from + Math.max(0, caret - shown_from);
    }
    // (the line the change begins in, and how many line ends went with it)
    const gone = this.text.slice(change.from, change.to);
    change.line = line_at(this.starts, change.from);
    change.went = gone.split('\n').length - 1;
    // (taken back or taken again: not typed)
    change.again = this.replaying;
    if (!this.replaying) this.#record({ from: change.from, gone, text: change.text });
    this.#taken(this.text.slice(0, change.from) + change.text + this.text.slice(change.to));
    if (refold) this.#reshow(Math.min(change.caret, this.text.length));
    else {
      this.shown = now;
      this.shown_starts = this.folds.length === 0 ? this.starts : lines_of(now);
      this.#sized();
    }
    delete change.caret;
    this.erasing = '';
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
      // (what was typed over a selection goes on as typing: the letters
      // behind the first are one step with it and with what went)
      if (c.gone === '' && p.text !== '' && c.text.length === 1 && c.text !== '\n' && c.from === p.from + p.text.length && !(/\s/.test(p.text[p.text.length - 1]) && !/\s/.test(c.text))) {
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
    h.done.push({ changes: [c], time: now, typing: c.text.length === 1 && c.text !== '\n' || c.text === '' && c.gone.length === 1 });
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
        this.#apply(c.from, c.from + c.text.length, c.gone, 'end');
        shown = [c.from, c.from + c.gone.length];
      }
    } finally { this.replaying = false; }
    if (shown) this.go(shown[0], shown[1]);
    this.on_history?.({ again: false, changes: step.changes });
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
        this.#apply(c.from, c.from + c.gone.length, c.text, 'end');
        shown = c.from + c.text.length;
      }
    } finally { this.replaying = false; }
    if (shown !== null) this.go(shown, shown);
    this.on_history?.({ again: true, changes: step.changes });
    return true;
  }

  // A part of the text replaced as if it were typed: it is taken back as
  // what was typed is. The caret stands behind what came in, or where
  // `caret` says (an offset in the text as it is then); with `keep` the
  // selection stays where it is in the text.
  put(from, to, text, caret = -1, keep = false) {
    this.#apply(from, to, text, keep ? 'preserve' : 'end');
    if (caret >= 0) { if (this.#open(caret)) this.#reshow(caret); else this.area.setSelectionRange(this.#outer(caret), this.#outer(caret)); }
  }
  // a part of the text replaced: lines folded away that it reaches come back first
  #apply(from, to, text, mode) {
    if (this.folds.length > 0) {
      const reached = this.#reached(from, to, text);
      if (reached.length > 0) { const [a, b] = this.selection; this.folds = this.folds.filter(f => !reached.includes(f)); this.#reshow(a, b); }
    }
    this.erasing = '';
    this.area.setRangeText(text, this.#outer(from), this.#outer(to), mode);
    this.#typed();
  }
  // what the last step that can be taken back, or taken again, changed:
  // { from, gone, text } of its first change and how many it has; null
  // without one
  step(again = false) {
    // (asked while several changes are put in as one: those so far -- nothing is closed by a question)
    const list = again ? this.history.undone : this.history.done, step = !again && this.together?.changes.length > 0 ? this.together : list[list.length - 1];
    return step ? { ...step.changes[0], changes: step.changes.length } : null;
  }

  get caret() { return this.#inner(this.area.selectionStart); }
  get selection() { return [this.#inner(this.area.selectionStart), this.#inner(this.area.selectionEnd)]; }
  focus() { this.area.focus({ preventScroll: true }); }

  // the column on the screen of a place in a line: a tab goes to the next
  // multiple of eight
  #column(line, character) {
    const from = this.starts[line];
    let column = 0;
    for (let i = 0; i < character; i++) column = this.text.charCodeAt(from + i) === 9 ? column + TAB - column % TAB : column + 1;
    return column;
  }

  // the line of what is shown a line of the text is, and back (a line
  // folded away: the line before what is away)
  #row(line) { return this.folds.length === 0 ? line : line_at(this.shown_starts, this.#outer(this.starts[line])) - (this.#fold_at(this.starts[line]) ? 1 : 0); }
  #line(row) { return this.folds.length === 0 ? row : line_at(this.starts, this.#inner(this.shown_starts[row])); }

  // where an offset is in the window: the left edge of its letter, the
  // top of its line (of a place folded away: the end of the line before)
  place(offset) {
    const away = this.#fold_at(offset);
    if (away) offset = away.from - 1;
    const line = line_at(this.starts, offset), box = this.size.getBoundingClientRect();
    return { x: box.left + PAD + this.#column(line, offset - this.starts[line]) * this.pitch, y: box.top + this.#row(line) * LINE, height: LINE };
  }

  // the offset of the letter at a point of the window; -1 where no letter is
  at(x, y) {
    const box = this.size.getBoundingClientRect();
    const row = Math.floor((y - box.top) / LINE);
    if (row < 0 || row >= this.shown_starts.length) return -1;
    const line = this.#line(row);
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

  // the mark before a line, or the word behind its end, at a point of the
  // window: { line, kind } -- 'fold' for the mark of what can be folded
  #marked_at(x, y) {
    const box = this.size.getBoundingClientRect();
    const row = Math.floor((y - box.top) / LINE);
    if (row < 0 || row >= this.shown_starts.length) return null;
    const line = this.#line(row);
    if (x - box.left < GUTTER + 2) return this.foldable.has(line) || this.folds.some(f => f.from === this.starts[line + 1]) ? { line, kind: 'fold' } : null;
    for (const b of this.badged) {
      if (b.line !== line) continue;
      const r = b.element.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return { line, kind: b.kind };
    }
    return null;
  }

  // the selection, and the caret in sight (a third of the window from its
  // edges where it was out of it); lines folded away that it is in come back
  go(from, to = from) {
    this.area.focus({ preventScroll: true });
    if (this.#open(from, to)) { this.#reshow(from, to); this.on_fold?.(); } else this.area.setSelectionRange(this.#outer(from), this.#outer(to));
    const line = line_at(this.starts, from), top = this.#row(line) * LINE, left = this.#column(line, from - this.starts[line]) * this.pitch;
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
    const last = Math.min(this.shown_starts.length - 1, Math.ceil((r.scrollTop + (r.clientHeight || 600)) / LINE) + 10);
    const key = `${first} ${last}`;
    if (key === this.drawn) return;
    this.drawn = key;
    const doc = r.ownerDocument, made = [];
    this.badged = [];
    const from = this.starts[this.#line(first)], last_line = this.#line(last), to = last_line + 1 < this.starts.length ? this.starts[last_line + 1] : this.text.length + 1;
    const wrong = this.wrong.filter(w => w.to > from && w.from < to), marked = this.marked.filter(m => m.to > from && m.from < to);
    for (let at = first; at <= last; at++) {
      const line = this.#line(at);
      const start = this.starts[line], end = line + 1 < this.starts.length ? this.starts[line + 1] - 1 : this.text.length;
      const text = this.text.slice(start, end);
      for (const m of marked) {
        if (m.to <= start || m.from > end) continue;
        const a = Math.max(m.from, start) - start, b = Math.min(m.to, end) - start;
        const under = doc.createElement('div');
        under.className = 'dazy-code-under' + (m.kind ? ` u-${m.kind}` : '');
        under.style.top = at * LINE + 'px';
        under.style.left = PAD + this.#column(line, a) * this.pitch + 'px';
        under.style.width = Math.max(2, (this.#column(line, b) - this.#column(line, a)) * this.pitch) + 'px';
        made.push(under);
      }
      // (the mark of what can be folded behind this line, and of what is)
      const away = this.folds.find(f => f.from === end + 1);
      if (away || this.foldable.has(line)) {
        const mark = doc.createElement('div');
        mark.className = 'dazy-code-fold' + (away ? ' away' : '');
        mark.style.top = at * LINE + 'px';
        mark.textContent = away ? '\u25B8' : '\u25BE';
        made.push(mark);
      }
      const row = doc.createElement('div');
      row.className = 'dazy-code-line';
      row.style.top = at * LINE + 'px';
      // the stretches of the line: where a colour or an underline begins or ends
      const colours = this.paint ? this.paint(line) : [];
      const under = wrong.filter(w => w.to > start && w.from <= end).map(w => ({ from: Math.max(0, w.from - start), to: Math.max(Math.min(w.to, end) - start, Math.max(0, w.from - start) + 1), severity: w.severity }));
      const cuts = new Set([0, text.length]);
      for (const c of colours) { cuts.add(Math.min(c.from, text.length)); cuts.add(Math.min(c.to, text.length)); }
      for (const u of under) { cuts.add(Math.min(u.from, text.length)); cuts.add(Math.min(u.to, text.length)); }
      const stops = [...cuts].sort((a, b) => a - b);
      for (let i = 0; i + 1 < stops.length; i++) {
        const a = stops[i], b = stops[i + 1];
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
      // the words behind the end of the line: how many lines are away
      // behind it (as heavy as the worst that is wrong in them), and what
      // its owner says of it
      const words = [];
      if (away) {
        const lines = line_at(this.starts, away.to) - line - 1, worst = this.wrong.filter(w => w.to > away.from && w.from < away.to).reduce((s, w) => Math.min(s, w.severity), 9);
        words.push({ kind: 'fold', text: `\u22EF ${lines} line${lines === 1 ? '' : 's'}`, title: '', flaw: worst <= 2 ? worst : 0 });
      }
      for (const b of this.badges.get(line) ?? []) words.push(b);
      for (const b of words) {
        const span = doc.createElement('span');
        span.className = `dazy-code-badge b-${b.kind}${b.flaw ? ` b-w-${b.flaw}` : ''}`;
        span.textContent = b.text;
        if (b.title) span.title = b.title;
        row.appendChild(span);
        this.badged.push({ line, kind: b.kind, element: span });
      }
      made.push(row);
    }
    this.layer.replaceChildren(...made);
  }
}
