// web/path.mjs -- the elements of a document seen without a tag in its
// text, for a page that shows the editor (the sample page, the
// application's): a row that names the elements the caret is in, from the
// document element down.
//
//   const told = [];                       // called after every command
//   path_bar(element, editor, view, told, { asked });
//
// `asked`: { element: [attribute, ...] } -- attributes an element is asked
// for when it comes in although its declaration does not demand them (what
// a reference refers to, where the DTD leaves it more than one way).
// `used`: in the card of an element, an attribute the document uses on
// elements of that name has its field at once, and where it takes any
// text it offers the values it has there (Editor `values_used`) -- the
// `role` of an `emphasis` is chosen among those the document knows.
// `over`: an element that takes text and is asked for attributes is laid
// over what is selected WITH them (Editor `mark_element`), where without
// this it comes in at the caret, empty.
// What is given back: { asks(name), take(anchor, name) } -- whether an
// element is asked for attributes when it comes in, and that element of
// the caret's catalogue taken as "insert" takes it, the card under
// `anchor` (false where the document does not take it there).
// `selected`: where ONE element is all that is selected -- an element
// just laid over a word -- the row names it behind those it is in (Editor
// `element_selected`), and its card is a click away.
//
// `wholes`: the card of an element that comes and goes as a whole changes
// its attributes, too -- what a reference refers to. Without it they are
// shown and refused: a field that a host fills.
//
// `targets`: a field for an attribute that refers to an element finds it by
// its title (web/targets.mjs); without it, a list of the IDs.
//
// `beside`: an element that comes and goes as a whole and stands right
// beside the caret (Editor `atom_beside`) is named behind them, apart: the
// keys of the caret go over it and never into it.
//
//  - The pointer over a name: that element's EXTENT is drawn over the
//    pages (View `point_at`), a frame around what it takes there.
//  - A click on a name opens the element's card: its attributes, each as
//    its declaration takes it (a list for a group and for what refers to
//    an ID), and the catalogue of the place before it and of the place
//    behind it. The frame stays while the card is open.
//  - "insert" is THE CATALOGUE of the caret: what the document takes
//    there, and before and behind the paragraph the caret is in. What is
//    typed narrows it, and the Enter key takes the best of what is left:
//    the element of that name before one that begins with it. What takes
//    text is, at the caret, a mark (over what is selected, or over what is
//    typed next); anything else comes in with the least it must hold. An element
//    that must have an attribute asks for it first; one the catalogue
//    cannot make (an element it must hold must have an attribute) is
//    named and cannot be chosen.
//  - BETWEEN ELEMENTS (Editor `between`) the row ends with the two tags
//    the caret stands between, and THE CATALOGUE OF THAT PLACE IS SHOWN AT
//    ONCE, under the caret, for as long as the caret is there: every
//    element of it comes in whole, none is a mark. It takes no key until
//    it is asked to -- the arrows go on moving the caret, and it follows --:
//    the Enter key puts the keys into its field, and so does text typed
//    there, which narrows it (View `on_between`): nothing typed between
//    elements becomes text. In the field the Enter key takes the name
//    that is marked -- the best of what is left --, and the arrows down
//    and up mark another. A click on a name takes that element. The Escape key sends it away until the
//    caret stands elsewhere.
//  - AROUND ELEMENTS: where elements are selected as wholes (Editor
//    `elements_selected`) what is shown under the caret is what can be
//    laid AROUND them -- a note around a paragraph, a section around
//    paragraphs, named with what comes in with it ("sect2 + title") --,
//    narrowed and taken the same way. The card of an element has the same
//    for that element ("wrap in"), and "unwrap": its tags go, what it
//    holds stays.
// `tips`: what the document type says of its elements and attributes for
// who chooses among them (`tips_of` of web/hints.mjs) -- a name of the row
// and of a catalogue has its tip where the pointer rests on it, a
// catalogue says under its names the tip of the one that is marked or
// pointed at, a card says its element's under the name, and an attribute
// and the values it is declared to take say theirs.
// `cards(node, name)`: a card of the page's own for an element of the
// row -- true where it opened one, and then the row opens none (an index
// term has the index's card: its parts, what it refers to).
// The row keeps the keys where they are; a card and a list take them
// while they are open (the Escape key closes them) and give them back.
import { FILE_WHY } from './editor.mjs';

const STYLE = `
.dazy-path { display: flex; flex-wrap: wrap; gap: 2px; align-items: center; font: 12px ui-monospace, monospace; }
.dazy-path button { font: inherit; padding: 1px 6px; border: 1px solid transparent; border-radius: 4px; background: none; color: #333; }
.dazy-path button:hover, .dazy-path button[aria-expanded="true"] { border-color: #b5b5bd; background: #fff; }
.dazy-path .dazy-insert { border-color: #b5b5bd; background: #fff; margin-left: 8px; font-family: system-ui, sans-serif; }
.dazy-path span { color: #999; }
.dazy-path button.dazy-beside { color: #666; border-style: dashed !important; margin-left: 4px; }
.dazy-path .dazy-place { margin-left: 6px; padding: 0 4px; color: #8a2414; background: #fff; border: 1px solid #e2b5ad; border-radius: 3px; }
.dazy-card { position: fixed; z-index: 20; min-width: 15em; max-width: 26em; max-height: 70vh; overflow: auto; padding: 8px; background: #fff; border: 1px solid #bbb; border-radius: 6px; box-shadow: 0 2px 12px rgba(0, 0, 0, .22); font: 13px system-ui, sans-serif; color: #222; }
.dazy-card h4 { margin: 6px 0 3px; font: 600 12px system-ui, sans-serif; color: #666; }
.dazy-card h4:first-child { margin-top: 0; }
.dazy-card .name { font: 600 13px ui-monospace, monospace; }
.dazy-card label { display: flex; gap: 6px; align-items: center; margin: 3px 0; }
.dazy-card label span { flex: 0 0 7.5em; overflow: hidden; text-overflow: ellipsis; font-family: ui-monospace, monospace; font-size: 12px; }
.dazy-card label input, .dazy-card label select { flex: 1; min-width: 0; font: inherit; }
.dazy-card > input { width: 100%; box-sizing: border-box; font: inherit; margin-bottom: 4px; }
.dazy-card .entries { display: flex; flex-wrap: wrap; gap: 3px; }
.dazy-card .entries button, .dazy-card .row button { font: 12px ui-monospace, monospace; padding: 2px 7px; border: 1px solid #b5b5bd; border-radius: 4px; background: #fff; }
.dazy-card .row { display: flex; gap: 4px; margin-top: 6px; }
.dazy-card .row button { font-family: system-ui, sans-serif; }
.dazy-card .row.file input { flex: 1 1 auto; min-width: 14em; font: 12px ui-monospace, monospace; padding: 2px 4px; }
.dazy-card button:disabled { color: #aaa; border-color: #ddd; }
.dazy-card .entries button i { font-style: normal; color: #888; }
.dazy-card .said { margin-top: 6px; color: #a14a00; }
.dazy-card .tip { margin: 3px 0 4px; font: 12px system-ui, sans-serif; color: #555; }
.dazy-card .tip:empty { display: none; }
.dazy-card .under { position: sticky; bottom: -8px; margin: 6px -8px -8px; padding: 4px 8px 6px; background: #fff; border-top: 1px solid #e4e4ea; }
.dazy-card .under:not(:has(> :not([hidden]))) { display: none; }
.dazy-card .under .tip, .dazy-card .under .tip:empty { display: block; margin: 0; height: 3.75em; line-height: 1.25; overflow: hidden; }
.dazy-card .under .tip[hidden] { display: none; }
.dazy-card .under .said { margin-top: 2px; }
.dazy-card > select { max-width: 100%; box-sizing: border-box; }
.dazy-card:focus-within .entries button.chosen { background: #cfdcf8; border-color: #6d8fe0; }
.dazy-card.dazy-offer { box-shadow: 0 1px 7px rgba(0, 0, 0, .2); }
.dazy-card.dazy-offer:not(:focus-within) { max-height: max(11.5em, min(var(--room, 11.5em), 45vh)); }
.dazy-extent { outline: 1.5px solid rgba(206, 60, 40, .85); outline-offset: 2px; border-radius: 2px; background: rgba(206, 60, 40, .05); }
`;

let offers = 0;

export function path_bar(element, editor, view, told, { asked = {}, used = false, selected = false, beside = false, wholes = false, targets: picker = null, over = false, tips = null, cards = null } = {}) {
  if (!document.getElementById('dazy-path-style')) {
    const style = document.createElement('style');
    style.id = 'dazy-path-style';
    style.textContent = STYLE;
    document.head.appendChild(style);
  }
  element.classList.add('dazy-path');
  const crumbs = document.createElement('span');
  crumbs.style.display = 'contents';
  const insert = document.createElement('button');
  insert.type = 'button';
  insert.className = 'dazy-insert';
  insert.textContent = 'insert …';
  if (tips) insert.title = 'what the document takes at the caret, and before and behind its paragraph';
  insert.hidden = true;
  element.append(crumbs, insert);

  // what is open: a card of an element or a list of a catalogue, under
  // the button that opened it
  let open = null;
  const close = (focus = true) => {
    if (open) {
      open.card.remove();
      open.anchor.setAttribute('aria-expanded', 'false');
      open = null;
      view.point_at(null);
    }
    // (the keys go back to the text, whoever closed what was open)
    if (focus) view.input.focus({ preventScroll: true });
  };
  // Where what is open stands: under what it belongs to. What belongs to
  // the caret between elements goes with it as the window is scrolled --
  // over the caret where the window has no room under it, and out of
  // sight with it.
  const put = () => {
    if (!open) return;
    const box = open.anchor.getBoundingClientRect(), card = open.card;
    card.style.left = Math.max(4, Math.min(box.left, window.innerWidth - 340)) + 'px';
    // (asked for where the pointer was: under it, and over it where the
    // window has no room under it -- not on what was pointed at)
    if (open.anchor.pointer) {
      const under = box.bottom + 6, over = box.top - 6 - card.offsetHeight;
      card.style.top = Math.max(4, under + card.offsetHeight > window.innerHeight && over >= 4 ? over : under) + 'px';
      return;
    }
    if (open.anchor !== view.gap) { card.style.top = Math.max(4, Math.min(box.bottom + 3, window.innerHeight - 260)) + 'px'; return; }
    const bar = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--top')) || 0;
    // (what is shown of itself there is as high as the window has room for
    // on its side of the caret, up to less than half of the window: `--room`)
    const under = box.bottom + 7, below = window.innerHeight - under - 8, above = box.top - 7 - bar - 4;
    card.style.setProperty('--room', Math.floor(Math.max(below, above)) + 'px');
    const over = box.top - 7 - card.offsetHeight;
    card.style.top = (under + card.offsetHeight > window.innerHeight && over >= bar ? over : under) + 'px';
    card.style.visibility = box.bottom < bar || box.top > window.innerHeight ? 'hidden' : '';
  };
  const card_under = (anchor, node) => {
    close(false);
    const card = document.createElement('div');
    card.className = 'dazy-card';
    document.body.appendChild(card);
    anchor.setAttribute('aria-expanded', 'true');
    // (`offered`: the place between elements it was shown for of itself;
    // `narrow` and `show`: the field that narrows a catalogue in it)
    open = { card, anchor, node, offered: '', narrow: null, show: null };
    put();
    view.point_at(node);
    return card;
  };
  // the place between elements a hand sent the catalogue away from: it is
  // not shown again until the caret stands elsewhere
  let dismissed = '';
  const place_of = between => (between ? `${between.holder}:${between.at}:${between.before}:${between.behind}` : '');
  const here_of = between => (between.before && between.behind ? `between ${between.before} and ${between.behind}`
    : between.behind ? `before ${between.behind}, in ${between.within}` : between.before ? `behind ${between.before}, in ${between.within}` : `in ${between.within}`);
  // the elements selected as wholes, said in words, and the list of what
  // can be laid around them
  const around_of = picked => (picked.to - picked.from === 1 ? `around ${picked.first}` : `around ${picked.to - picked.from} elements, ${picked.first} to ${picked.last}`);
  const NO_WRAPPER = 'the document takes no element around that';
  const wrappers_of = async picked => [{ title: around_of(picked), where: { around: 'selection' }, entries: await editor.wrappers() }];
  document.addEventListener('mousedown', event => {
    if (open && !open.card.contains(event.target) && !open.anchor.contains(event.target)) close(false);
  });
  document.addEventListener('keydown', event => {
    // (a list open in a field of the card is sent away first: the field's own key)
    if (event.key === 'Escape' && event.target?.getAttribute?.('role') === 'combobox' && event.target.getAttribute('aria-expanded') === 'true') return;
    if (open && event.key === 'Escape') { event.preventDefault(); dismissed = open.offered; close(); }
  }, true);
  window.addEventListener('scroll', () => { if (open && open.anchor === view.gap) put(); }, true);
  window.addEventListener('resize', put);
  const heading = (card, text) => { const h = document.createElement('h4'); h.textContent = text; card.appendChild(h); return h; };
  const say = (card, text) => {
    let said = card.querySelector('.said');
    // (in a catalogue: where it is in sight however long the list is)
    if (!said) { said = document.createElement('div'); said.className = 'said'; (card.querySelector('.under') ?? card).appendChild(said); }
    said.textContent = text;
  };

  // (for the tips: the elements the caret is in as they were last told,
  // and the name of the innermost)
  let shown_path = [], inner = null;

  // a field for an attribute as its declaration takes it
  // (`of`: the element it is an attribute of -- a value the document type
  // has a tip for says it beside its name)
  const field = (declared, value, targets, of = null) => {
    let input;
    if (picker && declared.refers && !declared.tokens) return picker.field(value);
    if (declared.tokens || declared.refers) {
      input = document.createElement('select');
      input.appendChild(new Option('', ''));
      for (const token of declared.tokens ?? targets.map(t => t.id)) {
        const tip = declared.tokens && of !== null ? tips?.value(of, declared.name, token) : null;
        input.appendChild(new Option(tip ? `${token} — ${tip}` : token, token));
      }
      if (value !== null && ![...input.options].some(o => o.value === value)) input.appendChild(new Option(value, value));
    } else input = document.createElement('input');
    input.value = value ?? '';
    return input;
  };

  // An element of a catalogue chosen: with the attributes it must have,
  // asked for first.
  const choose = async (card, entry, where) => {
    const take = async attributes => {
      let done = false;
      await view.run(async () => {
        // (at a caret in text, what takes text is a mark; between elements
        // everything comes in whole)
        const mark = where === 'caret' && entry.text && Object.keys(attributes).length === 0 && !await editor.between();
        // (`over`: with attributes, too, it is laid over what is selected)
        const laid = over && where === 'caret' && entry.text && !mark && !await editor.between() && await editor.selected();
        // (`around`: it is laid around elements, with what it must hold besides)
        done = where.around ? await editor.wrap_in(entry.name, { around: where.around, attributes })
          : laid ? await editor.mark_element(entry.name, attributes)
          : mark ? await editor.mark_named(entry.name) : await editor.make(entry.name, { where, attributes });
      });
      if (done) close();
      else say(card, `the document does not take ${entry.name} ${where.around ? 'around that' : 'there'}`);
    };
    // (what it must have by its declaration, and what the page asks for)
    const wanted = [...new Set([...entry.required, ...(asked[entry.name] ?? [])])];
    if (wanted.length === 0) return take({});
    let declared = [];
    await view.run(async () => { declared = await editor.declared_named(entry.name); });
    const targets = editor.targets();
    card.replaceChildren();
    heading(card, where.around ? 'wrap in' : 'insert').insertAdjacentHTML('beforeend', ' ');
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = entry.name;
    card.firstChild.appendChild(name);
    const fields = wanted.map(required => {
      const label = document.createElement('label'), span = document.createElement('span');
      span.textContent = required;
      span.title = tips?.attribute(entry.name, required) ?? required;
      const input = field(declared.find(d => d.name === required) ?? { name: required }, null, targets, entry.name);
      label.append(span, input);
      card.appendChild(label);
      return [required, input];
    });
    const row = document.createElement('div'), go = document.createElement('button');
    row.className = 'row';
    go.type = 'button';
    go.textContent = where.around ? 'wrap' : 'insert';
    const send = () => take(Object.fromEntries(fields.map(([n, input]) => [n, input.value]).filter(([n, value]) => value !== '' || entry.required.includes(n))));
    go.addEventListener('click', send);
    for (const [, input] of fields) input.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); send(); } });
    row.appendChild(go);
    card.appendChild(row);
    fields[0][1].focus();
    return undefined;
  };

  // The catalogues of some places, in a card: a field that narrows them
  // by what is typed, and under every place the elements it takes
  // (`found`: the places, each with its `entries`). The keys go into the
  // field -- unless `focus` is false: then they stay where they are until
  // the card is asked to take them. `typed`: what the field begins with;
  // `none`: what is said where no place takes anything.
  const fill = (card, found, { focus = true, typed = '', none = 'the document takes no element there' } = {}) => {
    card.replaceChildren();
    const narrow = document.createElement('input');
    narrow.placeholder = focus ? 'an element' : 'type the name of an element';
    narrow.value = typed;
    card.appendChild(narrow);
    const lists = document.createElement('div');
    card.appendChild(lists);
    // (what the document type says of the name that is marked, or pointed at)
    // -- a line of its own under the list, in sight while the list is
    // moved under it, and as high for a short tip as for a long one: the
    // card does not change its size with the name the pointer is over.
    // What the card says of a name that was not taken stands there too.
    const tip_of = new Map(), tip_line = document.createElement('div'), under = document.createElement('div');
    tip_line.className = 'tip';
    under.className = 'under';
    under.appendChild(tip_line);
    if (tips) card.appendChild(under);
    const say_tip = text => { tip_line.textContent = text; tip_line.title = text; };
    // the names that can be taken, in the order they are shown, and the
    // one the Enter key takes: marked, and moved by the arrow keys
    let names = [], chosen = -1;
    const mark = () => {
      names.forEach((b, i) => b.classList.toggle('chosen', i === chosen));
      const b = names[chosen];
      say_tip((b && tip_of.get(b)) ?? '');
      if (!b) return;
      const around = card.getBoundingClientRect(), box = b.getBoundingClientRect();
      // (the line of the tip lies over the card's lower edge)
      const low = around.bottom - (tips ? under.getBoundingClientRect().height : 0);
      if (box.bottom > low - 4) card.scrollTop += box.bottom - low + 4;
      else if (box.top < around.top + 4) card.scrollTop -= around.top + 4 - box.top;
    };
    const show = () => {
      lists.replaceChildren();
      tip_of.clear();
      const wanted = narrow.value.trim().toLowerCase();
      // (the name that IS what was typed before those that begin with it,
      // those before the ones that only have it in them: "title" is not
      // "subtitle")
      const rank = e => (e.name.toLowerCase() === wanted ? 0 : e.name.toLowerCase().startsWith(wanted) ? 1 : 2);
      let first = null, best = 3, any = false;
      for (const { title, where, entries } of found) {
        const fitting = entries.filter(e => e.name.toLowerCase().includes(wanted)).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
        if (fitting.length === 0) continue;
        any = true;
        heading(lists, title);
        const box = document.createElement('div');
        box.className = 'entries';
        for (const entry of fitting) {
          const b = document.createElement('button');
          b.type = 'button';
          b.textContent = entry.name;
          // (what comes in with one that is laid around elements)
          const with_it = [...(entry.before ?? []), ...(entry.behind ?? [])];
          if (with_it.length > 0) { const more = document.createElement('i'); more.textContent = ` + ${with_it.join(', ')}`; b.appendChild(more); }
          b.disabled = !entry.made;
          if (!entry.made) b.title = 'not made here: an element it must hold must have an attribute';
          // (its tip: in what the caret is in, where that is the place)
          const tip = tips?.element(entry.name, where === 'caret' ? inner : null) ?? null;
          if (tip) {
            tip_of.set(b, tip);
            if (entry.made) b.title = tip;
            b.addEventListener('mouseenter', () => say_tip(tip));
            b.addEventListener('mouseleave', () => say_tip(tip_of.get(names[chosen]) ?? ''));
          }
          b.addEventListener('click', () => choose(card, entry, where));
          box.appendChild(b);
          // (what the Enter key takes: the best of them, in the first place that has it)
          if (entry.made && rank(entry) < best) { first = b; best = rank(entry); }
        }
        lists.appendChild(box);
      }
      if (!any) heading(lists, found.some(f => f.entries.length > 0) ? 'no such element there' : none);
      names = [...lists.querySelectorAll('button:not(:disabled)')];
      // (no line where none of the names shown has a tip)
      tip_line.hidden = tip_of.size === 0;
      chosen = names.indexOf(first);
      mark();
    };
    narrow.addEventListener('input', show);
    // The Enter key takes the name that is marked -- the best of what is
    // left, the only one where one is left --, the arrows down and up mark
    // the next one and the one before. (The key goes no further: what it
    // chose may be asking for attributes in this card before the key has
    // left it.)
    narrow.addEventListener('keydown', event => {
      if (event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); names[chosen]?.click(); }
      else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && names.length > 0) {
        event.preventDefault();
        event.stopPropagation();
        chosen = (chosen + (event.key === 'ArrowDown' ? 1 : names.length - 1)) % names.length;
        mark();
      }
    });
    show();
    if (open && open.card === card) { open.narrow = narrow; open.show = show; }
    put();
    if (focus) narrow.focus();
  };
  const list = async (card, places, options) => {
    const found = [];
    await view.run(async () => { for (const place of places) found.push({ ...place, entries: await editor.catalogue(place.where) }); });
    if (open && open.card === card) fill(card, found, options);
  };

  // the card of an element of the path
  // (`focus`: the keys go into the first of its fields -- a card asked for
  // at the element itself, with the other button or the menu key)
  const card_of = async (anchor, node, name, { focus = false } = {}) => {
    const card = card_under(anchor, node);
    let attributes = [];
    await view.run(async () => {
      attributes = await editor.attributes_of(node);
      // (the values each has in the document on elements of this name --
      // but for what names the element, which no two have alike)
      if (used) for (const a of attributes) a.known = a.id || a.fixed ? [] : await editor.values_used(name, a.name);
    });
    if (!open || open.card !== card) return;
    const targets = editor.targets();
    const title = document.createElement('div');
    title.className = 'name';
    title.textContent = name;
    card.appendChild(title);
    if (tips) {
      const at = shown_path.findIndex(p => p.node === node);
      const tip = tips.element(name, at > 0 ? shown_path[at - 1].name : null);
      if (tip) { const line = document.createElement('div'); line.className = 'tip'; line.textContent = tip; card.appendChild(line); }
    }
    if (attributes.length > 0) heading(card, 'attributes');
    const shown = document.createElement('div');
    card.appendChild(shown);
    const add = declared => {
      const label = document.createElement('label'), span = document.createElement('span');
      span.textContent = declared.name;
      const tip = tips?.attribute(name, declared.name) ?? null;
      span.title = tip ? `${declared.name}: ${tip}` : declared.name;
      const input = field(declared, declared.value, targets, name);
      input.disabled = declared.fixed;
      if (input.tagName === 'INPUT' && (declared.known ?? []).length > 0) {
        const values = document.createElement('datalist');
        values.id = `dazy-path-values-${++offers}`;
        values.replaceChildren(...declared.known.map(value => new Option(value, value)));
        input.setAttribute('list', values.id);
        label.appendChild(values);
      }
      input.addEventListener('change', async () => {
        const value = input.value === '' ? null : input.value;
        let done = false;
        await view.run(async () => { done = await editor.set_attribute_of(node, declared.name, value, { wholes }); });
        if (!done) {
          // (what the document does not take: the field shows what it has)
          let now = null;
          await view.run(async () => { now = (await editor.attributes_of(node)).find(a => a.name === declared.name)?.value ?? null; });
          input.value = now ?? '';
          say(card, `the document does not take that for ${declared.name}`);
        } else say(card, '');
      });
      label.append(span, input);
      shown.appendChild(label);
      return input;
    };
    // (an attribute the document uses on such elements has its field at once)
    const at_once = a => a.value !== null || a.required || (a.known ?? []).length > 0;
    const rest = attributes.filter(a => !at_once(a));
    for (const declared of attributes) if (at_once(declared)) add(declared);
    if (rest.length > 0) {
      const more = document.createElement('select');
      more.appendChild(new Option('an attribute …', ''));
      for (const declared of rest) { const tip = tips?.attribute(name, declared.name) ?? null; more.appendChild(new Option(tip ? `${declared.name} — ${tip}` : declared.name, declared.name)); }
      more.addEventListener('change', () => {
        const declared = rest.find(a => a.name === more.value);
        more.querySelector(`option[value="${CSS.escape(more.value)}"]`)?.remove();
        more.value = '';
        if (declared) add(declared).focus();
      });
      card.appendChild(more);
    }
    if (focus) card.querySelector('label input:not(:disabled), label select:not(:disabled), select')?.focus();
    const row = document.createElement('div');
    row.className = 'row';
    for (const side of ['before', 'behind']) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = `insert ${side} …`;
      b.addEventListener('click', () => list(card, [{ title: `${side} ${name}`, where: { node, side } }]));
      row.appendChild(b);
    }
    card.appendChild(row);
    // ... what can be laid around it, and its tags taken away
    const second = document.createElement('div');
    second.className = 'row';
    const wrap = document.createElement('button'), unwrap = document.createElement('button');
    wrap.type = unwrap.type = 'button';
    wrap.textContent = 'wrap in …';
    unwrap.textContent = 'unwrap';
    unwrap.title = 'its tags go, what it holds stays';
    wrap.addEventListener('click', async () => {
      let entries = [];
      await view.run(async () => { entries = await editor.wrappers({ node }); });
      if (open && open.card === card) fill(card, [{ title: `around ${name}`, where: { around: { node } }, entries }], { none: NO_WRAPPER });
    });
    unwrap.addEventListener('click', async () => {
      let done = false;
      await view.run(async () => { done = await editor.unwrap_element(node); });
      if (done) close();
      else if (open && open.card === card) say(card, `the document does not take what ${name} holds in its place`);
    });
    second.append(wrap, unwrap);
    card.appendChild(second);
    put();
    // ... and the file it is: named, named anew, none any more -- or the
    // file it becomes
    let file = -1, file_name = '', can = false;
    await view.run(async () => {
      file = await editor.core.file_of(node);
      if (file >= 0) file_name = await editor.core.file_name(file);
      else {
        const parent = await editor.core.parent(node);
        can = await editor.core.kind(parent) === 1 && await editor.core.between(parent);
      }
    });
    if (!open || open.card !== card || (file < 0 && !can)) return;
    const third = document.createElement('div');
    third.className = 'row file';
    const named = document.createElement('input'), make = document.createElement('button');
    named.type = 'text';
    named.spellcheck = false;
    named.title = 'the file, from where the document lies';
    make.type = 'button';
    const done = why => { if (why === 0) close(); else if (open && open.card === card) say(card, FILE_WHY[why] ?? `not done (${why})`); };
    const take = async () => {
      const name = named.value.trim();
      if (name === '' || name === file_name) return;
      let why = 0;
      await view.run(async () => { why = file >= 0 ? await editor.file_rename(node, name) : await editor.file_split(node, name); });
      done(why);
    };
    named.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); take(); } });
    if (file >= 0) {
      named.value = file_name;
      make.textContent = 'no file of its own';
      make.addEventListener('click', async () => { let why = 0; await view.run(async () => { why = await editor.file_join(node); }); done(why); });
      third.append(named, make);
    } else {
      make.textContent = 'a file of its own …';
      make.addEventListener('click', async () => {
        if (named.isConnected) { take(); return; }
        let proposed = null;
        await view.run(async () => { proposed = await editor.file_proposed(node); });
        if (!open || open.card !== card) return;
        named.value = proposed.name;
        third.prepend(named);
        make.textContent = 'make the file';
        named.focus();
        named.setSelectionRange(proposed.folder.length, named.value.length - 4);
      });
      third.append(make);
    }
    card.appendChild(third);
    put();
  };

  // the catalogue of the caret, in a card under `anchor`
  const offer = async (anchor, options) => {
    if (open && open.anchor === anchor) { close(); return; }
    const card = card_under(anchor, null);
    let block = -1, name = '', between = null, around = null;
    await view.run(async () => {
      between = await editor.between();
      // (elements selected as wholes: what can be laid around them)
      const picked = between ? await editor.elements_selected() : null;
      if (picked) around = await wrappers_of(picked);
      block = between ? -1 : await editor.block_here();
      if (block >= 0) name = (await editor.path()).find(p => p.node === block)?.name ?? '';
    });
    if (!open || open.card !== card) return;
    if (around) { fill(card, around, { ...options, none: NO_WRAPPER }); return; }
    await list(card, [{ title: between ? here_of(between) : 'at the caret', where: 'caret' }, ...(block >= 0 && name ? [{ title: `before ${name}`, where: { node: block, side: 'before' } }, { title: `behind ${name}`, where: { node: block, side: 'behind' } }] : [])], options);
  };
  insert.addEventListener('mousedown', event => event.preventDefault());
  insert.addEventListener('click', () => offer(insert));
  // The Enter key between elements, and text typed there: the keys go
  // into the catalogue that is shown under
  // the caret (and it is shown, if a hand had sent it away).
  view.on_between = ({ typed = '' } = {}) => {
    if (open && open.anchor === view.gap && open.narrow) {
      open.narrow.value = typed;
      open.show();
      open.narrow.focus();
    } else if (!open) offer(view.gap, { typed });
  };

  // after every command: the elements the caret is in
  let last = '';
  told.push(async () => {
    const path = await editor.path(), between = await editor.between();
    shown_path = path;
    inner = path.length > 0 ? path[path.length - 1].name : null;
    // (the one element that is all that is selected, behind those it is in)
    const whole = selected ? await editor.element_selected() : null;
    if (whole && !path.some(p => p.node === whole.node)) path.push(whole);
    const tags = between ? `${between.before ? `</${between.before}>` : `<${between.within}>`}\u2038${between.behind ? `<${between.behind}>` : `</${between.within}>`}` : '';
    // (the element that comes and goes as a whole right beside the caret:
    // the caret is not in it, and never will be -- its text is the
    // stylesheet's --, so its name stands apart, and its card is a click away)
    const near = beside && !whole && !between ? await editor.atom_beside() : null;
    if (near && !path.some(p => p.node === near.node)) path.push({ ...near, beside: true });
    const key = path.map(p => `${p.node}:${p.name}${p.beside ? '+' : ''}`).join('/') + (between ? ` ${between.at} ${tags}` : '');
    insert.hidden = path.length === 0;
    // BETWEEN ELEMENTS what the document takes there is shown at once,
    // under the caret; it goes when the caret does.
    // (with elements selected as wholes: what can be laid around them)
    const picked = between ? await editor.elements_selected() : null;
    const at = place_of(between) + (picked ? ` ${picked.from}-${picked.to}` : '');
    if (at !== dismissed) dismissed = '';
    if (open && open.offered && open.offered !== at) close(open.card.contains(document.activeElement));
    if (!open && between && at !== dismissed && view.gap.isConnected) {
      // (where nothing can be laid around what is selected, nothing is
      // shown of itself: the Enter key asks, and is told so)
      const found = picked ? await wrappers_of(picked) : [{ title: here_of(between), where: 'caret', entries: await editor.catalogue() }];
      if (!picked || found[0].entries.length > 0) {
        const card = card_under(view.gap, null);
        card.classList.add('dazy-offer');
        open.offered = at;
        fill(card, found, { focus: false, none: picked ? NO_WRAPPER : undefined });
      }
    }
    if (key === last) return;
    last = key;
    // (a card of an element the caret has left closes; and the frame of a
    // name the pointer was over goes with that name)
    if (open && open.node !== null && !path.some(p => p.node === open.node)) close(false);
    if (!open) view.point_at(null);
    crumbs.replaceChildren();
    path.forEach(({ node, name, beside: apart = false }, i) => {
      if (i > 0 && !apart) { const between = document.createElement('span'); between.textContent = '›'; crumbs.appendChild(between); }
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = name;
      const tip = tips?.element(name, i > 0 ? path[i - 1].name : null) ?? null;
      if (apart) b.classList.add('dazy-beside');
      if (tip || apart) b.title = [apart ? 'right beside the caret' : '', tip ?? ''].filter(t => t).join(': ');
      b.setAttribute('aria-expanded', String(!!open && open.node === node));
      // (a card asked for where the pointer was stays there)
      if (open && open.node === node && !open.anchor.pointer) open.anchor = b;
      b.addEventListener('mousedown', event => event.preventDefault());
      b.addEventListener('mouseenter', () => { if (!open) view.point_at(node); });
      b.addEventListener('mouseleave', () => { if (!open) view.point_at(null); });
      // (an element the page has a card of its own for: that one)
      b.addEventListener('click', async () => { if (open && open.node === node) close(); else if (!cards || !await cards(node, name)) card_of(b, node, name); });
      crumbs.appendChild(b);
    });
    if (between) {
      const place = document.createElement('span');
      place.className = 'dazy-place';
      place.textContent = tags;
      place.title = 'the caret is between elements: the Enter key offers what comes in here';
      crumbs.appendChild(place);
    }
  });
  return {
    asks: name => (asked[name] ?? []).length > 0,
    take: async (anchor, name) => {
      let entry;
      await view.run(async () => { entry = (await editor.catalogue('caret')).find(found => found.name === name); });
      if (!entry) return false;
      const card = card_under(anchor, null);
      await choose(card, entry, 'caret');
      return true;
    },
    // THE ELEMENT AT THE CARET: the innermost the caret is in, or the one
    // element that is all that is selected -- { node, name }, null
    // without one.
    here: async () => {
      let found = null;
      await view.run(async () => { found = await editor.element_selected() ?? (await editor.path()).at(-1) ?? null; });
      return found;
    },
    // ITS CARD WHERE THE POINTER IS ({ x, y } in the window): what the
    // row's card of that element is, opened at the element itself -- the
    // keys in the first of its attributes. False without an element.
    card_at: async ({ x, y }) => {
      let found = null;
      await view.run(async () => { found = await editor.element_selected() ?? (await editor.path()).at(-1) ?? null; });
      if (!found) return false;
      const anchor = { pointer: true, getBoundingClientRect: () => ({ left: x, right: x, top: y, bottom: y, width: 0, height: 0 }), setAttribute() {}, contains: () => false };
      await card_of(anchor, found.node, found.name, { focus: true });
      return true;
    },
  };
}
