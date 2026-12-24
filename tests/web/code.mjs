// tests/web/code.mjs -- the text surface a stylesheet is edited on, without
// a browser: what it tells of a change, what it takes back, and what it
// draws.
//
//   node code.mjs <core-dir>
//
// The surface is a text area of the browser over a layer of coloured text;
// here the text area is the stand-in of tests/web/elements.mjs with what a
// surface asks beyond it. Held: a change said as the one stretch that is
// another; the letters of a word one step to take back, a pause or another
// place a new one; several changes put as one step, the white space of a
// line with its line end; every text with a history of its own, kept while
// another is shown, and none where the text is another than it was -- and,
// through 4000 changes drawn by chance in three texts, that what the
// surface told is the text it has, that all taken back is the text it
// began with and all taken again the text it ended with; the lines in
// their colours, cut where a colour or a flaw begins, and a place on the
// screen with tabs counted.
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Element } from './elements.mjs';

const core_dir = resolve(process.argv[2] ?? '');
if (!process.argv[2]) {
  console.log('usage: node code.mjs <core-dir>');
  process.exit(2);
}
const { Surface, changed, lines_of, line_at, BEFORE } = await import(pathToFileURL(join(core_dir, 'code.mjs')).href);

const failures = [];
let checks = 0, failed = 0;
const check = (held, text, detail) => { checks++; if (!held) { failed++; if (failures.length < 14) failures.push(text + (detail !== undefined ? ': ' + JSON.stringify(detail).slice(0, 400) : '')); } };

// ---- the stand-in: what a surface asks of its elements ---------------------------------------
class Part extends Element {
  constructor(tag, doc) {
    super(tag);
    this.ownerDocument = doc;
    this.classes = new Set();
    this.classList = { add: c => this.classes.add(c), remove: c => this.classes.delete(c) };
    this.scrollTop = 0; this.scrollLeft = 0; this.clientHeight = 190; this.clientWidth = 600;
  }
  setRangeText(text, from, to, mode = 'preserve') {
    const before = this.text;
    this.text = before.slice(0, from) + text + before.slice(to);
    if (mode === 'end') this.selectionStart = this.selectionEnd = from + text.length;
    else {
      // (as a browser keeps a selection: behind the stretch it moves with it)
      const moved = at => at <= from ? at : at >= to ? at + text.length - (to - from) : from + text.length;
      this.selectionStart = moved(this.selectionStart);
      this.selectionEnd = moved(this.selectionEnd);
    }
  }
  replaceWith(other) {
    const parent = this.parentNode, at = parent.children.indexOf(this);
    parent.children[at] = other;
    other.parentNode = parent;
    this.parentNode = null;
  }
  // (a letter is eight wide and a line nineteen high)
  getBoundingClientRect() { return { left: 0, top: 0, width: this.textContent.length * 8, height: 19 }; }
}
const doc = {
  createElement: tag => new Part(tag, doc),
  createTextNode: text => ({ textContent: text, plain: true }),
  getElementById: () => null,
  activeElement: null,
  addEventListener() {},
};
doc.head = new Part('head', doc);
// the clock of the test: a moment is what it says
const clock = { now: 1000 };
Date.now = () => clock.now;

// a hand at the surface
const typed = (s, text) => { const a = s.area; a.setRangeText(text, a.selectionStart, a.selectionEnd, 'end'); a.tell('input'); };
const letters = (s, text) => { for (const c of text) typed(s, c); };
const erased = s => { const a = s.area; if (a.selectionStart === a.selectionEnd && a.selectionStart > 0) a.setRangeText('', a.selectionStart - 1, a.selectionStart, 'end'); else a.setRangeText('', a.selectionStart, a.selectionEnd, 'end'); a.tell('input'); };
const key = (s, k, more = {}) => s.area.tell('keydown', { key: k, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, isComposing: false, ...more });

// ---- a change said ---------------------------------------------------------------
check(JSON.stringify(changed('abcdef', 'abXdef')) === '{"from":2,"to":3,"text":"X"}', 'a letter that is another', changed('abcdef', 'abXdef'));
check(JSON.stringify(changed('aaa', 'aaaa')) === '{"from":3,"to":3,"text":"a"}', 'a letter more among its like: behind them', changed('aaa', 'aaaa'));
check(JSON.stringify(changed('abc', 'abc')) === '{"from":3,"to":3,"text":""}', 'nothing changed', changed('abc', 'abc'));
check(JSON.stringify(lines_of('a\nbc\n')) === '[0,2,5]' && line_at(lines_of('a\nbc\n'), 4) === 1 && line_at(lines_of('a\nbc\n'), 5) === 2, 'the lines of a text, and the line of a place');

// ---- steps to take back ---------------------------------------------------------------
let told = [];
const s = new Surface(new Part('div', doc), { on_input: c => told.push(c) });
s.set('(a)\n', 'one');
check(s.pitch === 8 && s.text === '(a)\n' && s.area.selectionStart === 0, 'a text shown: the caret at its beginning');
s.go(3);
letters(s, ' bc de');
check(s.text === '(a) bc de\n' && told.length === 6 && told[0].from === 3 && told[0].text === ' ' && told[0].line === 0 && told[0].went === 0 && told[0].again === false, 'six letters typed are told one by one', told[0]);
check(s.history.done.length === 3 && s.history.done.map(d => d.changes[0].text).join('|') === ' |bc |de', 'and are three steps: a word begins a new one', s.history.done);
told = [];
check(s.undo() && s.text === '(a) bc \n' && s.area.selectionStart === 7 && told.length === 1 && told[0].again === true && told[0].from === 7 && told[0].to === 9 && told[0].text === '', 'a step taken back is told as a change, and marked as one not typed', told);
check(s.undo() && s.text === '(a) \n' && s.undo() && s.text === '(a)\n' && !s.undo(), 'the steps before it; then there is none');
check(s.redo() && s.redo() && s.redo() && s.text === '(a) bc de\n' && !s.redo() && s.area.selectionStart === 9, 'all taken again, the caret behind what came back');
clock.now += 5000;
letters(s, 'f');
check(s.history.done.length === 4, 'a letter after a pause is a step of its own');
s.go(1);
letters(s, 'x');
check(s.history.done.length === 5 && s.text === '(xa) bc def\n', 'and so is one at another place');
erased(s); s.go(10); erased(s); erased(s); erased(s);
check(s.history.done.length === 7 && s.text === '(a) bc \n', 'letters erased one before the other are one step', [s.text, s.history.done.length]);
check(s.undo() && s.text === '(a) bc def\n' && s.area.selectionStart === 7 && s.area.selectionEnd === 10, 'taken back, what came back is selected', [s.area.selectionStart, s.area.selectionEnd]);
typed(s, 'Q');
check(s.text === '(a) bc Q\n' && !s.redo(), 'a change after a step taken back: nothing to take again');
// the keys
check(key(s, 'z', { metaKey: true }) === true && s.text === '(a) bc def\n', 'the command key with Z takes back, and the browser is kept from it');
check(key(s, 'z', { metaKey: true, shiftKey: true }) === true && s.text === '(a) bc Q\n', 'with the Shift key it takes again');
check(key(s, 'z', { ctrlKey: true }) && key(s, 'y', { ctrlKey: true }) && s.text === '(a) bc Q\n', 'Ctrl+Z and Ctrl+Y likewise');
check(s.area.tell('beforeinput', { inputType: 'historyUndo' }) === true && s.text === '(a) bc def\n', 'what a menu of the browser takes back is taken back here');
check(s.area.tell('beforeinput', { inputType: 'insertText' }) === false, '... and what it types is its own');
let passed = null;
const k = new Surface(new Part('div', doc), { on_key: event => { passed = event.key; return event.key === 'Tab'; } });
check(key(k, 'Tab') === true && passed === 'Tab' && key(k, 'a') === false && passed === 'a', 'every other key is asked of whoever listens, and kept from the browser where that says so');

// several changes as one step; the white space of a line with its line end
s.set('(define (f)\n(g)\n(h))\n', 'two');
const steps = s.history.done.length;
s.group(() => { s.put(16, 16, '  '); s.put(12, 12, '  '); });
check(steps === 0 && s.history.done.length === 1 && s.text === '(define (f)\n  (g)\n  (h))\n', 'two stretches put in as one step', s.text);
// (whoever asks, while they are put in, what could be taken back does not part them)
{
  const asked = [], q = new Surface(new Part('div', doc), { on_input: () => asked.push(q.step()?.changes ?? 0) });
  q.set('abc\n', 'q');
  check(q.step() === null && q.step(true) === null, 'a text just shown has no step');
  q.group(() => { q.put(2, 2, 'X'); q.put(1, 1, 'Y'); q.put(0, 0, 'Z'); });
  check(asked.join() === '1,2,3' && q.history.done.length === 1 && q.step().changes === 3 && q.undo() && q.text === 'abc\n' && q.step() === null && q.step(true).changes === 3, 'asked in between what the last step is, the three are still one', [asked, q.history.done.length]);
}
check(s.undo() && s.text === '(define (f)\n(g)\n(h))\n' && s.redo() && s.text === '(define (f)\n  (g)\n  (h))\n', 'taken back and again as one');
s.go(17);
typed(s, '\n');
s.join(() => s.put(18, 18, '  ', 20));
check(s.text === '(define (f)\n  (g)\n  \n  (h))\n' && s.area.selectionStart === 20 && s.history.done.length === 2, 'a line end, and the white space put behind it with it', [s.text, s.history.done.length]);
check(s.undo() && s.text === '(define (f)\n  (g)\n  (h))\n', 'one step takes both back');
check(s.area.selectionStart === 17, 'the caret is where the Enter key was pressed', s.area.selectionStart);
s.put(0, 1, '[', -1, true);
check(s.text.startsWith('[define') && s.area.selectionStart === 17, 'a stretch put in with the selection kept where it is in the text', s.area.selectionStart);
s.undo();
// a letter among its like is where the caret put it
s.go(13);
told = [];
typed(s, ' ');
check(told.length === 1 && told[0].from === 13 && s.text === '(define (f)\n   (g)\n  (h))\n' && s.undo() && s.area.selectionStart === 13, 'a blank typed between blanks is told, and taken back, where it was typed', told);

// every text has a history of its own
const second = s.text;
s.set('(a) bc def\n', 'one');
check(s.history.done.length > 0 && s.area.selectionStart === 7, 'a text shown again under its key has what was changed in it, and its selection', [s.history.done.length, s.area.selectionStart]);
const before = s.history.done.length;
s.set(second, 'two');
check(s.undo() && s.text === '(define (f)\n(g)\n(h))\n', 'what is taken back in one text');
s.set('(a) bc def\n', 'one');
check(s.history.done.length === before && s.text === '(a) bc def\n', '... is not taken back in the other');
s.set('(another text)\n', 'two');
check(s.history.done.length === 0 && !s.undo() && s.area.selectionStart === 0, 'a text that is another than its key had has nothing to take back');
s.set('no key\n');
typed(s, 'x');
s.set('no key\n');
check(!s.undo(), 'and neither has a text shown without a key');

// ---- changes drawn by chance ---------------------------------------------------------------
let seed = 20261224;
const chance = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
const mirror = new Map(), began = new Map();
let now = '';
const r = new Surface(new Part('div', doc), { on_input: c => { const m = mirror.get(now); mirror.set(now, m.slice(0, c.from) + c.text + m.slice(c.to)); } });
for (const name of ['a', 'b', 'c']) {
  const text = Array.from({ length: 12 }, (_, i) => `(line ${name} ${i})`).join('\n') + '\n';
  mirror.set(name, text);
  began.set(name, text);
}
const WORDS = ['(', ')', 'make', ' ', '\n', 'x', '\t', 'ä', '(define (f) 1)\n'];
let wrong = 0, taken_back = 0;
now = 'a';
r.set(mirror.get(now), now);
for (let i = 0; i < 4000; i++) {
  const what = chance(20), length = r.text.length;
  clock.now += chance(4) === 0 ? 2000 : 10;
  if (what < 7) { r.go(chance(length + 1)); typed(r, WORDS[chance(WORDS.length)]); }
  else if (what < 9) { const a = chance(length + 1), b = Math.min(length, a + chance(9)); r.go(a, b); typed(r, WORDS[chance(WORDS.length)]); }
  else if (what < 12) { r.go(chance(length + 1)); erased(r); }
  else if (what < 13) { const a = chance(length + 1), b = Math.min(length, a + chance(30)); r.go(a, b); erased(r); }
  else if (what < 14) { const a = chance(length + 1); r.put(a, Math.min(length, a + chance(5)), WORDS[chance(WORDS.length)]); }
  else if (what < 15) r.group(() => { for (let n = 0; n < 3; n++) { const a = chance(r.text.length + 1); r.put(a, Math.min(r.text.length, a + chance(4)), WORDS[chance(WORDS.length)], -1, true); } });
  else if (what < 18) { if (r.undo()) taken_back++; }
  else if (what < 19) r.redo();
  else { now = ['a', 'b', 'c'][chance(3)]; r.set(mirror.get(now), now); }
  if (r.text !== r.area.value || r.text !== mirror.get(now) || r.starts.length !== r.text.split('\n').length) wrong++;
}
check(wrong === 0 && taken_back > 300, 'through 4000 changes in three texts, what the surface told is the text it has', [wrong, taken_back]);
let back = 0, again = 0;
const ended = new Map(mirror);
for (const name of ['a', 'b', 'c']) {
  now = name;
  r.set(mirror.get(now), now);
  let n = 0;
  while (r.undo()) n++;
  if (r.text === began.get(name) && mirror.get(name) === began.get(name)) back++;
  while (n-- > 0) r.redo();
  // (what was taken back before the end and never taken again stays so)
  if (r.text === ended.get(name) && mirror.get(name) === ended.get(name)) again++;
}
check(back === 3, 'everything taken back, each text is what it began as', back);
check(again === 3, 'and taken again as often, what it ended as', again);

// ---- lines folded away ---------------------------------------------------------------
// (a hand that erases says which way, as a browser does)
const backspace = s => { s.area.tell('beforeinput', { inputType: 'deleteContentBackward' }); erased(s); };
const erase_forward = s => {
  const a = s.area;
  a.tell('beforeinput', { inputType: 'deleteContentForward' });
  if (a.selectionStart === a.selectionEnd) { if (a.selectionStart < a.value.length) a.setRangeText('', a.selectionStart, a.selectionStart + 1, 'end'); } else a.setRangeText('', a.selectionStart, a.selectionEnd, 'end');
  a.tell('input');
};
// what a surface shows, worked out from its text and what it says is folded
const view_of = s => { let out = '', at = 0; for (const f of s.folds) { out += s.text.slice(at, f.from); at = f.to; } return out + s.text.slice(at); };
{
  const LINES = ['(define (f)', '  (g)', '  (h))', '(element para', '  (make paragraph', '    (process-children)))', '(root 1)', ''];
  const whole = LINES.join('\n'), at = (line, column = 0) => LINES.slice(0, line).reduce((n, l) => n + l.length + 1, 0) + column;
  let said = [], folded = 0;
  const f = new Surface(new Part('div', doc), { on_input: c => said.push(c), on_fold: () => folded++ });
  f.set(whole, 'f');
  f.foldable = new Map([[0, 2], [3, 5], [4, 5]]);
  check(f.fold(3) && f.text === whole && f.area.value === LINES.filter((l, i) => i < 4 || i > 5).join('\n') && f.folded.join() === '3' && folded === 1,
    'lines folded away are not in the text area, and the text is what it was', f.area.value);
  check(!f.fold(3) && !f.fold(6) && !f.fold(4), 'what is folded is not folded again, nor a line nothing is said of, nor one that is away');
  f.go(at(6, 5));
  check(f.caret === at(6, 5) && f.area.selectionStart === at(6, 5) - (at(6) - at(4)) && f.folded.join() === '3', 'the caret behind them: a place of the text, and another of what is shown', [f.caret, f.area.selectionStart]);
  check(f.place(at(6)).y === 4 * 19 && f.place(at(5, 3)).y === 3 * 19 && f.at(BEFORE + 2 * 8 + 1, 4 * 19 + 3) === at(6, 2), 'a line behind them stands a line under the one before them; a place that is away is at the end of that line', [f.place(at(6)), f.at(BEFORE + 17, 79)]);
  f.draw(true);
  const marks = f.layer.children.filter(c => c.className.startsWith('dazy-code-fold')).map(c => c.textContent + (c.className.endsWith('away') ? '!' : '')), rows = f.layer.children.filter(c => c.className === 'dazy-code-line');
  check(marks.join('') === '\u25BE\u25B8!' && rows.length === 6 && rows[3].children.at(-1).className.includes('b-fold') && /2 lines/.test(rows[3].children.at(-1).textContent),
    'a mark before each line something can be folded behind, another where it is, and the line says how many lines are away', [marks, rows.length]);
  // typed in the line before them, and at the beginning of the line behind them
  said = [];
  f.go(at(3, LINES[3].length));
  typed(f, 'X');
  check(f.text === whole.replace('(element para', '(element paraX') && said.length === 1 && said[0].from === at(3, LINES[3].length) && said[0].line === 3 && f.folded.join() === '3', 'a letter typed at the end of the line before them is that line\'s, and they stay away', said);
  f.undo();
  f.go(at(6));
  typed(f, 'Y');
  check(f.text === whole.replace('(root 1)', 'Y(root 1)') && f.folded.join() === '3' && f.caret === at(6) + 1, '... and one typed before the line behind them is that line\'s', f.text);
  f.undo();
  check(f.text === whole && f.folded.join() === '3', 'taken back, they are still away');
  // the line end before them erased from either side
  f.go(at(6));
  backspace(f);
  check(f.text === whole.replace('(process-children)))\n(root', '(process-children)))(root') && f.folded.length === 0 && f.area.value === f.text && f.caret === at(6) - 1, 'the key that erases backwards before the line behind them joins it to the last line that was away, and they are back', [f.text, f.caret]);
  f.undo();
  f.fold(3);
  f.go(at(3, LINES[3].length));
  erase_forward(f);
  check(f.text === whole.replace('para\n  (make', 'para  (make') && f.folded.length === 0 && f.area.value === f.text, 'the key that erases forwards behind the line before them joins the first of them to it', f.text);
  f.undo();
  // a line end typed before them
  f.fold(3);
  f.go(at(3, LINES[3].length));
  typed(f, '\n');
  check(f.text === whole.replace('para\n', 'para\n\n') && f.folded.length === 0 && f.caret === at(4), 'a line end typed behind the line before them brings them back, the new line before them', [f.text, f.caret]);
  f.undo();
  // a selection over all of them, and one that ends in them
  f.fold(3);
  f.go(at(3, 3), at(6, 2));
  check(f.folded.join() === '3', 'a selection from before them to behind them leaves them away');
  typed(f, '-');
  check(f.text === whole.slice(0, at(3, 3)) + '-' + whole.slice(at(6, 2)) && f.folded.length === 0, 'typed over, it takes them with it', f.text);
  f.undo();
  check(f.text === whole && f.area.value === whole, 'taken back, they are there');
  f.fold(3);
  const before_jump = folded;
  f.go(at(5, 4));
  check(f.folded.length === 0 && f.caret === at(5, 4) && folded === before_jump + 1, 'a jump into what is away brings it back, and says so');
  f.fold(3);
  f.go(0);
  f.put(at(4, 2), at(4, 2), ';');
  check(f.folded.length === 0 && f.text === whole.slice(0, at(4, 2)) + ';' + whole.slice(at(4, 2)), 'a change put into what is away brings it back', f.text);
  f.fold(3);
  check(f.undo() && f.text === whole && f.folded.length === 0 && f.area.value === whole, '... and so does one taken back there');
  // several, one in another, all
  f.fold(4);
  check(f.folded.join() === '4' && f.fold(3) && f.folded.join() === '3', 'folded around what is folded: one');
  check(f.fold(0) && f.folded.join() === '0,3' && f.area.value === [LINES[0], LINES[3], LINES[6], ''].join('\n'), 'two at once', f.area.value);
  f.go(at(6, 1));
  typed(f, 'Z');
  check(f.text === whole.replace('(root', '(Zroot') && f.folded.join() === '0,3' && f.area.value === view_of(f), 'a letter behind both is where it was typed', f.text);
  f.undo();
  check(f.unfold(0) && f.folded.join() === '3' && !f.unfold(0) && f.unfold_all() && f.folded.length === 0 && !f.unfold_all(), 'one brought back, then all');
  check(f.fold_all([[0, 2], [3, 5], [4, 5]]) === 2 && f.folded.join() === '0,3', 'all that is said, the inner one with the outer');
  // copied with what is away
  f.go(at(3, 1), at(6, 3));
  let copied = null;
  check(f.area.tell('copy', { clipboardData: { setData: (kind, text) => { copied = text; } } }) === true && copied === whole.slice(at(3, 1), at(6, 3)), 'a selection over lines that are away is copied with them', copied);
  // another text, and this one again: still folded
  f.set('(other)\n', 'g');
  check(f.folded.length === 0 && f.area.value === '(other)\n', 'another text has nothing folded');
  f.set(whole, 'f');
  check(f.folded.join() === '0,3' && f.area.value === view_of(f) && f.caret === at(3, 1), 'a text shown again is folded as it was', [f.folded, f.caret]);
  // a text that is not shown changed: a step of its own when it is shown
  const kept = f.change_kept('g', '(other)\n', [{ from: 1, to: 6, text: 'another' }, { from: 0, to: 0, text: ';; ' }]);
  check(kept === ';; (another)\n' && f.text === whole, 'a text that is not shown is changed');
  f.change_kept('h', '(never shown)\n', [{ from: 1, to: 6, text: 'now' }]);
  f.set(kept, 'g');
  check(f.text === kept && f.history.done.length === 1 && f.undo() && f.text === '(other)\n' && !f.undo() && f.redo() && f.text === kept, '... and shown, that is one step to take back there', f.text);
  f.set('(now shown)\n', 'h');
  check(f.undo() && f.text === '(never shown)\n', '... also in a text that was never shown before');
}
// the same hand at a surface that folds and at one that does not
{
  let seed2 = 20261225;
  const chance2 = n => { seed2 = (seed2 * 1103515245 + 12345) & 0x7fffffff; return seed2 % n; };
  const began2 = Array.from({ length: 30 }, (_, i) => `${'  '.repeat(i % 3)}(line ${i})`).join('\n') + '\n';
  const mirror2 = { text: began2 };
  const a = new Surface(new Part('div', doc), { on_input: c => { mirror2.text = mirror2.text.slice(0, c.from) + c.text + mirror2.text.slice(c.to); } }), b = new Surface(new Part('div', doc));
  a.set(began2, 'x');
  b.set(began2, 'x');
  let other = 0, folds = 0, most = 0, with_folds = 0;
  for (let i = 0; i < 3000 && other === 0; i++) {
    const what = chance2(24), length = b.text.length, both = fn => { fn(a); fn(b); };
    clock.now += chance2(4) === 0 ? 2000 : 10;
    if (what < 5) {
      // (lines of the text folded away, where they are whole lines)
      const lines = a.starts.length, first = chance2(lines), last = first + 1 + chance2(4);
      if (a.fold(first, last)) folds++;
    } else if (what < 6) a.unfold(a.folded[chance2(a.folded.length || 1)] ?? -1);
    else if (what < 12) { const at = chance2(length + 1), word = WORDS[chance2(WORDS.length)]; both(s => { s.go(at); typed(s, word); }); }
    else if (what < 14) { const at = chance2(length + 1), to = Math.min(length, at + chance2(40)), word = WORDS[chance2(WORDS.length)]; both(s => { s.go(at, to); typed(s, word); }); }
    else if (what < 17) { const at = chance2(length + 1); both(s => { s.go(at); backspace(s); }); }
    else if (what < 19) { const at = chance2(length + 1); both(s => { s.go(at); erase_forward(s); }); }
    else if (what < 20) { const at = chance2(length + 1), to = Math.min(length, at + chance2(60)); both(s => { s.go(at, to); backspace(s); }); }
    else if (what < 21) { const at = chance2(length + 1), to = Math.min(length, at + chance2(5)), word = WORDS[chance2(WORDS.length)]; both(s => s.put(at, to, word)); }
    else if (what < 23) both(s => s.undo());
    else both(s => s.redo());
    most = Math.max(most, a.folds.length);
    if (a.folds.length > 0) with_folds++;
    const whole_lines = a.folds.every(f => f.from > 0 && a.text[f.from - 1] === '\n' && a.text[f.to - 1] === '\n' && f.to > f.from), apart = a.folds.every((f, n) => n === 0 || f.from > a.folds[n - 1].to);
    if (a.text !== b.text || a.text !== mirror2.text || a.area.value !== view_of(a) || !whole_lines || !apart || (what >= 6 && (a.caret !== b.caret)) || a.shown_starts.length !== a.area.value.split('\n').length) {
      other++;
      check(false, `command ${i} (${what}): the surface that folds is not the text of the one that does not`, { same: a.text === b.text, told: a.text === mirror2.text, shown: a.area.value === view_of(a), whole_lines, apart, carets: [a.caret, b.caret], folds: a.folds });
    }
  }
  check(other === 0 && folds > 200 && most > 2 && with_folds > 1500, 'through 3000 commands with lines folded away and brought back, the text is the text of a surface that folds nothing, and what is shown is that text without the lines away', [other, folds, most, with_folds]);
}

// ---- what is drawn ---------------------------------------------------------------
const d = new Surface(new Part('div', doc));
const lines = ['(element para', '\t(make paragraph', '    font-size: 10pt))'];
d.paint = line => [[{ from: 1, to: 8, kind: 'keyword', declared: false }, { from: 9, to: 13, kind: 'type', declared: true }], [{ from: 2, to: 6, kind: 'keyword', declared: false }], [{ from: 4, to: 14, kind: 'property', declared: false }]][line] ?? [];
d.wrong = [{ from: lines[0].length + 1 + 7, to: lines[0].length + 1 + 12, severity: 1 }, { from: lines[0].length + lines[1].length + 2 + 15, to: lines[0].length + lines[1].length + 2 + 19, severity: 2 }];
d.marked = [{ from: 9, to: 13 }];
d.set(lines.join('\n'));
d.draw(true);
const rows = d.layer.children.filter(c => c.className === 'dazy-code-line'), said = row => row.children.map(c => c.textContent).join('');
check(rows.length === 3 && rows.every((row, i) => said(row) === lines[i]), 'every line is drawn as the text it is', rows.map(said));
const spans = row => row.children.filter(c => !c.plain).map(c => `${c.className}=${c.textContent}`);
check(spans(rows[0]).join('|') === 'k-keyword=element|k-type m-declaration=para', 'in its colours, a name where it is defined marked so', spans(rows[0]));
check(spans(rows[1]).join('|') === 'k-keyword=make|w-1=parag', 'a flaw under its stretch, where no colour is', spans(rows[1]));
check(spans(rows[2]).join('|') === 'k-property=font-size:|w-2=10pt', '... and a warning as one', spans(rows[2]));
check(rows[1].style.top === '19px' && d.layer.children.filter(c => c.className === 'dazy-code-under').length === 1, 'a line stands where its number says; a stretch marked has a box under it');
// a place on the screen: a tab goes to the next multiple of eight
const tab_line = lines[0].length + 1;
check(d.place(tab_line + 1).x === BEFORE + 8 * 8 && d.place(tab_line + 1).y === 19 && d.place(3).x === BEFORE + 3 * 8, 'the place of a letter, a tab counted as wide as it is', d.place(tab_line + 1));
check(d.at(BEFORE + 3 * 8 + 2, 5) === 3 && d.at(BEFORE + 8 * 8 + 2, 19 + 5) === tab_line + 1 && d.at(BEFORE + 60 * 8, 5) === -1, 'and the letter at a point; none behind the end of a line', [d.at(BEFORE + 3 * 8 + 2, 5), d.at(BEFORE + 8 * 8 + 2, 24), d.at(BEFORE + 60 * 8, 5)]);

if (failed > 0) {
  console.log(`dazy-code: FAIL (${failed} of ${checks})`);
  for (const f of failures) console.log('  ' + f);
  process.exit(1);
}
console.log(`dazy-code: PASS (${checks} checks: the text surface without a browser -- a change said as the one stretch that is another, words and erasures as steps to take back, `
  + `several changes as one, every text with a history of its own; 4000 changes drawn by chance in three texts, ${taken_back} of them taken back, the text told always the text there; `
  + `lines folded away -- typed before and behind them, a line end erased from either side, a selection over them, a jump and a change into them, copied with them, kept with their text -- `
  + `and 3000 commands of the same hand at a surface that folds and at one that does not, the same text; a text that is not shown changed as a step of its own; `
  + `lines in their colours with flaws under them, and places on the screen)`);
