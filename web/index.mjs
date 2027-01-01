// web/index.mjs -- the index of a DocBook document beside its pages, and
// the card an index term is made and changed in: for a page that shows
// the editor of a book (the application's).
//
//   const told = [];                       // called after every command
//   const index = index_panel(element, editor, view, told, { tell });
//   index.term();                          // "index this": the card
//   index.shown(true);                     // the panel is seen: it reads
//
// THE PANEL shows the index AS IT WILL BE FILED (web/filing.mjs: the
// order of the stylesheets, without a page being set) -- primaries, what
// stands under them, what they refer to, each line with the number of its
// places.
//  - The box over it: what is typed there is looked for at once -- the
//    lines whose primary begins with it, then those of which a word
//    begins with it, then those that hold it. Arrow down and up mark a
//    line, the Enter key goes to its place, the Escape key empties the
//    box and then gives the keys back to the text.
//  - A click on a line puts the caret where its term stands (Editor
//    `land`: behind a term the pages leave out, before the word it is
//    for), a click again at the next of its places; of a range the line
//    under the list says where it ends, and goes there.
//  - "⋯" at a line: its term opened in the card; another wording
//    everywhere; made one with another line; its places made a secondary
//    of another entry; all its terms taken away; and "where else it
//    stands". Every one of them is ONE step of the document's history.
//  - "Where else it stands": the places where the words of the line
//    stand in the text and no term of it stands in the same paragraph
//    (web/terms.mjs `unindexed`: a notion in the forms of its words, a
//    name exactly, a line under a primary where its own words stand in
//    the primary's sentence; what lies in a range of the entry is
//    indexed) are listed in the place of the index, in the order of the
//    book: one a paragraph, with its sentence, under the heading of its
//    section. A click on one, or the arrow keys, goes there -- its words
//    selected on the page; the Enter key, or "+" at its row, lays a term
//    of the entry before them, written as the index writes it, and goes
//    on to the next; over the list stands which place of how many that
//    are left it is. The list is read anew when the document is another:
//    a place that got its term another way is gone, one whose term was
//    taken back is there again.
//  - What is wrong with the index as an index is counted over the list
//    and marked at its line (the measures of web/filing.mjs); the count
//    is a button that shows those lines alone, each with what is said of
//    it.
//
// THE CARD ("index this"): with text selected the primary is that text,
// without it the word at the caret; primary, secondary and tertiary, each
// with what it is sorted as, what the term refers to, whether this is the
// place to read first, and a range -- over what is selected, where
// something is, or for the section the caret is in. WHILE A PART IS TYPED THE CARD OFFERS THE
// ENTRIES THE BOOK ALREADY HAS that begin with it, then those that hold
// it, each with the number of its places: arrow down and the Enter key
// take one, written as that entry writes it. The Enter key lays the term
// right before the word, one step. With nothing selected and the caret
// in a term, right behind one or in the word one stands before, the card
// is that term's: changed there, or taken away -- a range with its other
// end.
//
// AN IDENTIFIER IS SET IN A TYPEWRITER FACE, in the panel and in what the
// card offers, where its term marks it up (`<primary><function>element
// </function> (flow object class)</primary>`; a key as a key) -- filed,
// looked for and measured by its text all the same. The card has, beside
// each part, the element its name is marked up with: taken along from
// the text where what is indexed lies in such an element there, taken
// with an entry that is offered, set by hand, or taken off. "Another
// wording everywhere" has it too, and writes every term of the line
// alike -- which is what mends a line whose terms do not write it alike.
//
// What is asked of the document goes through the view's turn (`view.run`)
// for a command, and BEHIND the commands without one for what is only
// read when the hand rests: the panel reads the terms a moment after the
// last change, and only while it is seen.
import { Terms, runs_of, runs_like, mark_of } from './terms.mjs';
import { found, offers, WRONG, squeezed } from './filing.mjs';

const STYLE = `
.dazy-index { display: flex; flex-direction: column; height: 100%; font: 13px system-ui, sans-serif; color: #222; }
.dazy-index .head { flex: 0 0 auto; padding: 2px 2px 6px; }
.dazy-index .head input { width: 100%; box-sizing: border-box; font: inherit; padding: 3px 6px; }
.dazy-index .counts { margin-top: 4px; font-size: 12px; color: #666; display: flex; flex-wrap: wrap; gap: 4px 8px; align-items: center; }
.dazy-index .counts button { font: inherit; padding: 0 6px; border: 1px solid #d9b38c; border-radius: 9px; background: #fff7ee; color: #8a4a00; }
.dazy-index .counts button[aria-pressed="true"] { background: #f3d9b8; }
.dazy-index .list { flex: 1 1 auto; overflow: auto; border-top: 1px solid #d3d3da; padding: 2px 0 8px; }
.dazy-index .letter { margin: 8px 4px 2px; font: 600 12px system-ui, sans-serif; color: #777; }
.dazy-index .row { display: flex; align-items: baseline; gap: 4px; padding: 0 2px; border-radius: 4px; }
.dazy-index .row:hover, .dazy-index .row.marked { background: #e4e9f6; }
.dazy-index .row.here { box-shadow: inset 3px 0 0 #6d8fe0; }
.dazy-index .row.l1 { padding-left: 16px; }
.dazy-index .row.l2 { padding-left: 30px; }
.dazy-index .row button { font: inherit; border: 0; background: none; padding: 1px 3px; color: inherit; }
.dazy-index .row .entry { flex: 1 1 auto; min-width: 0; text-align: left; overflow-wrap: anywhere; cursor: pointer; }
.dazy-index .row .entry i { color: #666; }
.dazy-index .row .entry .above { color: #888; }
.dazy-index code, .dazy-index-card .offers code { font: 12px ui-monospace, SFMono-Regular, Menlo, monospace; }
.dazy-index kbd, .dazy-index-card .offers kbd { font: 11px ui-monospace, SFMono-Regular, Menlo, monospace; padding: 0 3px; border: 1px solid #b5b5bd; border-radius: 3px; background: #fff; }
.dazy-index-card label select.mark { flex: 0 0 7.2em; min-width: 0; font: 12px ui-monospace, monospace; }
.dazy-index .row .n { flex: 0 0 auto; color: #666; font-variant-numeric: tabular-nums; }
.dazy-index .row .wrong { flex: 0 0 auto; color: #a14a00; font-weight: 700; cursor: help; }
.dazy-index .row .more { flex: 0 0 auto; color: #888; visibility: hidden; cursor: pointer; }
.dazy-index .row:hover .more, .dazy-index .row.marked .more, .dazy-index .row .more:focus { visibility: visible; }
.dazy-index .why { padding: 0 6px 4px 22px; font-size: 12px; color: #8a4a00; }
.dazy-index .none { padding: 8px 6px; color: #777; }
.dazy-index .foot, .dazy-index .walk { flex: 0 0 auto; border-top: 1px solid #d3d3da; padding: 5px 4px; font-size: 12px; color: #444; display: flex; flex-wrap: wrap; gap: 4px 6px; align-items: center; }
.dazy-index .foot:empty, .dazy-index .walk[hidden] { display: none; }
.dazy-index .walk { background: #fff7ee; }
.dazy-index .walk > span { flex: 1 1 100%; }
.dazy-index .places { flex: 1 1 auto; overflow: auto; border-top: 1px solid #d3d3da; padding: 2px 0 8px; }
.dazy-index .places[hidden], .dazy-index .list[hidden] { display: none; }
.dazy-index .under { margin: 8px 4px 2px; font: 600 12px system-ui, sans-serif; color: #777; }
.dazy-index .place { display: flex; align-items: baseline; gap: 2px; padding: 1px 2px; border-radius: 4px; }
.dazy-index .place:hover { background: #eef1f8; }
.dazy-index .place.marked { background: #e4e9f6; box-shadow: inset 3px 0 0 #6d8fe0; }
.dazy-index .place button { font: inherit; border: 0; background: none; padding: 1px 4px; color: inherit; cursor: pointer; }
.dazy-index .place .said { flex: 1 1 auto; min-width: 0; text-align: left; overflow-wrap: anywhere; font-size: 12px; line-height: 1.35; color: #555; }
.dazy-index .place .said b { color: #111; background: #fdf0c8; font-weight: 600; }
.dazy-index .place .said small { color: #888; }
.dazy-index .place .take { flex: 0 0 auto; color: #2a5bd7; font-weight: 700; }
.dazy-index .foot.wrong { color: #b00020; }
.dazy-index .foot button, .dazy-index .walk button { font: inherit; padding: 1px 7px; border: 1px solid #b5b5bd; border-radius: 4px; background: #fff; }
.dazy-index-card { position: fixed; z-index: 25; width: 33em; max-width: calc(100vw - 16px); max-height: 80vh; overflow: auto; box-sizing: border-box; padding: 8px 10px; background: #fff; border: 1px solid #bbb; border-radius: 6px; box-shadow: 0 2px 12px rgba(0, 0, 0, .22); font: 13px system-ui, sans-serif; color: #222; }
.dazy-index-card h4 { margin: 0 0 6px; font: 600 12px system-ui, sans-serif; color: #666; }
.dazy-index-card label { display: flex; gap: 6px; align-items: center; margin: 3px 0; }
.dazy-index-card label > span { flex: 0 0 5.6em; color: #555; font-size: 12px; }
.dazy-index-card label input:not([type]), .dazy-index-card label select { flex: 1 1 auto; min-width: 0; font: inherit; padding: 2px 4px; }
.dazy-index-card label input.as { flex: 0 0 6.5em; }
.dazy-index-card .offers { margin: 2px 0 4px 5.6em; padding-left: 6px; }
.dazy-index-card .offers:empty { display: none; }
.dazy-index-card .offers button { display: flex; width: 100%; gap: 6px; padding: 1px 6px; border: 0; border-radius: 3px; background: none; font: inherit; text-align: left; }
.dazy-index-card .offers button span { flex: 1 1 auto; }
.dazy-index-card .offers button small { color: #777; }
.dazy-index-card .offers button.marked, .dazy-index-card .offers button:hover { background: #e4e9f6; }
.dazy-index-card .buttons { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 8px; }
.dazy-index-card .buttons button, .dazy-index-card.menu button { font: inherit; padding: 2px 9px; border: 1px solid #b5b5bd; border-radius: 4px; background: #fff; }
.dazy-index-card .buttons button.first { border-color: #6d8fe0; background: #e4ecfd; }
.dazy-index-card .note { margin-top: 6px; font-size: 12px; color: #666; }
.dazy-index-card .note.wrong { color: #b00020; }
.dazy-index-card.menu { width: auto; min-width: 15em; padding: 4px 0; }
.dazy-index-card.menu button { display: block; width: 100%; border: 0; border-radius: 0; text-align: left; padding: 4px 12px; }
.dazy-index-card.menu button:hover, .dazy-index-card.menu button:focus { background: #e4e9f6; outline: none; }
.dazy-index-card.menu .said { padding: 4px 12px; font-size: 12px; color: #8a4a00; max-width: 24em; }
`;

// how many rows of the list are made at once: more come as it is scrolled
const ROWS = 300;

export function index_panel(root, editor, view, told, { tell = () => {}, by_letters = true } = {}) {
  const page = root.ownerDocument;
  if (!page.getElementById('dazy-index-style')) {
    const style = page.createElement('style');
    style.id = 'dazy-index-style';
    style.textContent = STYLE;
    page.head.appendChild(style);
  }
  const terms = new Terms(editor, { by_letters });
  const make = (name, given = {}, ...children) => {
    const e = page.createElement(name);
    for (const [key, value] of Object.entries(given)) { if (key === 'text') e.textContent = value; else if (key === 'class') e.className = value; else e.setAttribute(key, value); }
    for (const child of children) e.appendChild(child);
    return e;
  };
  const button = (text, title, command, given = {}) => {
    const b = make('button', { type: 'button', text, ...(title ? { title } : {}), ...given });
    b.addEventListener('mousedown', event => event.preventDefault());
    b.addEventListener('click', command);
    return b;
  };
  const keys_back = () => view.input.focus({ preventScroll: true });
  // a part as its term writes it, laid into an element: what is marked
  // up in a typewriter face (a key as a key), the rest as it is
  const KEYS = ['keycap', 'keycode', 'keysym'];
  const written = (into, part, text) => {
    const runs = part && part.runs && part.runs.length > 0 ? part.runs : [{ text, wraps: [] }];
    for (const run of runs) {
      if (run.wraps.length === 0) into.appendChild(page.createTextNode(run.text));
      else into.appendChild(make(run.wraps.some(([name]) => KEYS.includes(name)) ? 'kbd' : 'code', { text: run.text, title: run.wraps.map(([name]) => name).join(' in ') }));
    }
    return into;
  };
  // what is only read: behind the commands, and no change is told of it
  const behind = command => { const done = view.busy.then(command); view.busy = done.catch(error => { console.error(error); }); return done; };

  // ---- the panel ----
  const box = make('input', { 'aria-label': 'Look in the index', placeholder: 'the first letters of an entry', autocomplete: 'off', spellcheck: 'false' });
  const counts = make('div', { class: 'counts' }), list = make('div', { class: 'list', role: 'list' });
  const walk_bar = make('div', { class: 'walk', hidden: '' }), foot = make('div', { class: 'foot', role: 'status' });
  // (the places an entry is not indexed at: in the place of the list while they are gone through)
  const places = make('div', { class: 'places', role: 'list', hidden: '' });
  root.replaceChildren(make('div', { class: 'dazy-index' }, make('div', { class: 'head' }, box, counts), walk_bar, list, places, foot));

  let index = null, seen = false, typed = '', only_wrong = false, rows = [], made = 0, marked = -1, here_line = -1;
  let stamp = '', timer = 0, card = null, walk = null;
  // (the place of a line gone to last: by what the line is filed under)
  const stops_at = new Map();
  const key_of = l => l.texts.join('\u0001');
  const say = (text, kind = '', ...more) => {
    foot.className = `foot${kind ? ' ' + kind : ''}`;
    foot.replaceChildren(...(text ? [make('span', { text })] : []), ...more);
  };
  const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

  // the row of a line of the index (`flat`: with what it stands under, where the list is no index)
  const row_of = (line, flat) => {
    const l = index.lines[line];
    const entry = button('', 'To its place in the text; again to the next', () => go(line), { class: 'entry' });
    if (flat && l.level > 0) entry.appendChild(make('span', { class: 'above', text: l.texts.slice(0, l.level).join(', ') + ', ' }));
    written(entry, l.part, l.texts[l.level]);
    for (const [word, texts] of [['see', l.sees], ['see also', l.seealsos]]) for (const text of texts) entry.appendChild(make('i', { text: `; ${word} ${text}` }));
    const row = make('div', { class: `row l${flat ? 0 : l.level}${line === marked ? ' marked' : ''}${line === here_line ? ' here' : ''}`, role: 'listitem', 'data-line': String(line) }, entry);
    if (l.wrong.length > 0) row.appendChild(make('span', { class: 'wrong', text: '!', title: l.wrong.map(kind => WRONG[kind]).join('\n') }));
    const n = l.places > 0 ? String(l.places) + (l.ranges > 0 ? '\u2194' : '') : '';
    row.appendChild(make('span', { class: 'n', text: n, title: l.places > 0 ? `${plural(l.places, 'place')}${l.ranges > 0 ? `, ${plural(l.ranges, 'range')} among them` : ''}` : '' }));
    row.appendChild(button('\u22EF', 'What can be done with this line', event => menu(line, event.currentTarget), { class: 'more', 'aria-label': `Commands for ${l.texts.join(', ')}` }));
    return row;
  };
  const more_rows = () => {
    const flat = typed !== '' || only_wrong;
    for (const to = Math.min(rows.length, made + ROWS); made < to; made++) {
      const line = rows[made], l = index.lines[line];
      if (!flat && l.head !== null) list.appendChild(make('div', { class: 'letter', text: l.head }));
      list.appendChild(row_of(line, flat));
      if (only_wrong) for (const w of index.wrong.filter(w => w.line === line)) list.appendChild(make('div', { class: 'why', text: `${WRONG[w.kind]}${w.said.includes(': ') ? ` (${w.said.slice(w.said.indexOf(': ') + 2)})` : ''}` }));
    }
  };
  list.addEventListener('scroll', () => { if (index && made < rows.length && list.scrollTop + list.clientHeight > list.scrollHeight - 400) more_rows(); });

  const render = () => {
    if (!index) { list.replaceChildren(); counts.replaceChildren(); return; }
    const hits = found(index, typed);
    rows = hits.map(hit => hit.line).filter(line => !only_wrong || index.lines[line].wrong.length > 0);
    if (marked >= 0 && !rows.includes(marked)) marked = -1;
    made = 0;
    const top = list.scrollTop;
    list.replaceChildren();
    if (rows.length === 0) list.appendChild(make('div', { class: 'none', text: index.lines.length === 0 ? 'The document has no index term yet. "index this" makes one at the word the caret is in.' : only_wrong ? 'Nothing to look at among these lines.' : `No entry begins with or holds "${typed}".` }));
    more_rows();
    // (the lines that stood there stand there still, where the list is the same list)
    while (made < rows.length && list.scrollHeight < top + list.clientHeight) more_rows();
    list.scrollTop = top;
    const c = index.counts, loose = index.wrong.filter(w => w.line < 0).length;
    counts.replaceChildren(make('span', { text: `${plural(c.terms, 'term')}, ${plural(index.lines.length, 'line')}, ${plural(c.places, 'place')}`, title: `${plural(c.primaries, 'primary', 'primaries')}; ${plural(c.references, 'reference')} to other entries` }));
    const lines_wrong = index.lines.filter(l => l.wrong.length > 0).length;
    if (lines_wrong + loose > 0) {
      counts.appendChild(button(`${lines_wrong + loose} to look at`, 'What is wrong with the index as an index: lines with too many places, a secondary alone, places beside secondaries, entries that differ only in capitals or an ending, references that lead nowhere, ranges that do not end -- shown alone, each with what is said of it; again: all lines',
        () => { only_wrong = !only_wrong; render(); }, { 'aria-pressed': String(only_wrong) }));
      if (only_wrong && loose > 0) list.appendChild(make('div', { class: 'why', text: index.wrong.filter(w => w.line < 0).map(w => w.said).join('; ') }));
    } else only_wrong = false;
  };

  const mark = line => {
    marked = line;
    for (const row of list.children) if (row.classList?.contains('row')) row.classList.toggle('marked', Number(row.getAttribute('data-line')) === line);
  };
  const mark_here = line => {
    if (line === here_line) return;
    here_line = line;
    for (const row of list.children) if (row.classList?.contains('row')) row.classList.toggle('here', Number(row.getAttribute('data-line')) === line);
  };

  // the index read again where a term may be another, and the line of the
  // term the caret is at marked
  const stamp_now = () => `${editor.settings}:${editor.keys}:${editor.changes}`;
  const look = async () => {
    if (!await terms.able()) return;
    // (the pages were not set since: no term is another)
    if (index === null || stamp !== stamp_now()) {
      stamp = stamp_now();
      const next = await terms.index();
      if (next !== index) { index = next; render(); }
    }
    // (the line of the term the caret stands at: of several side by side, the line marked if it is among them)
    // (a term that ends a range is no place of a line: the line of its beginning)
    const line_of = node => index.lines.findIndex(l => l.terms.some(term => term.node === node));
    const lines = [];
    for (const node of await terms.at_caret()) {
      let line = line_of(node);
      if (line < 0) {
        const term = await terms.term_at(node), other = term && term.kind === 'endofrange' ? await terms.other_end(term) : null;
        if (other) line = line_of(other.node);
      }
      if (line >= 0) lines.push(line);
    }
    mark_here(lines.length === 0 ? -1 : lines.includes(marked) ? marked : lines[0]);
    // (the document is another: the places gone through are read anew)
    if (walk && !walk.busy && (walk.stamp !== stamp_now() || editor.stale)) await walk_look();
  };
  const read = () => behind(look);
  told.push(() => {
    if (!seen && !card) return;
    clearTimeout(timer);
    // (a caret that only moved: its line; a document that changed: when the hand rests)
    timer = setTimeout(() => { read().catch(error => console.error(error)); }, stamp === stamp_now() ? 120 : 300);
  });

  // ---- to the places of a line ----
  const stops_of = line => {
    const out = [...index.lines[line].terms];
    if (out.length === 0) for (let k = line + 1; k < index.lines.length && index.lines[k].level > index.lines[line].level; k++) out.push(...index.lines[k].terms);
    return out;
  };
  const page_of = async node => { const boxes = await editor.extent(node); return boxes.length > 0 ? boxes[0].page + 1 : 0; };
  const shown_at_caret = () => { const at = view.caret.isConnected ? view.caret : view.gap; at.scrollIntoView?.({ block: 'center', inline: 'nearest' }); };
  async function go(line, { keys = true } = {}) {
    if (!index || !index.lines[line]) return;
    mark(line);
    const l = index.lines[line], stops = stops_of(line), key = key_of(l);
    if (stops.length === 0) { say(`${l.texts.join(', ')} has no place`, 'wrong'); return; }
    const at = ((stops_at.get(key) ?? -1) + 1) % stops.length, term = stops[at];
    stops_at.set(key, at);
    let landed = false, on = 0, end = null, end_on = 0;
    await view.run(async () => {
      landed = await editor.jump(() => editor.land(term.node));
      if (!landed) return;
      on = ((await editor.caret())?.page ?? -1) + 1;
      if (term.kind === 'startofrange') { end = await terms.other_end(term); if (end) end_on = await page_of(end.node); }
    });
    if (!landed) { say('that term is no longer in the document', 'wrong'); return; }
    shown_at_caret();
    const more = [];
    if (end) more.push(button('its end', 'To where the range ends', async () => { await view.run(() => editor.jump(() => editor.land(end.node))); shown_at_caret(); keys_back(); }));
    more.push(button('open', 'The term in its card: changed there, or taken away', () => term_card(term.node)));
    say(`${l.texts.join(', ')}: ${stops.length === 1 ? 'its place' : `place ${at + 1} of ${stops.length}`}${on ? `, on page ${on}` : ''}${term.see ? ` -- it refers to ${term.see}` : ''}${term.kind === 'startofrange' ? (end ? ` -- a range, to page ${end_on || '?'}` : ' -- a range that does not end') : ''}${term.preferred ? ' -- the place to read first' : ''}`, '', ...more);
    if (keys) keys_back();
  }

  // ---- the box ----
  box.addEventListener('input', () => { typed = box.value; marked = -1; render(); list.scrollTop = 0; if (typed !== '' && rows.length > 0) mark(rows[0]); });
  box.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (rows.length === 0) return;
      const at = rows.indexOf(marked), next = rows[Math.max(0, Math.min(rows.length - 1, at + (event.key === 'ArrowDown' ? 1 : at < 0 ? 0 : -1)))];
      while (made < rows.length && rows.indexOf(next) >= made) more_rows();
      mark(next);
      [...list.children].find(row => row.getAttribute?.('data-line') === String(next))?.scrollIntoView?.({ block: 'nearest' });
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const line = marked >= 0 ? marked : rows[0];
      // (the keys stay in the box: the Enter key again goes to the next place)
      if (line !== undefined) go(line, { keys: false });
    } else if (event.key === 'Escape') {
      event.preventDefault();
      if (box.value !== '') { box.value = ''; typed = ''; marked = -1; render(); } else keys_back();
    }
  });

  // ---- cards ----
  const close = (give = true) => {
    if (!card) return;
    card.element.remove();
    page.removeEventListener('mousedown', card.outside, true);
    card = null;
    if (give) keys_back();
  };
  // a card under a point of the window, or under an element
  const open = (anchor, kind = '') => {
    close(false);
    const element = make('div', { class: `dazy-index-card${kind ? ' ' + kind : ''}`, role: 'dialog' });
    page.body.appendChild(element);
    const outside = event => { if (card && !card.element.contains(event.target)) close(false); };
    page.addEventListener('mousedown', outside, true);
    element.addEventListener('keydown', event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); } });
    card = { element, outside };
    const put = () => {
      const at = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: anchor.x, right: anchor.x, top: anchor.y, bottom: anchor.y };
      const size = element.getBoundingClientRect(), wide = page.defaultView.innerWidth, high = page.defaultView.innerHeight;
      const top = at.bottom + 6 + size.height <= high - 8 || at.top - 6 - size.height < 8 ? at.bottom + 6 : at.top - 6 - size.height;
      element.style.left = `${Math.round(Math.max(8, Math.min(at.left, wide - size.width - 8)))}px`;
      element.style.top = `${Math.round(Math.max(8, Math.min(top, high - size.height - 8)))}px`;
    };
    // (it grew -- what it offers came in --: up as far as it must to be seen whole)
    const fit = () => {
      const size = element.getBoundingClientRect(), high = page.defaultView.innerHeight;
      if (size.bottom > high - 8) element.style.top = `${Math.round(Math.max(8, high - size.height - 8))}px`;
    };
    return { element, put, fit };
  };
  const caret_point = () => { const at = (view.caret.isConnected ? view.caret : view.gap).getBoundingClientRect(); return { x: at.left, y: at.bottom }; };

  // A field of a card that offers what the index has while it is typed
  // into: { input, as, value(), taken() } -- `offered(typed)`: what to
  // offer; arrow down and up mark one, the Enter key takes the marked one
  // (and, with none marked, is the card's: `enter`).
  // `marks`: { names, part } -- the elements a name can be marked up with
  // and the part as it is (null: a new one; `mark` the element proposed).
  const field = (into, label, value, { sorted = null, offered = null, enter, title = '', resized = () => {}, marks = null } = {}) => {
    const input = make('input', { autocomplete: 'off', spellcheck: 'false', 'aria-label': label, ...(title ? { title } : {}) });
    input.value = value;
    const row = make('label', {}, make('span', { text: label }), input);
    // (`form`: the part whose way of writing the choice shows)
    let as = null, mark = null, touched = false, form = marks?.part ?? null;
    const show_mark = part => {
      if (!mark) return;
      form = part ?? null;
      const of = part ? mark_of(part) : '';
      // (written otherwise than a name in one element: kept as it is written)
      if (of === null && ![...mark.options].some(o => o.value === '=')) mark.appendChild(new Option('as written', '='));
      mark.value = of ?? '=';
      touched = false;
    };
    if (marks && marks.names.length > 0) {
      mark = make('select', { class: 'mark', 'aria-label': `${label}, marked up as`, title: 'The element this name is marked up with in the index, as the text marks it up: set in a typewriter face there. What stands behind the name in parentheses stays outside. "plain": a notion, no name' });
      mark.appendChild(new Option('plain', ''));
      for (const name of marks.names) mark.appendChild(new Option(name, name));
      row.appendChild(mark);
      show_mark(marks.part);
      // (the element the text has around the name: what is laid, as if chosen)
      if (!marks.part && marks.mark && marks.names.includes(marks.mark)) { mark.value = marks.mark; touched = true; }
      mark.addEventListener('change', () => { touched = true; });
    }
    if (sorted !== null) {
      as = make('input', { class: 'as', autocomplete: 'off', spellcheck: 'false', placeholder: 'sorted as', 'aria-label': `${label}, sorted as`, title: 'What it is filed by, where its text would be filed wrongly: a number written as a word, a sign the filing does not skip' });
      as.value = sorted;
      row.appendChild(as);
      as.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); enter(); } });
    }
    const under = make('div', { class: 'offers' });
    into.append(row, under);
    let shown = [], at = -1;
    const take = offer => {
      input.value = offer.text;
      if (as && offer.part) as.value = offer.part.sortas ?? '';
      if (offer.part) show_mark(offer.part);
      under.replaceChildren();
      shown = []; at = -1;
      input.focus();
    };
    const offer = (typed = false) => {
      shown = offered ? offered(input.value) : [];
      // (typed out, an entry the index has: the card shows how that one is written, unless an element was chosen)
      const exact = typed && !touched ? shown.find(o => o.text === squeezed(input.value) && o.part) : null;
      if (exact) show_mark(exact.part);
      // (the one entry that is what stands in the field already is no offer)
      if (shown.length === 1 && shown[0].text === squeezed(input.value)) shown = [];
      at = -1;
      under.replaceChildren(...shown.map(o => {
        const b = make('button', { type: 'button', tabindex: '-1', title: 'Take this entry of the index: written as it is written there' }, written(make('span'), o.part, o.text), make('small', { text: o.places > 0 ? plural(o.places, 'place') : 'no place' }));
        b.addEventListener('mousedown', event => event.preventDefault());
        b.addEventListener('click', () => take(o));
        return b;
      }));
      resized();
    };
    input.addEventListener('input', () => offer(true));
    input.addEventListener('focus', () => offer());
    input.addEventListener('blur', () => { under.replaceChildren(); shown = []; at = -1; resized(); });
    input.addEventListener('keydown', event => {
      if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && shown.length > 0) {
        event.preventDefault();
        at = event.key === 'ArrowDown' ? Math.min(shown.length - 1, at + 1) : Math.max(-1, at - 1);
        [...under.children].forEach((b, i) => b.classList.toggle('marked', i === at));
      } else if (event.key === 'Enter') {
        event.preventDefault();
        if (at >= 0) take(shown[at]); else enter();
      }
    });
    // (`mark`: the element chosen, '=' as it is written, null without the choice; `touched`: chosen by hand)
    return { input, as, value: () => squeezed(input.value), sortas: () => (as ? squeezed(as.value) : ''), mark: () => (mark ? mark.value : null), touched: () => touched, form: () => form };
  };
  // the part an entry of the index writes for a text at a level, under
  // what stands above it (null: the index has no such entry)
  const known = (level, within, text) => (text === '' ? null : offers(index, text, { level, within, most: 400 }).find(o => o.text === text)?.part ?? null);

  // THE CARD OF A TERM: `term` an index term that is there (null: a new
  // one, for what `here` says), opened at the caret.
  async function term_card(node = -1) {
    let here = null, term = null, section = null, can = null;
    await view.run(async () => {
      can = await terms.able();
      if (!can) return;
      index = await terms.index();
      here = await terms.here();
      const at = node >= 0 ? node : here ? here.term : -1;
      if (at >= 0) {
        term = await terms.term_at(at);
        // (the end of a range says nothing: its beginning is what is opened)
        if (term && term.kind === 'endofrange') term = await terms.other_end(term) ?? term;
      }
      if (!term) section = await terms.section_here();
    });
    if (!can) { tell('this document type has no index terms', 'wrong'); return; }
    if (!term && !here) { tell('the caret is nowhere: an index term stands at a place of the text', 'wrong'); return; }
    if (term && term.kind === 'endofrange') { tell('the end of a range whose beginning is not in the document: taken away in the structure, or with the keys where index terms are shown', 'wrong'); return; }
    render();
    fill_term(open(caret_point()), term, here, section, can);
  }

  function fill_term({ element, put, fit }, term, here, section, can, another = false) {
    element.replaceChildren();
    const fresh = !term || another;
    // (what is selected over paragraphs, or at length, is no wording of an entry)
    const word = here && !here.several && here.text.length <= 60 ? here.text : '';
    const was = fresh ? { primary: { text: word, sortas: '' }, secondary: null, tertiary: null, see: null, seealso: [], preferred: false, kind: '' } : term;
    element.appendChild(make('h4', { text: fresh ? 'a new index term, before the word' : was.kind === 'startofrange' ? 'the index term that begins a range' : 'the index term here' }));
    const note = make('div', { class: 'note' });
    let range = null;
    const enter = () => commit();
    const resized = () => fit();
    const sorted = part => (can.sortas ? part?.sortas ?? '' : null);
    const marks = (part, mark = '') => ({ names: can.names ?? [], part: fresh ? null : part, mark });
    const first = field(element, 'primary', was.primary?.text ?? '', { sorted: sorted(was.primary), enter, resized, marks: marks(was.primary, here?.mark && word !== '' ? here.mark : ''), offered: typed => offers(index, typed, { level: 0 }) });
    const has = name => can.parts.includes(name);
    const second = has('secondary') ? field(element, 'secondary', was.secondary?.text ?? '', { sorted: sorted(was.secondary), enter, resized, marks: marks(was.secondary), offered: typed => offers(index, typed, { level: 1, within: [first.value()] }) }) : null;
    const third = has('tertiary') ? field(element, 'tertiary', was.tertiary?.text ?? '', { sorted: sorted(was.tertiary), enter, resized, marks: marks(was.tertiary), offered: typed => offers(index, typed, { level: 2, within: [first.value(), second.value()] }) }) : null;
    const refers = typed => offers(index, typed.split(';').pop(), { level: 0 });
    const see = has('see') ? field(element, 'see', was.see ?? '', { enter, resized, offered: refers, title: 'The entry that has the places, where this word has none of its own' }) : null;
    const also = has('seealso') ? field(element, 'see also', was.seealso.join('; '), { enter, resized, offered: typed => refers(typed).map(o => ({ ...o, text: [...typed.split(';').slice(0, -1).map(squeezed), o.text].join('; ') })), title: 'Entries a reader of this one would want too; several with a semicolon between them' }) : null;
    let preferred = null;
    if (can.preferred) {
      preferred = make('input', { type: 'checkbox' });
      preferred.checked = was.preferred;
      element.appendChild(make('label', { title: 'significance="preferred": its page stands out in the index -- the one place of a primary that stands beside its secondaries' }, make('span', { text: '' }), preferred, make('span', { text: 'the place that defines it', style: 'flex: 1 1 auto; color: #222; font-size: 13px' })));
    }
    if (fresh && can.range) {
      range = make('select', { 'aria-label': 'Where the term stands' });
      range.appendChild(new Option('this place', ''));
      // (a range of what is selected only where something is: the word the caret is in is not)
      if (here && here.selected && (here.from.holder !== here.to.holder || here.from.at !== here.to.at)) range.appendChild(new Option('what is selected, as a range', 'selection'));
      if (section) range.appendChild(new Option(`this whole ${section.name}, as a range`, 'section'));
      if (here?.selected && here.several) range.value = 'selection';
      if (range.options.length > 1) element.appendChild(make('label', {}, make('span', { text: 'stands for' }), range));
      else range = null;
    }
    const fields = () => {
      const p = first.value(), s = second ? second.value() : '', t = third ? third.value() : '';
      // (a part that says what another entry says is written as that one is; one that stays as it was, as it was)
      // (its markup: the element chosen by hand; else as the entry of that
      // text writes it; else as it was; else in the form the choice shows
      // -- the part's own, or that of an entry taken and then typed over)
      const part = (level, within, text, of, before) => {
        if (text === '') return null;
        const same = !!before && before.text === text, entry = same ? null : known(level, within, text), as = of.sortas(), mark = of.mark(), form = of.form();
        const runs = mark !== null && of.touched() && mark !== '=' ? runs_of(text, mark)
          : entry ? entry.runs
            : same || !form ? undefined : form.text === text ? form.runs : runs_like(text, form);
        return { text, sortas: as !== '' || !entry ? as : entry.sortas ?? '', runs };
      };
      const none = { sortas: () => '', mark: () => null, touched: () => false, form: () => null };
      return {
        primary: part(0, [], p, first, fresh ? null : was.primary), secondary: part(1, [p], s, second ?? none, fresh ? null : was.secondary), tertiary: part(2, [p, s], t, third ?? none, fresh ? null : was.tertiary),
        see: see ? see.value() || null : null, seealso: also ? also.value().split(';').map(squeezed).filter(text => text) : [], preferred: preferred ? preferred.checked : false,
      };
    };
    let busy = false;
    async function commit() {
      if (busy) return;
      const given = fields();
      if (!given.primary) { note.className = 'note wrong'; note.textContent = 'a term is filed under something: the primary is empty'; first.input.focus(); return; }
      busy = true;
      let done = false;
      const how = range ? range.value : '';
      await view.run(async () => {
        if (!fresh) { done = await terms.change(term.node, given); return done; }
        const where = how === 'section' ? await terms.section_here() : await terms.here();
        done = await terms.make(given, where, { range: how !== '' });
        return done;
      });
      busy = false;
      if (!done) { note.className = 'note wrong'; note.textContent = `not done: ${terms.why}`; return; }
      close();
      const under = [given.primary.text, given.secondary?.text, given.tertiary?.text].filter(text => text).join(', ');
      tell(fresh ? `indexed under ${under}${how ? ' -- a range, from here to ' + (how === 'section' ? 'the end of the section' : 'the end of what was selected') : ''}` : `the term is filed under ${under}`, 'changed');
    }
    const buttons = make('div', { class: 'buttons' });
    buttons.appendChild(button(fresh ? 'index it' : 'change', 'The Enter key', () => commit(), { class: 'first' }));
    if (!fresh) {
      buttons.appendChild(button(term.kind === 'startofrange' ? 'take the range away' : 'take away', term.kind === 'startofrange' ? 'The term and the end of its range go: one step' : 'The term goes', async () => {
        let done = false;
        await view.run(async () => { done = await terms.remove(term.node); return done; });
        if (!done) { note.className = 'note wrong'; note.textContent = `not done: ${terms.why}`; return; }
        close();
        tell(term.kind === 'startofrange' ? 'the range is taken out of the index' : 'the term is taken away', 'changed');
      }));
      if (here) buttons.appendChild(button('another term here', 'A second term at this place: the same thing filed under another word too', () => { fill_term({ element, put, fit }, term, { ...here, text: '' }, null, can, true); }));
    }
    buttons.appendChild(button('close', 'The Escape key', () => close()));
    element.append(buttons, note);
    if (fresh && here && here.text === '' && !another) { note.textContent = 'the caret stands at no word: the term is laid where it stands'; }
    put();
    first.input.focus();
    first.input.select?.();
  }

  // what is asked before a command on a line: a card with fields, the
  // Enter key takes it
  const ask = (anchor, title, rows_asked, said, command) => {
    const { element, put, fit } = open(anchor);
    element.appendChild(make('h4', { text: title }));
    const note = make('div', { class: 'note', text: said });
    let busy = false;
    const enter = async () => {
      if (busy) return;
      busy = true;
      const why = await command(fields.map(f => f.value()), fields);
      busy = false;
      if (why) { note.className = 'note wrong'; note.textContent = why; } else close();
    };
    const fields = rows_asked.map(asked => field(element, asked.label, asked.value ?? '', { enter, offered: asked.offered ?? null, resized: () => fit(), marks: asked.marks ?? null }));
    const buttons = make('div', { class: 'buttons' }, button('do it', 'The Enter key', enter, { class: 'first' }), button('close', 'The Escape key', () => close()));
    element.append(buttons, note);
    put();
    fields[0].input.focus();
    fields[0].input.select?.();
  };
  // a command on a line: one step of the document, and what it did said
  const done_of = async (command, said) => {
    let n = -1;
    await view.run(async () => { n = await command(); return n >= 0; });
    if (n < 0) return `not done: ${terms.why}`;
    say(said(n), 'changed');
    tell(said(n), 'changed');
    return '';
  };

  // the commands of a line
  function menu(line, from) {
    const l = index.lines[line], name = l.texts.join(', '), own = l.texts[l.level], under = l.texts.slice(0, l.level);
    mark(line);
    // (the list may be made anew under a card: where the button was)
    const was = from.getBoundingClientRect(), anchor = { x: was.left, y: was.bottom };
    const { element, put } = open(anchor, 'menu');
    for (const w of index.wrong.filter(w => w.line === line)) element.appendChild(make('div', { class: 'said', text: WRONG[w.kind] }));
    const item = (text, title, command) => element.appendChild(button(text, title, command));
    const all = [...l.terms];
    for (let k = line + 1; k < index.lines.length && index.lines[k].level > l.level; k++) all.push(...index.lines[k].terms);
    const stops = stops_of(line), shown_stop = stops[Math.max(0, stops_at.get(key_of(l)) ?? 0)] ?? null;
    if (shown_stop) item(stops.length > 1 ? 'open the term of the place shown' : 'open its term', 'The card of the term: its parts, what it refers to, taken away', async () => { close(false); await view.run(() => editor.land(shown_stop.node)); shown_at_caret(); term_card(shown_stop.node); });
    item('another wording everywhere \u2026', `Every term filed under this line says the new wording: ${plural(all.length, 'term')}, one step`, () => {
      const names = terms.can?.names ?? [];
      ask(anchor, `another wording for \u201C${own}\u201D, in ${plural(all.length, 'term')}`, [{ label: 'wording', value: own, marks: { names, part: l.part }, offered: typed => offers(index, typed, { level: l.level, within: under }).filter(o => o.line !== line) }],
        `A wording the index has already makes the two entries one.${names.length > 0 ? ' The element beside it is what the name is marked up with in every term of the line: with the wording as it is, they are all written alike.' : ''}`,
        ([text], [asked]) => {
          // (the element chosen by hand is set in all of them; else they keep the line's own)
          const mark = asked.touched() && asked.mark() !== '=' ? asked.mark() : undefined;
          if (text === '') return 'an entry is filed under something';
          if (text === own && mark === undefined && l.shapes.length < 2) return 'that is its wording';
          return done_of(() => terms.reword(index, line, text, { mark }), n => (text === own ? `${name} is written alike in ${plural(n, 'term')} now -- one step to take back` : `${name} is ${[...under, text].join(', ')} now, in ${plural(n, 'term')} -- one step to take back`));
        });
    });
    item('make one with \u2026', 'The terms of this line are filed under another line of the index from now on', () => {
      const others = typed => found(index, typed).map(hit => hit.line).filter(other => other !== line && index.lines[other].level === l.level).slice(0, 8).map(other => ({ text: index.lines[other].texts.join(', '), places: index.lines[other].places, line: other, part: null }));
      ask(anchor, `\u201C${name}\u201D made one with`, [{ label: 'the entry', value: '', offered: others }], 'Type the first letters of the entry that stays, and take it from those offered.',
        ([text]) => {
          const into = index.lines.findIndex((other, at) => at !== line && other.level === l.level && other.texts.join(', ') === text);
          return into < 0 ? 'the index has no such entry at this level: take one of those offered' : done_of(() => terms.merge(index, line, into), n => `${name} is one with ${text} now: ${plural(n, 'term')} -- one step to take back`);
        });
    });
    if (l.level === 0) {
      item('under another entry \u2026', 'Its places become a secondary of another primary', () => {
        ask(anchor, `\u201C${own}\u201D under another entry`, [{ label: 'primary', value: '', offered: typed => offers(index, typed, { level: 0 }).filter(o => o.line !== line) }, { label: 'secondary', value: own }], 'What it has as secondaries become its tertiaries.',
          ([primary, secondary]) => (primary === '' ? 'under which entry?' : primary === own ? 'that is the entry itself' : done_of(() => terms.under(index, line, primary, secondary), n => `${own} stands under ${primary} now${secondary ? ', as ' + secondary : ''}: ${plural(n, 'term')} -- one step to take back`)));
      });
    }
    item('where else it stands', 'The places where its words stand in the text and no term of it stands in the same paragraph, listed in the order of the book, each with its sentence: a key goes to one, a key indexes it and goes on to the next', () => { close(false); walk_begin(line); });
    item(`take ${all.length === 1 ? 'its term' : `all ${all.length} terms`} away`, 'Every term filed under this line goes, a range with its end: one step', async () => {
      close(false);
      const why = await done_of(() => terms.remove_all(index, line), n => `${name}: ${plural(n, 'term')} taken out of the document -- one step to take back`);
      if (why) say(why, 'wrong');
      keys_back();
    });
    put();
    element.querySelector('button')?.focus();
  }

  // ---- where the words of an entry stand and are not indexed ----
  const walk_shown = on => {
    for (const [element, hide] of [[walk_bar, !on], [places, !on], [list, on]]) {
      if (hide) element.setAttribute('hidden', ''); else element.removeAttribute('hidden');
      element.hidden = hide;
    }
  };
  const walk_end = text => {
    walk = null;
    walk_shown(false);
    walk_bar.replaceChildren();
    places.replaceChildren();
    if (text) say(text);
    keys_back();
  };
  // the row of a place: its sentence, what was looked for marked in it
  let walk_made = 0;
  const place_row = at => {
    const place = walk.places[at];
    const said = button('', 'To this place in the text', () => walk_to(at), { class: 'said' });
    for (const [text, found_there] of place.said) said.appendChild(found_there ? make('b', { text }) : page.createTextNode(text));
    if (place.more > 0) said.appendChild(make('small', { text: ` +${place.more}`, title: `${place.more === 1 ? 'once' : `${place.more} times`} more in this paragraph` }));
    return make('div', { class: `place${at === walk.at ? ' marked' : ''}`, role: 'listitem', 'data-at': String(at) }, said,
      button('+', 'A term of the entry here, and on to the next place', () => walk_take(at), { class: 'take', 'aria-label': 'index here' }));
  };
  const more_places = () => {
    for (const to = Math.min(walk.places.length, walk_made + ROWS); walk_made < to; walk_made++) {
      const place = walk.places[walk_made];
      if (walk_made === 0 || place.heading !== walk.places[walk_made - 1].heading) places.appendChild(make('div', { class: 'under', text: place.heading || '\u2014' }));
      places.appendChild(place_row(walk_made));
    }
  };
  places.addEventListener('scroll', () => { if (walk && walk_made < walk.places.length && places.scrollTop + places.clientHeight > places.scrollHeight - 400) more_places(); });
  const row_at = at => [...places.children].find(row => row.getAttribute?.('data-at') === String(at)) ?? null;
  // which place of how many it is, said over the list
  const walk_says = (on = 0) => {
    const n = walk.places.length;
    walk.on = on;
    walk.said.textContent = `\u201C${walk.name}\u201D stands here${on ? `, on page ${on},` : ''} and no term of it is in the paragraph: place ${walk.at + 1} of the ${n} that ${n === 1 ? 'is' : 'are'} left${walk.taken ? `, ${walk.taken} indexed` : ''}`;
  };
  // a place marked in the list, its row in sight
  const walk_mark = at => {
    walk.at = at;
    while (walk_made <= at && walk_made < walk.places.length) more_places();
    for (const row of places.children) if (row.classList?.contains('place')) row.classList.toggle('marked', Number(row.getAttribute('data-at')) === at);
    const row = row_at(at);
    row?.scrollIntoView?.({ block: 'nearest' });
    return row;
  };
  // THE PLACES READ, for the document as it stands (asked behind the
  // commands, or in a reading that is): the walk is at the place it was
  // at where that is still one, else at the first of those that followed
  // it (`from`: how far behind where it was the looking begins), else
  // round at the first. It ends where there is none.
  async function walk_look(from = 0) {
    const now = await terms.index();
    const line = now.lines.findIndex(l => l.texts.length === walk.texts.length && l.texts.every((text, k) => text === walk.texts[k]));
    const got = line < 0 ? null : await terms.unindexed(now, line);
    if (!walk) return;
    if (!got) { walk_end(`${walk.name}: ${line < 0 ? 'the index has no such line any more' : terms.why}`); return; }
    const first = walk.index === null, was = walk.places, stood = walk.at;
    // (how many were indexed since it began: by the document, so that a term taken back is none)
    if (first) walk.began = got.indexed;
    Object.assign(walk, { index: now, line, stamp: stamp_now(), places: got.places, taken: Math.max(0, got.indexed - walk.began) });
    if (got.places.length === 0) {
      walk_end(`${walk.name}: ${!first ? `no more places -- ${plural(walk.taken, 'place')} indexed`
        : got.said === null ? 'there is nothing in its wording to look for'
          : got.stood === 0 ? `its words stand nowhere in the text (looked for: ${got.said.join(', with ')})`
            : `its words stand in ${plural(got.stood, 'paragraph')}, and ${got.stood === 1 ? 'it has' : 'each has'} a term of it or lies in a range of it`}`);
      return;
    }
    const by_key = new Map(got.places.map((place, at) => [place.key, at]));
    let at = -1;
    for (let k = 0; k < was.length && at < 0; k++) at = by_key.get(was[(Math.max(0, stood) + from + k) % was.length].key) ?? -1;
    walk.at = at < 0 ? 0 : at;
    // (the rows are made anew: the keys stay with the list where they were in it)
    const top = places.scrollTop, keys = places.contains(page.activeElement);
    walk_made = 0;
    places.replaceChildren();
    more_places();
    while (walk_made < walk.places.length && (walk_made <= walk.at || places.scrollHeight < top + places.clientHeight)) more_places();
    places.scrollTop = top;
    if (keys) row_at(walk.at)?.querySelector('button')?.focus();
    walk_says(first || was[stood]?.key !== walk.places[walk.at].key ? 0 : walk.on);
  }
  // to a place: its words selected on the page, its row marked, the keys in the list
  async function walk_to(at) {
    if (!walk || walk.busy || !walk.places[at]) return;
    for (let again = 0; again < 2 && walk; again++) {
      walk_mark(at);
      const place = walk.places[at];
      let gone = false, on = 0;
      await view.run(async () => { gone = await editor.select_between(place.from, place.to); if (gone) on = ((await editor.caret())?.page ?? -1) + 1; });
      if (!walk) return;
      // (the document was another than the one read: read anew, and there once more)
      if (gone && walk.stamp === stamp_now() && !editor.stale) { shown_at_caret(); walk_says(on); break; }
      await behind(() => walk && walk_look());
      if (!walk) return;
      at = walk.at;
    }
    row_at(walk.at)?.querySelector('button')?.focus();
  }
  const walk_step = by => { if (walk && walk.places.length > 0) return walk_to((Math.max(0, walk.at) + by + walk.places.length) % walk.places.length); };
  // a place gets a term of the entry, and the walk is at the next
  async function walk_take(at = walk ? walk.at : -1) {
    if (!walk || walk.busy || !walk.places[at]) return;
    walk.busy = true;
    walk.at = at;
    let done = false;
    try {
      await view.run(async () => { done = await terms.unindexed_take(walk.index, walk.line, walk.places[at]); return done; });
      if (!walk) return;
      if (!done) say(`not indexed there: ${terms.why}`, 'wrong');
      await behind(() => walk && walk_look(done ? 1 : 0));
    } finally { if (walk) walk.busy = false; }
    if (walk) await walk_to(walk.at);
  }
  const walk_done = () => { if (walk) walk_end(`${walk.name}: ${plural(walk.taken, 'place')} indexed, ${walk.places.length} left`); };
  const walk_key = event => {
    if (!walk || event.metaKey || event.ctrlKey || event.altKey) return;
    // (the Enter key on the "+" of a row is that button's)
    const own = event.target?.classList?.contains('take') && (event.key === 'Enter' || event.key === ' ');
    if (event.key === 'Escape') { event.preventDefault(); walk_done(); }
    else if (own) return;
    else if (event.key === 'Enter' || event.key === 'i') { event.preventDefault(); walk_take(); }
    else if (event.key === 'ArrowDown' || event.key === 'ArrowRight' || event.key === ' ' || event.key === 'n') { event.preventDefault(); walk_step(1); }
    else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft' || event.key === 'p') { event.preventDefault(); walk_step(-1); }
  };
  walk_bar.addEventListener('keydown', walk_key);
  places.addEventListener('keydown', walk_key);
  async function walk_begin(line) {
    const l = index && index.lines[line];
    if (!l) return;
    if (walk) walk_end('');
    const said = make('span', { text: 'looking \u2026' });
    walk = { texts: [...l.texts], name: l.texts.join(', '), places: [], at: -1, on: 0, taken: 0, began: 0, said, busy: false, stamp: '', index: null, line: -1 };
    walk_bar.replaceChildren(said,
      button('index here', 'The Enter key: a term of the entry right before its words here, one step, and on to the next place', () => walk_take(), { class: 'first' }),
      button('pass', 'The arrow down, or the space bar: on to the next place; the arrow up goes back', () => walk_step(1)),
      button('done', 'The Escape key', () => walk_done()));
    walk_shown(true);
    await behind(() => walk && walk_look());
    if (walk) await walk_to(walk.at);
  }

  return {
    terms,
    // "index this": the card of the term at the caret, or of a new one
    term: () => term_card(),
    // the card of a term that is there
    card: node => term_card(node),
    // ... of one the caret is not at: the caret taken there first, the page in sight
    async card_at(node) {
      let landed = false;
      await view.run(async () => { landed = await terms.term_at(node) !== null && await editor.land(node); });
      if (!landed) return false;
      shown_at_caret();
      await term_card(node);
      return true;
    },
    // the card of the term the caret is IN, where it is in one (a term
    // the pages show): true if it was opened
    async term_within() {
      let node = -1;
      await view.run(async () => { if (await terms.able()) node = await terms.within(); });
      if (node >= 0) await term_card(node);
      return node >= 0;
    },
    // the panel is seen, or no longer: seen, it reads the terms
    shown(on) { seen = on; if (on) read().catch(error => console.error(error)); else if (walk) walk_end(''); },
    // the keys into the box of the panel
    focus() { box.focus(); box.select?.(); },
    // the index as the panel has it (null before it was read)
    get index() { return index; },
    // the places where the words of a line stand and are not indexed, gone
    // through in the place of the list ("where else it stands")
    where_else: line => walk_begin(line),
    read,
    go,
    close,
  };
}
