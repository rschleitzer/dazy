// web/find.mjs -- the bar a text is found and replaced with, for a page
// that shows the editor (the sample page, the application's).
//
//   finder(element, editor, view);   // `element` is hidden until Ctrl+F (Cmd+F)
//
// Finding and replacing (Ctrl+F): a text to find, what to put in its
// place, on and back, one and all. The Enter key finds the next (with the
// Shift key the one before), the Escape key closes.
export function finder(element, editor, view) {
  const field = (hint) => { const f = document.createElement('input'); f.placeholder = hint; element.appendChild(f); return f; };
  const button = (label, command) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.addEventListener('click', command);
    element.appendChild(b);
    return b;
  };
  const text = field('find'), replacement = field('replace with');
  const exact = document.createElement('input'), exact_label = document.createElement('label'), said = document.createElement('span');
  exact.type = 'checkbox';
  const options = () => ({ exact: exact.checked });
  const say = (found) => { said.textContent = found === 0 ? 'not found' : found === 2 ? 'from the other end' : ''; };
  const find = (backward) => view.run(async () => say(await editor.find(text.value, { ...options(), backward })));
  button('\u2039', () => find(true));
  button('\u203a', () => find(false));
  button('replace', () => view.run(async () => say((await editor.replace(text.value, replacement.value, options())).found)));
  button('all', () => view.run(async () => { said.textContent = `${await editor.replace_all(text.value, replacement.value, options())} replaced`; }));
  exact_label.append(exact, ' Aa');
  exact_label.title = 'capitals and small letters as they are written';
  // (switched with the pointer, the keys are in the text to find again:
  // the Enter key finds with the switch as it is now)
  exact_label.addEventListener('click', () => setTimeout(() => { if (!element.hidden) text.focus(); }));
  element.append(exact_label, said);
  button('\u00d7', () => close());
  const close = () => { element.hidden = true; view.input.focus({ preventScroll: true }); };
  element.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); close(); }
    else if (event.key === 'Enter' && (event.target === text || event.target === exact)) { event.preventDefault(); find(event.shiftKey); }
    else if (event.key === 'Enter' && event.target === replacement) { event.preventDefault(); view.run(async () => say((await editor.replace(text.value, replacement.value, options())).found)); }
  });
  view.on_find = (selected) => {
    element.hidden = false;
    if (selected && !selected.includes('\n')) text.value = selected;
    said.textContent = '';
    text.focus();
    text.select();
  };
}
