// app/page/local.mjs -- a text of this machine, edited where it lies.
//
// The page app/serve.scaly serves: the files of the directory it was
// started at are read into the two libraries (the core, the engine), the
// document it was started with -- or the one `?document=` names, set by
// `?stylesheet=` -- is opened and set, and what is changed is written back
// into the files it was read from, with the save button or Ctrl+S (Cmd+S).
// Without a document the page lists the XML files of the directory.
//
// THE HANDLES say what a hand calls the elements of these documents (see
// Editor): `?handles=` names a file of the directory; without it a file
// `dazy.json` beside the document is taken; without that, for a document
// of DocBook, the handles this page has for DocBook (handles/docbook.json).
// The bar of buttons is made from them.
import { MemoryFiles } from './wasi.mjs';
import { Core, LOCKED, ATOMIC, REFUSED, INVALID } from './core.mjs';
import { Session } from './engine.mjs';
import { Editor, prolog_of, FILE_WHY } from './editor.mjs';
import { View } from './view.mjs';
import { Desk, Texts, Watch, is_read, fonts_wanted } from './desk.mjs';
import { EngineBeside } from './beside.mjs';
import { bar } from './bar.mjs';
import { element_bar } from './elements.mjs';
import { path_bar } from './path.mjs';
import { tree_panel } from './tree.mjs';
import { words } from './words.mjs';
import { finder } from './find.mjs';
import { hints_of, tips_of, lines_of } from './hints.mjs';
import { icons_of } from './icons.mjs';

const said = document.getElementById('said');
const state = document.getElementById('state');
const asked = new URLSearchParams(location.search);
// the document elements of DocBook
const DOCBOOK = new Set(['book', 'article', 'chapter', 'part', 'set', 'section', 'sect1', 'appendix', 'preface', 'reference', 'refentry', 'glossary', 'bibliography']);
const WHY = ['', 'a file is not read', 'markup does not end', 'a tag where the document has no such element', 'characters the document has not',
  'an entity that is not known or holds markup', 'the files end and the document does not', 'a file is read twice'];

try {
  const desk = new Desk();
  const config = await desk.config();
  const name = asked.get('document') ?? config.document;
  const stylesheet = asked.get('stylesheet') ?? config.stylesheet;
  const declaration = asked.get('declaration') ?? config.declaration;
  if (!name || !stylesheet) {
    // nothing named: the documents of the directory, each a link
    const tree = await desk.tree();
    said.textContent = stylesheet ? 'The XML files of the directory:' : 'Start with a document and its stylesheet (dazy <directory> <document> <stylesheet>), or name them: ?document=...&stylesheet=...';
    for (const [path] of tree.filter(([path]) => /\.xml$/i.test(path)).sort()) {
      if (!stylesheet) break;
      const link = document.createElement('a');
      link.href = `?document=${encodeURIComponent(path)}&stylesheet=${encodeURIComponent(stylesheet)}${declaration ? '&declaration=' + encodeURIComponent(declaration) : ''}`;
      link.textContent = path;
      said.appendChild(link);
    }
  } else {
    document.getElementById('name').textContent = name;
    document.title = `${name} — dazy`;
    let started = performance.now();
    const { files, left, tree } = await desk.files({ told: (read, all) => { said.textContent = `reading the directory: ${read} of ${all} files`; } });
    if (!files['/work/' + name]) throw new Error(`${name} is not in the directory${left.includes(name) ? ' as a file this page reads (too large?)' : ''}`);
    const read_ms = Math.round(performance.now() - started);
    said.textContent = `opening ${name}`;
    const core = new Core(await WebAssembly.compileStreaming(fetch('core.wasm')), { cwd: '/work', files: new MemoryFiles(files) });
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
    const engine_given = { env: { DAZZLE_FONTS: families.length > 0 ? '/fonts' : '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work' };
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
    const laid_under = docbook ? lines_of(await (await fetch('handles/docbook.ed')).text()) : null;
    if ((await core.open(name, { declaration })).status === 0) hints = await hints_of(core, { under: laid_under });
    if (hints) {
      const made = hints.handles;
      for (const key of ['marks', 'lists', 'roles', 'asked', 'enter']) if (made[key] || handles[key]) handles[key] = { ...(made[key] ?? {}), ...(handles[key] ?? {}) };
      handles = { ...made, ...handles };
      const wrong = hints.errors.length + hints.warnings.length;
      for (const line of hints.errors) console.error('hint: ' + line);
      for (const line of [...hints.warnings, ...hints.left.map(l => 'nothing is made of ' + l)]) console.warn('hint: ' + line);
      handles_said += `; ${hints.own ? 'the document type\'s hints' : 'hints: DocBook\'s'}${wrong > 0 ? ` (${wrong} of them to look at: the console)` : ''}`;
    }
    const tips = tips_of(hints), icons = icons_of(hints, handles);
    // (what is in no language of its own is in the one `?language=` names,
    // or the handles; without either, in that of the first dictionary)
    const spelling = { ...(handles.spelling ?? {}), ...(asked.get('language') ? { rest: asked.get('language') } : {}) };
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
    const editor = new Editor({ core, engine, prolog: prolog_of(text), stylesheet, declaration, stops: true, exact: true, ...handles, spelling });
    started = performance.now();
    const opened = await editor.open(name);
    if (opened.status !== 0) throw new Error(`${name} is not opened (${opened.status})\n${opened.messages}`);
    const open_ms = Math.round(performance.now() - started);
    // what the user may not change, and what comes and goes as a whole
    // (said again whenever the document is opened anew)
    const settle = async () => {
      for (const element of handles.locked ?? []) await core.protect(LOCKED, element);
      for (const element of handles.atomic ?? []) await core.protect(ATOMIC, element);
    };
    await settle();
    const view = new View(editor, document.getElementById('pages'), { roles: handles.roles ?? {}, bytes_of: path => files[path.startsWith('/') ? path : '/work/' + path] ?? null });
    await view.refresh();
    // (who shows what the selection has is told after every command)
    const told = [];
    // (the attributes an element is asked for when it comes in, though its
    // declaration does not demand them: `asked` of the handles, and what
    // a reference refers to)
    const asked_for = { ...(handles.asked ?? {}), ...(handles.references ? { [handles.references.element]: [handles.references.attribute] } : {}) };
    const bar_told = [];
    const path = path_bar(document.getElementById('path'), editor, view, told, { asked: asked_for, used: !pretended, selected: !pretended, over: !pretended, tips });
    if (pretended) bar(document.getElementById('bar'), editor, view, handles, bar_told, { history: false });
    else element_bar(document.getElementById('bar'), editor, view, bar_told, { handles, history: false, path, tips, icons });
    told.push(...bar_told);

    // THE STRUCTURE beside the pages (the button shows and hides it; a
    // window too narrow for both begins without it)
    const structure = document.getElementById('structure'), structure_button = document.getElementById('structure-button');
    // (what the page does for the files of the document: given further down)
    const hands = { include: null, candidates: () => [] };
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
    const texts = new Texts(core, desk, { wrote: (path, bytes) => {
      files['/work/' + path] = bytes;
      core.files.write('/work/' + path, bytes);
      engine.files.write('/work/' + path, bytes);
    } });
    const held = await texts.begin();
    // (an element became a file of its own, or a file stopped being one)
    editor.on_files = how => texts.renew(how);
    let changed = false, saving = false, resting = 0;
    // (what was said stays until the next key or button: `said_now`)
    let said_now = false;
    const save_button = document.getElementById('save'), undo_button = document.getElementById('undo'), redo_button = document.getElementById('redo');
    const tell = (text, kind = '') => { state.textContent = text; state.className = kind; said_now = true; };
    for (const what of ['keydown', 'mousedown']) document.addEventListener(what, () => { said_now = false; }, true);
    const show = async () => {
      undo_button.disabled = !await core.can_undo();
      redo_button.disabled = !await core.can_redo();
      save_button.disabled = !held || !changed || saving;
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
        tell([result.written.length ? `saved ${result.written.join(', ')}` : '',
          result.moved.length ? `NOT saved, changed in the directory since it was read: ${result.moved.join(', ')}` : '',
          result.failed.length ? `NOT saved, the server did not write: ${result.failed.join(', ')}` : ''].filter(t => t).join('; '), 'wrong');
      } else {
        changed = false;
        tell(result.written.length ? `saved ${result.written.join(', ')}` : 'nothing to save');
      }
      await show();
    };
    view.on_change = async () => {
      if (held && !saving) {
        const now = (await texts.changed()).length > 0;
        // (what was just said -- a taking in, a reason -- stays until the
        // next key or button)
        if (!said_now && (now !== changed || state.className === 'wrong')) { tell(now ? 'changed' : '', now ? 'changed' : ''); said_now = false; }
        changed = now;
      }
      await show();
      for (const tell_one of told) await tell_one();
      // The pages of keys set from what the engine kept are what they are
      // if the stylesheet makes of the new text what it made of the old:
      // when the hand rests, the whole document is set, behind it.
      clearTimeout(resting);
      if (editor.loose) resting = setTimeout(() => { if (editor.loose && view.waiting === 0) view.run(() => editor.settle()); }, 700);
    };
    save_button.addEventListener('mousedown', event => event.preventDefault());
    save_button.addEventListener('click', () => { save(); view.input.focus({ preventScroll: true }); });
    for (const [button, command] of [[undo_button, () => editor.undo()], [redo_button, () => editor.redo()]]) {
      button.addEventListener('mousedown', event => event.preventDefault());
      button.addEventListener('click', () => { view.run(command); view.input.focus({ preventScroll: true }); });
    }
    window.addEventListener('keydown', event => {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === 's') {
        event.preventDefault();
        event.stopPropagation();
        save();
      }
    }, true);
    window.addEventListener('beforeunload', event => { if (changed) event.preventDefault(); });
    await show();
    // (and what is told after every command, of the place the caret begins at)
    await view.run(() => {});
    const pages = editor.description.pages.length;
    said.textContent = `${name}, set by ${stylesheet}: ${pages} page${pages === 1 ? '' : 's'}; the directory read in ${read_ms} ms, the document opened and set in ${open_ms} ms`
      + `; ${families.length > 0 ? `the fonts of this machine (${families.join(', ')})` : 'the standard fonts'}`
      + (held ? `; saved into ${texts.paths.length === 1 ? 'its file' : `its ${texts.paths.length} files`}${handles_said}`
        : `\nNOT SAVED IN PLACE: the files are not held -- ${WHY[texts.why.why] ?? texts.why.why}${texts.why.path ? ` (${texts.why.path}, byte ${texts.why.at})` : ''}`);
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
    view.on_refused = ({ reason, detail, name: element, missed }) => {
      const where = element ? ` (${element})` : '';
      // (of content the document type does not take: what, and what it takes there)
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
        try { bytes = await editor.pdf(); pages = editor.description.pages.length; } catch (error) { failed = String(error.message).split('\n').slice(0, 2).join(' '); }
      }).then(async () => {
        const beside = name.replace(/\.[^./]*$/, '') + '.pdf';
        if (bytes && await desk.write_pdf(name, bytes))
          tell(`${beside} written: ${pages} page${pages === 1 ? '' : 's'}, ${(bytes.length / 1e6).toFixed(1)} MB, in ${Math.round(performance.now() - started)} ms -- the document as it stands${changed ? ' (it is not saved)' : ''}`);
        else tell(`the PDF is not written${failed ? ': ' + failed : ''}`, 'wrong');
        pdf_button.disabled = false;
        view.input.focus({ preventScroll: true });
      });
    });

    // THE DOCUMENTS OF THE DIRECTORY: another one is opened in the place
    // of this one (what is not saved is asked about first).
    const chooser = document.getElementById('documents');
    const is_document = bytes => /^\s*(<\?xml[^>]*\?>\s*)?(<!--[\s\S]*?-->\s*)*<!DOCTYPE\s/.test(new TextDecoder().decode(bytes.subarray(0, 4000)));
    const documents = Object.keys(files).map(path => path.slice('/work/'.length)).filter(path => /\.xml$/i.test(path) && is_document(files['/work/' + path])).sort();
    if (documents.length > 1) {
      for (const path of documents) chooser.appendChild(new Option(path, path));
      chooser.value = name;
      chooser.hidden = false;
      document.getElementById('name').hidden = true;
      chooser.addEventListener('change', () => {
        const to = new URLSearchParams(location.search);
        to.set('document', chooser.value);
        to.set('stylesheet', stylesheet);
        if (declaration) to.set('declaration', declaration);
        // (if the user stays with what is not saved: the name of this one again)
        setTimeout(() => { chooser.value = name; }, 0);
        location.search = to.toString();
      });
    }

    // A FILE THAT CHANGED UNDER THE EDITOR -- another hand wrote it, a
    // program did -- is noticed and taken in (Texts.take_in): when the
    // window gets the keys again, and every two seconds while it is seen.
    const watch = new Watch(desk, tree);
    const lay = async (next, whole) => {
      for (const [path, bytes] of Object.entries(next)) {
        files['/work/' + path] = bytes;
        core.files.write('/work/' + path, bytes);
        engine.files.write('/work/' + path, bytes);
      }
      try {
        if (whole) {
          editor.prolog = prolog_of(new TextDecoder().decode(files['/work/' + name]));
          // (a file of the stylesheet may be among them)
          if (engine.renew) await engine.renew();
          if ((await editor.open(name)).status !== 0) return false;
          await settle();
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
            if (gone.length > 0) tell(`gone from the directory: ${gone.join(', ')} -- the document has it, and saving writes it again`, 'wrong');
            return;
          }
          // (the caret stays in its element, where that is still there)
          const focus = await core.kept(1);
          const at = focus ? { index: await core.element_index(focus.holder), name: await core.name(focus.holder), at: focus.at } : null;
          const result = await texts.take_in(ours, lay, path => files['/work/' + path] ?? null);
          // (also where what lies there was not taken: the document was opened anew as it was)
          if (result.opened && at && at.index >= 0) {
            const node = await core.element_node(at.index);
            if (node >= 0 && await core.name(node) === at.name) {
              const place = Math.min(at.at, await core.units(node));
              if (await core.keep(1, node, place, true)) await core.keep(0, node, place, true);
            }
          }
          // what lies there goes before what was done here -- and that is said
          const lost = [result.overruled.length ? `in ${result.overruled.join(', ')} both hands had changed the same lines: they are as they lie there, and what was typed in them is gone` : '',
            result.dropped.length ? `${result.dropped.join(', ')} with what was changed here would be no document: taken as it lies there, and what was changed here in it is gone` : '',
            gone.length ? `gone from the directory: ${gone.join(', ')} -- saving writes it again` : ''].filter(text => text);
          if (result.failed.length > 0)
            tell(`what lies in the directory now is no document that opens and sets: ${result.failed.join(', ')} -- not taken in`, 'wrong');
          else if (result.taken.length > 0)
            tell(`taken in from the directory: ${result.taken.join(', ')}${result.merged.length ? ` -- with what was changed here (${result.merged.join(', ')})` : ''}${lost.length ? ' -- ' + lost.join('; ') : ''}`,
              lost.length ? 'wrong' : result.merged.length ? 'changed' : '');
          else if (gone.length > 0) tell(lost.join('; '), 'wrong');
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
    globalThis.dazy = { editor, view, core, engine, desk, texts, save, look };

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
    view.on_context = at => path.card_at(at);
    const more = async at => { const here = await path.here(); return here ? [{ label: `${here.name} …`, open: () => path.card_at(at) }] : []; };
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
      said.textContent = `${said.textContent.split('\nspelling')[0]}\nspelling: ${spelled.join(', ')}${files['/work/' + own] ? `; ${kept} words of your own (${own})` : `; words you call right are kept while the page is open (a file ${own} beside the document keeps them)`}`;
  }
} catch (error) {
  said.textContent = String(error && error.message || error);
  throw error;
}
