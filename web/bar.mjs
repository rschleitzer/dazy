// web/bar.mjs -- a bar of buttons out of the handles of a document type,
// for a page that shows the editor (the sample page, the application's).
// A bar of buttons out of the handles: one for every mark and every list, one for every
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
  for (const handle of Object.keys(handles.lists ?? {}))
    button(handle, () => editor.toggle_list(handle), async () => (await editor.lists_now())[handle]);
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
  told.push(async () => {
    for (const show of shown) await show();
    const inside = tools.length > 0 && await editor.in_table();
    for (const b of tools) b.hidden = !inside;
  });
}
