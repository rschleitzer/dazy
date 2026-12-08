// app/page/local.mjs -- a text of this machine, edited where it lies.
//
// The page app/serve.scaly serves: the files of the directory it was
// started at are read into the two libraries (the core, the engine), the
// document it was started with -- or the one `?document=` names, set by
// `?stylesheet=` -- is opened and set, and what is changed is written back
// into the files it was read from, with the save button or Ctrl+S (Cmd+S).
// Without a document the page lists the XML files of the directory.
//
// `?handles=` names a file of the directory that says what a hand calls
// the elements of these documents (see Editor); without it a file
// `dazy.json` beside the document is taken, if there is one.
import { MemoryFiles } from './wasi.mjs';
import { Core } from './core.mjs';
import { Engine } from './engine.mjs';
import { Editor, prolog_of } from './editor.mjs';
import { View } from './view.mjs';
import { Desk, Texts } from './desk.mjs';
import { EngineBeside } from './beside.mjs';

const said = document.getElementById('said');
const state = document.getElementById('state');
const asked = new URLSearchParams(location.search);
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
    const { files, left } = await desk.files({ told: (read, all) => { said.textContent = `reading the directory: ${read} of ${all} files`; } });
    if (!files['/work/' + name]) throw new Error(`${name} is not in the directory${left.includes(name) ? ' as a file this page reads (too large?)' : ''}`);
    const read_ms = Math.round(performance.now() - started);
    said.textContent = `opening ${name}`;
    const core = new Core(await WebAssembly.compileStreaming(fetch('core.wasm')), { cwd: '/work', files: new MemoryFiles(files) });
    // the engine beside the page, in a worker (?engine=here: in the page itself)
    const engine_module = await WebAssembly.compileStreaming(fetch('engine.wasm'));
    const engine_given = { env: { DAZZLE_FONTS: '', SP_CHARSET_FIXED: 'YES', SP_ENCODING: 'XML' }, cwd: '/work' };
    const engine = typeof Worker === 'function' && asked.get('engine') !== 'here'
      ? new EngineBeside(engine_module, { ...engine_given, files })
      : new Engine(engine_module, { ...engine_given, files: new MemoryFiles(files) });
    const handles_name = asked.get('handles') ?? name.replace(/[^/]*$/, 'dazy.json');
    const handles = files['/work/' + handles_name] ? JSON.parse(new TextDecoder().decode(files['/work/' + handles_name])) : {};
    const text = new TextDecoder().decode(files['/work/' + name]);
    const editor = new Editor({ core, engine, prolog: prolog_of(text), stylesheet, declaration, ...handles });
    started = performance.now();
    const opened = await editor.open(name);
    if (opened.status !== 0) throw new Error(`${name} is not opened (${opened.status})\n${opened.messages}`);
    const open_ms = Math.round(performance.now() - started);
    const view = new View(editor, document.getElementById('pages'), { roles: handles.roles ?? {}, bytes_of: path => files['/work/' + path] ?? null });
    await view.refresh();

    // the files it was read from, and whether it differs from them
    const texts = new Texts(core, desk);
    const held = await texts.begin();
    let changed = false, saving = false;
    const save_button = document.getElementById('save'), undo_button = document.getElementById('undo'), redo_button = document.getElementById('redo');
    const tell = (text, kind = '') => { state.textContent = text; state.className = kind; };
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
      await view.run(async () => { result = await texts.save(); });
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
        if (now !== changed) tell(now ? 'changed' : '', now ? 'changed' : '');
        changed = now;
      }
      await show();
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
    const pages = editor.description.pages.length;
    said.textContent = `${name}, set by ${stylesheet}: ${pages} page${pages === 1 ? '' : 's'}; the directory read in ${read_ms} ms, the document opened and set in ${open_ms} ms`
      + (held ? `; saved into ${texts.paths.length === 1 ? 'its file' : `its ${texts.paths.length} files`}`
        : `\nNOT SAVED IN PLACE: the files are not held -- ${WHY[texts.why.why] ?? texts.why.why}${texts.why.path ? ` (${texts.why.path}, byte ${texts.why.at})` : ''}`);
    // for a look from the console
    globalThis.dazy = { editor, view, core, engine, desk, texts, save };
  }
} catch (error) {
  said.textContent = String(error && error.message || error);
  throw error;
}
