// web/bar.mjs -- a bar of buttons out of the handles of a document type,
// for a page that shows the editor (the sample page, the application's).
// A bar of buttons out of the handles: one for every mark and every list (two more for
// items that hold paragraphs: deeper, less deep), a list to choose from for the many
// marks that are no buttons and one for what a reference refers to, sections, terms, one for every
// value of an attribute, those of a table, two for an attribute that goes in steps. A button
// keeps the keys where they are (it takes no focus) and shows what the
// selection has.
export function bar(element, editor, view, handles, told, { history = true } = {}) {
  const shown = [];
  const button = (label, command, pressed) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.addEventListener('mousedown', event => event.preventDefault());
    b.addEventListener('click', () => { view.run(command); view.input.focus({ preventScroll: true }); });
    if (pressed) shown.push(async () => b.setAttribute('aria-pressed', String(await pressed())));
    element.appendChild(b);
  };
  // (a page that has these two elsewhere says so: `history`)
  if (history) {
    button('undo', () => editor.undo());
    button('redo', () => editor.redo());
  }
  for (const handle of Object.keys(handles.marks ?? {}))
    button(handle, () => editor.toggle(handle), async () => (await editor.marks_now())[handle]);
  // A list to choose from: it takes the keys while it is open, and gives
  // them back. `filled` (re)makes its entries when it opens; `now` says
  // which of them to show.
  const chooser = (label, filled, chosen, now) => {
    const select = document.createElement('select');
    const fill = () => {
      select.replaceChildren(new Option(label, ''), ...filled().map(([value, text]) => new Option(text, value)));
    };
    fill();
    select.addEventListener('mousedown', fill);
    select.addEventListener('change', () => {
      const value = select.value;
      select.value = '';
      if (value !== '') view.run(() => chosen(value));
      view.input.focus({ preventScroll: true });
    });
    if (now) shown.push(async () => { if (document.activeElement !== select) select.value = await now() ?? ''; });
    element.appendChild(select);
    return select;
  };
  // the many marks that are no buttons: the one the selection has is shown
  const inline = Object.keys(handles.inline ?? {});
  if (inline.length > 0)
    chooser('mark \u2026', () => inline.map(handle => [handle, handle]), handle => editor.toggle(handle),
      async () => { const now = await editor.marks_now(); return inline.find(handle => now[handle]); });
  // a reference to an element that has an ID
  if (handles.references)
    chooser(handles.references.element + ' \u2192', () => editor.targets().map(({ id, element: name }) => [id, `${id} (${name})`]), id => editor.refer(id));
  // a section out of the paragraph of the caret; the section of the caret deeper, less deep
  const in_section = [];
  if (handles.sections) {
    button('section', () => editor.section());
    button('section \u2192', () => editor.section_level(1));
    in_section.push(element.lastChild);
    button('section \u2190', () => editor.section_level(-1));
    in_section.push(element.lastChild);
  }
  // a list of terms: the paragraph a term (in an entry: a new entry), and the entry gone
  const in_entry = [];
  if (handles.entries) {
    button('term', () => editor.entry(), () => editor.in_entry());
    button('term \u00d7', () => editor.leave_entry());
    in_entry.push(element.lastChild);
  }
  for (const handle of Object.keys(handles.lists ?? {}))
    button(handle, () => editor.toggle_list(handle), async () => (await editor.lists_now())[handle]);
  // (items that hold paragraphs go into a list in the item before, and out)
  const levels = [];
  if (Object.values(handles.lists ?? {}).some(known => known.holds)) {
    button('item \u2192', () => editor.item_level(1));
    levels.push(element.lastChild);
    button('item \u2190', () => editor.item_level(-1));
    levels.push(element.lastChild);
  }
  for (const [handle, known] of Object.entries(handles.attributes ?? {})) {
    for (const value of known.values ?? [])
      button(value, async () => editor.set_attribute(handle, await editor.attribute_now(handle) === value ? null : value),
        async () => await editor.attribute_now(handle) === value);
    if (known.steps) {
      button(handle + ' −', () => editor.step_attribute(handle, -1));
      button(handle + ' +', () => editor.step_attribute(handle, 1));
    }
  }
  // a table comes in by its size; its tools are there in a table only
  const tools = [];
  if (handles.table) {
    button('table 2\u00d73', () => editor.insert_table(2, 3));
    const tool = (label, command, pressed) => { button(label, command, pressed); tools.push(element.lastChild); };
    tool('row \u2191', () => editor.insert_row(-1));
    tool('row \u2193', () => editor.insert_row(1));
    tool('column \u2190', () => editor.insert_column(-1));
    tool('column \u2192', () => editor.insert_column(1));
    tool('row \u00d7', () => editor.delete_row());
    tool('column \u00d7', () => editor.delete_column());
    if (handles.table.border) tool('borders', () => editor.toggle_border(), () => editor.border_now());
  }
  const tell = async () => {
    for (const show of shown) await show();
    const inside = tools.length > 0 && await editor.in_table();
    for (const b of tools) b.hidden = !inside;
    const item = levels.length > 0 && await editor.in_item();
    for (const b of levels) b.hidden = !item;
    const section = in_section.length > 0 && await editor.in_section();
    for (const b of in_section) b.hidden = !section;
    const entry = in_entry.length > 0 && await editor.in_entry();
    for (const b of in_entry) b.hidden = !entry;
  };
  told.push(tell);
  // (Until the first change is told the tools of a place are not shown.
  // Not asked here: what the editor is asked goes one after the other, as
  // the view runs it, and this is beside that.)
  for (const b of [...tools, ...levels, ...in_section, ...in_entry]) b.hidden = true;
}
