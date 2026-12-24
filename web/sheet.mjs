// web/sheet.mjs -- the stylesheet of a document, edited beside its pages.
//
// What an editor of code shows of a stylesheet a language server knows
// (web/sheets.mjs: the texts, and what dazzle's `dssslls` says of them), on
// a text surface (web/code.mjs) -- and what only an editor that also sets
// the document can do: the stylesheet as it is typed is what the pages are
// set with, and the engine's own messages stand at their places in it.
//
// `Coupled` is that second half without a screen:
//
//   const coupled = new Coupled(server, { lying, engine, editor, run, read, write, wrote });
//   await coupled.sheets.begin('print/docbook.dsl', { document: 'book.xml' });
//   ... the texts are edited (coupled.sheets.edit) ...
//   await coupled.apply()   // { set, paths } | { held } | { failed, message } | { same }
//   await coupled.save()    // { written, refused, failed }
//   await coupled.lies(paths)   // files another hand wrote: { taken, held }
//   await coupled.made_for(node)            // the rules that set an element where it stands (`set_for`, then `placed`)
//   await coupled.made_by({ path, offset }) // what the rule at a place of the stylesheet set
//
//  - `apply` gives the engine the texts as they stand and has the document
//    set again (`editor.restyle()`, inside `run` -- a page's `view.run`).
//    While the server finds an error in a text the engine is not asked
//    (`held`: that error). A stylesheet the ENGINE does not take leaves the
//    pages as they are: the engine is given back the texts it last set the
//    document with, and what it said is kept at its places
//    (`sheets.problems`, source "dazzle").
//  - `save` writes each changed text into its file -- unless the file is
//    another now than it was when it was read (another hand wrote it):
//    that one is not written (`refused`), and stays held against what lies
//    there until `sheets.take_theirs(path)` or a save that is told to write
//    over it (`save({ over: [path] })`).
//  - A file is edited as the text it is: a file that is not UTF-8, or whose
//    lines end in more than one way, is shown and not changed (`fixed`);
//    lines that end in CR LF are written so again.
//  - WHICH RULE MADE WHAT is the engine's to say, and an engine that says
//    it (a dazzle whose `--origins` names the rules: the page description
//    names, for every line, mark and run, the rule that made it and the
//    rules that one was come to from) is asked both ways: `made_for` from an element of the
//    document to the rules that set it where it stands, each with its
//    place in the texts as they stand; `made_by` from a rule of the
//    stylesheet to the parts of the pages it set. Both answer for the
//    pages as they are -- set again after a change of the stylesheet or
//    of the document, they are asked again. With an engine that does not
//    say it, `made_for` answers nothing and `made_by` says so (`known`
//    false): the server's "which rules CAN be for it" is all there is.
//
// `sheet_panel` is the screen: the files of the specification to choose
// from, the text in its colours with what is wrong underlined, a list of
// what is wrong, what can stand at the caret, what a name is, where it is
// defined and back, the outline, another name for a name in every file,
// the lines indented as they are typed, and finding a text.
import { Surface, changed, lines_of } from './code.mjs';
import { Sheets } from './sheets.mjs';

const encoder = new TextEncoder(), decoder = new TextDecoder('utf-8', { fatal: true });

// a file as a text to edit: { text, crlf, mark, fixed } -- `fixed` (with
// the reason) where it cannot be written back byte for byte
function as_text(bytes) {
  const mark = bytes.length >= 3 && bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF;
  let text;
  try { text = decoder.decode(mark ? bytes.subarray(3) : bytes); } catch {
    return { text: new TextDecoder('latin1').decode(bytes), crlf: false, mark: false, fixed: 'it is not written in UTF-8' };
  }
  const pairs = (text.match(/\r\n/g) ?? []).length, feeds = (text.match(/\n/g) ?? []).length, returns = (text.match(/\r/g) ?? []).length;
  if (returns !== pairs || pairs > 0 && pairs !== feeds) return { text: text.replace(/\r\n?/g, '\n'), crlf: false, mark, fixed: 'its lines end in more than one way' };
  return { text: pairs > 0 ? text.replace(/\r\n/g, '\n') : text, crlf: pairs > 0, mark, fixed: '' };
}

export class Coupled {
  constructor(server, { root = '/work', lying = () => null, engine = null, editor = null, run = fn => fn(), read = async () => null, write = async () => false, wrote = () => {} } = {}) {
    this.root = root.replace(/\/+$/, '');
    this.lying = lying;
    this.engine = engine;
    this.editor = editor;
    this.run = run;
    this.read = read;
    this.write = write;
    this.wrote = wrote;
    // how each file is written: path -> { crlf, mark, fixed }
    this.forms = new Map();
    // the text of each file the engine was last given, where that is not
    // what lies in the directory
    this.given = new Map();
    this.sheets = new Sheets(server, { root: this.root, read: path => this.#text(path) });
  }

  #text(path) {
    const bytes = this.lying(path);
    if (!bytes) return null;
    const { text, ...form } = as_text(bytes);
    this.forms.set(path, form);
    return text;
  }

  // why a file is not to be changed here; '' where it is
  fixed(path) { return this.forms.get(path)?.fixed ?? ''; }

  // a text as the bytes of its file
  #bytes(path, text) {
    const form = this.forms.get(path) ?? { crlf: false, mark: false };
    const body = encoder.encode(form.crlf ? text.replace(/\n/g, '\r\n') : text);
    if (!form.mark) return body;
    const out = new Uint8Array(body.length + 3);
    out.set([0xEF, 0xBB, 0xBF]);
    out.set(body, 3);
    return out;
  }
  bytes(path) { return this.#bytes(path, this.sheets.text(path)); }

  // the texts that are not what the engine has
  pending() {
    return [...this.sheets.texts].filter(([path, t]) => !this.fixed(path) && (this.given.get(path) ?? t.lying) !== t.text).map(([path]) => path);
  }

  // The document set with the stylesheet as it stands.
  async apply() {
    const severe = this.sheets.severe();
    if (severe) return { held: severe };
    const other = this.pending();
    if (other.length === 0) return { same: true };
    const texts = new Map(other.map(path => [path, this.sheets.text(path)]));
    for (const path of other) this.engine.files.write(this.root + '/' + path, this.#bytes(path, texts.get(path)));
    let failed = null;
    await this.run(async () => { try { await this.editor.restyle(); } catch (error) { failed = error; } });
    if (!failed) {
      for (const [path, text] of texts) this.given.set(path, text);
      this.sheets.engine.clear();
      return { set: true, paths: other };
    }
    // the engine goes on with the stylesheet it last took
    for (const path of other) this.engine.files.write(this.root + '/' + path, this.#bytes(path, this.given.get(path) ?? this.sheets.texts.get(path).lying));
    if (typeof this.engine.renew === 'function') await this.engine.renew();
    const lines = String(failed.message ?? failed).split('\n');
    const said = this.sheets.said_by_engine(lines.slice(1).join('\n'));
    return { failed: said, message: lines[0] };
  }

  // ---- which rule made what ---------------------------------------------------------

  // Where a rule the engine names stands in a text as it stands NOW: the
  // engine counts lines and characters in the text it set the document
  // with, and what was typed since moved what stands behind it. -1 where
  // the rule is not in that file (or in none: no rule matched). `names`:
  // the paths of the files the engine named, kept for one question.
  #stands(rule, path, names) {
    if (!rule.file) return -1;
    if (!names.has(rule.file)) names.set(rule.file, this.sheets.named(rule.file));
    if (names.get(rule.file) !== path) return -1;
    const t = this.sheets.texts.get(path);
    if (!t) return -1;
    const had = this.given.get(path) ?? t.lying, starts = lines_of(had);
    if (rule.line >= starts.length) return -1;
    const end = rule.line + 1 < starts.length ? starts[rule.line + 1] - 1 : had.length;
    let at = Math.min(starts[rule.line] + rule.character, end);
    if (had !== t.text) {
      const c = changed(had, t.text);
      if (at >= c.to) at += c.text.length - (c.to - c.from);
      else if (at > c.from) at = c.from;
    }
    return at;
  }

  // The rules that set an element of the document where it stands (a
  // node of the core), as the pages say them: [{ what, page, chain }] of
  // Geometry `rules_of` -- 'paragraph', 'text', 'mark'. Empty where the
  // engine does not say which rule made what, or the element is on no
  // page. `run`: how the editor is asked (the view's turn; a caller that
  // is told of a change asks behind it instead -- the view's `run` would
  // tell of a change again).
  async set_for(node, { run = this.run } = {}) {
    let found = [];
    await run(async () => {
      const core = this.editor.core;
      if (await core.kind(node) !== 1 || !await core.in_document(node)) return;
      await this.editor.fresh();
      const element = await core.element_index(node);
      if (element >= 0 && this.editor.geometry) found = this.editor.geometry.rules_of(element);
    });
    return found;
  }

  // ... each rule of their chains with its place in the texts as they
  // stand: { ...rule, path, from, to } -- the file opened, from..to what
  // the engine's messages name for the rule (the pattern of an element
  // rule, the word of another). `path` null for a rule in no file of the
  // directory, and for none (kind 'none').
  async placed(found) {
    const names = new Map(), out = [];
    for (const one of found) {
      const chain = [];
      for (const rule of one.chain) {
        const path = rule.file ? this.sheets.named(rule.file) : null;
        const from = path !== null && await this.sheets.open(path) ? this.#stands(rule, path, names) : -1;
        if (from < 0) { chain.push({ ...rule, path: null, from: -1, to: -1 }); continue; }
        const text = this.sheets.text(path);
        let to = from;
        if (text[from] === '(') { to = text.indexOf(')', from); to = to < 0 ? from + 1 : to + 1; }
        else while (to < text.length && !/[\s()]/.test(text[to])) to++;
        chain.push({ ...rule, path, from, to });
      }
      out.push({ ...one, chain });
    }
    return out;
  }

  // both: the rules that set an element where it stands, with their places
  async made_for(node, options) { return this.placed(await this.set_for(node, options)); }

  // What a rule of the stylesheet set on the pages. `where`: { path,
  // offset }, a place in the rule -- or what an answer gave as `id`
  // ({ path, name, mode, nth }), with which the same rule is asked about
  // again after the texts or the pages changed. null where the place is
  // in no rule (or the rule is there no more). { id, form, known, boxes,
  // elements, taken }: `form` the rule's entry of the outline; `known`
  // false where the engine does not say which rule made what (then the
  // rest is empty); else as Geometry `set_by` answers -- the boxes of
  // what it set, the elements those are and the elements it was taken
  // for, as indexes in the order of the document. `run` as for `set_for`.
  async made_by(where, { run = this.run } = {}) {
    const form = where.name !== undefined ? await this.sheets.form_again(where.path, where) : await this.sheets.form_at(where.path, where.offset);
    if (!form) return null;
    const id = { path: where.path, name: form.name, mode: form.mode, nth: form.nth };
    let made = null;
    await run(async () => {
      await this.editor.fresh();
      const geometry = this.editor.geometry, names = new Map();
      if (!geometry || !geometry.says_rules) return;
      // (the outline is of the text as it stands, and so is where a rule is looked for)
      made = geometry.set_by(rule => { const at = this.#stands(rule, where.path, names); return at >= form.from && at <= form.to; });
    });
    return made ? { id, form, known: true, ...made } : { id, form, known: false, boxes: [], elements: [], taken: [] };
  }

  // The changed texts written into their files. `over`: paths to write
  // though the file is another than it was when it was read.
  async save({ over = [] } = {}) {
    const written = [], refused = [], failed = [];
    for (const path of this.sheets.changed()) {
      if (this.fixed(path)) continue;
      const t = this.sheets.texts.get(path);
      let there = null;
      try { there = await this.read(path); } catch { there = null; }
      if (there && !over.includes(path)) {
        const lies = as_text(there).text;
        if (lies !== t.lying) { t.there = lies; refused.push(path); continue; }
      }
      const bytes = this.bytes(path);
      if (!await this.write(path, bytes)) { failed.push(path); continue; }
      this.sheets.saved(path);
      this.wrote(path, bytes);
      written.push(path);
    }
    return { written, refused, failed };
  }

  // Files of the directory are other than they were (another hand wrote
  // them, and `lying` answers the new bytes): the texts that are open take
  // what lies there, unless they are changed here.
  async lies(paths) {
    const taken = [], held = [];
    for (const path of paths) {
      if (!this.sheets.texts.has(path)) continue;
      const bytes = this.lying(path);
      if (!bytes) continue;
      const { text, ...form } = as_text(bytes);
      const how = await this.sheets.lies(path, text);
      if (how === 'taken') { this.forms.set(path, form); this.given.delete(path); taken.push(path); }
      // (the engine was given what lies there: what stands here is not what it has)
      else if (how === 'held') { this.given.set(path, text); held.push(path); }
    }
    return { taken, held };
  }
}

const STYLE = `
.dazy-sheet { display: flex; flex-direction: column; min-height: 0; font: 13px system-ui, sans-serif; color: #222; }
.dazy-sheet-head, .dazy-sheet-line, .dazy-sheet-call { flex: 0 0 auto; }
.dazy-sheet-head { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; padding: 4px 6px; background: #ececf0; border-bottom: 1px solid #d3d3da; }
.dazy-sheet-head select, .dazy-sheet-head button, .dazy-sheet-head input { font: inherit; padding: 2px 6px; border: 1px solid #b5b5bd; border-radius: 4px; background: #fff; max-width: 16em; }
.dazy-sheet-head button:disabled { color: #999; }
.dazy-sheet-head input { width: 9em; }
.dazy-sheet-line { min-height: 1.5em; padding: 2px 8px; font: 12px ui-monospace, monospace; color: #444; background: #f6f6f8; border-bottom: 1px solid #e3e3e8; overflow-wrap: anywhere; }
.dazy-sheet-call { min-height: 1.5em; padding: 1px 8px; font: 12px ui-monospace, monospace; color: #555; background: #fbfbfc; border-bottom: 1px solid #e3e3e8; white-space: pre; overflow: hidden; text-overflow: ellipsis; }
.dazy-sheet-call b { color: #0550ae; }
.dazy-sheet-line.wrong { color: #b00020; }
.dazy-sheet-line.changed { color: #a14a00; }
.dazy-sheet-text { flex: 1 1 auto; min-height: 0; }
.dazy-sheet-list { flex: 0 0 auto; max-height: 28%; overflow: auto; border-top: 1px solid #d3d3da; background: #fafafb; font: 12px system-ui, sans-serif; }
.dazy-sheet-list:empty { display: none; }
.dazy-sheet-list h5 { margin: 0; padding: 3px 8px; font: 600 11px system-ui, sans-serif; color: #666; background: #f0f0f3; position: sticky; top: 0; }
.dazy-sheet-list button { display: block; width: 100%; padding: 2px 8px; border: 0; background: none; text-align: left; font: inherit; cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dazy-sheet-list button:hover { background: #e8eefc; }
.dazy-sheet-list .s-1 { color: #b00020; } .dazy-sheet-list .s-2 { color: #8a5a00; } .dazy-sheet-list .s-3, .dazy-sheet-list .s-4 { color: #555; }
.dazy-sheet-list .where { color: #777; font: 11px ui-monospace, monospace; margin-right: 6px; }
.dazy-sheet-list .lead { color: #14783c; margin-right: 6px; white-space: pre; }
.dazy-sheet-list button.made { background: #f0f8f2; }
.dazy-sheet-list button.made:hover { background: #dcefe2; }
.dazy-sheet-list button:disabled { color: #555; cursor: default; }
.dazy-code-list { position: fixed; z-index: 40; min-width: 14em; max-width: 34em; max-height: 14em; overflow: auto; background: #fff; border: 1px solid #bbb; border-radius: 4px; box-shadow: 0 2px 10px rgba(0, 0, 0, .2); font: 12px ui-monospace, monospace; }
.dazy-code-list div { padding: 1px 8px; white-space: nowrap; cursor: default; }
.dazy-code-list div[aria-selected="true"] { background: #cfdcf8; }
.dazy-code-list span { color: #777; margin-left: 10px; font-family: system-ui, sans-serif; }
.dazy-code-card { position: fixed; z-index: 40; max-width: 36em; padding: 5px 9px; background: #fffef2; border: 1px solid #c9c39a; border-radius: 4px; box-shadow: 0 2px 10px rgba(0, 0, 0, .2); font: 12px system-ui, sans-serif; white-space: pre-wrap; pointer-events: none; }
`;

// "ITS RULES", as lines of a list: { title, where, first, none }. `set`:
// the rules that SET an element where it stands, with their places
// (Coupled `made_for`) -- they stand first: for each what it is of the
// element ('paragraph', 'text', 'mark'), the rule with its mode, and
// under it the rules it was come to from (the rule of what the element
// is in; the rule that asked for it in a mode), each a line that leads
// to its place -- of a second one only as far as that is another rule
// than the first's. Behind them, as ever, the rules that CAN be for an
// element of that name (`named`: Sheets `rules`), and where `within`
// names the elements this one is in, the outermost first, only those
// whose pattern this element meets -- of no mode first, and of them the
// one that names most of what it is in. With nothing set said (an engine
// that does not say which rule made what) those alone. `first`: the line
// to go to; `none`: what to say where there is no line at all.
// A line: { path, from, to, mode, lead, made } -- or, with `path` null,
// `text`: one that leads nowhere (no rule matched; a rule in no file of
// the directory).
export function rule_lines(name, within, set, named) {
  const WHAT = { paragraph: 'set by', text: 'its text set by', mark: 'taken for it by' };
  const rows = [];
  const same = (a, b) => a.file === b.file && a.line === b.line && a.character === b.character && a.mode === b.mode && a.kind === b.kind;
  set.forEach((one, nth) => {
    // (what a second one was come to from is said where it is another than the first's)
    let shown = one.chain.length;
    if (nth > 0) { const first = set[0].chain; while (shown > 1 && first.length - (one.chain.length - shown) > 1 && same(one.chain[shown - 1], first[first.length - (one.chain.length - shown) - 1])) shown--; }
    one.chain.slice(0, shown).forEach((rule, depth) => {
      const lead = depth === 0 ? `${one.what === 'mark' && nth > 0 ? 'taken for it in no mode:' : (WHAT[one.what] ?? 'set by') + ':'}` : `${'\u00a0\u00a0'.repeat(depth)}\u21b3 from`;
      const fell = rule.within ? ` (processed in mode ${rule.within}, which has no rule for it)` : '';
      if (rule.kind === 'none') rows.push({ path: null, made: true, lead, text: `no rule${rule.mode ? ` in mode ${rule.mode}` : ''}: what it holds is processed` });
      else if (rule.path === null) rows.push({ path: null, made: true, lead, text: `${rule.mode ? `mode ${rule.mode}: ` : ''}${rule.file}:${rule.line + 1}, which is no file of the directory${fell}` });
      else rows.push({ path: rule.path, from: rule.from, to: rule.to, made: true, lead: lead + fell, mode: rule.mode });
    });
  });
  let where = named;
  if (within) {
    const chain = [...within, name];
    where = named.filter(r => r.pattern.every((part, i) => part === chain[chain.length - r.pattern.length + i]));
    // (stable: among equals the order of the specification, whose first rule is the one used)
    where.sort((a, b) => Number(a.mode !== '') - Number(b.mode !== '') || b.pattern.length - a.pattern.length);
  }
  if (rows.length === 0) {
    // (the pages do not say what set it: what can be for it is all there is)
    if (named.length === 0) return { title: '', where: [], first: null, none: `no rule of the stylesheet names ${name}: the default rule sets it` };
    if (where.length === 0) return { title: '', where: [], first: null, none: `${named.length} rule${named.length === 1 ? ' names' : 's name'} ${name}, none of them where this one stands: the default rule sets it` };
    const plain = where.filter(r => r.mode === '').length;
    return { title: within ? `${where.length} rule${where.length === 1 ? '' : 's'} can be for this ${name}${named.length > where.length ? ` (of ${named.length} that name ${name})` : ''}${plain > 0 ? ': the first sets it where no mode is used' : ': each in a mode'}`
      : `${where.length} rule${where.length === 1 ? '' : 's'} that can be for ${name}`, where, first: where[0], none: '' };
  }
  return { title: `what set this ${name} on its page, and from which rule that was come to${where.length > 0 ? ` -- then the ${where.length === 1 ? 'rule' : `${where.length} rules`} that can be for it here` : ''}`,
    where: [...rows, ...where.map(w => ({ ...w, lead: 'can be:' }))], first: rows.find(r => r.path !== null) ?? null, none: '' };
}

// The stylesheet's panel in `root`. { sheets, coupled } with what the page
// does around it: `on_edit()` after every change of a text, `save(over)` (the
// page writes: coupled.save and says what became of it; `over`: the files
// to write though another hand wrote them, where the button for that asks), `on_rule(rule, where)`
// for "show on the pages what this rule set" (`rule`: its entry of the
// outline -- of an element, a default rule, the root rule, the rule of an
// ID; `where`: what Coupled `made_by` finds that rule by),
// `say(text, kind)`.
export function sheet_panel(root, coupled, { on_edit = null, save = null, on_rule = null } = {}) {
  const doc = root.ownerDocument, sheets = coupled.sheets;
  if (!doc.getElementById('dazy-sheet-style')) {
    const style = doc.createElement('style');
    style.id = 'dazy-sheet-style';
    style.textContent = STYLE;
    doc.head.appendChild(style);
  }
  const make = (tag, cls = '', text = '') => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const button = (label, title, command) => {
    const b = make('button', '', label);
    b.type = 'button';
    b.title = title;
    b.addEventListener('mousedown', event => event.preventDefault());
    b.addEventListener('click', command);
    return b;
  };
  root.classList.add('dazy-sheet');
  const head = make('div', 'dazy-sheet-head'), line = make('div', 'dazy-sheet-line'), calling = make('div', 'dazy-sheet-call'), text = make('div', 'dazy-sheet-text'), list = make('div', 'dazy-sheet-list');
  line.setAttribute('role', 'status');
  calling.setAttribute('aria-label', 'The call the caret is in');
  const chooser = make('select'), outline = make('select'), finding = make('input');
  chooser.setAttribute('aria-label', 'File of the stylesheet');
  chooser.title = 'The files of the stylesheet: another one shown';
  outline.setAttribute('aria-label', 'Outline');
  outline.title = 'What this file defines, and its rules: go there';
  finding.setAttribute('aria-label', 'Find in this file');
  finding.placeholder = 'find';
  finding.title = 'Find in this file: Enter the next, Shift+Enter the one before';
  finding.hidden = true;
  const popup = make('div', 'dazy-code-list'), card = make('div', 'dazy-code-card');
  popup.hidden = true;
  card.hidden = true;
  popup.setAttribute('role', 'listbox');
  doc.body.appendChild(popup);
  doc.body.appendChild(card);

  let current = '', colours = { lines: [], version: 0 }, quiet = false, said_line = false;
  const back = [];
  // one thing after the other: what is asked of the server is asked of the text as it then is
  let turn = Promise.resolve();
  const run = fn => { const next = turn.then(fn); turn = next.catch(error => { console.error(error); }); return next; };

  const say = (words, kind = '') => { line.replaceChildren(doc.createTextNode(words)); line.className = 'dazy-sheet-line' + (kind ? ' ' + kind : ''); said_line = words !== ''; };

  const surface = new Surface(text, {
    label: 'Stylesheet',
    on_input: change => {
      close_popup();
      hide_card();
      if (quiet) return;
      const path = current;
      // (the places that are listed stand where they stood: behind what was typed they moved with it)
      const moved = change.text.length - (change.to - change.from);
      for (const w of found.where) if (w.path === path && w.from >= change.to) { w.from += moved; w.to += moved; }
      // (the colours of the lines behind the change, until the server says them anew)
      const came = change.text.split('\n').length - 1;
      if (change.went !== came) colours.lines.splice(change.line + 1, change.went, ...Array.from({ length: came }, () => []));
      else if (came === 0 && colours.lines[change.line]) {
        // (in one line: what stands behind the change keeps its colour where it stands now)
        const at = change.from - surface.starts[change.line], end = at + (change.to - change.from), by = change.text.length - (change.to - change.from);
        colours.lines[change.line] = colours.lines[change.line].map(c => c.from >= end ? { ...c, from: c.from + by, to: c.to + by } : c.to > at ? { ...c, to: Math.max(c.from, c.to + by) } : c);
      }
      run(async () => {
        await sheets.edit(path, change.from, change.to, change.text);
        // (a line that is listed reads as it reads now)
        if (found.where.length > 0) problems();
        await painted(path);
        // the line just begun is indented as the server sets it
        if (change.again) return;
        if (change.text === '\n' && change.from === change.to && path === current) await indent(surface.caret, surface.caret, true);
        else if (/^[^\s()]$/.test(change.text) || change.text === '(' || change.text === '\'' || change.text === '&') await complete(false);
      });
      on_edit?.();
      state();
    },
    on_caret: () => { if (!quiet) around(); },
    on_key: event => key(event),
    on_point: ({ offset, command }) => { close_popup(); if (command) go_to_definition(offset); },
    on_hover: at => hover(at),
  });

  // ---- what is shown ---------------------------------------------------------

  const state_button = button('save', 'Write the changed files of the stylesheet (Ctrl+S, on a Mac Cmd+S, with the caret in it)', () => save?.());
  const back_button = button('←', 'Back to where the last jump came from (Alt+←)', () => go_back());
  const pages_button = button('on the pages', 'Mark on the pages what the rule at the caret set -- with an engine that does not say which rule set what, the elements it can be for', () => run(async () => {
    const rule = await sheets.form_at(current, surface.caret);
    if (!rule) say('the caret is in no rule', 'wrong'); else on_rule?.(rule, { path: current, name: rule.name, mode: rule.mode, nth: rule.nth });
  }));
  const theirs_button = button('take what lies there', 'This file was written by another hand while it is changed here: take the file as it lies in the directory, and lose what was changed here', () => run(async () => {
    if (await sheets.take_theirs(current)) { sync(); await painted(current); say(`${current} is taken as it lies in the directory`); on_edit?.(); state(); }
  }));
  theirs_button.hidden = true;
  const over_button = button('write over it', 'This file was written by another hand while it is changed here: write the text as it stands here over the file in the directory, and lose what the other hand wrote', () => save?.([current]));
  over_button.hidden = true;
  head.append(chooser, back_button, outline, finding, state_button, pages_button, theirs_button, over_button);
  root.replaceChildren(head, line, calling, text, list);

  // what the buttons say of the texts
  function state() {
    const changed_paths = sheets.changed();
    state_button.disabled = changed_paths.length === 0 || !save;
    state_button.textContent = changed_paths.length > 1 ? `save ${changed_paths.length} files` : 'save';
    back_button.disabled = back.length === 0;
    theirs_button.hidden = over_button.hidden = !sheets.conflicts().includes(current);
    for (const option of chooser.options) option.textContent = (changed_paths.includes(option.value) ? '● ' : '') + option.value;
    surface.area.readOnly = !!coupled.fixed(current);
  }

  async function fill_files() {
    const paths = await sheets.files();
    for (const path of sheets.texts.keys()) if (!paths.includes(path)) paths.push(path);
    chooser.replaceChildren(...paths.map(path => { const o = make('option', '', path); o.value = path; return o; }));
    chooser.value = current;
    state();
  }

  async function fill_outline() {
    const entries = await sheets.outline(current);
    const first = make('option', '', 'outline …');
    first.value = '';
    outline.replaceChildren(first, ...entries.map(e => {
      const o = make('option', '', '\u00a0\u00a0'.repeat(e.depth) + e.name + (e.detail ? `  (${e.detail})` : ''));
      o.value = String(e.at);
      return o;
    }));
    outline.value = '';
  }

  // the colours and the problems of a file, said by the server for the text as it is
  async function painted(path) {
    if (path !== current) return;
    const now = await sheets.colours(path);
    if (path !== current || now.version !== sheets.texts.get(path).version) return;
    colours = now;
    surface.wrong = sheets.problems(path);
    surface.draw(true);
    problems();
  }

  // what is wrong, in every file that is open, and what the engine said
  function problems() {
    const rows = [], all = [];
    let errors = 0;
    for (const path of sheets.texts.keys()) for (const p of sheets.problems(path)) if (path === current || p.severity <= 2) all.push({ path, p });
    // (what is worst first; then file by file, from the top)
    all.sort((a, b) => a.p.severity - b.p.severity);
    {
      for (const { path, p } of all) {
        if (p.severity === 1) errors++;
        if (rows.length >= 200) continue;
        const row = make('button', `s-${p.severity}`);
        row.type = 'button';
        row.append(make('span', 'where', `${path}:${sheets.line(path, p.from).number}`), doc.createTextNode(`${p.source === 'dazzle' ? 'the engine: ' : ''}${p.message}`));
        row.title = p.message;
        row.addEventListener('mousedown', event => event.preventDefault());
        row.addEventListener('click', () => show(path, p.from, p.to, true));
        rows.push(row);
      }
    }
    const title = `${all.length} to look at${errors ? `, ${errors} of them error${errors === 1 ? '' : 's'}` : ''}${all.length > rows.length ? ` (the first ${rows.length} shown)` : ''}`;
    list.replaceChildren(...(found.where.length ? [make('h5', '', found.title), ...found_rows()] : []), ...(rows.length ? [make('h5', '', title), ...rows] : []));
  }

  // A list of places that was asked for (the rules of an element, the
  // places of a name): { path, from, to } each, with `mode` (the rule
  // there is of that mode), `lead` (words before it) and `made` (a rule
  // that set something, not one that could) -- or, without a path, `text`
  // alone: a line that goes nowhere. A row is made of its place whenever
  // the list is shown -- the line as it reads NOW, at the number it has
  // now. `again`: how the list is asked for anew (the rules of an element
  // are, whenever the pages were set again).
  const found = { title: '', where: [], again: null };
  function found_rows() {
    const rows = found.where.map(w => {
      const row = make('button', w.made ? 'made' : '');
      row.type = 'button';
      const line = w.path !== null && w.path !== undefined && sheets.texts.has(w.path) ? sheets.line(w.path, Math.min(w.from, sheets.text(w.path).length)) : null;
      // (what a line is of the element stands first: those under each other say what was come to from what)
      if (w.lead) row.append(make('span', 'lead', w.lead));
      if (line) row.append(make('span', 'where', `${w.path}:${line.number}`));
      row.append(doc.createTextNode(`${w.mode ? `mode ${w.mode}: ` : ''}${line ? line.text : w.text ?? ''}`));
      row.addEventListener('mousedown', event => event.preventDefault());
      if (line) row.addEventListener('click', () => show(w.path, w.from, w.to, true));
      else row.disabled = true;
      return row;
    });
    const close = make('button', '', 'close this list');
    close.type = 'button';
    close.addEventListener('click', () => { found.where = []; found.again = null; problems(); });
    rows.push(close);
    return rows;
  }
  function places(title, where, again = null) {
    found.title = title;
    found.where = where;
    found.again = again;
    problems();
  }

  // "ITS RULES" (see `rule_lines`). `said`: what the pages say set the
  // element (Coupled `set_for`; asked BEFORE this turn of the panel, which
  // holds nothing while the editor is asked); `made`: how that is asked
  // anew, null where it is not; `go`: the first is gone to.
  async function list_rules(name, within, said, made, go) {
    const listed = rule_lines(name, within, await coupled.placed(said), await sheets.rules(name));
    // (asked anew: what the pages say now, then the list -- unless another list is shown by then)
    const again = async anew => {
      const now = made ? await made(anew) : [];
      return run(async () => { if (found.again === again) await list_rules(name, within, now, made, false); });
    };
    if (go && listed.none) say(listed.none, 'changed');
    places(listed.title, listed.where, again);
    if (go && listed.first) show(listed.first.path, listed.first.from, listed.first.to, true);
    return listed.where.length;
  }

  // A file shown, the selection at a place of it. `jump`: where this came
  // from is kept to go back to.
  function show(path, from = -1, to = from, jump = false) {
    return run(async () => {
      if (!await sheets.open(path)) { say(`${path} is not in the directory`, 'wrong'); return false; }
      if (jump && current) back.push({ path: current, at: surface.caret });
      if (path !== current) {
        current = path;
        quiet = true;
        surface.paint = at => colours.lines[at] ?? [];
        colours = { lines: [], version: 0 };
        surface.wrong = [];
        surface.marked = [];
        surface.set(sheets.text(path), path);
        quiet = false;
        await fill_files();
        await fill_outline();
        await painted(path);
        const fixed = coupled.fixed(path);
        say(fixed ? `${path} is shown and not changed here: ${fixed}` : '', fixed ? 'changed' : '');
      }
      if (from >= 0) surface.go(from, to);
      state();
      return true;
    });
  }

  // the surface brought to the text of the current file where that was changed behind it
  function sync() {
    const now = sheets.text(current), was = surface.text;
    if (now === was) return;
    const a = was.split('\n'), b = now.split('\n');
    quiet = true;
    // (one step to take back)
    surface.group(() => {
      if (a.length === b.length) {
        // line by line, the last first: the text between two places is not touched
        const starts = [];
        let at = 0;
        for (const l of a) { starts.push(at); at += l.length + 1; }
        for (let i = a.length - 1; i >= 0; i--) {
          if (a[i] === b[i]) continue;
          const c = changed(a[i], b[i]);
          surface.put(starts[i] + c.from, starts[i] + c.to, c.text, -1, true);
        }
      } else {
        const c = changed(was, now);
        surface.put(c.from, c.to, c.text, -1, true);
      }
    });
    quiet = false;
  }

  // ---- at the caret ---------------------------------------------------------

  let looking = 0;
  function around() {
    clearTimeout(looking);
    looking = setTimeout(() => run(async () => {
      const path = current, at = surface.caret;
      if (!path) return;
      const [call, same] = [await sheets.signature(path, at), await sheets.same(path, at)];
      if (path !== current || at !== surface.caret) return;
      surface.marked = same;
      surface.draw(true);
      // the call the caret is in, the argument being written heavy: a line of its own
      if (call) {
        const parts = call.active ? [call.label.slice(0, call.active[0]), call.label.slice(call.active[0], call.active[1]), call.label.slice(call.active[1])] : [call.label, '', ''];
        calling.replaceChildren(doc.createTextNode(parts[0]), make('b', '', parts[1]), doc.createTextNode(parts[2] + (call.text ? `   ${call.text.split('\n')[0]}` : '')));
      } else calling.replaceChildren();
    }), 120);
  }

  function hide_card() { card.hidden = true; }
  function hover(at) {
    if (!at || !popup.hidden) { hide_card(); return; }
    run(async () => {
      // what is wrong there, and what the name there is
      const flaws = sheets.problems(current).filter(p => p.from <= at.offset && at.offset < Math.max(p.to, p.from + 1)).map(p => `${p.source === 'dazzle' ? 'the engine: ' : ''}${p.message}`);
      const said = await sheets.hover(current, at.offset);
      if (!said && flaws.length === 0) { hide_card(); return; }
      card.textContent = [...flaws, ...(said ? [said.text] : [])].join('\n\n');
      card.style.left = Math.max(4, Math.min(at.x + 8, doc.documentElement.clientWidth - 420)) + 'px';
      card.style.top = at.y + 18 + 'px';
      card.hidden = false;
    });
  }

  // ---- what can stand here ---------------------------------------------------------

  let offered = [], chosen = 0;
  function close_popup() { popup.hidden = true; offered = []; }
  async function complete(asked) {
    const path = current, at = surface.caret;
    const items = await sheets.completion(path, at);
    if (path !== current || at !== surface.caret) return;
    const typed = items.length > 0 ? sheets.text(path).slice(items[0].from, at).toLowerCase() : '';
    offered = items.filter(i => !typed || i.filter.toLowerCase().includes(typed))
      .sort((a, b) => Number(b.filter.toLowerCase().startsWith(typed)) - Number(a.filter.toLowerCase().startsWith(typed)) || a.sort.localeCompare(b.sort)).slice(0, 200);
    // (a name that is whole is no question)
    if (offered.length === 0 || !asked && offered.length === 1 && offered[0].text === sheets.text(path).slice(offered[0].from, at)) { close_popup(); return; }
    chosen = 0;
    popup.replaceChildren(...offered.map((item, i) => {
      const row = make('div');
      row.setAttribute('role', 'option');
      row.append(doc.createTextNode(item.label), ...(item.detail ? [make('span', '', item.detail)] : []));
      row.addEventListener('mousedown', event => { event.preventDefault(); chosen = i; take(); });
      return row;
    }));
    mark_chosen();
    const where = surface.place(offered[0].from);
    popup.style.left = Math.max(4, Math.min(where.x, doc.documentElement.clientWidth - 360)) + 'px';
    const below = where.y + where.height + 2;
    popup.style.top = (below + 230 > doc.documentElement.clientHeight ? Math.max(4, where.y - 230) : below) + 'px';
    popup.hidden = false;
  }
  function mark_chosen() {
    [...popup.children].forEach((row, i) => { row.setAttribute('aria-selected', String(i === chosen)); if (i === chosen) row.scrollIntoView({ block: 'nearest' }); });
  }
  function take() {
    const item = offered[chosen];
    close_popup();
    if (!item) return;
    surface.put(item.from, surface.caret, item.text, item.from + item.caret);
  }

  // ---- going somewhere ---------------------------------------------------------

  function go_to_definition(offset) {
    run(async () => {
      const where = await sheets.definition(current, offset);
      if (where.length === 0) { say('nothing here is defined in the stylesheet', 'changed'); return; }
      if (where.length > 1) places(`defined ${where.length} times`, where.map(w => ({ ...w, line: sheets.line(w.path, w.from) })));
      show(where[0].path, where[0].from, where[0].to, true);
    });
  }
  function go_back() {
    const to = back.pop();
    if (to) show(to.path, to.at, to.at);
    state();
  }
  function list_references() {
    run(async () => {
      const where = await sheets.references(current, surface.caret);
      if (where.length === 0) { say('nothing here has a name that stands anywhere else', 'changed'); return; }
      places(`${where.length} place${where.length === 1 ? '' : 's'} of this name`, where.map(w => ({ ...w, line: sheets.line(w.path, w.from) })));
    });
  }

  // the lines of a stretch indented as the server sets them
  async function indent(from, to, typed = false) {
    const path = current;
    const found = typed ? await sheets.begun(path, from) : await sheets.indentation(path, from, to);
    if (path !== current) return;
    // (a hand that went on typing meanwhile: the white space is put where
    // it still is the beginning of a line, and the caret stays the hand's)
    const stale = surface.text !== sheets.text(path);
    const edits = found.filter(e => /^[ \t]*$/.test(surface.text.slice(e.from, e.to)) && (e.from === 0 || surface.text[e.from - 1] === '\n'));
    if (edits.length === 0) return;
    const put = () => { for (const e of edits) surface.put(e.from, e.to, e.text, typed && !stale ? e.from + e.text.length : -1, !typed || stale); };
    // (the white space of a line begun goes with its line end; lines indented by the Tab key are one step)
    if (typed) surface.join(put); else surface.group(put);
  }

  // another name for the name at the caret: asked in the line under the buttons
  function rename() {
    run(async () => {
      const path = current, at = surface.caret;
      const why = await sheets.renamable(path, at);
      if (why) { say(`no other name here: ${why}`, 'wrong'); return; }
      const t = sheets.text(path);
      let a = at, b = at;
      while (a > 0 && !/[\s()'"`,;]/.test(t[a - 1])) a--;
      while (b < t.length && !/[\s()'"`,;]/.test(t[b])) b++;
      const input = make('input');
      input.value = t.slice(a, b).replace(/:$/, '');
      input.setAttribute('aria-label', 'The new name');
      line.replaceChildren(doc.createTextNode('the new name: '), input);
      line.className = 'dazy-sheet-line';
      said_line = true;
      input.focus();
      input.select();
      const end = () => { said_line = false; line.replaceChildren(); surface.focus(); };
      input.addEventListener('keydown', event => {
        if (event.key === 'Escape') { event.preventDefault(); end(); }
        if (event.key !== 'Enter') return;
        event.preventDefault();
        const name = input.value.trim();
        run(async () => {
          const done = await sheets.rename(path, at, name);
          if (done.refused) { say(`not renamed: ${done.refused}`, 'wrong'); surface.focus(); return; }
          sync();
          await fill_files();
          await painted(current);
          say(`${done.count} place${done.count === 1 ? '' : 's'} in ${done.paths.length} file${done.paths.length === 1 ? '' : 's'} say ${name} now`, 'changed');
          said_line = true;
          surface.focus();
          on_edit?.();
          state();
        });
      });
    });
  }

  function find(forward) {
    const what = finding.value;
    if (!what) return;
    const t = surface.text.toLowerCase(), w = what.toLowerCase(), [a, b] = surface.selection;
    let at = forward ? t.indexOf(w, b) : t.lastIndexOf(w, a - 1);
    if (at < 0) at = forward ? t.indexOf(w) : t.lastIndexOf(w);
    if (at < 0) { say(`"${what}" is not in this file`, 'changed'); return; }
    surface.go(at, at + what.length);
    finding.focus();
  }
  finding.addEventListener('keydown', event => {
    if (event.key === 'Enter') { event.preventDefault(); find(!event.shiftKey); }
    if (event.key === 'Escape') { event.preventDefault(); finding.hidden = true; surface.focus(); }
  });

  // a key in the text, before the text area takes it; true where it was taken here
  function key(event) {
    // (a key of a character being composed is the composition's)
    if (event.isComposing || event.keyCode === 229) return false;
    hide_card();
    const command = event.metaKey || event.ctrlKey;
    if (!popup.hidden) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { chosen = (chosen + (event.key === 'ArrowDown' ? 1 : offered.length - 1)) % offered.length; mark_chosen(); return true; }
      if (event.key === 'Enter' || event.key === 'Tab') { take(); return true; }
      if (event.key === 'Escape') { close_popup(); return true; }
      if (event.key.startsWith('Arrow') || event.key === 'Home' || event.key === 'End') close_popup();
    }
    if (said_line && event.key.length === 1 && !command) { said_line = false; line.replaceChildren(); line.className = 'dazy-sheet-line'; }
    if (event.key === ' ' && event.ctrlKey) { run(() => complete(true)); return true; }
    if (event.key === 'F12') { if (event.shiftKey) list_references(); else go_to_definition(surface.caret); return true; }
    if (event.key === 'F2') { rename(); return true; }
    if (event.key === 'ArrowLeft' && event.altKey && command === false && back.length > 0) { go_back(); return true; }
    if (event.key === 'Tab' && !command && !event.altKey) { const [a, b] = surface.selection; run(() => indent(a, b)); return true; }
    if (command && !event.altKey && event.key.toLowerCase() === 'f') { finding.hidden = false; finding.focus(); finding.select(); return true; }
    if (command && !event.altKey && event.key.toLowerCase() === 's') { save?.(); return true; }
    return false;
  }

  chooser.addEventListener('change', () => show(chooser.value, 0, 0, true).then(() => surface.focus()));
  outline.addEventListener('change', () => { if (outline.value !== '') { back.push({ path: current, at: surface.caret }); surface.go(Number(outline.value)); state(); } outline.value = ''; });
  sheets.on_problems = path => { if (path === current) { surface.wrong = sheets.problems(path); surface.draw(true); } problems(); };

  return {
    sheets, coupled, surface, show, state, say,
    get current() { return current; },
    // whether the keys are in the panel
    focused: () => root.contains(doc.activeElement),
    // "Its rules", for an element by its name: listed, and the first gone
    // to. `made`: a question that answers which rules SET this element
    // where it stands (Coupled `set_for` of it; given true where it is
    // asked anew) -- with an engine that says so those stand first, each
    // with its mode and with the rules it was come to from, and the list
    // is asked anew whenever the stylesheet was set again (`refresh`) or
    // its owner says the pages are others (`again`). Behind them, or
    // alone with an engine that does not say it, the rules that CAN be
    // for an element of that name. `within`: the names of the elements it
    // is in, the outermost first -- then only the rules whose pattern
    // this element meets are listed, those of no mode first and of them
    // the one that names most of what it is in. Answers how many lines
    // the list has.
    async rules_for(name, within = null, made = null) {
      const said = made ? await made(false) : [];
      return run(() => list_rules(name, within, said, made, true));
    },
    // The list of places that is shown, asked for anew where it can be
    // (the document changed, and what set an element may be another
    // rule). Never awaited inside the view's turn by whoever is told of a
    // change there: it asks the editor.
    again() { return found.again ? found.again(true) : Promise.resolve(); },
    // whether such a list is shown
    get listed() { return found.again !== null; },
    // the texts were changed behind the panel (a file taken from the directory, the engine said something)
    refresh() {
      const done = run(async () => { if (current) { sync(); await fill_outline(); await painted(current); } state(); });
      // (what set the element that is listed may be another rule now: asked
      // behind this, and not waited for -- whoever waits for this may hold
      // the view's turn, which that question needs)
      done.then(() => found.again?.(true)).catch(error => console.error(error));
      return done;
    },
    // everything asked so far is answered
    settled: () => turn,
  };
}
