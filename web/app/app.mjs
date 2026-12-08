// The editor's page: a document, its DTD and a stylesheet out of sample/,
// opened in the core, set by the engine, and edited.
//
//   web/app/build.sh <dir> && python3 -m http.server -d <dir>
//
// ?document=...&stylesheet=...&also=a,b names other files of sample/ (the
// document, its stylesheet, and what they refer to: a DTD, entities), and
// &handles=... the file that says what a hand calls the elements and
// attributes of these documents (see Editor): the marks, the attributes of
// paragraphs, the element that breaks a line. The bar of buttons is made
// from it; without the file there is none. The file may also name what the
// user may not change ("locked": names of elements) and what comes and
// goes as a whole ("atomic"): such an element is a field here, asked for
// by a click on it or by the F2 key at it, and filled with a text.
// And what elements are that the pages do not say of themselves ("roles":
// a heading and its level), for what is read beside the pages (blocks.mjs).
import { MemoryFiles } from './wasi.mjs';
import { Core, LOCKED, ATOMIC } from './core.mjs';
import { Engine } from './engine.mjs';
import { Editor, prolog_of } from './editor.mjs';
import { View } from './view.mjs';

const said = document.getElementById('said');
const asked = new URLSearchParams(location.search);
const name = asked.get('document') ?? 'letter.xml';
const stylesheet = asked.get('stylesheet') ?? 'letter.dsl';
const also = (asked.get('also') ?? 'letter.dtd').split(',').filter(n => n);
const handles_name = asked.get('handles') ?? 'letter.json';

// A bar of buttons out of the handles: one for every mark and every list, one for every
// value of an attribute, those of a table, two for an attribute that goes in steps. A button
// keeps the keys where they are (it takes no focus) and shows what the
// selection has.
function bar(element, editor, view, handles, told) {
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
  button('undo', () => editor.undo());
  button('redo', () => editor.redo());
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

// Finding and replacing (Ctrl+F): a text to find, what to put in its
// place, on and back, one and all. The Enter key finds the next (with the
// Shift key the one before), the Escape key closes.
function finder(element, editor, view) {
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
  element.append(exact_label, said);
  button('\u00d7', () => close());
  const close = () => { element.hidden = true; view.input.focus({ preventScroll: true }); };
  element.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); close(); }
    else if (event.key === 'Enter' && event.target === text) { event.preventDefault(); find(event.shiftKey); }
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

// Beside the pages: the structure of the document (a click goes to the
// element), the attributes of the element the caret is in, or of one it is
// in further up (set here, as far as the DTD takes them), and the document
// as it is written, with the element of the caret marked. Each is kept up
// to date while it is open.
function beside(element, editor, view, told) {
  const section = (title, open) => {
    const details = document.createElement('details'), summary = document.createElement('summary'), body = document.createElement('div');
    details.open = open;
    summary.textContent = title;
    details.append(summary, body);
    details.addEventListener('toggle', () => view.on_change());
    element.appendChild(details);
    return { details, body };
  };
  const structure = section('structure', true), attributes = section('attributes', true), source = section('source', false);
  // which element of the path the attributes are shown of: so many up from the innermost
  let up = 0, last = '';
  told.push(async () => {
    const path = await editor.path(), here = new Set(path.map(p => p.node));
    if (path.map(p => p.node).join() !== last) { up = 0; last = path.map(p => p.node).join(); }
    if (structure.details.open) {
      structure.body.replaceChildren();
      for (const { node, name, depth } of await editor.outline()) {
        const line = document.createElement('div');
        line.className = 'element' + (here.has(node) ? ' here' : '');
        line.style.paddingLeft = depth * 14 + 'px';
        line.textContent = name;
        line.addEventListener('mousedown', event => event.preventDefault());
        line.addEventListener('click', () => { view.run(() => editor.go_to(node)); view.input.focus({ preventScroll: true }); });
        structure.body.appendChild(line);
      }
    }
    if (attributes.details.open) {
      attributes.body.replaceChildren();
      const crumbs = document.createElement('div');
      crumbs.className = 'crumbs';
      path.forEach((p, i) => {
        const crumb = document.createElement('button');
        crumb.type = 'button';
        crumb.textContent = p.name;
        crumb.setAttribute('aria-pressed', String(i === path.length - 1 - up));
        crumb.addEventListener('mousedown', event => event.preventDefault());
        crumb.addEventListener('click', () => { up = path.length - 1 - i; view.on_change(); });
        crumbs.appendChild(crumb);
      });
      attributes.body.appendChild(crumbs);
      const shown = path[path.length - 1 - up];
      for (const a of shown ? await editor.attributes_of(shown.node) : []) {
        const row = document.createElement('label'), name = document.createElement('span');
        name.textContent = a.name + (a.required ? ' *' : '');
        let field;
        if (a.tokens) {
          field = document.createElement('select');
          for (const token of a.required ? a.tokens : ['', ...a.tokens]) field.add(new Option(token === '' ? '\u2013' : token, token));
        } else field = document.createElement('input');
        field.value = a.value ?? '';
        field.disabled = a.fixed;
        field.addEventListener('change', async () => {
          await view.run(() => editor.set_attribute_of(shown.node, a.name, field.value === '' && !a.required ? null : field.value));
          // (what the document did not take is not shown as if it had)
          view.on_change();
        });
        row.append(name, field);
        attributes.body.appendChild(row);
      }
    }
    if (source.details.open) {
      const { xml, from, to } = await editor.source(), mark = document.createElement('mark');
      mark.textContent = xml.slice(from, to);
      source.body.replaceChildren(xml.slice(0, from), mark, xml.slice(to));
    }
  });
}

// The context menu on a misspelled word: what might be meant, and the word
// into the user's own words (kept for the page's lifetime here; a host
// that keeps them longer gives them again with `editor.learn`). Asked for
// by a key (`keyboard`) the menu takes the keys: the arrows go through it,
// Enter takes an entry, Escape gives the keys back to the text.
function words(menu, editor, view) {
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
  view.on_misspelled = ({ word, suggestions, x, y, keyboard }) => {
    menu.replaceChildren();
    for (const suggestion of suggestions) menu.appendChild(entry(suggestion, () => editor.correct(suggestion)));
    if (suggestions.length === 0) {
      const none = document.createElement('div');
      none.className = 'none';
      none.textContent = 'no suggestion';
      menu.appendChild(none);
    }
    menu.append(document.createElement('hr'), entry(`"${word}" is right`, () => editor.learn(word)));
    menu.style.left = x + 'px';
    menu.style.top = y + 'px';
    menu.style.display = 'block';
    if (keyboard) menu.querySelector('button')?.focus();
  };
  document.addEventListener('mousedown', event => { if (!menu.contains(event.target)) close(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') close(); });
}

// An element that comes and goes as a whole is a field here: asked for (a
// click on it, the F2 key at it), it says what it holds in a line to
// type in; Enter fills it with that, Escape leaves it as it is.
function fields(box, editor, view) {
  const line = document.createElement('input');
  line.setAttribute('aria-label', 'Field');
  box.appendChild(line);
  let asked = -1;
  const close = () => { box.style.display = 'none'; asked = -1; view.input.focus({ preventScroll: true }); };
  line.addEventListener('keydown', event => {
    // (the key is done with here: the text, which has the keys again, is
    // not to be given it too)
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); }
    else if (event.key === 'Enter') {
      event.preventDefault();
      const node = asked, text = line.value;
      close();
      view.run(() => editor.fill(node, text));
    }
  });
  line.addEventListener('blur', () => { if (asked >= 0) { box.style.display = 'none'; asked = -1; } });
  view.on_atom = async ({ node, x, y }) => {
    asked = node;
    line.value = await editor.copy();
    box.style.left = x + 'px';
    box.style.top = y + 'px';
    box.style.display = 'block';
    line.focus();
    line.select();
  };
}

async function bytes(path) {
  const answer = await fetch(path);
  if (!answer.ok) throw new Error(`${path}: ${answer.status}`);
  return new Uint8Array(await answer.arrayBuffer());
}

try {
  const files = {};
  for (const n of ['xml.dcl', name, stylesheet, ...also]) files['/work/' + n] = await bytes('sample/' + n);
  const core = new Core(await WebAssembly.compileStreaming(fetch('core.wasm')), { cwd: '/work', files: new MemoryFiles(files) });
  const engine = new Engine(await WebAssembly.compileStreaming(fetch('engine.wasm')),
    { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work', files: new MemoryFiles(files) });
  const text = new TextDecoder().decode(files['/work/' + name]);
  const answer = await fetch('sample/' + handles_name);
  const handles = answer.ok ? await answer.json() : {};
  const editor = new Editor({ core, engine, prolog: prolog_of(text), stylesheet, declaration: 'xml.dcl', ...handles });
  const opened = await editor.open(name);
  if (opened.status !== 0) throw new Error(`${name} is not opened (${opened.status})\n${opened.messages}`);
  // what the user may not change, and what comes and goes as a whole
  for (const element of handles.locked ?? []) await core.protect(LOCKED, element);
  for (const element of handles.atomic ?? []) await core.protect(ATOMIC, element);
  // a dictionary beside the sample, when there is one (web/app/build.sh)
  let spelling = '';
  const rules = await fetch('sample/dictionary.aff'), listed = await fetch('sample/dictionary.dic');
  if (rules.ok && listed.ok) {
    files['/work/dictionary.aff'] = new Uint8Array(await rules.arrayBuffer());
    files['/work/dictionary.dic'] = new Uint8Array(await listed.arrayBuffer());
    core.files.write('/work/dictionary.aff', files['/work/dictionary.aff']);
    core.files.write('/work/dictionary.dic', files['/work/dictionary.dic']);
    const status = await editor.dictionary('dictionary.aff', 'dictionary.dic');
    const unknown = status === 0 ? await core.spell_unknown() : [];
    spelling = status !== 0 ? `; the dictionary is not read (${status})` : `; spelling by a dictionary of ${await core.spell_words()} words${unknown.length ? ` (not understood: ${unknown.join(' ')})` : ''}`;
  }
  // (what the handles say of elements the pages do not: `roles`, a heading)
  const view = new View(editor, document.getElementById('pages'), { roles: handles.roles ?? {} });
  await view.refresh();
  // (who shows what the selection has is told after every command)
  const told = [];
  view.on_change = async () => { for (const tell of told) await tell(); };
  bar(document.getElementById('bar'), editor, view, handles, told);
  beside(document.getElementById('beside'), editor, view, told);
  finder(document.getElementById('find'), editor, view);
  words(document.getElementById('words'), editor, view);
  if ((handles.atomic ?? []).length > 0) fields(document.getElementById('field'), editor, view);
  await view.on_change();
  said.textContent = `${name}, set by ${stylesheet}: click into the text and type${spelling}`;
  // for a look from the console
  globalThis.dazy = { editor, view, core, engine };
} catch (error) {
  said.textContent = String(error && error.message || error);
  throw error;
}
