// web/targets.mjs -- WHAT A REFERENCE MAY REFER TO, BY ITS TITLE: the
// elements of a document that have an ID, found by the words of their
// headings where a list of the IDs asks a hand to know them by heart.
//
//   const targets = target_picker(editor, { headings: ['title'], leave_out: ['indexterm'] });
//   targets.field(id)                 // a field for an attribute that refers to one: has `value`,
//                                     // says `change`, as a <select> of the IDs would
//   targets.pick(anchor, id => ...)   // one chosen in a card under a button
//
// path_bar and element_bar are given it (`targets`); without it they have
// their lists of the IDs.
//
// The titles are read from the document as the editor has it written
// (`editor.text`), in one pass and only when a field is made: nothing is
// asked of the core, and nothing is done for a key in the text.

const STYLE = `
.dazy-target { position: relative; display: block; flex: 1; min-width: 0; }
.dazy-card label:has(.dazy-target) { align-items: baseline; }
.dazy-target input { width: 100%; box-sizing: border-box; font: inherit; }
.dazy-target-list { margin-top: 3px; max-height: 38vh; overflow: auto; border: 1px solid #d3d3da; border-radius: 4px; background: #fff; }
.dazy-target-list[hidden] { display: none; }
.dazy-target-list div { display: flex; gap: 8px; align-items: baseline; padding: 2px 6px; cursor: default; white-space: nowrap; }
.dazy-target-list div[aria-selected="true"] { background: #d9e4fb; }
.dazy-target-list b { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; font-weight: 400; }
.dazy-target-list i { flex: 1 1 0; min-width: 0; overflow: hidden; text-overflow: ellipsis; font-style: normal; font-size: 11px; color: #888; }
.dazy-target-list code { flex: 0 1 auto; max-width: 45%; overflow: hidden; text-overflow: ellipsis; font: 11px ui-monospace, monospace; color: #777; }
.dazy-target-list p { margin: 0; padding: 4px 6px; color: #777; }
.dazy-card:has(.dazy-target-list:not([hidden])) { width: 40em; max-width: calc(100vw - 24px); box-sizing: border-box; }
.dazy-target-card { position: fixed; z-index: 20; width: 40em; max-width: calc(100vw - 24px); box-sizing: border-box; padding: 8px; background: #fff; border: 1px solid #bbb; border-radius: 6px; box-shadow: 0 2px 12px rgba(0, 0, 0, .22); font: 13px system-ui, sans-serif; color: #222; }
.dazy-target-card .dazy-target-list { max-height: 55vh; }
`;

const MARKUP = /<!--[^]*?-->|<\?[^]*?\?>|<!\[CDATA\[([^]*?)\]\]>|<\/([^\s>]+)\s*>|<([^\s<>\/!?]+)((?:\s+[^\s=<>\/]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const plain = text => text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (all, hex, number, name) => hex ? String.fromCodePoint(parseInt(hex, 16)) : number ? String.fromCodePoint(Number(number)) : ENTITIES[name] ?? all);
const one_line = text => plain(text).replace(/\s+/g, ' ').trim();

const ABOUT = /(info|^head|^header)$/i;

// THE ELEMENTS OF A DOCUMENT THAT HAVE AN ID, in its order: [{ id,
// element, title, within, level }]
//
// title    the text of the heading that is right in the element, or in the
//          first element of it, where that is one for what is said about
//          it (`info`, `head`, `header`); without one, how the text of the
//          element begins; '' where it has none
// headed   whether that is a heading
// within   the title of the element around it that has one
// level    how many elements with an ID are around it
//
// `headings`: the names of the elements that are headings; `leave_out`:
// those whose text is not read with what is around them (an index term, a
// footnote).
export function targets_of(xml, { headings = ['title'], leave_out = [] } = {}) {
  const heading = new Set(headings), out = new Set(leave_out), found = [], open = [], around = [];
  // (the heading being read, and how deep in something left out)
  let reading = null, unread = 0;
  const LONG = 80;
  const say = text => {
    if (unread > 0) { const own = open.findLast(o => o.target); if (own && out.has(own.name) && own.target.text.length < LONG) own.target.text += text; return; }
    if (reading) reading.text += text;
    for (let i = around.length - 1; i >= 0 && around[i].text.length < LONG; i--) around[i].text += text;
  };
  for (const [, cdata, end, name, attributes, empty, text] of xml.matchAll(MARKUP)) {
    if (text !== undefined) say(text);
    else if (cdata !== undefined) say(cdata.replace(/&/g, '&amp;'));
    else if (end !== undefined) {
      const last = open.pop();
      if (!last) continue;
      if (last.out) unread--;
      if (last.reads) { last.reads.title = one_line(reading.text); last.reads.headed = last.reads.title !== ''; reading = null; }
      if (last.target) around.pop();
      // (two paragraphs are two words)
      say(' ');
    } else if (name !== undefined) {
      const parent = open.at(-1), id = /\s(?:xml:)?id\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(attributes);
      let target = null;
      if (id) {
        target = { id: plain(id[1] ?? id[2]), element: name, title: '', headed: false, over: around.at(-1) ?? null, level: around.length, text: '' };
        found.push(target);
      }
      if (parent) parent.held++;
      if (empty) continue;
      const entry = { name, target, held: 0, out: out.has(name), reads: null, first: parent ? parent.held === 1 : true };
      if (entry.out) unread++;
      if (!reading && unread === 0 && heading.has(name)) {
        const over = parent?.target ? parent.target : parent?.first && ABOUT.test(parent.name) ? open.at(-2)?.target : null;
        if (over && !over.headed) { entry.reads = over; reading = { text: '' }; }
      }
      open.push(entry);
      if (target) around.push(target);
    }
  }
  return found.map(({ id, element, title, headed, over, level, text }) => {
    let within = over;
    while (within && !within.headed) within = within.over;
    const begins = one_line(text);
    return { id, element, title: headed ? title : begins.length > 60 ? begins.slice(0, 59).trimEnd() + '\u2026' : begins, headed, within: within?.title ?? '', level };
  });
}

// letters as a hand looks for them: no capitals, no accents
const folded = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// WHAT IS FOUND of them by what is typed: every word of it in the title or
// in the ID. Those whose title or ID begins with it come first, in the
// order of the document otherwise; all of them for nothing typed.
export function targets_found(targets, typed) {
  const sought = folded(typed).trim(), words = sought.split(/\s+/).filter(word => word);
  if (words.length === 0) return targets;
  const first = [], other = [];
  for (const target of targets) {
    const title = folded(target.title), id = folded(target.id);
    if (!words.every(word => title.includes(word) || id.includes(word))) continue;
    (title.startsWith(sought) || id.startsWith(sought) ? first : other).push(target);
  }
  return [...first, ...other];
}

let lists = 0;

export function target_picker(editor, { headings = ['title'], leave_out = [] } = {}) {
  if (!document.getElementById('dazy-target-style')) {
    const style = document.createElement('style');
    style.id = 'dazy-target-style';
    style.textContent = STYLE;
    document.head.appendChild(style);
  }
  let read = null, known = [];
  const targets = () => {
    if (read !== editor.text) { known = targets_of(editor.text, { headings, leave_out }); read = editor.text; }
    return known;
  };

  const field = (value = null) => {
    const all = targets(), box = document.createElement('div'), input = document.createElement('input'), list = document.createElement('div');
    box.className = 'dazy-target';
    list.className = 'dazy-target-list';
    list.id = `dazy-target-list-${++lists}`;
    list.hidden = true;
    list.setAttribute('role', 'listbox');
    input.type = 'text';
    input.spellcheck = false;
    input.autocomplete = 'off';
    input.placeholder = 'a title or an ID \u2026';
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-controls', list.id);
    input.setAttribute('aria-expanded', 'false');
    box.append(input, list);
    let chosen = value ?? '', shown = [], rows = [], at = -1;
    const named = () => {
      const target = all.find(t => t.id === chosen);
      input.value = target?.title || chosen;
      input.title = target ? `${target.id} (${target.element})` : chosen;
    };
    const mark = (to, block = 'nearest') => {
      rows[at]?.setAttribute('aria-selected', 'false');
      at = rows.length === 0 ? -1 : Math.max(0, Math.min(rows.length - 1, to));
      if (at < 0) { input.removeAttribute('aria-activedescendant'); return; }
      rows[at].setAttribute('aria-selected', 'true');
      input.setAttribute('aria-activedescendant', rows[at].id);
      // (the list is scrolled, and nothing around it)
      const top = rows[at].offsetTop - list.offsetTop, height = rows[at].offsetHeight;
      if (block === 'center') list.scrollTop = top - list.clientHeight / 2;
      else if (top < list.scrollTop) list.scrollTop = top;
      else if (top + height > list.scrollTop + list.clientHeight) list.scrollTop = top + height - list.clientHeight;
    };
    const show = typed => {
      shown = targets_found(all, typed);
      const narrowed = typed.trim() !== '';
      rows = shown.map((target, n) => {
        const row = document.createElement('div'), title = document.createElement('b'), about = document.createElement('i'), id = document.createElement('code');
        row.id = `${list.id}-${n}`;
        row.setAttribute('role', 'option');
        row.setAttribute('aria-selected', 'false');
        title.textContent = target.title || target.id;
        if (!narrowed) title.style.paddingLeft = `${Math.min(target.level, 8) * 12}px`;
        // (found by a word, it has lost its place among the others: what it is in says it)
        about.textContent = target.element + (narrowed && target.within ? ` in \u201c${target.within}\u201d` : '');
        id.textContent = target.id;
        row.title = `${target.title || target.id}\n${target.element}${target.within ? ` in \u201c${target.within}\u201d` : ''}\n${target.id}`;
        row.append(title, about, id);
        return row;
      });
      if (rows.length === 0) {
        const none = document.createElement('p');
        none.textContent = all.length === 0 ? 'nothing in the document has an ID' : 'no title and no ID has that';
        list.replaceChildren(none);
      } else list.replaceChildren(...rows);
      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      at = -1;
      const now = narrowed ? 0 : shown.findIndex(t => t.id === chosen);
      mark(Math.max(0, now), narrowed ? 'nearest' : 'center');
    };
    const shut = () => {
      list.hidden = true;
      list.replaceChildren();
      rows = [];
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
      named();
    };
    const take = target => {
      const other = target.id !== chosen;
      chosen = target.id;
      shut();
      if (other) box.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const all_shown = () => { if (list.hidden && !input.disabled) { input.select(); show(''); } };
    input.addEventListener('click', all_shown);
    input.addEventListener('input', event => { event.stopPropagation(); show(input.value); });
    // (the browser's own word of a text that was typed: the field says what was chosen)
    input.addEventListener('change', event => event.stopPropagation());
    input.addEventListener('keydown', event => {
      const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 }[event.key];
      if (step) {
        event.preventDefault();
        if (list.hidden) all_shown(); else mark(at + step);
      } else if (event.key === 'Enter' && !list.hidden) {
        event.preventDefault();
        event.stopPropagation();
        if (at >= 0) take(shown[at]);
      } else if (event.key === 'Escape' && !list.hidden) {
        event.preventDefault();
        event.stopPropagation();
        shut();
        box.dispatchEvent(new Event('dazy-shut'));
      }
    });
    // (the keys stay in the field, and a click on a row is none on the
    // label the field stands in)
    list.addEventListener('mousedown', event => event.preventDefault());
    list.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      const n = rows.findIndex(row => row.contains(event.target));
      if (n >= 0) take(shown[n]);
    });
    input.addEventListener('blur', () => { if (!list.hidden) shut(); });
    Object.defineProperty(box, 'value', { get: () => chosen, set: to => { chosen = to ?? ''; named(); } });
    Object.defineProperty(box, 'disabled', { get: () => input.disabled, set: to => { input.disabled = to; } });
    box.focus = options => input.focus(options);
    box.open = all_shown;
    named();
    return box;
  };

  // ONE CHOSEN IN A CARD under what was pressed: `take` is told its ID,
  // `back` is called when the card has gone, chosen or not.
  let card = null;
  const pick = (anchor, take, back = () => {}) => {
    if (card) { card.away(); return; }
    const root = document.createElement('div'), choice = field();
    root.className = 'dazy-target-card';
    root.appendChild(choice);
    document.body.appendChild(root);
    const box = anchor.getBoundingClientRect();
    root.style.left = Math.max(4, Math.min(box.left, window.innerWidth - root.offsetWidth - 8)) + 'px';
    root.style.top = box.bottom + 3 + 'px';
    anchor.setAttribute('aria-expanded', 'true');
    const outside = event => { if (!root.contains(event.target) && !anchor.contains(event.target)) away(); };
    const away = () => {
      if (!card) return;
      card = null;
      document.removeEventListener('mousedown', outside, true);
      root.remove();
      anchor.setAttribute('aria-expanded', 'false');
      back();
    };
    card = { away };
    document.addEventListener('mousedown', outside, true);
    choice.addEventListener('change', () => { const id = choice.value; away(); take(id); });
    choice.addEventListener('dazy-shut', away);
    choice.focus();
    choice.open();
  };

  return { field, pick, targets };
}
