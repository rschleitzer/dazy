// web/elements.mjs -- a bar out of the DOCUMENT TYPE, for a page that
// shows the editor and hides nothing of the document: every button is an
// element, by the name its declaration gives it.
//
//   const told = [];                       // called after every command
//   element_bar(element, editor, view, told, { handles });
//
// (`web/bar.mjs` is the other bar: buttons out of the handles, by what a
// hand calls them -- "bold" for an `emphasis` with a `role` --, for a page
// that keeps the document type out of sight.)
//
//  - THE ELEMENTS THE DOCUMENT USES IN TEXT, those that take text and
//    are no paragraphs of their own: a button each, the one used most
//    first (Editor `used`). A document type
//    takes more in a paragraph than a hand looks through -- DocBook 147
//    elements, 83 of them with text --; what a document uses of them is
//    what its writer knows. A button lays its element over what is
//    selected, or takes it from it; with nothing selected, what is typed
//    next is in it (Editor `mark_element`: the element, whatever its
//    attributes). It is pressed where the caret is
//    in such an element, and cannot be pressed where the document does not
//    take the element: that is asked of the document type's automaton at
//    the caret after every command (Editor `catalogue`).
//  - "element ...": every other element the document takes with text at
//    the caret, by its name -- typed, and narrowed while it is typed; the
//    Enter key takes it, or a click on its name in the list, and from
//    then on it is one the document uses.
//  - What an element is besides its name is its ATTRIBUTES, and they are
//    set where an element is shown: in its card (`web/path.mjs`). No
//    button here stands for an element with a value. An element the page
//    asks attributes for when it comes in (`path`: what `path_bar` gives
//    back, and its `asked`) is asked for them here too, before it is
//    laid, and laid with them.
//  - What a hand does to more than one element at once -- a paragraph
//    into a list, a section begun, a table -- is a command of the editor,
//    which it has where it was given the elements for it (`handles`: the
//    same the other bar is made of). Its button says the element that
//    comes: `itemizedlist`, not "bullets".
// TWO ROWS: what stands IN A LINE of text -- the elements laid over text,
// the field for any other, a reference -- has a row of its own, and what
// is done to paragraphs and around them -- a section, a list, a table --
// the row under it.
// `tips`: what the document type says of its elements for who chooses
// among them (`tips_of` of web/hints.mjs): a button has its element's tip
// where the pointer rests on it, and the list of the field says it
// beside the name.
// `icons`: the icons of the document type's ROLES (`icons_of` of
// web/icons.mjs). Every role in a line the document type gives an element
// (bold, italic, underline, strike, low, high, code, link: DocBook's hints
// give five of them) has a
// button with its icon before the elements by their names -- also one
// that is told by the value of an attribute, which has no button by its
// name: bold, DocBook's `emphasis` with a `role` --, pressed where the
// caret is in it; it is the editor's mark of that name (`toggle`), and an
// element that is such a mark by its name alone has no second button. A
// list's button shows the list's icon. The name is said where the
// pointer rests.
// A button keeps the keys where they are; the field takes them while it is
// typed in and gives them back.

const STYLE = `
.dazy-elements { display: inline-flex; flex-wrap: wrap; gap: 4px; align-items: center; }
.dazy-elements .row { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; flex: 0 0 100%; }
.dazy-elements .row:empty { display: none; }
.dazy-elements .marks { display: contents; }
.dazy-elements button.element, .dazy-elements input.element, .dazy-elements select.element { font: 12px ui-monospace, monospace; }
.dazy-elements button[aria-disabled="true"] { color: #aaa; border-color: #ddd; background: #f6f6f8; }
.dazy-elements input.element { width: 9em; padding: 2px 5px; border: 1px solid #b5b5bd; border-radius: 4px; }
.dazy-elements input.element.wrong { border-color: #c0392b; background: #fdf0ee; }
.dazy-elements button.icon { padding: 1px 5px; line-height: 0; }
.dazy-elements button.icon svg { width: 18px; height: 18px; vertical-align: middle; }
.dazy-elements .apart { width: 1px; align-self: stretch; background: #c8c8d0; margin: 0 3px; }
`;

let lists = 0;

export function element_bar(element, editor, view, told, { handles = {}, history = true, path = null, tips = null, icons = null, targets = null } = {}) {
  if (!document.getElementById('dazy-elements-style')) {
    const style = document.createElement('style');
    style.id = 'dazy-elements-style';
    style.textContent = STYLE;
    document.head.appendChild(style);
  }
  element.classList.add('dazy-elements');
  const shown = [];
  const back = () => view.input.focus({ preventScroll: true });
  // (where a button comes in: the bar itself, then the row of what stands
  // in a line, then the row of what is done to paragraphs)
  let where = element;
  const row = name => {
    const r = document.createElement('div');
    r.className = `row ${name}`;
    element.appendChild(r);
    return r;
  };
  const button = (label, command, pressed, into = where) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'element';
    b.textContent = label;
    // (it takes no focus -- and one that cannot be pressed takes none either)
    b.addEventListener('mousedown', event => event.preventDefault());
    b.addEventListener('click', () => { if (b.getAttribute('aria-disabled') !== 'true') view.run(command); back(); });
    if (pressed) shown.push(async () => b.setAttribute('aria-pressed', String(await pressed())));
    into.appendChild(b);
    return b;
  };
  // (a button that stands for an element says that element's tip)
  // -- and the icon of its role, where it has one: then its name is said with the tip
  const named = (b, name) => {
    const tip = tips?.element(name) ?? null, picture = icons?.element(name) ?? null;
    if (picture) { b.innerHTML = picture; b.classList.add('icon'); b.setAttribute('aria-label', name); }
    if (tip || picture) b.title = picture ? (tip ? `${name}: ${tip}` : name) : tip;
    return b;
  };
  const apart = () => {
    const line = document.createElement('span');
    line.className = 'apart';
    where.appendChild(line);
    return line;
  };
  if (history) {
    button('undo', () => editor.undo()).className = '';
    button('redo', () => editor.redo()).className = '';
  }

  // ---- the elements the document uses in text ----
  const in_line = row('inline'), around = row('blocks');
  where = in_line;
  // ---- what a hand calls them: the roles, by their icons ----
  const roles = [];
  for (const mark of icons?.marks ?? []) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'element icon';
    b.innerHTML = mark.svg;
    b.title = mark.title;
    b.setAttribute('aria-label', mark.handle);
    b.addEventListener('mousedown', event => event.preventDefault());
    b.addEventListener('click', () => {
      if (b.getAttribute('aria-disabled') === 'true') return back();
      // (one that is asked for attributes when it comes in goes the way of its name)
      if (mark.plain && path && path.asks(mark.element)) return lay(b, mark.element);
      view.run(() => editor.toggle(mark.handle));
      return back();
    });
    in_line.appendChild(b);
    roles.push([mark, b]);
  }
  // (an element that is such a mark by its name alone has its button there)
  const with_icon = new Set(roles.filter(([mark]) => mark.plain).map(([mark]) => mark.element));
  const marks = document.createElement('span');
  marks.className = 'marks';
  in_line.appendChild(marks);
  // (a button stays the button it is while its element is used: the
  // pointer over it does not find another under it)
  const buttons = new Map();
  // what the document takes at the caret with text: the names
  let taken = new Set();
  // (what the editor was told is a paragraph of its own is no mark: such
  // an element comes in through the catalogue of the place, as a whole)
  const blocks = new Set([handles.paragraph, ...(handles.blocks ?? []), ...(handles.verbatim ?? [])].filter(name => name));

  // ---- every other one, by its name ----
  const field = document.createElement('input'), known = document.createElement('datalist');
  field.className = 'element';
  field.placeholder = 'element …';
  field.title = 'an element the document takes here, laid over what is selected';
  field.spellcheck = false;
  field.autocapitalize = 'off';
  known.id = `dazy-elements-${++lists}`;
  field.setAttribute('list', known.id);
  in_line.appendChild(field);
  in_line.appendChild(known);
  const offer = () => known.replaceChildren(...[...taken].filter(name => !buttons.has(name) && !with_icon.has(name)).sort().map(name => {
    const option = new Option(name, name), tip = tips?.element(name) ?? null;
    if (tip) option.label = tip;
    return option;
  }));
  field.addEventListener('focus', offer);
  // An element laid or taken. One that is asked for attributes when it
  // comes in (`path`: what `path_bar` gives back) is asked for them first,
  // in a card under `anchor` -- unless it is taken away.
  const lay = async (anchor, name) => {
    let has = false;
    if (path && path.asks(name)) {
      await view.run(async () => { has = (await editor.marks_named([name]))[name]; });
      if (!has && await path.take(anchor, name)) return;
    }
    view.run(() => editor.mark_element(name));
    back();
  };
  const take = name => {
    field.value = '';
    field.classList.remove('wrong');
    lay(field, name);
  };
  // (a name chosen from the list is taken as the Enter key takes one: a
  // browser puts it into the field whole, and says so)
  field.addEventListener('input', event => {
    field.classList.remove('wrong');
    if ((event.inputType === 'insertReplacementText' || event.inputType === undefined) && taken.has(field.value)) take(field.value);
  });
  field.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      field.value = '';
      field.classList.remove('wrong');
      back();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      // the element of that name before one that begins with it
      const typed = field.value.trim(), names = [...taken].sort();
      const name = names.find(n => n === typed) ?? (typed === '' ? undefined : names.find(n => n.startsWith(typed)));
      if (name === undefined) field.classList.add('wrong');
      else take(name);
    }
  });

  // ---- what the editor was given elements for ----
  // a reference to an element that has an ID
  // (`targets`: found by its title, in a card under the button --
  // web/targets.mjs; without it a list of the IDs)
  if (handles.references && targets) {
    apart();
    const b = button(`${handles.references.element} \u2192`, () => {}, null, in_line);
    b.title = `a reference (${handles.references.element}) to an element that has an ID, found by its title and placed at the caret`;
    b.setAttribute('aria-haspopup', 'listbox');
    b.addEventListener('click', () => targets.pick(b, id => { view.run(() => editor.refer(id)); }, back));
  } else if (handles.references) {
    apart();
    const select = document.createElement('select');
    select.className = 'element';
    const label = handles.references.element + ' →';
    select.title = `a reference to an element that has an ID (${handles.references.element}), placed at the caret`;
    const fill = () => select.replaceChildren(new Option(label, ''), ...editor.targets().map(({ id, element: name }) => new Option(`${id} (${name})`, id)));
    fill();
    // (the list opens by itself where the browser can do that, and the
    // keys stay in the text: closed without a choice, nothing has moved)
    select.addEventListener('mousedown', event => {
      fill();
      if (typeof select.showPicker !== 'function') return;
      try { select.showPicker(); event.preventDefault(); } catch { /* the browser opens it its own way */ }
    });
    select.addEventListener('keydown', event => { if (event.key === 'Escape') { event.preventDefault(); back(); } });
    select.addEventListener('change', () => {
      const id = select.value;
      select.value = '';
      if (id !== '') view.run(() => editor.refer(id));
      back();
    });
    in_line.appendChild(select);
  }
  // ---- what is done to paragraphs and around them: the row under it ----
  where = around;
  // a section out of the paragraph of the caret; the section of the caret deeper, less deep
  const in_section = [];
  let section = null;
  if (handles.sections) {
    section = button('section', () => editor.section());
    section.title = 'the paragraph of the caret the heading of a section; the first paragraph of a section, of a section in it';
    in_section.push(button('→', () => editor.section_level(1)), button('←', () => editor.section_level(-1)));
    in_section[0].title = 'the section of the caret a level deeper';
    in_section[1].title = 'the section of the caret a level less deep';
  }
  // a list of terms: the paragraph a term (in an entry: a new entry), and the entry gone
  const in_entry = [];
  if (handles.entries) {
    named(button(handles.entries.entry, () => editor.entry(), () => editor.in_entry()), handles.entries.entry);
    in_entry.push(button('×', () => editor.leave_entry()));
    in_entry[0].title = `the ${handles.entries.entry} of the caret a paragraph again`;
  }
  // the paragraphs selected the items of a list, or paragraphs again
  for (const [handle, list] of Object.entries(handles.lists ?? {}))
    named(button(list.list, () => editor.toggle_list(handle), async () => (await editor.lists_now())[handle]), list.list);
  // (items that hold paragraphs go into a list in the item before, and out)
  const levels = [];
  const holding = Object.values(handles.lists ?? {}).find(list => list.holds);
  if (holding) {
    levels.push(button(holding.item + ' →', () => editor.item_level(1)), button(holding.item + ' ←', () => editor.item_level(-1)));
    levels[0].title = 'the item of the caret into a list in the item before it';
    levels[1].title = 'the item of the caret out of its list';
  }
  // a table comes in by its size; its tools are there in a table only
  const tools = [];
  if (handles.table) {
    // (a column is no element: it is a cell in every row)
    const table = handles.table, row = table.row, column = 'column';
    named(button(`${table.around ?? table.table} 2×3`, () => editor.insert_table(2, 3)), table.around ?? table.table);
    const tool = (label, title, command, pressed) => { tools.push(button(label, command, pressed)); tools[tools.length - 1].title = title; };
    tool(row + ' ↑', `a ${row} over the one the caret is in, with as many cells`, () => editor.insert_row(-1));
    tool(row + ' ↓', `a ${row} under the one the caret is in, with as many cells`, () => editor.insert_row(1));
    tool(column + ' ←', 'a column before the one the caret is in: a cell in every row', () => editor.insert_column(-1));
    tool(column + ' →', 'a column behind the one the caret is in: a cell in every row', () => editor.insert_column(1));
    tool(row + ' ×', `the ${row} the caret is in goes, with what its cells hold`, () => editor.delete_row());
    tool(column + ' ×', 'the column the caret is in goes: its cell in every row, with what it holds', () => editor.delete_column());
    if (table.border) tool(table.border.attribute ?? 'border', 'the lines around the cells of the table, on or off', () => editor.toggle_border(), () => editor.border_now());
  }

  // After every command, INSIDE the view's turn: the editor is asked
  // directly.
  let order = null;
  const tell = async () => {
    // the elements used, each with a button: in the order of the first
    // look, the most used first, and what comes to be used behind them
    const used = (await editor.used()).filter(entry => entry.text && !blocks.has(entry.name) && !with_icon.has(entry.name));
    order ??= new Map(used.slice().sort((a, b) => b.count - a.count).map((entry, i) => [entry.name, i]));
    for (const { name } of used) if (!order.has(name)) order.set(name, order.size);
    const names = used.map(entry => entry.name).sort((a, b) => order.get(a) - order.get(b));
    for (const [name, b] of buttons) if (!names.includes(name)) { b.remove(); buttons.delete(name); }
    let before = null;
    for (let i = names.length - 1; i >= 0; i--) {
      const name = names[i];
      let b = buttons.get(name);
      if (!b) {
        b = document.createElement('button');
        b.type = 'button';
        b.className = 'element';
        b.textContent = name;
        const tip = tips?.element(name) ?? null;
        if (tip) b.title = tip;
        b.addEventListener('mousedown', event => event.preventDefault());
        b.addEventListener('click', () => { if (b.getAttribute('aria-disabled') !== 'true') lay(b, name); else back(); });
        buttons.set(name, b);
      }
      if (b.parentNode !== marks || b.nextSibling !== before) marks.insertBefore(b, before);
      before = b;
    }
    // what the document takes at the caret, and what the selection is in
    const between = await editor.between();
    taken = new Set(between ? [] : (await editor.catalogue('caret')).filter(entry => entry.text && !blocks.has(entry.name)).map(entry => entry.name));
    const now = await editor.marks_named(names);
    for (const [name, b] of buttons) {
      b.setAttribute('aria-pressed', String(now[name]));
      b.setAttribute('aria-disabled', String(!now[name] && !taken.has(name)));
    }
    if (roles.length > 0) {
      const marked = await editor.marks_now();
      for (const [mark, b] of roles) {
        b.setAttribute('aria-pressed', String(marked[mark.handle] === true));
        b.setAttribute('aria-disabled', String(marked[mark.handle] !== true && !taken.has(mark.element)));
      }
    }
    field.disabled = taken.size === 0;
    if (document.activeElement === field) offer();
    for (const show of shown) await show();
    if (section) {
      const ladder = await editor.section_names();
      section.textContent = ladder.length === 1 ? ladder[0] : ladder.length > 1 ? ladder[0] + ' …' : 'section';
    }
    const inside = tools.length > 0 && await editor.in_table();
    for (const b of tools) b.hidden = !inside;
    const item = levels.length > 0 && await editor.in_item();
    for (const b of levels) b.hidden = !item;
    const sectioned = in_section.length > 0 && await editor.in_section();
    for (const b of in_section) b.hidden = !sectioned;
    const entry = in_entry.length > 0 && await editor.in_entry();
    for (const b of in_entry) b.hidden = !entry;
  };
  told.push(tell);
  // (until the first change is told the tools of a place are not shown)
  for (const b of [...tools, ...levels, ...in_section, ...in_entry]) b.hidden = true;
  field.disabled = true;
}
