// web/words.mjs -- the menu of a misspelled word, for a page that shows the
// editor (the sample page, the application's).
//
//   words(menu, editor, view, { learned });
//
// `menu` is an element of the page, shown where the word was asked for (a
// click with the other button, or the menu key at it). `learned(word)` is
// called when the user calls a word right: the editor holds it right for
// as long as its dictionaries are loaded, and who shows the editor keeps
// it longer. `more({ word, x, y })` gives what else the menu offers there,
// [{ label, open }] -- what belongs to the element the word is in --, each
// a line of its own under the others; `open` is called when it is taken.

// The context menu on a misspelled word: what might be meant, and the word
// into the user's own words. Asked for by a key (`keyboard`) the menu takes
// the keys: the arrows go through it, Enter takes an entry, Escape gives
// the keys back to the text.
export function words(menu, editor, view, { learned = null, more = null } = {}) {
  const close = () => { menu.style.display = 'none'; };
  const back = () => { close(); view.input.focus({ preventScroll: true }); };
  menu.setAttribute('role', 'menu');
  const entry = (label, command) => {
    const button = document.createElement('button');
    button.textContent = label;
    button.setAttribute('role', 'menuitem');
    // (the mouse button must not take the focus from the text)
    button.addEventListener('mousedown', event => event.preventDefault());
    button.addEventListener('click', () => { close(); view.run(command); view.input.focus({ preventScroll: true }); });
    return button;
  };
  menu.addEventListener('keydown', event => {
    const entries = Array.from(menu.querySelectorAll('button')), at = entries.indexOf(document.activeElement);
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); back(); }
    else if (event.key === 'Enter' || event.key === ' ') {
      // (taken here, so that the text, which has the keys again then, is
      // not given the key too)
      event.preventDefault();
      entries[at]?.click();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      entries[(at + (event.key === 'ArrowDown' ? 1 : entries.length - 1)) % entries.length]?.focus();
    }
  });
  view.on_misspelled = async ({ word, suggestions, x, y, keyboard }) => {
    const others = more ? await more({ word, x, y }) : [];
    menu.replaceChildren();
    for (const suggestion of suggestions) menu.appendChild(entry(suggestion, () => editor.correct(suggestion)));
    if (suggestions.length === 0) {
      const none = document.createElement('div');
      none.className = 'none';
      none.textContent = 'no suggestion';
      menu.appendChild(none);
    }
    menu.append(document.createElement('hr'), entry(`"${word}" is right`, async () => { if (await editor.learn(word) && learned) await learned(word); }));
    if (others.length > 0) menu.appendChild(document.createElement('hr'));
    for (const { label, open } of others) {
      const button = document.createElement('button');
      button.textContent = label;
      button.setAttribute('role', 'menuitem');
      button.addEventListener('mousedown', event => event.preventDefault());
      button.addEventListener('click', () => { close(); open(); });
      menu.appendChild(button);
    }
    menu.style.left = x + 'px';
    menu.style.top = y + 'px';
    menu.style.display = 'block';
    if (keyboard) menu.querySelector('button')?.focus();
    // (asked for with the pointer, the keys stay in the text: the other
    // button on a page took them from it, and behind the Escape key that
    // closes the menu what was typed went nowhere)
    else view.input.focus({ preventScroll: true });
  };
  document.addEventListener('mousedown', event => { if (!menu.contains(event.target)) close(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') close(); });
}
