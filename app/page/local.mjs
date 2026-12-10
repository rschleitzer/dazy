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
import { Core, LOCKED, ATOMIC } from './core.mjs';
import { Engine } from './engine.mjs';
import { Editor, prolog_of } from './editor.mjs';
import { View } from './view.mjs';
import { Desk, Texts } from './desk.mjs';
import { EngineBeside } from './beside.mjs';
import { bar } from './bar.mjs';
import { path_bar } from './path.mjs';
import { words } from './words.mjs';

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
    // (what is in no language of its own is in the one `?language=` names,
    // or the handles; without either, in that of the first dictionary)
    const spelling = { ...(handles.spelling ?? {}), ...(asked.get('language') ? { rest: asked.get('language') } : {}) };
    const editor = new Editor({ core, engine, prolog: prolog_of(text), stylesheet, declaration, ...handles, spelling });
    started = performance.now();
    const opened = await editor.open(name);
    if (opened.status !== 0) throw new Error(`${name} is not opened (${opened.status})\n${opened.messages}`);
    const open_ms = Math.round(performance.now() - started);
    // what the user may not change, and what comes and goes as a whole
    for (const element of handles.locked ?? []) await core.protect(LOCKED, element);
    for (const element of handles.atomic ?? []) await core.protect(ATOMIC, element);
    const view = new View(editor, document.getElementById('pages'), { roles: handles.roles ?? {}, bytes_of: path => files['/work/' + path] ?? null });
    await view.refresh();
    // (who shows what the selection has is told after every command)
    const told = [];
    bar(document.getElementById('bar'), editor, view, handles, told, { history: false });
    path_bar(document.getElementById('path'), editor, view, told, { asked: handles.references ? { [handles.references.element]: [handles.references.attribute] } : {} });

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
      for (const tell_one of told) await tell_one();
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
      + (held ? `; saved into ${texts.paths.length === 1 ? 'its file' : `its ${texts.paths.length} files`}${handles_said}`
        : `\nNOT SAVED IN PLACE: the files are not held -- ${WHY[texts.why.why] ?? texts.why.why}${texts.why.path ? ` (${texts.why.path}, byte ${texts.why.at})` : ''}`);
    // for a look from the console
    globalThis.dazy = { editor, view, core, engine, desk, texts, save };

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
      if (!now.includes(word)) await desk.write(own, new TextEncoder().encode([...now, word].join('\n') + '\n'));
    };
    words(document.getElementById('words'), editor, view, { learned });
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
