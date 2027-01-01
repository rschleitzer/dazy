// app/page/local.mjs -- a text of this machine, edited where it lies.
//
// The page app/serve.scaly serves, for the directory its address names
// (`?d=` and a key; without one the directory the program was started
// at): the files of that directory are read into the two libraries (the
// core, the engine), its document -- the one the program was started
// with, the one the directory's own settings name, or the one
// `?document=` names, set by `?stylesheet=` -- is opened and set, and what
// is changed is written back into the files it was read from, with the
// save button or Ctrl+S (Cmd+S). A directory without a document known is
// shown as the list of its XML files, and where no stylesheet is known
// one is chosen from those of the directory; a program started without a
// directory shows those opened last and asks for one with the system's
// dialog.
//
// THE HANDLES say what a hand calls the elements of these documents (see
// Editor): `?handles=` names a file of the directory; without it a file
// `dazy.json` beside the document is taken; without that, for a document
// of DocBook, the handles this page has for DocBook (handles/docbook.json).
// The bar of buttons is made from them.
//
// THE STYLESHEET is shown beside the pages (the button "stylesheet") where
// the page has the language server for DSSSL (dssslls.wasm, dazzle's): its
// files to choose from, each a text in its colours with what is wrong
// underlined, and edited there -- the document is set again with the
// stylesheet as it stands when the hand rests, and what the engine says of
// it stands at its places; "its rules" goes from the element the caret is
// in to the rules that can be for it, "on the pages" marks what a rule can
// be for. The texts are written into their files with the panel's save.
//
// THE INDEX of a document whose type has index terms (DocBook's) is shown
// beside the pages in the place of the structure (the button "index",
// index.mjs): as it will be filed, with a box to look in it, the commands
// of its lines and what is wrong with it. "index this" makes a term at
// the word the caret is in, or opens the one that stands there; "terms"
// shows the index terms where they stand in the text and hides them
// again -- a definition handed to the engine beside the stylesheet,
// which is not written, kept for the directory in this browser.
//
// A DIRECTORY WITHOUT A STYLESHEET is set with one MADE from the document
// type of its document (plain.mjs): out of what the document type declares
// and what it says its elements are for. The page says so in a line of
// its bar, and the button there writes the stylesheet into the directory
// -- from then on it is the directory's, a file like any other. And an
// XML document for which no SGML declaration is named is read with the
// one this page has.
//
// THE HANDBOOKS of dazy lie beside the page where the build laid them
// (help.mjs): the entry "help" of the bar, and the key F1, open them
// beside this page, at the chapter about where one is.
import { MemoryFiles } from './wasi.mjs';
import { Core, LOCKED, ATOMIC, REFUSED, INVALID } from './core.mjs';
import { Session } from './engine.mjs';
import { Editor, prolog_of, FILE_WHY } from './editor.mjs';
import { View } from './view.mjs';
import { Desk, Texts, Watch, is_read, fonts_wanted, patterns_wanted, rest_of, writes_files } from './desk.mjs';
import { Outfit } from './outfit.mjs';
import { Help, place_of } from './help.mjs';
import { EngineBeside } from './beside.mjs';
import { bar } from './bar.mjs';
import { element_bar } from './elements.mjs';
import { path_bar } from './path.mjs';
import { tree_panel } from './tree.mjs';
import { words } from './words.mjs';
import { finder } from './find.mjs';
import { hints_of, tips_of, lines_of } from './hints.mjs';
import { icons_of } from './icons.mjs';
import { target_picker } from './targets.mjs';

const said = document.getElementById('said');
const state = document.getElementById('state');
const asked = new URLSearchParams(location.search);
// the document elements of DocBook
const DOCBOOK = new Set(['book', 'article', 'chapter', 'part', 'set', 'section', 'sect1', 'appendix', 'preface', 'reference', 'refentry', 'glossary', 'bibliography']);
const WHY = ['', 'a file is not read', 'markup does not end', 'a tag where the document has no such element', 'characters the document has not',
  'an entity that is not known or holds markup', 'the files end and the document does not', 'a file is read twice'];

// what begins as a document does (its declaration of a document type)
const is_document = bytes => /^\s*(<\?xml[^>]*\?>\s*)?(<!--[\s\S]*?-->\s*)*<!DOCTYPE\s/.test(new TextDecoder().decode(bytes.subarray(0, 4000)));

try {
  // THE DIRECTORY THE PAGE WORKS IN is one of those the server has open:
  // the address names it by its key (?d=), and without one it is the
  // directory the server was started with. Another is opened as an editor
  // of code opens one -- the button with the directory's name: the user
  // chooses it in the system's own dialog (the page names no path), or
  // takes one of those opened last; the page goes there, or a second
  // window does (a link opened as a browser opens one beside). What was
  // changed and is not saved is asked about first, in a line of the bar.
  const desk = new Desk('', asked.get('d') ?? '');
  const config = await desk.config();
  const directory = asked.has('open') ? null : config.directory;
  const name_of = path => path.replace(/\/+$/, '').split('/').pop() || path;
  const address_of = key => `${location.pathname}?d=${encodeURIComponent(key)}`;
  // (leaving: a page with a document asks first where something is not saved)
  let leave = href => { location.href = href; };
  // THE HANDBOOKS (help.mjs): The dazy Book as pages beside this one, where
  // the build laid them -- a build without them has no entry here, and
  // the key is the browser's. The entry "help" of the bar and the key F1
  // open them in a tab of their own, in the language of the browser
  // where they are there in it: at the chapter about WHERE ONE IS -- the
  // part of the page that has the keys (the stylesheet, the index, the
  // bar to find with), else the one the pointer rests on (the structure
  // too), else a panel that was asked for --, and at their first page
  // else. The table of that is help.mjs's, and this page says only what
  // it knows of itself.
  const help = new Help();
  let help_there = false, with_document = false;
  // (said where the browser opened no tab; with a document, as the bar says things: `tell`)
  let help_refused = text => { state.textContent = text; state.className = 'wrong'; };
  const help_here = () => {
    const has = document.activeElement?.closest?.('#sheet, #index, #structure, #find'), under = document.querySelector(':is(#sheet, #index, #structure, #find):hover');
    return help.address(place_of({ open: with_document, keys: has ? has.id : '', over: under ? under.id : '', shown: ['sheet', 'index', 'structure'].filter(id => !document.getElementById(id).hidden) }));
  };
  // (a page without a bar -- no directory is open --: a line under what there is to open)
  const help_at_start = () => {
    const start = document.getElementById('start');
    if (!help_there || start.hidden || start.querySelector('a.help')) return;
    const heading = document.createElement('h4'), link = document.createElement('a'), what = document.createElement('span');
    heading.textContent = 'help';
    link.className = 'help';
    link.href = help.address('start');
    link.target = '_blank';
    link.textContent = 'the handbooks of dazy';
    what.textContent = '  Installation, the User\'s Guide, the Developer\'s Guide (F1)';
    link.appendChild(what);
    start.append(heading, link);
  };
  help.begin().then(there => {
    if (!there) return;
    help_there = true;
    const entry = document.getElementById('help');
    // (the keys stay where they are -- that is where one is --, and the
    // link leads where they are when it is followed)
    entry.addEventListener('mousedown', event => event.preventDefault());
    entry.addEventListener('click', () => { entry.href = help_here(); });
    // (and until it is followed, to the first page in the language read
    // in: what the browser's own means open, which ask for no click)
    entry.href = help.address();
    entry.hidden = false;
    help_at_start();
    window.addEventListener('keydown', event => {
      if (event.key !== 'F1' || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      // (a key that opens something stops there)
      event.preventDefault();
      event.stopPropagation();
      const opened = window.open(help_here(), '_blank');
      if (opened) opened.opener = null;
      else help_refused('the browser opened no tab for the handbooks: the entry "help" leads to them');
    }, true);
  }).catch(error => { console.error(error); });
  // what there is to open, laid into an element: the dialog's button and
  // the directories opened last
  const fill_directories = async into => {
    const { dialog, directories: last } = await desk.last();
    const open = document.createElement('button'), note = document.createElement('span');
    open.type = 'button';
    open.className = 'open';
    open.textContent = 'open a directory …';
    note.className = 'note';
    const no_dialog = 'this system has no dialog to choose a directory with: type  dazy <directory>  in a terminal';
    open.addEventListener('click', async () => {
      if (!dialog) { note.textContent = no_dialog; return; }
      open.disabled = true;
      note.textContent = 'choose it in the dialog of the system';
      let opened = { status: 0 };
      try { opened = await desk.open(); } catch (error) { console.error(error); }
      open.disabled = false;
      note.textContent = opened.key || opened.none ? '' : opened.status === 501 ? no_dialog : opened.status === 409 ? 'a dialog is open already' : opened.status === 404 ? 'that is no directory' : `not opened (${opened.status})`;
      if (opened.key) leave(address_of(opened.key));
    });
    const heading = document.createElement('h4');
    heading.textContent = last.length > 0 ? 'opened last' : 'no directory was opened yet';
    into.replaceChildren(open, note, heading);
    for (const { key, path } of last) {
      const link = document.createElement('a'), where = document.createElement('span');
      link.href = address_of(key);
      link.textContent = name_of(path);
      where.textContent = `  ${path}`;
      link.appendChild(where);
      const here = !!directory && key === directory.key;
      if (here) link.setAttribute('aria-current', 'true');
      // (as a browser opens a link beside -- another window, this one stays)
      link.addEventListener('click', event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
        event.preventDefault();
        if (!here) leave(link.href);
      });
      into.appendChild(link);
    }
  };
  // the button with the directory's name, and what it opens
  if (directory) {
    const button = document.getElementById('directory'), panel = document.getElementById('directories');
    button.querySelector('span').textContent = name_of(directory.path);
    button.title = directory.path;
    button.hidden = false;
    const close = () => { panel.hidden = true; button.setAttribute('aria-expanded', 'false'); };
    button.addEventListener('mousedown', event => event.preventDefault());
    button.addEventListener('click', async () => {
      if (!panel.hidden) return close();
      await fill_directories(panel);
      const box = button.getBoundingClientRect();
      panel.style.left = `${Math.round(box.left)}px`;
      panel.style.top = `${Math.round(box.bottom + 4)}px`;
      panel.hidden = false;
      button.setAttribute('aria-expanded', 'true');
      return undefined;
    });
    document.addEventListener('mousedown', event => { if (!panel.hidden && !panel.contains(event.target) && !button.contains(event.target)) close(); });
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && !panel.hidden) close(); });
  }
  let name = asked.get('document') ?? config.document;
  let stylesheet = asked.get('stylesheet') ?? config.stylesheet;
  let declaration = asked.get('declaration') ?? config.declaration;
  // THE OUTFIT FOR DOCBOOK (outfit.mjs): a book keeps a copy of what it is
  // read, set and edited with in its own directory -- docbook/outfit.py
  // writes one, known by its stamp --, and is set with THAT copy, by where
  // it lies: where no stylesheet is named and the directory has none
  // outside the copy, the copy's dsssl/dazy.dsl sets the document, and
  // where no declaration is named its xml.dcl is read before it. What this
  // page has of a newer outfit it SAYS, further down; it writes one into
  // the directory only for a button.
  const outfit = new Outfit(desk);
  let copies = [], parts = new Set(), has_xml = true;
  if (directory) {
    try {
      const lying = await desk.tree();
      has_xml = lying.some(([path]) => /\.xml$/i.test(path));
      copies = await outfit.copies(lying);
      parts = await outfit.parts(copies);
      const near = Outfit.nearest(copies, name);
      const in_copy = path => copies.some(copy => copy.at === '' || path.startsWith(copy.at + '/'));
      if (near && !stylesheet && !lying.some(([path]) => /\.(dsl|dsssl)$/i.test(path) && !in_copy(path))) stylesheet = Outfit.file(near, 'dsssl/dazy.dsl');
      if (near && !declaration) declaration = Outfit.file(near, 'xml.dcl');
    } catch (error) { console.error(error); }
  }
  // (`?stylesheets` asks for the list to choose from though one is kept: a
  // stylesheet named in the address is the one named)
  if (directory && asked.has('stylesheets') && !asked.has('stylesheet')) stylesheet = '';
  // NO STYLESHEET -- none named, none kept in the directory's settings, no
  // copy of the outfit, and no file .dsl in the directory to choose from:
  // the document is set with one MADE from its document type (further
  // down, where the document is opened). `?made` asks for that though the
  // directory has stylesheets.
  let making = false;
  if (directory && !stylesheet) {
    try { making = asked.has('made') || !(await desk.tree()).some(([path]) => /\.(dsl|dsssl)$/i.test(path)); } catch (error) { console.error(error); }
  }
  // a button that has the outfit written into the directory -- with a
  // book begun, or by itself --, where this page has one: the page is
  // opened anew when it is done, and says why where it is not
  const offer = async (into, label, command) => {
    const own = await outfit.own().catch(() => null);
    if (!own) return;
    const button = document.createElement('button'), note = document.createElement('span');
    button.type = 'button';
    button.textContent = label(own);
    note.className = 'note';
    button.addEventListener('click', async () => {
      button.disabled = true;
      let result = { done: false, why: 'failed', names: [] };
      try { result = await command(); } catch (error) { console.error(error); }
      if (result.done) location.reload();
      else { button.disabled = false; note.textContent = `not done: ${Outfit.why(result)}`; }
    });
    const row = document.createElement('div');
    row.append(button, note);
    into.append(row);
  };
  // whether a document of the directory is DocBook, by its document element
  const docbook_lies = async () => {
    try {
      for (const [path] of (await desk.tree()).filter(([path]) => /\.xml$/i.test(path) && is_read(path))) {
        const bytes = await desk.read(path);
        if (is_document(bytes) && DOCBOOK.has((/<!DOCTYPE\s+([^\s>\[]+)/.exec(new TextDecoder().decode(bytes.subarray(0, 4000))) ?? [])[1])) return true;
      }
    } catch (error) { console.error(error); }
    return false;
  };
  const offer_book = into => offer(into, own => `begin a book here: book.xml, and the outfit for DocBook (version ${own.version}) in docbook/`, () => outfit.begin());
  // (a document of the directory as an address of this page)
  const document_at = path => {
    const to = new URLSearchParams(location.search);
    to.set('document', path);
    return `?${to}`;
  };
  // (which document of a directory this browser had open last: its own
  // memory, by the directory's key -- nothing of it is written into the
  // directory)
  const kept_document = () => { try { return localStorage.getItem(`dazy.document.${directory.key}`) ?? ''; } catch { return ''; } };
  if (directory && (stylesheet || making) && !name) {
    // no document named: the one the directory has is opened, and of
    // several each is a link
    said.textContent = 'looking for the documents of the directory';
    const found = [];
    for (const [path] of (await desk.tree()).filter(([path]) => /\.xml$/i.test(path) && is_read(path)).sort())
      if (is_document(await desk.read(path))) found.push(path);
    // (of several, the one this browser had open here last: `kept_document`)
    const before = kept_document();
    if (found.length === 1) name = found[0];
    else if (found.includes(before) && !asked.has('documents')) name = before;
    else {
      said.textContent = found.length > 0 ? 'The documents of the directory:' : 'The directory has no document: no XML file of it begins with the declaration of a document type.';
      for (const path of found) {
        const link = document.createElement('a');
        link.href = document_at(path);
        link.textContent = path;
        said.appendChild(link);
      }
      // (a directory without a document: an empty book begun there)
      if (found.length === 0) await offer_book(said);
    }
  }
  if (!directory) {
    // NO DIRECTORY: what there is to open
    said.textContent = '';
    document.title = 'dazy';
    const start = document.getElementById('start'), heading = document.createElement('h1'), list = document.createElement('div');
    heading.textContent = 'dazy — the editor at a directory of this machine';
    start.replaceChildren(heading, list);
    start.hidden = false;
    // (the bar is a document's)
    document.getElementById('top').hidden = true;
    help_at_start();
    await fill_directories(list);
  } else if (!stylesheet && !making) {
    // NO STYLESHEET KNOWN: those of the directory to choose from, and the
    // one chosen is the directory's from then on (its .dazy/settings.json)
    document.title = `${name_of(directory.path)} — dazy`;
    // (not the files a copy of the outfit's stylesheet is made of)
    const sheets = (await desk.tree()).map(([path]) => path).filter(path => /\.(dsl|dsssl)$/i.test(path) && !parts.has(path))
      .sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b));
    said.textContent = sheets.length > 0 ? 'The stylesheet this directory is set with -- chosen once, and kept in its .dazy/settings.json:'
      : 'The directory has no stylesheet (a file .dsl): a document is edited as the page a stylesheet makes of it.';
    // (those that write files and make no pages stand behind the others,
    // under a line that says so)
    const texts = new Map(), text_of = path => {
      if (!texts.has(path)) texts.set(path, desk.read(path).then(bytes => new TextDecoder().decode(bytes), () => null));
      return texts.get(path);
    };
    const unpaged = new Set();
    await Promise.all(sheets.map(async path => { if (await writes_files(path, text_of)) unpaged.add(path); }));
    let parted = false;
    for (const path of [...sheets.filter(path => !unpaged.has(path)), ...sheets.filter(path => unpaged.has(path))]) {
      if (unpaged.has(path) && !parted) {
        parted = true;
        const line = document.createElement('div');
        line.textContent = 'These write files, HTML or XML, and make no pages a document could be edited on:';
        said.appendChild(line);
      }
      const link = document.createElement('a');
      link.href = '#';
      link.textContent = path;
      link.addEventListener('click', async event => {
        event.preventDefault();
        if (await desk.settle({ stylesheet: path })) {
          // (the page with what is kept now, no list asked for any more)
          const to = new URLSearchParams(location.search);
          to.delete('stylesheets');
          if (to.toString() === new URLSearchParams(location.search).toString()) location.reload();
          else location.search = to.toString();
        }
        else said.textContent = `${path} was not kept as the directory's stylesheet`;
      });
      said.appendChild(link);
    }
    // (or none of them: one made from the document type)
    if (has_xml && sheets.length > 0) {
      const link = document.createElement('a'), to = new URLSearchParams(location.search);
      to.set('made', '');
      link.href = `?${to}`;
      link.textContent = 'none of them: a stylesheet made from the document type';
      said.appendChild(link);
    }
    // (and where it has no copy of the outfit for DocBook: that laid there,
    // in a directory without anything with a book begun)
    // (the outfit only where a document of the directory is DocBook: a
    // memo of a document type of its own has nothing of DocBook's stylesheets)
    if (!has_xml) await offer_book(said);
    else if (copies.length === 0 && await docbook_lies()) await offer(said, own => `lay the outfit for DocBook here (version ${own.version}, into docbook/): a DocBook document is then set with its stylesheets`, () => outfit.lay('docbook'));
  } else if (!name) {
    document.title = `${name_of(directory.path)} — dazy`;
  } else {
    document.getElementById('name').textContent = name;
    document.title = `${name} — dazy`;
    with_document = true;
    try { localStorage.setItem(`dazy.document.${directory.key}`, name); } catch { /* a browser that keeps nothing */ }
    let started = performance.now();
    const { files, left, tree } = await desk.files({ told: (read, all) => { said.textContent = `reading the directory: ${read} of ${all} files`; } });
    if (!files['/work/' + name]) throw new Error(`${name} is not in the directory${left.includes(name) ? ' as a file this page reads (too large?)' : ''}`);
    const read_ms = Math.round(performance.now() - started);
    // AN XML DOCUMENT IS READ WITH THE SGML DECLARATION FOR XML. Where none
    // is named -- at the start, in the directory's settings, by a copy of
    // the outfit --, a file xml.dcl beside the document or at the top of
    // the directory is taken, and without one the page's own, laid before
    // the libraries: a directory needs none to have its documents read.
    let own_declaration = false;
    if (!declaration && /^\uFEFF?\s*<\?xml\s/.test(new TextDecoder().decode(files['/work/' + name].subarray(0, 200)))) {
      const beside_it = name.slice(0, name.lastIndexOf('/') + 1) + 'xml.dcl';
      if (files['/work/' + beside_it]) declaration = beside_it;
      else if (files['/work/xml.dcl']) declaration = 'xml.dcl';
      else {
        const own = await fetch('xml.dcl');
        if (own.ok) {
          files['/work/.dazy-xml.dcl'] = new Uint8Array(await own.arrayBuffer());
          declaration = '.dazy-xml.dcl';
          own_declaration = true;
        }
      }
    }
    said.textContent = `opening ${name}`;
    const core = new Core(await WebAssembly.compileStreaming(fetch('core.wasm')), { cwd: '/work', files: new MemoryFiles(files) });
    // THE STYLESHEET IS MADE where the directory has none (`making`): the
    // document type is read, and out of what it declares and what it says
    // its elements are for -- a DocBook document has DocBook's hints laid
    // under -- comes the text of a stylesheet (plain.mjs). It is laid
    // before the libraries under the name of the document type, beside the
    // document, as if it were a file: the engine sets with it, the panel
    // shows and changes it. It is a file of the directory only when the
    // button "keep the stylesheet" has written it.
    let made = null;
    if (making) {
      said.textContent = `making a stylesheet from the document type of ${name}`;
      const first = await core.open(name, { declaration });
      if (first.status !== 0) throw new Error(`${name} is not opened (${first.status})\n${first.messages}`);
      const { plain_of } = await import('./plain.mjs');
      const of_docbook = DOCBOOK.has((/<!DOCTYPE\s+([^\s>\[]+)/.exec(new TextDecoder().decode(files['/work/' + name])) ?? [])[1]);
      const sheet_made = await plain_of(core, { under: of_docbook ? lines_of(await (await fetch('handles/docbook.ed')).text()) : null });
      const beside_document = name.slice(0, name.lastIndexOf('/') + 1), type = (sheet_made.doctype || 'document').replace(/[^\w.-]/g, '-');
      stylesheet = `${beside_document}${type}.dsl`;
      for (let n = 2; files['/work/' + stylesheet]; n++) stylesheet = `${beside_document}${type}-${n}.dsl`;
      files['/work/' + stylesheet] = new TextEncoder().encode(sheet_made.text);
      core.files.write('/work/' + stylesheet, files['/work/' + stylesheet]);
      for (const line of sheet_made.left) console.warn('the stylesheet made: nothing is made of ' + line);
      made = { kept: false, docbook: of_docbook, ...sheet_made.made };
    }
    // (the files a document type is read from: where one of them changes
    // under the open document, the document is read again -- see `lay`)
    const of_type = path => /\.(dtd|ent|mod|ed)$/i.test(path);
    // WHAT A STYLESHEET THAT WAS MADE AND KEPT LACKS: the document type may
    // have gone on since -- the elements it declares now for which the
    // stylesheet has no rule (null: it is not one that was made here, or
    // it has a rule for every element). No server of the stylesheet's
    // language can know this: it is the document type that says it.
    const lacking = async text => {
      text ??= new TextDecoder().decode(files['/work/' + stylesheet] ?? new Uint8Array());
      if (!/made by dazy from the\s+document type/.test(text.slice(0, 1200))) return null;
      try {
        const { unruled } = await import('./plain.mjs');
        return unruled(text, (await core.elements_declared()).map(e => e.name));
      } catch (error) { console.error(error); return null; }
    };
    // the engine beside the page, in a worker (?engine=here: in the page itself)
    const engine_module = await WebAssembly.compileStreaming(fetch('engine.wasm'));
    // THE FONTS OF THIS MACHINE: the files of the families the stylesheets
    // of the directory name, and of the faces the engine takes in their
    // place, are laid before it -- the pages are then those an engine
    // started on this machine sets, and the PDF embeds them. Without them
    // (?fonts=standard, a server started with --no-fonts, a machine that
    // has none of them) the standard fonts set the pages.
    const families = [];
    if (asked.get('fonts') !== 'standard') {
      try {
        const decoder = new TextDecoder();
        const sheets = Object.keys(files).filter(path => /\.(dsl|dsssl)$/i.test(path)).map(path => decoder.decode(files[path]));
        const wanted = fonts_wanted(await desk.fonts(), sheets);
        let read = 0;
        await Promise.all(wanted.map(async ([n, file]) => {
          files['/fonts/' + file] = await desk.font(n);
          said.textContent = `reading the fonts of this machine: ${++read} of ${wanted.length}`;
        }));
        for (const [, , family] of wanted) if (!families.includes(family)) families.push(family);
      } catch (error) {
        console.error(error);
        for (const path of Object.keys(files)) if (path.startsWith('/fonts/')) delete files[path];
        families.length = 0;
      }
    }
    // THE PATTERNS WORDS ARE PARTED BY: the files the program has (it was
    // started with --hyphenation, or the settings of the user name their
    // directories) are laid before the engine, which reads those of the
    // language a stylesheet says a text is in -- the pages, and the PDF,
    // are then those an engine started on this machine with these
    // directories in DAZZLE_HYPHENATION sets. Without any the words stay
    // whole (?hyphenation=none: also where there are some).
    const parted = [];
    if (asked.get('hyphenation') !== 'none') {
      try {
        const decoder = new TextDecoder();
        const texts = Object.keys(files).filter(path => /\.xml$/i.test(path)).map(path => decoder.decode(files[path]));
        const wanted = patterns_wanted(await desk.patterns(), texts);
        await Promise.all(wanted.map(async ([file]) => { files['/hyphenation/' + file] = await desk.pattern(file); }));
        for (const [file, language] of wanted) if (file.endsWith('.pat.txt') && !parted.includes(language)) parted.push(language);
        parted.sort();
      } catch (error) {
        console.error(error);
        for (const path of Object.keys(files)) if (path.startsWith('/hyphenation/')) delete files[path];
        parted.length = 0;
      }
    }
    const engine_given = { env: { DAZZLE_FONTS: families.length > 0 ? '/fonts' : '', ...(parted.length > 0 ? { DAZZLE_HYPHENATION: '/hyphenation' } : {}), SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work' };
    const engine = typeof Worker === 'function' && asked.get('engine') !== 'here'
      ? new EngineBeside(engine_module, { ...engine_given, files })
      : new Session(engine_module, { ...engine_given, files: new MemoryFiles(files) });
    const text = new TextDecoder().decode(files['/work/' + name]);
    const handles_name = asked.get('handles') ?? name.replace(/[^/]*$/, 'dazy.json');
    let handles = {}, handles_said = '';
    if (files['/work/' + handles_name]) {
      handles = JSON.parse(new TextDecoder().decode(files['/work/' + handles_name]));
      handles_said = `; handles: ${handles_name}`;
    } else if (DOCBOOK.has((/<!DOCTYPE\s+([^\s>\[]+)/.exec(text) ?? [])[1])) {
      handles = await (await fetch('handles/docbook.json')).json();
      handles_said = '; handles: DocBook\'s';
    }
    // WHAT THE DOCUMENT TYPE SAYS TO WHOEVER EDITS ITS DOCUMENTS (its
    // processing instructions `ed`, web/hints.mjs): what a hand calls its
    // elements -- the handles they make lie UNDER those written beside
    // the document, name by name --, and the tips a list to choose from
    // shows. The document type is read for them before the editor is
    // made, which opens the document again: an editor has its handles
    // from its beginning. What is wrong with a hint is said in the
    // console, and counted in the bar.
    // A DocBook document whose document type says nothing has DocBook's
    // (`handles/docbook.ed`: no declaration, hints alone), as it has
    // DocBook's handles.
    let hints = null;
    const docbook = DOCBOOK.has((/<!DOCTYPE\s+([^\s>\[]+)/.exec(text) ?? [])[1]);
    // (those of the copy of the outfit the document is set with, where it has one)
    const near_copy = docbook ? Outfit.nearest(copies, name) : null;
    const copy_hints = near_copy ? files['/work/' + Outfit.file(near_copy, 'docbook.ed')] ?? null : null;
    const laid_under = docbook ? lines_of(copy_hints ? new TextDecoder().decode(copy_hints) : await (await fetch('handles/docbook.ed')).text()) : null;
    if ((await core.open(name, { declaration })).status === 0) hints = await hints_of(core, { under: laid_under });
    if (hints) {
      const made = hints.handles;
      for (const key of ['marks', 'lists', 'roles', 'asked', 'enter']) if (made[key] || handles[key]) handles[key] = { ...(made[key] ?? {}), ...(handles[key] ?? {}) };
      handles = { ...made, ...handles };
      const wrong = hints.errors.length + hints.warnings.length;
      for (const line of hints.errors) console.error('hint: ' + line);
      for (const line of [...hints.warnings, ...hints.left.map(l => 'nothing is made of ' + l)]) console.warn('hint: ' + line);
      handles_said += `; ${hints.own ? 'the document type\'s hints' : copy_hints ? 'hints: the outfit\'s' : 'hints: DocBook\'s'}${wrong > 0 ? ` (${wrong} of them to look at: the console)` : ''}`;
    }
    // WHAT HOLDS NOTHING COMES AND GOES AS A WHOLE where no handles were
    // written for the document (no dazy.json beside it, and not
    // DocBook's): the elements its document type declares EMPTY -- but
    // for the one that ends a line in a paragraph -- are `atomic`. A
    // click on what a stylesheet shows for one of them (its name, in a
    // stylesheet that was made) selects it, and one key takes it away.
    // (with those the hints say come and go as a whole: a reference, what is said about the document in a line)
    if (!files['/work/' + handles_name] && !docbook) {
      try { handles.atomic = [...new Set([...(handles.atomic ?? []), ...(await core.elements_declared()).filter(e => e.content === 'empty' && e.name !== handles.line_break).map(e => e.name)])]; } catch { /* the document is not open: the editor says why */ }
    }
    const tips = tips_of(hints), icons = icons_of(hints, handles);
    // (what is in no language of its own is in the one `?language=` names,
    // or the handles; without either, in that of the first dictionary)
    const spelling = { ...(handles.spelling ?? {}), ...(asked.get('language') ? { rest: asked.get('language') } : {}) };
    // (an address written out is no text of a language, whatever the handles say)
    spelling.ignore = [...new Set([...(spelling.ignore ?? []), 'addresses'])];
    // (the arrow keys rest between elements on their way out of a paragraph,
    // unless the handles say otherwise: here the structure is edited with the text)
    // THE BAR IS OUT OF THE DOCUMENT TYPE: its buttons are elements, by
    // their names. A bar out of the handles -- what a hand calls them,
    // "bold" for an emphasis with a role -- is for a document that has
    // handles of its own beside it, or asks for it (`"bar": "handles"` in
    // them, ?bar=handles). The handles are the editor's either way: what
    // the Enter key makes, what a list is, and what comes in from the
    // clipboard as bold.
    const pretended = (asked.get('bar') ?? handles.bar ?? (files['/work/' + handles_name] ? 'handles' : 'elements')) === 'handles';
    // INDEX TERMS SHOWN WHERE THEY STAND, by a switch of this page: the
    // stylesheets for DocBook leave an index term out of the text unless
    // %show-indexterms% says otherwise, and the switch says it -- as a
    // definition handed to the engine BESIDE the stylesheet (its `-V`,
    // taken before what the stylesheet defines), so no file is written
    // and the PDF is as the stylesheet says. A stylesheet made from the
    // document type shows with it all that is said about the document
    // (its %show-meta%). Kept for the directory in this browser, off at
    // first; set before the document is first set.
    const TERMS_SHOWN = ['-V', `(define %show-indexterms% #t)${made ? ' (define %show-meta% #t)' : ''}`];
    const terms_kept = `dazy.terms.${directory.key}`;
    let terms_on = false;
    try { terms_on = localStorage.getItem(terms_kept) === '1'; } catch { /* a browser that keeps nothing */ }
    const editor = new Editor({ core, engine, prolog: prolog_of(text), stylesheet, declaration, stops: true, exact: true, written: true, flowed: true, carries: true, onward: true, ...handles, spelling, arguments: terms_on ? [...TERMS_SHOWN] : [] });
    started = performance.now();
    const opened = await editor.open(name);
    if (opened.status !== 0) throw new Error(`${name} is not opened (${opened.status})\n${opened.messages}`);
    const open_ms = Math.round(performance.now() - started);
    // what the user may not change, and what comes and goes as a whole
    // (said again whenever the document is opened anew)
    // WHAT IS A WHOLE ONLY WHILE THE PAGES SHOW NOTHING OF IT
    // (`unless_shown` of the handles, names among `atomic`): a stylesheet
    // leaves an index term out where it stands, and with a switch shows it
    // there, every part with a place of its own -- then a hand clicks into
    // it and types. Asked of the pages whenever they were set anew.
    const unless_shown = (handles.unless_shown ?? []).filter(element => (handles.atomic ?? []).includes(element));
    let looked_at = null;
    const as_shown = async () => {
      if (unless_shown.length === 0 || looked_at === editor.geometry) return;
      await editor.whole_unless_shown(unless_shown);
      looked_at = editor.geometry;
    };
    const settle = async () => {
      for (const element of handles.locked ?? []) await core.protect(LOCKED, element);
      for (const element of handles.atomic ?? []) if (!unless_shown.includes(element)) await core.protect(ATOMIC, element);
      looked_at = null;
      await as_shown();
    };
    await settle();
    // (a view for a book: only the pages near what the window shows are
    // drawn, a run of keys is not held up by the pages between them, and
    // the caret leaves what it is in by a key)
    const view = new View(editor, document.getElementById('pages'), { roles: handles.roles ?? {}, tab_stays: true, near: true, leaves: true, patience: 1500, bytes_of: path => files[path.startsWith('/') ? path : '/work/' + path] ?? null });
    await view.refresh();
    // (who shows what the selection has is told after every command)
    const told = [];
    // (the attributes an element is asked for when it comes in, though its
    // declaration does not demand them: `asked` of the handles, and what
    // a reference refers to)
    const asked_for = { ...(handles.asked ?? {}), ...(handles.references ? { [handles.references.element]: [handles.references.attribute] } : {}) };
    const bar_told = [];
    // (an index term in the row has the index's card, where the document type has an index: `index` below)
    const term_card = async (node, name) => { if (!index || name !== index.terms.element) return false; await index.card(node); return true; };
    // (what a reference may refer to is found by its title)
    const targets = target_picker(editor, { headings: [...new Set(['title', ...(handles.sections?.title ? [handles.sections.title] : []), ...Object.entries(handles.roles ?? {}).filter(([, role]) => role?.heading).map(([name]) => name)])], leave_out: [...(handles.unless_shown ?? []), 'footnote'] });
    const path = path_bar(document.getElementById('path'), editor, view, told, { asked: asked_for, used: !pretended, selected: !pretended, beside: !pretended, wholes: !pretended, targets: pretended ? null : targets, over: !pretended, tips, cards: term_card });
    if (pretended) bar(document.getElementById('bar'), editor, view, handles, bar_told, { history: false });
    else element_bar(document.getElementById('bar'), editor, view, bar_told, { handles, history: false, path, tips, icons, targets });
    told.push(...bar_told);

    // THE STRUCTURE beside the pages (the button shows and hides it; a
    // window too narrow for both begins without it)
    const structure = document.getElementById('structure'), structure_button = document.getElementById('structure-button');
    // (what the page does for the files of the document: given further down)
    const hands = { include: null, candidates: () => [], more: item => (index && item.name === index.terms.element ? [{ label: 'its index term …', run: () => index.card_at(item.node) }] : []) };
    tree_panel(document.getElementById('tree'), editor, view, told, { hands });
    const structured = on => {
      structure.hidden = !on;
      document.body.classList.toggle('with-structure', on);
      structure_button.setAttribute('aria-pressed', String(on));
      try { localStorage.setItem('dazy-structure', on ? '1' : '0'); } catch { /* a page that may keep nothing */ }
    };
    let kept_structure = null;
    try { kept_structure = localStorage.getItem('dazy-structure'); } catch { /* as above */ }
    structured(kept_structure !== null ? kept_structure === '1' : window.innerWidth >= 1100);
    structure_button.disabled = false;
    structure_button.addEventListener('mousedown', event => event.preventDefault());
    structure_button.addEventListener('click', () => { structured(structure.hidden); view.run(() => {}); view.input.focus({ preventScroll: true }); });
    // (it begins under the bar, however many rows that has)
    const top_bar = document.getElementById('top');
    const under = () => document.documentElement.style.setProperty('--top', top_bar.getBoundingClientRect().height + 'px');
    under();
    if (typeof ResizeObserver === 'function') new ResizeObserver(under).observe(top_bar);

    // the files it was read from, and whether it differs from them
    // (a file that was written is laid before the libraries: they read
    // the document from what they have when it is opened anew)
    // (the stylesheet's panel, once it was shown: further down)
    let sheet = null;
    const texts = new Texts(core, desk, { wrote: (path, bytes) => {
      files['/work/' + path] = bytes;
      core.files.write('/work/' + path, bytes);
      engine.files.write('/work/' + path, bytes);
    } });
    const held = await texts.begin();
    // (an element became a file of its own, or a file stopped being one)
    editor.on_files = how => texts.renew(how);
    let changed = false, saving = false, resting = 0, surely = 0;
    // (what was said stays until the next key or button: `said_now`)
    let said_now = false;
    const save_button = document.getElementById('save'), undo_button = document.getElementById('undo'), redo_button = document.getElementById('redo');
    // (`whole`: what the line says in short, in full -- for the pointer that rests on it)
    const tell = (text, kind = '', whole = '') => { state.textContent = text; state.className = kind; state.title = whole; said_now = true; };
    help_refused = text => tell(text, 'wrong');
    // SOME OF MANY NAMES: the line of the bar is a line, and a directory in
    // which a hundred files changed at once must not push the pages off the
    // screen -- the first of them, and how many more.
    const some = (names, most = 3) => names.length <= most ? names.join(', ') : `${names.slice(0, most).join(', ')} and ${names.length - most} more`;
    for (const what of ['keydown', 'mousedown']) document.addEventListener(what, () => { said_now = false; }, true);
    // WHAT IS TAKEN BACK, AND WHERE. The document has its history and every
    // file of the stylesheet its own, and the keys take back where they
    // are -- never in the other: a key in the document that took a change
    // of the stylesheet back would do it where nobody looks. The two
    // buttons are of whoever has the keys, and say so. What was taken back
    // is said: by the stylesheet's panel in its line, for the document in
    // the bar -- with the page it was on, which is brought into sight where
    // it is not (the caret stays where it was: what a key takes back may
    // be pages away), and, where the stylesheet was changed AFTER what
    // the key took back, that this stands as it is and which keys take it
    // back (`last_change`: where the last change was).
    const last_change = { where: '', path: '' };
    let history_asked = null, settings_seen = editor.settings, sheet_setting = false, pages_seen = [...(editor.description?.pages ?? [])];
    const in_sheet = () => sheet !== null && sheet.focused();
    // THERE AND BACK: to where the caret was before a link, a row of the
    // structure, a line of the index was followed (Editor `jump`), and
    // forth again -- two buttons, and Alt+Shift with B and F where the
    // keys are not the stylesheet's
    const back_button = document.getElementById('back'), forth_button = document.getElementById('forth');
    const went = async forth => {
      let done = false;
      await view.run(async () => { done = forth ? await editor.go_forth() : await editor.go_back(); });
      if (done) (view.caret.isConnected ? view.caret : view.gap).scrollIntoView?.({ block: 'center', inline: 'nearest' });
      else tell(forth ? 'there is no place to go forward to' : 'there is no place to go back to');
      view.input.focus({ preventScroll: true });
    };
    for (const [button, forth] of [[back_button, false], [forth_button, true]]) {
      button.hidden = false;
      button.addEventListener('mousedown', event => event.preventDefault());
      button.addEventListener('click', () => went(forth));
    }
    window.addEventListener('keydown', event => {
      if (!event.altKey || !event.shiftKey || event.metaKey || event.ctrlKey || (event.code !== 'KeyB' && event.code !== 'KeyF') || in_sheet()) return;
      event.preventDefault();
      event.stopPropagation();
      went(event.code === 'KeyF');
    }, true);
    const UNDO_TITLE = undo_button.title, REDO_TITLE = redo_button.title;
    const show = async () => {
      const there = in_sheet();
      undo_button.disabled = there ? !sheet.can_undo() : !await core.can_undo();
      redo_button.disabled = there ? !sheet.can_redo() : !await core.can_redo();
      undo_button.title = there ? `undo — Take back the last change of ${sheet.current}: the keys are in the stylesheet` : UNDO_TITLE;
      redo_button.title = there ? `redo — Take again what was taken back in ${sheet.current}: the keys are in the stylesheet` : REDO_TITLE;
      save_button.disabled = !held || !changed || saving;
      back_button.disabled = !editor.can_go_back;
      forth_button.disabled = !editor.can_go_forth;
    };
    // (the keys went from the pages to the stylesheet, or back: the buttons are the other's)
    document.addEventListener('focusin', () => { show(); });
    window.addEventListener('keydown', event => {
      const letter = event.key.toLowerCase();
      if (['Meta', 'Control', 'Shift', 'Alt'].includes(event.key)) return;
      history_asked = (event.metaKey || event.ctrlKey) && !event.altKey && (letter === 'z' || letter === 'y' && event.ctrlKey && !event.metaKey) && !in_sheet()
        ? { again: letter === 'y' || event.shiftKey, at: performance.now() } : null;
    }, true);
    const history_told = async () => {
      if (editor.settings === settings_seen) return;
      settings_seen = editor.settings;
      // (the first page that is another than it was: where the change is)
      const pages = editor.description?.pages ?? [], other = pages.findIndex((one, at) => one !== pages_seen[at]);
      pages_seen = [...pages];
      const asked = history_asked;
      history_asked = null;
      // (the pages set again with the stylesheet: no change of the document)
      if (sheet_setting) return;
      if (!asked || performance.now() - asked.at > 5000) { last_change.where = 'document'; return; }
      const frame = other >= 0 ? view.frames[other]?.frame : null;
      if (frame) {
        const box = frame.getBoundingClientRect();
        if (box.bottom < 80 || box.top > window.innerHeight - 80) frame.scrollIntoView({ block: 'center' });
      }
      tell(`${asked.again ? 'taken again' : 'taken back'} in the document${other >= 0 ? `, on page ${other + 1}` : ''}${last_change.where === 'sheet'
        ? ` -- the stylesheet (${last_change.path}) was changed after that and stands as it is: with the keys in it, they take its changes back` : ''}`, changed ? 'changed' : '');
    };
    const save = async () => {
      if (!held || saving) return;
      saving = true;
      await show();
      // (behind the commands that are on their way)
      let result = null;
      // (an element laid empty for what is typed next is nothing to write: it goes first)
      await view.run(async () => { await editor.rest(); result = await texts.save(); });
      saving = false;
      if (result.moved.length > 0 || result.failed.length > 0) {
        tell([result.written.length ? `saved ${some(result.written)}` : '',
          result.moved.length ? `NOT saved, changed in the directory since it was read: ${some(result.moved, 8)}` : '',
          result.failed.length ? `NOT saved, the server did not write: ${some(result.failed, 8)}` : ''].filter(t => t).join('; '), 'wrong',
          [...result.written, ...result.moved, ...result.failed].join(', '));
      } else {
        changed = false;
        tell(result.written.length ? `saved ${some(result.written, 6)}` : 'nothing to save', '', result.written.length > 6 ? result.written.join(', ') : '');
      }
      await show();
    };
    // WHAT A REFERENCE LEADS TO is said while it is selected, with the
    // click that goes there: a plain one selects it, and nothing on the
    // page tells of the other.
    const click_word = /Mac|iPhone|iPad/.test(navigator.platform ?? '') ? 'Cmd+click' : 'Ctrl+click';
    let led = '';
    const leads_told = async () => {
      const chosen = await editor.element_selected(), lead = chosen ? await editor.refers(chosen.node) : null;
      let text = '';
      if (lead?.address) text = `\u2192 ${lead.address}: ${click_word} opens it`;
      else if (lead) {
        const place = await core.first_for_text(lead.node);
        const title = place >= 0 ? (await core.own_text(place)).replace(/\s+/g, ' ').trim() : '';
        text = `\u2192 ${lead.name}${title ? ` \u201c${title.length > 60 ? title.slice(0, 59) + '\u2026' : title}\u201d` : ''}: ${click_word} goes there`;
      }
      // (what was just said of something else stays)
      if (text !== '' ? !said_now : led !== '' && state.textContent === led) {
        tell(text || (changed ? 'changed' : ''), changed ? 'changed' : '');
        said_now = false;
      }
      led = text;
    };
    let settled_changes = editor.changes;
    view.on_change = async () => {
      if (held && !saving) {
        // (a place made for what is typed next -- an element laid empty,
        // one parted at the caret -- is nothing changed: it goes again
        // where nothing is typed into it, and it is not written)
        // (asked after every key, so `soon`: a file that is changed
        // already is not written again to say so -- and whether it still
        // is, where a key may have made it what it was, is asked when the
        // hand rests)
        const now = await core.placed() ? changed : (await texts.changed({ soon: true })).length > 0;
        // (what was just said -- a taking in, a reason -- stays until the
        // next key or button)
        if (!said_now && (now !== changed || state.className === 'wrong')) { tell(now ? 'changed' : '', now ? 'changed' : ''); said_now = false; }
        changed = now;
        clearTimeout(surely);
        if (texts.unsure()) surely = setTimeout(() => {
          // (behind the commands, and not as one: nothing is told of it but this)
          view.busy = view.busy.then(async () => {
            if (!held || saving || view.waiting > 0 || await core.placed()) return;
            const sure = (await texts.changed()).length > 0;
            if (sure === changed) return;
            changed = sure;
            if (!said_now) { tell(sure ? 'changed' : '', sure ? 'changed' : ''); said_now = false; }
            await show();
          }).catch(error => { console.error(error); });
        }, 400);
      }
      await as_shown();
      await history_told();
      await leads_told();
      await show();
      for (const tell_one of told) await tell_one();
      // The pages of keys set from what the engine kept are what they are
      // if the stylesheet makes of the new text what it made of the old:
      // when the hand rests, the whole document is set, behind it.
      // HOW LONG it must have rested is by what that setting costs: a key
      // that meets it waits for it, and a writer stops for a second
      // between two words all the time. Seven tenths of a second where
      // the document is set in less than a fifth; else four times the
      // setting where only text was typed (the pages are nearly always
      // those of the whole setting already), twice where an element came
      // or went (a number that counts on, a line of the contents may be
      // the old one until then) -- ten seconds at most.
      clearTimeout(resting);
      if (!editor.loose) settled_changes = editor.changes;
      else resting = setTimeout(() => { if (editor.loose && view.waiting === 0) view.run(() => editor.settle()); }, rest_of(editor.whole_ms, editor.changes !== settled_changes));
    };
    save_button.addEventListener('mousedown', event => event.preventDefault());
    save_button.addEventListener('click', () => { save(); view.input.focus({ preventScroll: true }); });
    for (const [button, again] of [[undo_button, false], [redo_button, true]]) {
      button.addEventListener('mousedown', event => event.preventDefault());
      button.addEventListener('click', () => {
        // (with the keys in the stylesheet the buttons are its own)
        if (in_sheet()) { if (again) sheet.redo(); else sheet.undo(); show(); return; }
        history_asked = { again, at: performance.now() };
        view.run(again ? () => editor.redo() : () => editor.undo());
        view.input.focus({ preventScroll: true });
      });
    }
    window.addEventListener('keydown', event => {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === 's') {
        event.preventDefault();
        event.stopPropagation();
        // (with the keys in the stylesheet it is the stylesheet that is saved)
        if (sheet && sheet.focused()) save_sheet(); else save();
      }
    }, true);
    // LEAVING FOR ANOTHER DIRECTORY with something changed and not saved
    // is asked about first -- in a line of the bar, which says what there
    // is to do: save and go, go without, or stay.
    let leaving = false;
    const leave_line = document.getElementById('leave');
    // (the stylesheet's texts too)
    const sheet_changed = () => sheet !== null && sheet.sheets.changed().length > 0;
    leave = href => {
      const go = () => { leaving = true; location.href = href; };
      if (!changed && !sheet_changed()) return go();
      const text = document.createElement('span');
      text.textContent = 'what was changed here is not saved:';
      leave_line.replaceChildren(text);
      const choice = (label, command) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = label;
        b.addEventListener('mousedown', event => event.preventDefault());
        b.addEventListener('click', command);
        leave_line.appendChild(b);
      };
      const stay = () => { leave_line.hidden = true; under(); };
      choice('save, then go', async () => { if (changed) await save(); if (sheet_changed()) await save_sheet(); if (changed || sheet_changed()) stay(); else go(); });
      choice('go without saving', go);
      choice('stay', stay);
      leave_line.hidden = false;
      document.getElementById('directories').hidden = true;
      under();
      return undefined;
    };
    window.addEventListener('beforeunload', event => { if ((changed || sheet_changed()) && !leaving) event.preventDefault(); });
    await show();
    // (and what is told after every command, of the place the caret begins at)
    await view.run(() => {});
    // THE KEYS ARE IN THE TEXT from the beginning: the caret stands at the
    // first place of the document, and what is typed goes there -- a page
    // just loaded took no key until a click, and a book just begun showed
    // a white sheet without a caret.
    if (document.activeElement === document.body || document.activeElement === null) view.input.focus({ preventScroll: true });
    // ... and they stay there where a click takes nothing: on a button of
    // the bar that is grey, on the bar beside its buttons (a click on
    // nothing gave the keys to the page, and what was typed next was lost)
    top_bar.addEventListener('mousedown', event => {
      const on = event.target instanceof Element ? event.target : null;
      if (!on || on.closest('#state')) return;
      const taking = on.closest('input, select, textarea, a[href], button, [tabindex], [contenteditable="true"]');
      if (!taking || taking.disabled) event.preventDefault();
    });
    // (a browser tells nobody of a click on a button that is disabled: the
    // text lost the keys to nothing -- seen by where the pointer is)
    view.input.addEventListener('blur', event => {
      if (event.relatedTarget) return;
      setTimeout(() => {
        if (document.hasFocus() && (document.activeElement === document.body || document.activeElement === null) && top_bar.matches(':hover')) view.input.focus({ preventScroll: true });
      });
    });
    const pages = editor.description.pages.length;
    said.textContent = `${name}, set by ${made ? `${stylesheet}, a stylesheet made from the document type (no file yet)` : stylesheet}: ${pages} page${pages === 1 ? '' : 's'}; the directory read in ${read_ms} ms, the document opened and set in ${open_ms} ms`
      + `; ${families.length > 0 ? `the fonts of this machine (${families.join(', ')})` : 'the standard fonts'}`
      + (parted.length > 0 ? `; words parted by the patterns for ${parted.join(', ')}, where the stylesheet asks for it` : '')
      + (held ? `; saved into ${texts.paths.length === 1 ? 'its file' : `its ${texts.paths.length} files`}${handles_said}`
        : `\nNOT SAVED IN PLACE: the files are not held -- ${WHY[texts.why.why] ?? texts.why.why}${texts.why.path ? ` (${texts.why.path}, byte ${texts.why.at})` : ''}`);
    // THE OUTFIT OF THE DIRECTORY, said: the version of each copy, what was
    // changed in it, and whether this page has a newer or an older one.
    // The document is set with the copy either way. A newer outfit is
    // offered in a line of the bar -- for this version until it is taken
    // or put off -- and written only for its button, never over a copy
    // that was changed; the document is then opened anew.
    try {
      const own = await outfit.own(), line = document.getElementById('outfit'), notes = [];
      const put_off = `dazy.outfit.${directory.key}`;
      for (const copy of copies) {
        const state = await outfit.state(copy.at, path => files['/work/' + path] ?? null);
        if (!state) continue;
        const at = `${copy.at || '.'}/`;
        notes.push(`version ${state.version} of ${state.date} in ${at}`
          + (state.changed.length ? ` -- CHANGED there: ${state.changed.join(', ')}` : '')
          + (state.newer ? ` -- dazy has version ${state.has}` : state.older ? ` -- newer than the one this dazy has, ${state.has}` : ''));
        let before = '';
        try { before = localStorage.getItem(put_off) ?? ''; } catch { /* a browser that keeps nothing */ }
        if (!state.newer || before === `${copy.at}:${state.has}`) continue;
        const row = document.createElement('div'), text = document.createElement('span');
        text.textContent = `dazy has a newer outfit for DocBook, version ${own.version} of ${own.date}; these pages are set with the copy in ${at}, version ${state.version}`
          + (state.changed.length ? ` -- which was changed (${state.changed.join(', ')}) and is not written over: what a book wants otherwise stands in a stylesheet of its own over dsssl/dazy.dsl` : '');
        row.appendChild(text);
        const choice = (label, title, command) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.textContent = label;
          b.title = title;
          b.addEventListener('mousedown', event => event.preventDefault());
          b.addEventListener('click', () => command(b));
          row.appendChild(b);
        };
        if (state.changed.length === 0) choice(`take version ${own.version}`, `Write the newer outfit into ${at} and open the document anew`, async button => {
          if (changed || sheet_changed()) { tell('save first: with the newer outfit the document is opened anew', 'wrong'); return; }
          button.disabled = true;
          // (the page's own writing is nothing to take in)
          saving = true;
          let result = { done: false, why: 'failed', names: [] };
          try { result = await outfit.lay(copy.at); } catch (error) { console.error(error); }
          saving = false;
          if (result.done) { leaving = true; location.reload(); return; }
          button.disabled = false;
          tell(`the outfit is not taken: ${Outfit.why(result)}`, 'wrong');
        });
        choice('not now', 'Leave the copy as it is; this line comes again with the next outfit', () => {
          try { localStorage.setItem(put_off, `${copy.at}:${state.has}`); } catch { /* as above */ }
          row.remove();
          if (line.childElementCount === 0) line.hidden = true;
          under();
          view.input.focus({ preventScroll: true });
        });
        line.appendChild(row);
        line.hidden = false;
      }
      if (notes.length > 0) said.textContent += `; the outfit for DocBook: ${notes.join('; ')}`;
      under();
    } catch (error) { console.error(error); }
    // finding and replacing (Ctrl+F, Cmd+F)
    finder(document.getElementById('find'), editor, view);
    // (also where the keys are not in the text: the page was just opened)
    document.addEventListener('keydown', event => {
      if (!event.defaultPrevented && (event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        view.on_find('');
      }
    });

    // THE LINKS OF THE PAGE ARE FOLLOWED: the line of a chapter in the
    // table of contents with a click, a reference in a paragraph with the
    // command key held (a plain click selects it). With the command key a
    // click goes where the document says the text leads, too: to what an
    // attribute refers to, and to an address -- which is opened beside
    // this page if it is one of the web or of mail, and only said else.
    view.links = true;
    // ... and a link lands where what it leads to stands: the number of a
    // page in the index is followed with a plain click, and the caret is
    // then before the word the index term is for
    view.lands = true;
    view.on_address = ({ address }) => {
      if (/^(https?:\/\/|mailto:)/i.test(address)) {
        window.open(address, '_blank', 'noopener,noreferrer');
        tell(`opened ${address}`);
      } else tell(`the text leads to ${address} -- not opened: no address of the web`, 'wrong');
    };

    // A COMMAND THE DOCUMENT DID NOT TAKE says why.
    // A command that left a document the stylesheet does not set is taken
    // back, and the engine's first message is said: an element came in
    // without what its rule needs (a link without what it links to).
    view.on_unset = ({ messages, back }) => {
      const first = (messages.split('\n').find(line => line.trim()) ?? '').replace(/^dazzle:/, '');
      tell(`not done: the stylesheet does not set the document so${first ? ` -- ${first}` : ''}${back ? '' : ' (and the step is not taken back)'}`, 'wrong');
    };
    // (what a declaration takes at a place is said with what is most
    // likely meant first -- text, what the handles call a paragraph or a
    // section, what takes text itself --, eight names of it, and how many
    // more there are: the whole list is the line's tooltip)
    let takers = null;
    const likely = async names => {
      if (!takers) {
        const known = [handles.paragraph, ...(handles.blocks ?? []), handles.sections?.title, ...(handles.sections?.levels ?? []).flat(), ...Object.values(handles.lists ?? {}).flatMap(l => [l.list, l.item])].filter(n => typeof n === 'string');
        let mixed = [], holding = [];
        try {
          const declared = await core.elements_declared();
          mixed = declared.filter(e => e.content === 'mixed' || e.content === 'text').map(e => e.name);
          holding = declared.filter(e => handles.paragraph && e.holds.includes(handles.paragraph)).map(e => e.name);
        } catch { /* the names as they come */ }
        takers = { known: new Map(known.map((n, i) => [n, i])), mixed: new Set(mixed), holding: new Set(holding) };
      }
      // (what the document has already is likelier meant than what it has not)
      const used = new Set();
      try { for (let i = 0, count = Math.min(await core.elements(), 1500); i < count; i++) used.add(await core.name(await core.element_node(i))); } catch { /* none known */ }
      const rank = n => n === 'text' ? -1 : (takers.known.has(n) ? takers.known.get(n) : takers.holding.has(n) ? 1000 : takers.mixed.has(n) ? 2000 : 3000) + (used.has(n) ? 0 : 5000);
      const all = names.map((n, i) => [n, rank(n), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(a => a[0]);
      return { said: all.length === 0 ? 'nothing' : all.length <= 9 ? all.join(', ') : `${all.slice(0, 8).join(', ')} and ${all.length - 8} more`, whole: all.length > 9 ? all.join(', ') : '' };
    };
    view.on_refused = async ({ reason, detail, name: element, missed, asked: command }) => {
      const where = element ? ` (${element})` : '';
      // (of content the document type does not take: what, and what it takes there)
      if (reason === REFUSED.INVALID && missed && element) {
        const { said: takes, whole } = await likely(missed.takes);
        tell(`not done: ${missed.how === 'element' ? `${element} does not take ${missed.name} there -- it takes ${takes}`
          : missed.how === 'text' ? `${element} takes no text there -- it takes ${takes}`
            : missed.how === 'nothing' ? `${element} holds nothing`
              : `${element} would not be whole -- ${missed.takes.length > 1 ? 'one of ' : ''}${takes} must follow`}`, 'wrong', whole ? `it takes: ${whole}` : '');
        return;
      }
      // (a command that goes one level deeper or less deep, and why not:
      // the core's reason is of the item or the section, or of nothing)
      const level = {
        'item deeper': element ? 'an item goes deeper into the item before it, and this is the first of its list' : 'the caret is in no item of a list',
        'item out': element ? 'the item is in a list that is in no item: it cannot go less deep' : 'the caret is in no item of a list',
        'section deeper': !element ? 'the caret is in no section' : reason === REFUSED.NAME ? `${element} is the deepest section the document type has` : `a section goes deeper into the section before it, and no ${element} stands before this one`,
        'section out': element ? `${element} is in no section: it cannot go less deep` : 'the caret is in no section',
      }[command];
      const why = reason === REFUSED.PROTECTED ? `this is not to be changed${where}`
        : reason === REFUSED.CELL ? (await editor.selected() ? 'what is selected reaches over cells of a table, and a change of text stays in one cell -- rows and columns come and go with their buttons' : `a cell of a table does not become two${where}`)
        : level ? level
        : reason !== REFUSED.INVALID ? 'that cannot be done here'
          : detail === INVALID.IDREF ? `something refers to what would go${where}`
            : detail === INVALID.ID ? `two elements cannot have one ID${where}`
              : detail === INVALID.REQUIRED ? `an attribute that must be there would be missing${where}`
                : detail === INVALID.VALUE || detail === INVALID.ATTRIBUTE ? `the document type does not take that attribute so${where}`
                  : `the document type does not take that here${where}`;
      tell(`not done: ${why}`, 'wrong');
    };

    // THE STYLESHEET BESIDE THE PAGES (the button shows and hides it). The
    // language server for DSSSL is kept in a worker (web/sheet-server.mjs)
    // and reads the files of the directory as the engine does; it is
    // started when the panel is first shown. What is typed there is what
    // the document is set with when the hand rests (`Coupled.apply`) --
    // unless the server finds an error in it, or the engine does not take
    // it: then the pages stay those of the stylesheet it last took, and
    // what it said stands at its places. The texts are written with the
    // panel's own save, never over a file another hand wrote meanwhile.
    const sheet_root = document.getElementById('sheet'), sheet_button = document.getElementById('sheet-button'), rules_button = document.getElementById('rules-button');
    // THE STYLESHEET THAT WAS MADE IS KEPT for a button: written into the
    // directory as the file it is named as here -- one that is not there;
    // never over a file --, and named in the directory's settings as the
    // stylesheet it is set with. Until then a line of the bar says what
    // these pages are set with; the page makes the stylesheet again each
    // time it is opened, from the document type as it is then.
    const made_line = document.getElementById('made');
    const keep_made = async bytes => {
      if (!await desk.make(stylesheet, bytes)) return false;
      made.kept = true;
      files['/work/' + stylesheet] = bytes;
      const settled = await desk.settle({ stylesheet });
      // (the address asks for no other than the one kept now)
      const to = new URLSearchParams(location.search);
      for (const word of ['made', 'stylesheets']) to.delete(word);
      history.replaceState(null, '', to.size > 0 ? `?${to}` : location.pathname);
      if (made_line) made_line.hidden = true;
      under();
      tell(`the stylesheet is the file ${stylesheet} now${settled ? ' -- the stylesheet this directory is set with' : ', but NOT kept as the directory\'s: its settings were not written'}`, settled ? '' : 'wrong');
      return true;
    };
    if (made && made_line) {
      const text = document.createElement('span'), keep = document.createElement('button');
      const by_roles = made.roles > 0 ? `${made.roles} of its elements by what the document type says they are for, the others` : 'its elements';
      text.textContent = `these pages are set with a stylesheet made from the document type -- ${by_roles} by what they hold -- and it is no file yet:`;
      keep.type = 'button';
      keep.textContent = `keep the stylesheet (${stylesheet})`;
      keep.title = 'Write the stylesheet into the directory: it is then the stylesheet this directory is set with, to be changed like any other';
      keep.addEventListener('mousedown', event => event.preventDefault());
      keep.addEventListener('click', async () => {
        keep.disabled = true;
        // (with its text changed in the panel: as it stands there, through the panel's save)
        if (sheet && sheet.sheets.changed().includes(stylesheet)) await save_sheet();
        else if (!await keep_made(sheet ? sheet.coupled.bytes(stylesheet) : files['/work/' + stylesheet])) tell(`the stylesheet is not written: there is a file ${stylesheet}, or the directory does not take it`, 'wrong');
        keep.disabled = made.kept;
        view.input.focus({ preventScroll: true });
      });
      made_line.replaceChildren(text, keep);
      // (a DocBook document has stylesheets of its own: the outfit)
      if (made.docbook && copies.length === 0) await offer(made_line, own => `or lay the outfit for DocBook here (version ${own.version}, into docbook/), which has DocBook's own stylesheets`, () => outfit.lay('docbook'));
      made_line.hidden = false;
      under();
    }
    // A stylesheet that writes files and makes no pages: said, with the way
    // to the stylesheets of the directory.
    const unpaged_line = document.getElementById('unpaged');
    if (!made && unpaged_line && await writes_files(stylesheet, path => files['/work/' + path] ? new TextDecoder().decode(files['/work/' + path]) : null)) {
      const text = document.createElement('span'), other = document.createElement('button');
      text.textContent = `${stylesheet} writes files, HTML or XML, and makes no pages: what is seen here is not the document as it prints.`;
      other.type = 'button';
      other.textContent = 'choose another stylesheet';
      other.title = 'The stylesheets of the directory to choose from: the one chosen is kept as the one this directory is set with';
      other.addEventListener('mousedown', event => event.preventDefault());
      other.addEventListener('click', () => {
        const to = new URLSearchParams(location.search);
        to.delete('stylesheet');
        to.set('stylesheets', '');
        leave(`?${to}`);
      });
      unpaged_line.replaceChildren(text, other);
      unpaged_line.hidden = false;
      under();
    }
    // A stylesheet that was made, kept and written on, under a document
    // type that has more elements now: the line says which have no rule.
    async function lacks_shown(lacks) {
      if (!made_line || (made && !made.kept)) return;
      if (!lacks || lacks.length === 0) { if (!made_line.hidden) { made_line.hidden = true; under(); } return; }
      const text = document.createElement('span');
      text.textContent = `this stylesheet was made from the document type, which has ${lacks.length} element${lacks.length === 1 ? '' : 's'} it has no rule for: ${lacks.slice(0, 24).join(', ')}${lacks.length > 24 ? ', ...' : ''} -- what stands in ${lacks.length === 1 ? 'it' : 'them'} is set without a paragraph of its own until a rule is written`;
      text.title = lacks.join(', ');
      made_line.replaceChildren(text);
      made_line.hidden = false;
      under();
    }
    if (!made) await lacks_shown(await lacking());
    let sheet_starting = null, applying = 0, sheet_server = null;
    const uri_of = path => 'file://' + ('/work/' + path).split('/').map(encodeURIComponent).join('/');
    // what the server reads: the files of the directory that can be text of a stylesheet or a document type
    const readable = path => path.startsWith('/work/') && !/\.(pdf|png|jpe?g|gif|tiff?|bmp|ico|woff2?|ttf|otf|ttc|zip|gz|tgz|wasm|aff|dic)$/i.test(path) && files[path].length < 4e6;
    // (whether the stylesheet as it last stood was not what the pages are set with: an error in it, or the engine refused it)
    let refused_sheet = false;
    const apply_sheet = async () => {
      const started = performance.now();
      sheet_setting = true;
      let result;
      try { result = await sheet.coupled.apply(); } finally { sheet_setting = false; }
      // (typed back to what the engine has: what it said of the other text is said no longer)
      if (result.same && refused_sheet) sheet.say('the stylesheet is again the one the pages are set with');
      refused_sheet = !!(result.failed || result.held);
      const held = sheet.sheets.conflicts();
      if (result.set) sheet.say(`the document is set with the stylesheet as it stands (${Math.round(performance.now() - started)} ms)${held.length ? ` -- ${held.join(', ')} was written by another hand and is not saved over what lies there` : ''}`, held.length ? 'changed' : '');
      else if (result.held) sheet.say(`not set: ${result.held.path} has an error -- ${result.held.message}`, 'wrong');
      else if (result.failed) {
        const first = result.failed[0];
        sheet.say(`the engine does not set the document with this: ${first ? `${first.path ?? ''}${first.line ? `:${first.line}` : ''} ${first.message}` : result.message} -- the pages are those of the stylesheet it last took`, 'wrong');
      }
      if (!result.same) await sheet.refresh();
    };
    const save_sheet = async (over = []) => {
      const result = await sheet.coupled.save({ over });
      if (result.written.length > 0) await sheet_server.files_changed(result.written.map(uri_of));
      sheet.say([result.written.length ? `saved ${result.written.join(', ')}` : '',
        result.refused.length ? `NOT saved, written by another hand since it was read: ${result.refused.join(', ')} -- take what lies there, or write over it` : '',
        result.failed.length ? `NOT saved, the server did not write: ${result.failed.join(', ')}` : ''].filter(t => t).join('; ') || 'nothing to save',
        result.refused.length + result.failed.length > 0 ? 'wrong' : '');
      sheet.state();
    };
    // WHAT A RULE SET, MARKED ON THE PAGES. The engine says for every
    // line, mark and run which rule made it (Coupled `made_by`): the boxes
    // of what the rule at the caret of the stylesheet set are marked, as
    // they are on the pages now -- asked anew whenever the pages are
    // others (`rules_told`). With an engine that does not say it, as ever:
    // the elements a rule of an element CAN be for, named as its pattern
    // names them, the element's own name last, each before it the element
    // that one is in.
    const rule_shown = { name: '', id: null };
    const rule_marks = [];
    // (what is asked of the editor behind the commands and without telling
    // of a change: `view.run` would, and what is told of one asks here)
    const behind = command => { const done = view.busy.then(command); view.busy = done.catch(error => { console.error(error); }); return done; };
    const mark_boxes = boxes => {
      for (const old of rule_marks) old.remove();
      rule_marks.length = 0;
      const k = view.scale * 96 / 72 / 1000;
      for (const box of boxes) {
        const frame = view.frames[box.page];
        if (!frame) continue;
        const mark = document.createElement('div');
        mark.className = 'dazy-matched';
        mark.style.position = 'absolute';
        mark.style.pointerEvents = 'none';
        mark.style.left = box.x * k + 'px';
        mark.style.top = box.top * k + 'px';
        mark.style.width = Math.max(box.width, 1500) * k + 'px';
        mark.style.height = box.height * k + 'px';
        frame.frame.appendChild(mark);
        rule_marks.push(mark);
      }
    };
    const unmark = async () => { rule_shown.name = ''; rule_shown.id = null; mark_boxes([]); await view.mark_elements([]); };
    const parts_said = made => {
      const pages = new Set(made.boxes.map(box => box.page)).size;
      return `${made.boxes.length} part${made.boxes.length === 1 ? '' : 's'} of ${pages} page${pages === 1 ? '' : 's'}`;
    };
    const on_rule = (rule, where) => {
      if (rule) return rule_asked(rule, where);
      // (the caret of the stylesheet is in no rule: what is marked goes --
      // answered at once, the panel's turn waits for nothing of the pages)
      if (rule_shown.name === '' && rule_marks.length === 0) return false;
      unmark().then(() => sheet.say('the marks are taken from the pages'), error => console.error(error));
      return true;
    };
    const rule_asked = async (rule, where) => {
      const said = `${rule.name}${rule.mode ? ` in mode ${rule.mode}` : ''}`;
      if (rule_shown.name === said) { await unmark(); sheet.say('the marks are taken from the pages'); return; }
      await unmark();
      const made = where ? await sheet.coupled.made_by(where) : null;
      if (made && made.known) {
        mark_boxes(made.boxes);
        if (made.boxes.length > 0) {
          rule_shown.name = said;
          rule_shown.id = made.id;
          rule_marks[0]?.scrollIntoView({ block: 'center' });
          sheet.say(`${parts_said(made)} ${made.boxes.length === 1 ? 'is' : 'are'} marked: what ${said} set${made.elements.length > 0 ? `, of ${made.elements.length} element${made.elements.length === 1 ? '' : 's'}` : ', lines the stylesheet writes and no element of the document has its text in'} -- the button again takes the marks away`);
        } else sheet.say(made.taken.length > 0
          ? `${said} set no line of the pages itself: it was taken for ${made.taken.length} element${made.taken.length === 1 ? '' : 's'}, and what stands there was set by the rules of what ${made.taken.length === 1 ? 'it holds' : 'they hold'}`
          : rule.form === 'root' ? 'the root rule set no line itself: every rule that set one was come to from it'
          : `${said} set nothing of these pages`, 'changed');
        return;
      }
      // (the engine does not say which rule set what)
      if (!rule.rule) { sheet.say(`the engine does not say which rule set what, and what ${said} can be for is every element without a rule of its own`, 'wrong'); return; }
      const want = rule.pattern, nodes = [];
      let more = false;
      await view.run(async () => {
        const count = await core.elements();
        for (let i = 0; i < count; i++) {
          const node = await core.element_node(i);
          if (node < 0 || await core.name(node) !== want[want.length - 1]) continue;
          let at = node, held = true;
          for (let k = want.length - 2; k >= 0 && held; k--) { at = await core.parent(at); held = at >= 0 && await core.kind(at) === 1 && await core.name(at) === want[k]; }
          if (!held) continue;
          if (nodes.length >= 300) { more = true; break; }
          nodes.push(node);
        }
      });
      rule_shown.name = nodes.length > 0 ? said : '';
      await view.mark_elements(nodes);
      view.matched_marks[0]?.scrollIntoView({ block: 'center' });
      sheet.say(nodes.length === 0 ? `no element of the document is one ${said} can be for`
        : `${more ? 'the first ' : ''}${nodes.length} element${nodes.length === 1 ? '' : 's'} ${said} can be for ${nodes.length === 1 ? 'is' : 'are'} marked on the pages${rule.mode ? ' (where that mode is used)' : ''} -- the button again takes the marks away`);
    };
    // The pages are others (a key, a change, the stylesheet set again, a
    // scale): what a rule set is marked as it is now, and the list of what
    // set an element is asked anew. Told inside the view's turn, so both
    // are asked behind it, when the hand rests a moment.
    let rules_seen = null, rules_scale = 0, rules_timer = 0;
    const rules_told = () => {
      if (!sheet || (rules_seen === editor.geometry && rules_scale === view.scale)) return;
      rules_seen = editor.geometry;
      rules_scale = view.scale;
      // (the list of what set an element is asked anew only while it is
      // seen: with the panel hidden every key in the document asked the
      // pages and the language server for a list nobody reads -- it is
      // asked when the panel is shown again, `sheet_shown`)
      const listed = sheet.listed && !sheet_root.hidden;
      if (!rule_shown.id && !listed) return;
      clearTimeout(rules_timer);
      rules_timer = setTimeout(async () => {
        try {
          if (rule_shown.id) {
            const made = await sheet.coupled.made_by(rule_shown.id, { run: behind });
            if (made && made.known && made.boxes.length > 0) mark_boxes(made.boxes);
            else { rule_shown.name = ''; rule_shown.id = null; mark_boxes([]); }
          }
          if (sheet.listed && !sheet_root.hidden) await sheet.again();
        } catch (error) { console.error(error); }
      }, 120);
    };
    told.push(rules_told);
    const start_sheet = () => sheet_starting ??= (async () => {
      sheet_root.textContent = 'starting the language server for DSSSL';
      const [{ Coupled, sheet_panel }, { ServerBeside }] = await Promise.all([import('./sheet.mjs'), import('./sheet-server.mjs')]);
      const given = {};
      for (const path of Object.keys(files)) if (readable(path)) given[path] = files[path];
      sheet_server = new ServerBeside(await WebAssembly.compileStreaming(fetch('dssslls.wasm')), { cwd: '/work', files: given });
      const coupled = new Coupled(sheet_server, {
        lying: path => files['/work/' + path] ?? null,
        engine, editor,
        run: command => view.run(command),
        read: path => desk.read(path),
        // (the stylesheet that was made is no file yet: saving it keeps it)
        write: (path, bytes) => (made && !made.kept && path === stylesheet ? keep_made(bytes) : desk.write(path, bytes)),
        // (what was written is what lies there: the page's own writing is nothing to take in)
        wrote: (path, bytes) => { files['/work/' + path] = bytes; sheet_server.files.write('/work/' + path, bytes); },
      });
      await coupled.sheets.begin(stylesheet, { document: name, declaration });
      sheet = sheet_panel(sheet_root, coupled, {
        on_edit: () => { clearTimeout(applying); applying = setTimeout(apply_sheet, 700); last_change.where = 'sheet'; last_change.path = sheet?.current ?? stylesheet; show(); },
        save: over => save_sheet(Array.isArray(over) ? over : []),
        on_rule,
        // (a step of a file taken back or again there: the panel said it; the buttons may be others)
        on_history: () => { show(); },
        // A STYLESHEET OF ONE'S OWN OVER THE ONE THE PAGES ARE SET WITH: a
        // file beside the document that uses it and has nothing of its own
        // yet, written (never over a file), named as the stylesheet this
        // directory is set with, and the page opened anew with it -- what a
        // book changes it changes THERE, not in a copy of an outfit.
        // (not where the stylesheet is such a one already, or one that was made and is no file yet)
        own: !held || (made && !made.kept) || /<external-specification\b/i.test(new TextDecoder().decode(files['/work/' + stylesheet] ?? new Uint8Array())) ? null : {
          label: 'my own …',
          title: `A stylesheet of this document's own over ${stylesheet}: a file beside the document that uses it, in which a parameter or a rule is written again -- it is written into the directory and is the stylesheet this directory is set with from then on`,
          command: async () => {
            const [{ sheet_over, path_from }] = await Promise.all([import('./sheets.mjs')]);
            const beside = name.slice(0, name.lastIndexOf('/') + 1), stem = name.slice(beside.length).replace(/\.[^.]*$/, '');
            let path = `${beside}${stem}.dsl`;
            for (let n = 2; files['/work/' + path] !== undefined; n++) path = `${beside}${stem}-${n}.dsl`;
            const over = path_from(beside, stylesheet);
            const bytes = new TextEncoder().encode(sheet_over(over, `${path.slice(beside.length)}: the stylesheet of ${name.slice(beside.length)}, over ${over}.`));
            if (!await desk.make(path, bytes)) { sheet.say(`${path} is not written: there is such a file, or the directory does not take it`, 'wrong'); return; }
            files['/work/' + path] = bytes;
            const settled = await desk.settle({ stylesheet: path });
            sheet.say(`${path} is written${settled ? ', and is the stylesheet this directory is set with' : ' -- but NOT kept as the directory\'s: its settings were not written'}`, settled ? 'changed' : 'wrong');
            const to = new URLSearchParams(location.search);
            to.set('stylesheet', path);
            leave(`${location.pathname}?${to}`);
          },
        },
      });
      await sheet.show(stylesheet);
      rules_button.hidden = false;
    })().catch(error => { console.error(error); sheet_root.textContent = `the stylesheet is not shown: ${error.message}`; sheet_starting = null; });
    // (beside the stylesheet the pages are as large as the room they have
    // lets them be -- a page is seen whole across --, never larger than
    // they are without it and not so small that they cannot be read)
    const full_scale = view.scale;
    // ... and in a window narrower than a page: the page was shown from
    // its left edge on, and the window scrolled sideways.
    const fit = () => {
      const first = editor.description?.pages[0], room = document.getElementById('pages').clientWidth - 36;
      const wanted = !first || room <= 0 ? full_scale : Math.max(0.7, Math.min(full_scale, room / (first.width * 96 / 72 / 1000)));
      if (Math.abs(wanted - view.scale) < 0.01) return;
      view.scale = wanted;
      // (every page is drawn anew)
      editor.changed = null;
      view.stale = true;
      view.run(() => {});
    };
    const sheet_shown = on => {
      sheet_root.hidden = !on;
      document.body.classList.toggle('with-sheet', on);
      sheet_button.setAttribute('aria-pressed', String(on));
      try { localStorage.setItem('dazy-sheet', on ? '1' : '0'); } catch { /* a page that may keep nothing */ }
      if (on) start_sheet();
      else if (sheet) unmark();
      // (a list of what set an element was not asked anew while the panel was hidden)
      if (on && sheet && sheet.listed) setTimeout(() => { sheet.again().catch(error => console.error(error)); }, 150);
      fit();
    };
    window.addEventListener('resize', fit);
    structure_button.addEventListener('click', () => setTimeout(fit, 0));
    fit();
    // THE INDEX BESIDE THE PAGES, in the place of the structure (one of
    // the two is seen), where the document type has index terms: the
    // panel (index.mjs), "index this", and the switch that shows the
    // terms where they stand.
    let index = null;
    {
      const index_root = document.getElementById('index'), index_button = document.getElementById('index-button'), term_button = document.getElementById('term-button'), terms_button = document.getElementById('terms-button');
      const { index_panel } = await import('./index.mjs');
      const panel = index_panel(index_root, editor, view, told, { tell });
      let able = null;
      await view.run(async () => { able = await panel.terms.able(); });
      if (able) {
        index = panel;
        const index_shown = on => {
          if (on && !structure.hidden) structured(false);
          index_root.hidden = !on;
          document.body.classList.toggle('with-index', on);
          index_button.setAttribute('aria-pressed', String(on));
          try { localStorage.setItem('dazy-index', on ? '1' : '0'); } catch { /* a page that may keep nothing */ }
          panel.shown(on);
          setTimeout(fit, 0);
        };
        // (the structure shown: the index gives it its place)
        structure_button.addEventListener('click', () => { if (!structure.hidden && !index_root.hidden) index_shown(false); });
        index_button.hidden = false;
        index_button.addEventListener('mousedown', event => event.preventDefault());
        index_button.addEventListener('click', () => { index_shown(index_root.hidden); if (index_root.hidden) view.input.focus({ preventScroll: true }); else panel.focus(); });
        term_button.hidden = false;
        term_button.addEventListener('mousedown', event => event.preventDefault());
        term_button.addEventListener('click', () => panel.term());
        // the switch: the document is set again with the definition, or
        // without it; what the pages then show of the terms is said
        const show_terms = async on => {
          let failed = '', shown = false, count = 0;
          sheet_setting = true;
          try {
            await view.run(async () => {
              const before = editor.more;
              editor.more = [...before.filter(a => !TERMS_SHOWN.includes(a)), ...(on ? TERMS_SHOWN : [])];
              // (an error of the engine is caught HERE: thrown out of the view's turn it would take the document's last command back)
              try { await editor.set({ whole: true }); } catch (error) {
                failed = String(error.message).split('\n').slice(1, 2).join(' ');
                editor.more = before;
                try { await editor.set({ whole: true }); } catch (again) { console.error(again); }
                return;
              }
              shown = await editor.shows('indexterm');
              count = (await core.named('indexterm')).length;
            });
          } finally { sheet_setting = false; }
          if (failed) { tell(`the engine does not set the document with index terms shown: ${failed}`, 'wrong'); return; }
          terms_on = on;
          try { localStorage.setItem(terms_kept, on ? '1' : '0'); } catch { /* as above */ }
          terms_button.setAttribute('aria-pressed', String(on));
          tell(!on ? 'index terms are left out of the text again, as the stylesheet says'
            : count === 0 ? 'index terms are shown where they stand -- the document has none yet'
              : shown ? `index terms are shown where they stand (${count}): on these pages only -- the stylesheet is not written, and the PDF is as it says`
                : 'this stylesheet shows no index terms where they stand: it knows no %show-indexterms% (the stylesheets of the outfit for DocBook do)', on && count > 0 && !shown ? 'wrong' : '');
        };
        terms_button.hidden = false;
        terms_button.setAttribute('aria-pressed', String(terms_on));
        terms_button.addEventListener('mousedown', event => event.preventDefault());
        terms_button.addEventListener('click', () => { show_terms(!terms_on); view.input.focus({ preventScroll: true }); });
        // (the keys, where they are not the stylesheet's: Alt+Shift+X as a
        // word processor marks an entry, Alt+Shift+I for the terms shown)
        window.addEventListener('keydown', event => {
          if (!event.altKey || !event.shiftKey || event.metaKey || event.ctrlKey || (event.code !== 'KeyX' && event.code !== 'KeyI') || in_sheet()) return;
          event.preventDefault();
          event.stopPropagation();
          if (event.code === 'KeyX') panel.term(); else show_terms(!terms_on);
        }, true);
        let kept_index = null;
        try { kept_index = localStorage.getItem('dazy-index'); } catch { /* as above */ }
        if (kept_index === '1' && window.innerWidth >= 1100) index_shown(true);
      }
    }
    sheet_button.addEventListener('mousedown', event => event.preventDefault());
    sheet_button.addEventListener('click', () => { sheet_shown(sheet_root.hidden); if (sheet_root.hidden) view.input.focus({ preventScroll: true }); });
    // "its rules": from the element the caret is in to the rule that set
    // it on its page, as the engine says it -- with the rules that one was
    // come to from --, and to the rules that can be for it
    const rules_here = async () => {
      const here = await path.here();
      if (!here) { tell('the caret is in no element', 'wrong'); return; }
      if (sheet_root.hidden) sheet_shown(true);
      await start_sheet();
      // (held against where the element stands: the names of what it is in)
      const within = [];
      await view.run(async () => { for (let at = await core.parent(here.node); at >= 0 && await core.kind(at) === 1; at = await core.parent(at)) within.unshift(await core.name(at)); });
      // (asked anew when the pages are others: behind the commands, where the view's own turn would tell of a change again)
      if (sheet) await sheet.rules_for(here.name, within, anew => sheet.coupled.set_for(here.node, anew ? { run: behind } : {}));
    };
    rules_button.addEventListener('mousedown', event => event.preventDefault());
    rules_button.addEventListener('click', rules_here);
    // (the button is there where the page has the language server)
    fetch('dssslls.wasm', { method: 'HEAD' }).then(answer => {
      if (!answer.ok) return;
      sheet_button.hidden = false;
      let kept_sheet = null;
      try { kept_sheet = localStorage.getItem('dazy-sheet'); } catch { /* as above */ }
      if (kept_sheet === '1' && window.innerWidth >= 1100) sheet_shown(true);
    }).catch(() => {});

    // THE PDF, written by the engine that sets the pages, beside the text
    // (book.xml: book.pdf).
    const pdf_button = document.getElementById('pdf');
    pdf_button.disabled = false;
    pdf_button.addEventListener('mousedown', event => event.preventDefault());
    pdf_button.addEventListener('click', () => {
      pdf_button.disabled = true;
      const started = performance.now();
      let bytes = null, failed = '', pages = 0;
      tell('writing the PDF');
      view.run(async () => {
        // (as the stylesheet says: without what this page's switch defines beside it)
        const more = editor.more;
        try {
          await editor.fresh();
          pages = terms_on ? 0 : editor.description.pages.length;
          editor.more = more.filter(a => !TERMS_SHOWN.includes(a));
          bytes = await editor.pdf();
        } catch (error) { failed = String(error.message).split('\n').slice(0, 2).join(' '); } finally { editor.more = more; }
      }).then(async () => {
        const beside = name.replace(/\.[^./]*$/, '') + '.pdf';
        if (bytes && await desk.write_pdf(name, bytes))
          tell(`${beside} written: ${pages > 0 ? `${pages} page${pages === 1 ? '' : 's'}, ` : ''}${(bytes.length / 1e6).toFixed(1)} MB, in ${Math.round(performance.now() - started)} ms -- the document as it stands${changed ? ' (it is not saved)' : ''}${terms_on ? '; index terms are in it only where the stylesheet shows them, not as on these pages' : ''}`);
        else tell(`the PDF is not written${failed ? ': ' + failed : ''}`, 'wrong');
        pdf_button.disabled = false;
        view.input.focus({ preventScroll: true });
      });
    });

    // THE DOCUMENTS OF THE DIRECTORY: another one is opened in the place
    // of this one (what is not saved is asked about first).
    const chooser = document.getElementById('documents');
    const documents = Object.keys(files).map(path => path.slice('/work/'.length)).filter(path => /\.xml$/i.test(path) && is_document(files['/work/' + path])).sort();
    if (documents.length > 1) {
      for (const path of documents) chooser.appendChild(new Option(path, path));
      chooser.value = name;
      chooser.hidden = false;
      document.getElementById('name').hidden = true;
      chooser.addEventListener('change', () => {
        const to = new URLSearchParams(location.search);
        to.set('document', chooser.value);
        // (named only where the directory's settings do not say it: what
        // an address names goes before them, also when they say another
        // later. And not one that was made: kept, the settings say it; no
        // file yet, the next document has its own made)
        if (!made && stylesheet !== config.stylesheet) to.set('stylesheet', stylesheet);
        if (declaration && !own_declaration && declaration !== config.declaration) to.set('declaration', declaration);
        // (if the user stays with what is not saved: the name of this one again)
        setTimeout(() => { chooser.value = name; }, 0);
        location.search = to.toString();
      });
    }

    // A FILE THAT CHANGED UNDER THE EDITOR -- another hand wrote it, a
    // program did -- is noticed and taken in (Texts.take_in): when the
    // window gets the keys again, and every two seconds while it is seen.
    const watch = new Watch(desk, tree);
    // (what a taking in says of the document type, where that changed)
    let type_said = '';
    const lay = async (next, whole) => {
      for (const [path, bytes] of Object.entries(next)) {
        files['/work/' + path] = bytes;
        core.files.write('/work/' + path, bytes);
        engine.files.write('/work/' + path, bytes);
      }
      // THE DOCUMENT TYPE IS ANOTHER NOW (a file it is read from is among
      // them, and the document is read again with it): a stylesheet that
      // was made from it and is no file yet -- and was not written on in
      // its panel -- is made again, from the document type as it is now.
      const retyped = whole && Object.keys(next).some(of_type);
      let remade = false;
      if (retyped && made && !made.kept && !(sheet && sheet.sheets.changed().includes(stylesheet))) {
        try {
          if ((await core.open(name, { declaration })).status === 0) {
            const { plain_of } = await import('./plain.mjs');
            const again = await plain_of(core, { under: made.docbook ? lines_of(await (await fetch('handles/docbook.ed')).text()) : null });
            const bytes = new TextEncoder().encode(again.text);
            next = { ...next, [stylesheet]: bytes };
            files['/work/' + stylesheet] = bytes;
            core.files.write('/work/' + stylesheet, bytes);
            engine.files.write('/work/' + stylesheet, bytes);
            Object.assign(made, again.made);
            remade = true;
          }
        } catch (error) { console.error(error); }
      }
      // the stylesheet's panel takes what lies there too, where a text of
      // it is not changed here; one that is stays as it is here, and is
      // not written over what lies there
      if (sheet) {
        for (const [path, bytes] of Object.entries(next)) sheet_server.files.write('/work/' + path, bytes);
        await sheet_server.files_changed(Object.keys(next).map(uri_of));
        const took = await sheet.coupled.lies(Object.keys(next));
        if (took.taken.length + took.held.length > 0) {
          await sheet.refresh();
          if (took.held.length > 0) {
            sheet.say(`written by another hand while it is changed here: ${took.held.join(', ')} -- it stays as it is here, and is not saved over what lies there`, 'wrong');
            // (the engine was given what lies there: the pages are set again with what stands here)
            clearTimeout(applying);
            applying = setTimeout(apply_sheet, 700);
          }
        }
      }
      try {
        if (whole) {
          editor.prolog = prolog_of(new TextDecoder().decode(files['/work/' + name]));
          // (a file of the stylesheet may be among them)
          if (engine.renew) await engine.renew();
          if ((await editor.open(name)).status !== 0) return false;
          await settle();
          // (said by who took the files in; what the bar calls the elements
          // was made of the hints when the page was opened)
          if (retyped) {
            const lacks = remade ? null : await lacking(sheet ? new TextDecoder().decode(sheet.coupled.bytes(stylesheet)) : undefined);
            type_said = remade ? ' -- the document type changed: its stylesheet, which is no file yet, was made again from it'
              : lacks && lacks.length > 0 ? ` -- the document type has ${lacks.length} element${lacks.length === 1 ? '' : 's'} now that the stylesheet has no rule for: ${lacks.slice(0, 12).join(', ')}${lacks.length > 12 ? ', ...' : ''}`
                : ' -- the document type changed: the document was read again with it';
            await lacks_shown(lacks);
          }
        } else await editor.restyle();
      } catch (error) {
        console.error(error);
        return false;
      }
      return true;
    };
    // A FILE THAT LIES THERE BECOMES A PART OF THE DOCUMENT (the menu of a
    // row in the tree): the document is opened anew with the reference to
    // it, and the caret goes to what came in. The files to choose from:
    // the XML files beside the document that are no part of it.
    const beside = name.slice(0, name.lastIndexOf('/') + 1);
    hands.candidates = async () => {
      const out = [];
      for (const path of Object.keys(files).sort()) {
        const lies = path.slice('/work/'.length);
        if (!/\.xml$/i.test(lies) || lies === name || !lies.startsWith(beside)) continue;
        const i = texts.paths.indexOf(lies);
        if (i < 0 || !await core.file_live(i)) out.push(lies.slice(beside.length));
      }
      return out;
    };
    hands.include = async (holder, at, file) => {
      if (!held) return 2;
      const index = await core.element_index(holder);
      const result = await texts.include(holder, at, file, lay);
      if (result.opened) {
        const node = await core.element_node(index);
        const unit = node >= 0 && result.why === 0 ? await core.unit(node, at) : null;
        if (unit && unit.kind === 1) await editor.go_to(unit.node);
      }
      if (result.why === 0) tell(`${file} is a part of the document now -- what was done before cannot be taken back`, 'changed');
      // (said here too: the pages were set anew, and the menu that asked is gone)
      else if (result.opened) tell(`not done: ${FILE_WHY[result.why] ?? result.why} (${file})`, 'wrong');
      return result.why;
    };
    // (a file changed here and there in the same lines is held against
    // what lies there at every look, until one of the two hands gives way)
    let looking = false;
    const look = async () => {
      if (looking || saving || !held || document.visibilityState !== 'visible') return;
      looking = true;
      try {
        const seen = await watch.look();
        const ours = seen.changed.filter(path => files['/work/' + path] !== undefined || is_read(path));
        if (ours.length === 0 && seen.gone.length === 0) return;
        await view.run(async () => {
          // a file of the document that is gone: said, and made again with the next save
          const gone = await texts.gone(seen.gone);
          if (ours.length === 0) {
            if (gone.length > 0) tell(`gone from the directory: ${some(gone)} -- the document has it, and saving writes it again`, 'wrong', gone.join(', '));
            return;
          }
          // (the caret stays in its element, where that is still there)
          const focus = await core.kept(1);
          const at = focus ? { index: await core.element_index(focus.holder), name: await core.name(focus.holder), at: focus.at } : null;
          type_said = '';
          const result = await texts.take_in(ours, lay, path => files['/work/' + path] ?? null, of_type);
          // (also where what lies there was not taken: the document was opened anew as it was)
          if (result.opened && at && at.index >= 0) {
            const node = await core.element_node(at.index);
            if (node >= 0 && await core.name(node) === at.name) {
              const place = Math.min(at.at, await core.units(node));
              if (await core.keep(1, node, place, true)) await core.keep(0, node, place, true);
            }
          }
          // what lies there goes before what was done here -- and that is said
          // (what was lost is named file by file, up to eight; what only came in, three)
          const lost = [result.overruled.length ? `in ${some(result.overruled, 8)} both hands had changed the same lines: they are as they lie there, and what was typed in them is gone` : '',
            result.dropped.length ? `${some(result.dropped, 8)} with what was changed here would be no document: taken as it lies there, and what was changed here in it is gone` : '',
            gone.length ? `gone from the directory: ${some(gone)} -- saving writes it again` : ''].filter(text => text);
          const every = [...result.failed, ...result.taken, ...result.overruled, ...result.dropped, ...gone];
          const whole = every.length > 3 ? [...new Set(every)].join(', ') : '';
          if (result.failed.length > 0)
            tell(`what lies in the directory now is no document that opens and sets: ${some(result.failed)} -- not taken in`, 'wrong', whole);
          else if (result.taken.length > 0)
            tell(`taken in from the directory: ${some(result.taken)}${result.merged.length ? ` -- with what was changed here (${some(result.merged)})` : ''}${lost.length ? ' -- ' + lost.join('; ') : ''}${type_said}`,
              lost.length ? 'wrong' : result.merged.length ? 'changed' : '', whole);
          else if (gone.length > 0) tell(lost.join('; '), 'wrong', whole);
        });
      } catch (error) {
        console.error(error);
      } finally {
        looking = false;
      }
    };
    window.addEventListener('focus', look);
    document.addEventListener('visibilitychange', look);
    setInterval(look, 2000);

    // for a look from the console
    globalThis.dazy = { editor, view, core, engine, desk, texts, save, look, help, get sheet() { return sheet; }, get index() { return index; } };

    // SPELLING: the dictionaries the program was started with, each for its
    // language (they lie where the machine keeps them, not in the
    // directory), read when the document is shown -- a large one takes a
    // moment. And the user's own words: a file `dazy.words` beside the
    // documents, a word a line, if there is one; a word called right is
    // written into it.
    const own = 'dazy.words';
    const listed = bytes => new TextDecoder().decode(bytes).split('\n').map(line => line.trim()).filter(line => line !== '');
    const learned = async word => {
      if (!files['/work/' + own]) return;
      // (the file as it lies there now: another page may have written a word)
      const now = listed(await desk.read(own));
      if (!now.includes(word)) {
        const bytes = new TextEncoder().encode([...now, word].join('\n') + '\n');
        // (the page's own writing is nothing to take in)
        if (await desk.write(own, bytes)) files['/work/' + own] = bytes;
      }
    };
    // THE CARD OF AN ELEMENT AT THE ELEMENT: a click with the other button
    // (the menu key at the caret) opens the card of the element there --
    // its attributes, what comes in before and behind it -- where the
    // pointer is; on a misspelled word it is a line of that word's menu.
    // (in an index term the pages show, it is the card of that term)
    view.on_context = async at => { if (!index || !await index.term_within()) path.card_at(at); };
    // ... and F2 or Alt+Enter with the caret at an element that comes and
    // goes as a whole (a reference, an equation) opens the card of that
    // element, which the view has selected: what it refers to, its
    // attributes. (A plain click on one selects it and opens nothing.)
    view.on_atom = async at => {
      if (!at.keyboard) return;
      // (an index term the pages leave out: its own card)
      let term = false;
      if (index) await view.run(async () => { term = await index.terms.term_at(at.node) !== null; });
      if (term) index.card(at.node); else path.card_at(at);
    };
    const more = async at => {
      const here = await path.here();
      if (!here) return [];
      // (and, where the stylesheet can be shown, the rules that can be for the element)
      return [{ label: `${here.name} …`, open: () => path.card_at(at) }, ...(sheet_button.hidden ? [] : [{ label: `rules for ${here.name}`, open: rules_here }])];
    };
    words(document.getElementById('words'), editor, view, { learned, more });
    const spelled = [];
    for (const language of config.dictionaries ?? []) {
      said.textContent = `${said.textContent.split('\nspelling')[0]}\nspelling: reading the dictionary for ${language}`;
      try {
        const started = performance.now();
        const { rules, words: list } = await desk.dictionary(language);
        core.files.write(`/work/.dazy-${language}.aff`, rules);
        core.files.write(`/work/.dazy-${language}.dic`, list);
        let status = -1, count = 0, unknown = [];
        await view.run(async () => {
          const number = await core.spell_count();
          status = await editor.dictionary(`.dazy-${language}.aff`, `.dazy-${language}.dic`, language);
          if (status === 0) { count = await core.spell_words(number); unknown = await core.spell_unknown(number); }
        });
        spelled.push(status !== 0 ? `${language} is not read (${status})`
          : `${language} (${count} words, ${Math.round(performance.now() - started)} ms${unknown.length ? `; not understood: ${unknown.join(' ')}` : ''})`);
      } catch (error) {
        spelled.push(`${language}: ${error.message}`);
      }
    }
    let kept = 0;
    if (spelled.length > 0 && files['/work/' + own]) {
      const mine = listed(files['/work/' + own]);
      await view.run(async () => { for (const word of mine) if (await core.spell_add(word)) kept++; });
    }
    if (spelled.length > 0)
      said.textContent = `${said.textContent.split('\nspelling')[0]}\nspelling: ${spelled.join(', ')}${files['/work/' + own] ? `; ${kept} words of your own (${own})` : `; words you call right are kept while the page is open (a file ${own} at the top of the directory keeps them)`}`;
  }
} catch (error) {
  said.textContent = String(error && error.message || error);
  throw error;
}
