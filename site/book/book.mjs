// site/book/book.mjs -- a small book in DocBook, edited on its pages in a
// page that no program stands behind: the files of the book and of the
// outfit for DocBook (docbook/, as a copy of the outfit lies in a book's
// directory) are fetched from where this page lies, the core holds the
// document, the engine sets it in a worker, and what is typed is in the
// page alone -- nothing is read from the machine and nothing is saved.
//
// It is the application's page (app/page) without the program: the same
// elements and styles (tools/site.sh takes its index.html), the bar out of
// the document type, the path with its cards, the structure, finding --
// and no directory, no saving, no fonts of the machine, no dictionary, no
// stylesheet beside the pages. ?engine=here keeps the engine in the page.
import { MemoryFiles } from './wasi.mjs';
import { Core, LOCKED, ATOMIC, REFUSED, INVALID } from './core.mjs';
import { Session } from './engine.mjs';
import { Editor, prolog_of } from './editor.mjs';
import { View } from './view.mjs';
import { EngineBeside } from './beside.mjs';
import { element_bar } from './elements.mjs';
import { path_bar } from './path.mjs';
import { tree_panel } from './tree.mjs';
import { finder } from './find.mjs';
import { hints_of, tips_of, lines_of } from './hints.mjs';
import { icons_of } from './icons.mjs';
import { target_picker } from './targets.mjs';

const said = document.getElementById('said'), state = document.getElementById('state');
const asked = new URLSearchParams(location.search);
const name = 'book.xml', stylesheet = 'docbook/dsssl/dazy.dsl', declaration = 'docbook/xml.dcl';
const STAMP = 'docbook/dazy.outfit';

async function bytes(path) {
  const answer = await fetch(path);
  if (!answer.ok) throw new Error(`${path}: ${answer.status}`);
  return new Uint8Array(await answer.arrayBuffer());
}

try {
  // ---- the files: the book, and the outfit as its stamp lists it
  const decoder = new TextDecoder(), files = {};
  files['/work/' + name] = await bytes(name);
  files['/work/' + STAMP] = await bytes(STAMP);
  const stamp = decoder.decode(files['/work/' + STAMP]);
  const listed = stamp.split('\n').map(line => /^[0-9a-f]{64}  (.+)$/.exec(line)?.[1]).filter(path => path);
  let read = 0;
  await Promise.all(listed.map(async path => {
    files['/work/docbook/' + path] = await bytes('docbook/' + path);
    said.textContent = `reading the outfit for DocBook: ${++read} of ${listed.length} files`;
  }));
  const outfit_version = /^version: (\d+)$/m.exec(stamp)?.[1] ?? '?';

  // ---- the core, and the engine beside the page
  said.textContent = 'starting the engine';
  const core = new Core(await WebAssembly.compileStreaming(fetch('core.wasm')), { cwd: '/work', files: new MemoryFiles(files) });
  const engine_module = await WebAssembly.compileStreaming(fetch('engine.wasm'));
  const engine_given = { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work' };
  const engine = typeof Worker === 'function' && asked.get('engine') !== 'here'
    ? new EngineBeside(engine_module, { ...engine_given, files })
    : new Session(engine_module, { ...engine_given, files: new MemoryFiles(files) });

  // ---- what a hand calls DocBook's elements: the handles, and under them
  // those the hints of the outfit make
  const text = decoder.decode(files['/work/' + name]);
  let handles = await (await fetch('handles/docbook.json')).json();
  const hints_file = files['/work/docbook/docbook.ed'];
  const laid_under = lines_of(hints_file ? decoder.decode(hints_file) : await (await fetch('handles/docbook.ed')).text());
  let hints = null;
  if ((await core.open(name, { declaration })).status === 0) hints = await hints_of(core, { under: laid_under });
  if (hints) {
    const made = hints.handles;
    for (const key of ['marks', 'lists', 'roles', 'asked', 'enter']) if (made[key] || handles[key]) handles[key] = { ...(made[key] ?? {}), ...(handles[key] ?? {}) };
    handles = { ...made, ...handles };
    for (const line of hints.errors) console.error('hint: ' + line);
  }
  const tips = tips_of(hints), icons = icons_of(hints, handles);

  const editor = new Editor({ core, engine, prolog: prolog_of(text), stylesheet, declaration, stops: true, exact: true, written: true, ...handles, spelling: {} });
  const started = performance.now();
  const opened = await editor.open(name);
  if (opened.status !== 0) throw new Error(`${name} is not opened (${opened.status})\n${opened.messages}`);
  const open_ms = Math.round(performance.now() - started);

  // what is not to be changed, and what comes and goes as a whole -- an
  // index term only while the pages show nothing of it
  const unless_shown = (handles.unless_shown ?? []).filter(element => (handles.atomic ?? []).includes(element));
  let looked_at = null;
  const as_shown = async () => {
    if (unless_shown.length === 0 || looked_at === editor.geometry) return;
    await editor.whole_unless_shown(unless_shown);
    looked_at = editor.geometry;
  };
  for (const element of handles.locked ?? []) await core.protect(LOCKED, element);
  for (const element of handles.atomic ?? []) if (!unless_shown.includes(element)) await core.protect(ATOMIC, element);
  await as_shown();

  const view = new View(editor, document.getElementById('pages'), { roles: handles.roles ?? {}, bytes_of: path => files[path.startsWith('/') ? path : '/work/' + path] ?? null });
  await view.refresh();

  // ---- the bar out of the document type, the path, the structure
  const told = [], bar_told = [];
  const asked_for = { ...(handles.asked ?? {}), ...(handles.references ? { [handles.references.element]: [handles.references.attribute] } : {}) };
  const targets = target_picker(editor, { headings: [...new Set(['title', ...(handles.sections?.title ? [handles.sections.title] : []), ...Object.entries(handles.roles ?? {}).filter(([, role]) => role?.heading).map(([name]) => name)])], leave_out: [...(handles.unless_shown ?? []), 'footnote'] });
  const path = path_bar(document.getElementById('path'), editor, view, told, { asked: asked_for, used: true, selected: true, beside: true, wholes: true, targets, over: true, tips });
  element_bar(document.getElementById('bar'), editor, view, bar_told, { handles, history: false, path, tips, icons, targets });
  told.push(...bar_told);
  const structure = document.getElementById('structure'), structure_button = document.getElementById('structure-button');
  tree_panel(document.getElementById('tree'), editor, view, told, {});
  const structured = on => {
    structure.hidden = !on;
    document.body.classList.toggle('with-structure', on);
    structure_button.setAttribute('aria-pressed', String(on));
  };
  structured(window.innerWidth >= 1100);
  structure_button.disabled = false;
  structure_button.addEventListener('mousedown', event => event.preventDefault());
  structure_button.addEventListener('click', () => { structured(structure.hidden); view.run(() => {}); view.input.focus({ preventScroll: true }); });
  const top_bar = document.getElementById('top');
  const under = () => document.documentElement.style.setProperty('--top', top_bar.getBoundingClientRect().height + 'px');
  under();
  if (typeof ResizeObserver === 'function') new ResizeObserver(under).observe(top_bar);

  // ---- what the bar says (it stays until the next key or button)
  let said_now = false;
  const tell = (line, kind = '') => { state.textContent = line; state.className = kind; said_now = true; };
  for (const what of ['keydown', 'mousedown']) document.addEventListener(what, () => { said_now = false; }, true);

  // ---- taking back and again; nothing is saved here
  const undo_button = document.getElementById('undo'), redo_button = document.getElementById('redo');
  const save_button = document.getElementById('save');
  save_button.hidden = true;
  let resting = 0, typed = false;
  view.on_change = async () => {
    if (!said_now) { state.textContent = ''; state.className = ''; }
    await as_shown();
    undo_button.disabled = !await core.can_undo();
    redo_button.disabled = !await core.can_redo();
    typed ||= !undo_button.disabled;
    for (const tell_one of told) await tell_one();
    // (the pages of keys set from what the engine kept: when the hand
    // rests, the whole document is set, behind it)
    clearTimeout(resting);
    if (editor.loose) resting = setTimeout(() => { if (editor.loose && view.waiting === 0) view.run(() => editor.settle()); }, 700);
  };
  for (const [button, again] of [[undo_button, false], [redo_button, true]]) {
    button.addEventListener('mousedown', event => event.preventDefault());
    button.addEventListener('click', () => { view.run(again ? () => editor.redo() : () => editor.undo()); view.input.focus({ preventScroll: true }); });
  }
  // (the key that saves says what this page is)
  window.addEventListener('keydown', event => {
    if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === 's') {
      event.preventDefault();
      event.stopPropagation();
      tell('nothing is saved here: this page reads and writes no file -- the application does (the page you came from says how it is installed)', 'changed');
    }
  }, true);
  // (and leaving with something typed is asked about by the browser)
  window.addEventListener('beforeunload', event => { if (typed) event.preventDefault(); });

  // ---- finding, links, what was not done and why
  finder(document.getElementById('find'), editor, view);
  document.addEventListener('keydown', event => {
    if (!event.defaultPrevented && (event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === 'f') {
      event.preventDefault();
      view.on_find('');
    }
  });
  view.links = true;
  view.on_address = ({ address }) => {
    if (/^(https?:\/\/|mailto:)/i.test(address)) { window.open(address, '_blank', 'noopener,noreferrer'); tell(`opened ${address}`); }
    else tell(`the text leads to ${address} -- not opened: no address of the web`, 'wrong');
  };
  view.on_unset = ({ messages, back }) => {
    const first = (messages.split('\n').find(line => line.trim()) ?? '').replace(/^dazzle:/, '');
    tell(`not done: the stylesheet does not set the document so${first ? ` -- ${first}` : ''}${back ? '' : ' (and the step is not taken back)'}`, 'wrong');
  };
  view.on_refused = ({ reason, detail, name: element, missed }) => {
    const where = element ? ` (${element})` : '';
    if (reason === REFUSED.INVALID && missed && element) {
      const takes = missed.takes.length ? missed.takes.join(', ') : 'nothing';
      tell(`not done: ${missed.how === 'element' ? `${element} does not take ${missed.name} there -- it takes ${takes}`
        : missed.how === 'text' ? `${element} takes no text there -- it takes ${takes}`
          : missed.how === 'nothing' ? `${element} holds nothing`
            : `${element} would not be whole -- ${takes} must follow`}`, 'wrong');
      return;
    }
    const why = reason === REFUSED.PROTECTED ? `this is not to be changed${where}`
      : reason !== REFUSED.INVALID ? 'that cannot be done here'
        : detail === INVALID.IDREF ? `something refers to what would go${where}`
          : detail === INVALID.ID ? `two elements cannot have one ID${where}`
            : detail === INVALID.REQUIRED ? `an attribute that must be there would be missing${where}`
              : detail === INVALID.VALUE || detail === INVALID.ATTRIBUTE ? `the document type does not take that attribute so${where}`
                : `the document type does not take that here${where}`;
    tell(`not done: ${why}`, 'wrong');
  };
  // the card of an element where the pointer is (the other button), and
  // of one that comes and goes as a whole (F2 at it)
  view.on_context = at => path.card_at(at);
  view.on_atom = at => { if (at.keyboard) path.card_at(at); };

  // ---- the book as a PDF: handed to the browser, which keeps it where
  // its downloads go
  const pdf_button = document.getElementById('pdf');
  pdf_button.title = 'PDF — The book as a PDF, set as these pages are: handed to the browser as a download';
  pdf_button.disabled = false;
  pdf_button.addEventListener('mousedown', event => event.preventDefault());
  pdf_button.addEventListener('click', () => {
    pdf_button.disabled = true;
    const began = performance.now();
    let made = null, failed = '', pages = 0;
    tell('writing the PDF');
    view.run(async () => {
      try { made = await editor.pdf(); pages = editor.description.pages.length; } catch (error) { failed = String(error.message).split('\n').slice(0, 2).join(' '); }
    }).then(() => {
      if (made) {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([made], { type: 'application/pdf' }));
        link.download = 'book.pdf';
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 60000);
        tell(`book.pdf handed to the browser: ${pages} page${pages === 1 ? '' : 's'}, ${Math.round(made.length / 1000)} kB, in ${Math.round(performance.now() - began)} ms`);
      } else tell(`the PDF is not written${failed ? ': ' + failed : ''}`, 'wrong');
      pdf_button.disabled = false;
      view.input.focus({ preventScroll: true });
    });
  });

  await view.on_change();
  // (the name leads back to the page that says what this is)
  const named = document.getElementById('name'), back = document.createElement('a');
  back.href = '../';
  back.textContent = 'dazy';
  back.title = 'What this page is, what it cannot do, and how the application is installed';
  named.replaceChildren(back, ' \u2013 a small book');
  said.textContent = `${name}, a book in DocBook, set by the dazy stylesheets for DocBook (the outfit, version ${outfit_version}) in ${open_ms} ms: click into the text and type. Nothing is saved, and no file of your machine is read.`;
  // for a look from the console
  globalThis.dazy = { editor, view, core, engine, path, files };
} catch (error) {
  said.textContent = String(error && error.message || error);
  throw error;
}
