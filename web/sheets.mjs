// web/sheets.mjs -- the texts of a stylesheet as an editor holds them, and
// what a language server says of them.
//
// A DSSSL stylesheet is several files that are one specification; the
// language server for DSSSL (dazzle's `dssslls`, kept by the page: its
// web/dssslls.mjs, or the same in a worker -- web/sheet-server.mjs) reads
// them as the engine does and answers what an editor asks. This is the
// editor's side of that conversation without a screen: the texts that are
// open, each with what was done to it since it was read; what the server
// says of each -- its problems, the meaning of its names for the colours --
// and what it answers for a place in one; and what the ENGINE said when it
// last set the document with them, at its places.
//
//   const sheets = new Sheets(server, { read: path => text | null });
//   await sheets.begin('print/docbook.dsl', { document: 'book.xml', declaration: 'xml.dcl' });
//   const paths = await sheets.files();             // the files of the specification, the main one first
//   await sheets.open('print/dbparam.dsl');
//   await sheets.edit(path, from, to, text);         // typed: the server is told the part that is other
//   sheets.problems(path)                            // [{ from, to, severity, message, code, source }]
//   await sheets.colours(path)                       // by line: [{ from, to, kind, declared }]
//   await sheets.hover(path, offset)                 // text, or null
//   await sheets.completion(path, offset)            // [{ label, detail, text, from, to, caret }]
//   await sheets.definition(path, offset)            // [{ path, from, to }]
//   await sheets.rules('para')                       // the rules that can be for an element: [{ path, from, to, line, mode }]
//   await sheets.form_at(path, offset)               // the rule a place is in -- of an element, default, root, of an ID
//   await sheets.fixes(path, problem)                // what the server offers to put right: [{ title, edits }]
//   await sheets.folds(path)                         // what can be folded: [[first line, last line], ...]
//   await sheets.around(path, from, to)              // the expressions around a stretch, each inside the next
//   await sheets.found(what, { pattern, exact })     // a text, or a pattern, in every file of the specification
//   matches(text, what, options), replaced(text, what, by, options)   // ... and in one text
//   sheets.named('print/dbblock.dsl')                // the path of a file as the engine names it
//   sheets.said_by_engine(stderr)                    // the engine's messages, kept at their places
//   sheets.changed()                                 // the paths whose text is not what lies in the directory
//
// Places are offsets into a text, counted as JavaScript counts a string;
// the server's lines and characters are made of them here. Paths are those
// of the directory (`root`, the working directory of the server's module:
// the file a path names lies at root + '/' + path).
import { lines_of, line_at } from './code.mjs';

const SEVERE = 1;

// Where a text has `what`: [{ from, to }], one behind the other. `pattern`:
// `what` is a regular expression (it throws where it is none; `^` and `$`
// are the ends of a line); `exact`: capitals are told from small letters.
// A match of no length is none.
export function matches(text, what, { pattern = false, exact = false } = {}) {
  const out = [];
  if (!what) return out;
  if (pattern) {
    const expression = new RegExp(what, exact ? 'gm' : 'gim');
    for (let m = expression.exec(text); m; m = expression.exec(text)) {
      if (m[0].length === 0) { expression.lastIndex++; continue; }
      out.push({ from: m.index, to: m.index + m[0].length });
    }
    return out;
  }
  const hay = exact ? text : text.toLowerCase(), needle = exact ? what : what.toLowerCase();
  // (a letter may be longer in small than in capitals: then the text is searched as it is)
  const sound = hay.length === text.length && needle.length === what.length;
  for (let at = (sound ? hay : text).indexOf(sound ? needle : what); at >= 0; at = (sound ? hay : text).indexOf(sound ? needle : what, at + what.length)) out.push({ from: at, to: at + what.length });
  return out;
}

// A text with `by` in the place of every `what` (or of those `only` says:
// [{ from, to }] among its matches): { text, changes, count } -- `changes`
// [{ from, to, text }] the last first, each of the text as it is before
// the others are put in. With a pattern, `by` may name what its
// parentheses took (`$1`, `$&`).
export function replaced(text, what, by, { pattern = false, exact = false, only = null } = {}) {
  const changes = [];
  for (const m of matches(text, what, { pattern, exact })) {
    if (only && !only.some(o => o.from === m.from && o.to === m.to)) continue;
    let now = by;
    if (pattern) {
      // (what the pattern took, said by the match where it stands: what is before it may decide)
      const here = new RegExp(what, exact ? 'my' : 'imy');
      here.lastIndex = m.from;
      const whole = text.replace(here, by);
      now = whole.slice(m.from, whole.length - (text.length - m.to));
    }
    if (now !== text.slice(m.from, m.to)) changes.push({ from: m.from, to: m.to, text: now });
  }
  changes.reverse();
  let out = text;
  for (const c of changes) out = out.slice(0, c.from) + c.text + out.slice(c.to);
  return { text: out, changes, count: changes.length };
}

// A STYLESHEET OF ONE'S OWN OVER ANOTHER: the text of a file that uses the
// stylesheet at `base` and has nothing of its own yet -- what is defined
// in it is taken in the place of what the other defines, a rule written
// in it before a rule of the same pattern there. `base`: the path of the
// other from where the new file lies (`path_from`); `said`: a line for the
// comment at its head (two hyphens in it would end the comment).
export function sheet_over(base, said = '') {
  const file = base.split('/').pop(), entity = /^[A-Za-z][A-Za-z0-9.-]*$/.test(file) ? file : 'base.dsl';
  return `<!DOCTYPE style-sheet PUBLIC "-//James Clark//DTD DSSSL Style Sheet//EN" [
<!ENTITY ${entity} SYSTEM "${base}" CDATA DSSSL>
]>
<!--
    ${said.replace(/--+/g, '-')}
    What is defined here is taken in the place of what ${base}
    defines; a rule written here is taken before a rule of the same
    pattern there. Everything else is that stylesheet's.
-->
<style-sheet>
<style-specification use="base">
<style-specification-body>

</style-specification-body>
</style-specification>
<external-specification id="base" document="${entity}">
</style-sheet>
`;
}
// the path of a file of the directory from the directory another lies in ('' the root, or 'a/b/')
export function path_from(directory, path) {
  const from = directory.split('/').filter(part => part), to = path.split('/');
  let same = 0;
  while (same < from.length && same < to.length - 1 && from[same] === to[same]) same++;
  return [...from.slice(same).map(() => '..'), ...to.slice(same)].join('/');
}
// A definition written again into a stylesheet that has a body: { from,
// to, text, at, end } -- the change that puts `form` (the text of the
// definition) at the end of the first body of `text`, under a line of
// comment that says `note`, and where the form stands then (`at`..`end`).
// null where the text has no body.
export function defined_again(text, form, note) {
  const close = text.search(/<\/style-specification-body\s*>/i);
  if (close < 0) return null;
  const lead = (close === 0 || text[close - 1] === '\n' ? '' : '\n') + (close >= 2 && text[close - 2] !== '\n' && text[close - 1] === '\n' ? '\n' : '') + `;; ${note.replace(/\n/g, ' ')}\n`;
  return { from: close, to: close, text: `${lead}${form}\n\n`, at: close + lead.length, end: close + lead.length + form.length };
}

export class Sheets {
  constructor(server, { root = '/work', read = () => null } = {}) {
    this.server = server;
    this.root = root.replace(/\/+$/, '');
    this.read = read;
    this.main = '';
    this.legend = { types: [], modifiers: [] };
    // path -> { text, starts, version, lying, there }: the text, where its
    // lines begin, its number for the server, the text as it lies in the
    // directory (what saving compares with), and -- where another hand
    // wrote the file while it is changed here -- the text that lies there
    this.texts = new Map();
    // path -> what the engine said of it: [{ line, column, severity, message }]
    this.engine = new Map();
    // called when the server said something of a file: (path) => void
    this.on_problems = null;
    const before = server.said;
    server.said = message => {
      before?.(message);
      if (message.method === 'textDocument/publishDiagnostics') {
        const path = this.path_of(message.params.uri);
        if (path !== null) this.on_problems?.(path);
      }
    };
  }

  uri(path) { return 'file://' + (this.root + '/' + path).split('/').map(encodeURIComponent).join('/'); }
  // the path of a uri in the directory; null for one outside it
  path_of(uri) {
    const full = decodeURIComponent(String(uri).replace(/^file:\/\//, ''));
    return full.startsWith(this.root + '/') ? full.slice(this.root.length + 1) : null;
  }

  // The server started for the directory, and the main file of the
  // stylesheet opened. `document`, `declaration`: of the document the
  // stylesheet sets -- the names of its document type are then known
  // where a rule or a query names an element. What the server can do.
  async begin(main, { document = '', declaration = '', catalogs = [] } = {}) {
    const started = await this.server.start('file://' + this.root, { lexical: true, document, declaration, catalogs, checkOnSave: false });
    this.capabilities = started.capabilities;
    const legend = started.capabilities.semanticTokensProvider?.legend ?? {};
    this.legend = { types: legend.tokenTypes ?? [], modifiers: legend.tokenModifiers ?? [] };
    this.main = main;
    await this.open(main);
    return started.capabilities;
  }

  // the files that are the specification of the main file, as the server
  // has them, the main one first -- those of the directory
  async files() {
    const uris = await this.server.request('dsssl/files', { textDocument: { uri: this.uri(this.main) } });
    const paths = uris.map(uri => this.path_of(uri)).filter(path => path !== null);
    return paths.length > 0 ? paths : [this.main];
  }

  // A file opened: its text as it lies in the directory, unless it is open
  // already. False where there is no such file.
  async open(path) {
    if (this.texts.has(path)) return true;
    const text = this.read(path);
    if (text === null || text === undefined) return false;
    this.texts.set(path, { text, starts: lines_of(text), version: 1, lying: text, there: null });
    await this.server.open(this.uri(path), text, 1);
    return true;
  }

  text(path) { return this.texts.get(path)?.text ?? null; }

  // the server's place of an offset, and the offset of a place of its
  position(path, offset) {
    const t = this.texts.get(path), line = line_at(t.starts, offset);
    return { line, character: offset - t.starts[line] };
  }
  offset(path, position) {
    const t = this.texts.get(path);
    if (position.line >= t.starts.length) return t.text.length;
    const end = position.line + 1 < t.starts.length ? t.starts[position.line + 1] - 1 : t.text.length;
    return Math.min(t.starts[position.line] + position.character, end);
  }
  #range(path, range) { return { from: this.offset(path, range.start), to: this.offset(path, range.end) }; }
  #at(path, offset) { return { textDocument: { uri: this.uri(path) }, position: this.position(path, offset) }; }

  // The text of a file from `from` to `to` is now `text`: the server is
  // told that part.
  async edit(path, from, to, text) {
    const t = this.texts.get(path);
    const range = { start: this.position(path, from), end: this.position(path, to) };
    t.text = t.text.slice(0, from) + text + t.text.slice(to);
    t.starts = lines_of(t.text);
    t.version++;
    // (what the engine said of the text as it was is said of that text)
    this.engine.delete(path);
    await this.server.change(this.uri(path), t.text, t.version, [{ range, text }]);
  }

  // the whole text of a file is another
  async replace(path, text) {
    const t = this.texts.get(path);
    if (t.text === text) return;
    t.text = text;
    t.starts = lines_of(text);
    t.version++;
    this.engine.delete(path);
    await this.server.change(this.uri(path), text, t.version);
  }

  // ---- what is wrong ---------------------------------------------------------

  // The problems of a file: what the server says of its text as it stands,
  // and what the engine said when it last set the document with it.
  problems(path) {
    const t = this.texts.get(path);
    if (!t) return [];
    const out = [];
    for (const d of this.server.problems.get(this.uri(path)) ?? []) {
      const { from, to } = this.#range(path, d.range);
      out.push({ from, to, severity: d.severity ?? 1, message: d.message, code: d.code ?? '', source: d.source ?? 'dssslls' });
    }
    for (const f of this.engine.get(path) ?? []) {
      // the engine names a line and a column, from 1: the name that stands there
      const line = Math.min(Math.max(f.line - 1, 0), t.starts.length - 1);
      const end = line + 1 < t.starts.length ? t.starts[line + 1] - 1 : t.text.length;
      const from = Math.min(t.starts[line] + Math.max(f.column - 1, 0), end);
      let to = from;
      // (a string to its end, anything else to the end of its word)
      if (t.text[from] === '"') { to = t.text.indexOf('"', from + 1); to = to < 0 || to > end ? end : to + 1; }
      else while (to < end && !/[\s()"]/.test(t.text[to])) to++;
      out.push({ from, to: Math.max(to, Math.min(from + 1, end)), severity: f.severity, message: f.message, code: '', source: 'dazzle' });
    }
    return out.sort((a, b) => a.from - b.from || a.severity - b.severity);
  }

  // whether a text that is open has an error the server found: a
  // stylesheet the engine need not be asked about
  severe() {
    for (const path of this.texts.keys())
      for (const d of this.server.problems.get(this.uri(path)) ?? []) if ((d.severity ?? 1) === SEVERE) return { path, ...this.#range(path, d.range), message: d.message };
    return null;
  }

  // What the engine wrote when it set the document (its standard error):
  // each line of the kind  program:file:line:column:E: message  is kept for
  // its file, a path of the directory as the engine names files from
  // `beside` (the directory of the main file, where its entities are
  // looked for). Answers what was kept, in the engine's order: [{ path,
  // line, column, severity, message }] -- and what names no file of the
  // directory with a path of null.
  said_by_engine(stderr) {
    this.engine.clear();
    const all = [];
    for (const line of String(stderr ?? '').split('\n')) {
      const m = /^(?:[^:\s]+:)?(.+?):(\d+):(\d+):(?:([A-Z]):)?\s*(.*)$/.exec(line.trim());
      if (!m) { if (line.trim()) all.push({ path: null, line: 0, column: 0, severity: 1, message: line.trim() }); continue; }
      const severity = m[4] === 'W' ? 2 : m[4] === 'E' || m[4] === undefined ? 1 : 3;
      const path = this.#named(m[1]);
      const one = { path, line: Number(m[2]), column: Number(m[3]), severity, message: m[5] };
      all.push(one);
      if (path !== null) this.engine.set(path, [...(this.engine.get(path) ?? []), one]);
    }
    return all;
  }

  // the path in the directory of a file as the engine names it (in a
  // message, or with a rule it says a part of a page was made by); null
  // for one outside the directory
  named(name) { return this.#named(name); }

  // the path in the directory of a file as the engine names it: from the
  // root, from the working directory, or beside the main file
  #named(name) {
    const clean = p => {
      const out = [];
      for (const part of p.split('/')) { if (part === '..') out.pop(); else if (part !== '.' && part !== '') out.push(part); }
      return out.join('/');
    };
    if (name.startsWith(this.root + '/')) return clean(name.slice(this.root.length + 1));
    if (name.startsWith('/')) return null;
    const beside = clean(this.main.replace(/[^/]*$/, '') + name), plain = clean(name);
    if (this.texts.has(plain) || this.read(plain) !== null && this.read(plain) !== undefined) return plain;
    return beside;
  }

  // ---- what the names mean ---------------------------------------------------------

  // The colours of a file, line by line: [{ from, to, kind, declared }]
  // with the columns of the line and the kind the server's legend names
  // (keyword, function, class, property, string, comment ...).
  async colours(path) {
    const t = this.texts.get(path), version = t.version;
    const { data } = await this.server.request('textDocument/semanticTokens/full', { textDocument: { uri: this.uri(path) } }) ?? { data: [] };
    const lines = [];
    let line = 0, character = 0;
    for (let i = 0; i + 4 < data.length; i += 5) {
      if (data[i] > 0) { line += data[i]; character = data[i + 1]; } else character += data[i + 1];
      (lines[line] ??= []).push({ from: character, to: character + data[i + 2], kind: this.legend.types[data[i + 3]] ?? 'variable', declared: (data[i + 4] & 1) !== 0 });
    }
    return { lines, version };
  }

  // what the server says of the name at a place, as plain text; null: nothing
  async hover(path, offset) {
    const hover = await this.server.request('textDocument/hover', this.#at(path, offset));
    if (!hover) return null;
    const said = c => typeof c === 'string' ? c : c?.value ?? '';
    const text = (Array.isArray(hover.contents) ? hover.contents.map(said).join('\n\n') : said(hover.contents)).replace(/```[a-z]*\n?/g, '').trim();
    return text ? { text, ...(hover.range ? this.#range(path, hover.range) : { from: offset, to: offset }) } : null;
  }

  // the call a place is in, with its arguments: { label, active: [from, to] in the label, text }
  async signature(path, offset) {
    const help = await this.server.request('textDocument/signatureHelp', this.#at(path, offset));
    const s = help?.signatures?.[help.activeSignature ?? 0];
    if (!s) return null;
    const p = s.parameters?.[help.activeParameter ?? s.activeParameter ?? -1];
    let active = null;
    if (p) active = Array.isArray(p.label) ? p.label : (() => { const at = s.label.indexOf(p.label); return at < 0 ? null : [at, at + p.label.length]; })();
    else if (typeof help.activeParameter === 'number') {
      // (a label that is the call as it is written: the name, then one word an argument)
      const words = [...s.label.matchAll(/[^\s()]+/g)], word = words[help.activeParameter + 1];
      if (word) active = [word.index, word.index + word[0].length];
    }
    const said = c => typeof c === 'string' ? c : c?.value ?? '';
    return { label: s.label, active, text: said(s.documentation) };
  }

  // What can stand at a place: [{ label, detail, kind, text, from, to,
  // caret }] -- `text` goes where the text from `from` to `to` is, and the
  // caret then stands `caret` behind `from`.
  async completion(path, offset) {
    const t = this.texts.get(path);
    const answer = await this.server.request('textDocument/completion', this.#at(path, offset));
    const items = Array.isArray(answer) ? answer : answer?.items ?? [];
    // (without a range of its own an item stands for the name before the caret)
    let word = offset;
    while (word > 0 && !/[\s()'"`,;]/.test(t.text[word - 1])) word--;
    return items.map(item => {
      let from = word, to = offset, text = item.insertText ?? item.label;
      if (item.textEdit) {
        const range = item.textEdit.range ?? item.textEdit.replace;
        ({ from, to } = this.#range(path, range));
        text = item.textEdit.newText;
      }
      let caret = -1;
      if (item.insertTextFormat === 2) {
        // a snippet: its places are taken out, the caret goes to the first
        let out = '', first = -1;
        for (let i = 0; i < text.length;) {
          const m = /^\$(?:\{(\d+)(?::([^}]*))?\}|(\d+))/.exec(text.slice(i));
          if (m) {
            const number = Number(m[1] ?? m[3]);
            if (first < 0 || number === 1) first = out.length;
            out += m[2] ?? '';
            i += m[0].length;
          } else if (text[i] === '\\' && i + 1 < text.length) { out += text[i + 1]; i += 2; } else out += text[i++];
        }
        text = out;
        caret = first;
      }
      return { label: item.label, detail: item.detail ?? '', said: typeof item.documentation === 'string' ? item.documentation : item.documentation?.value ?? '', kind: item.kind ?? 0, sort: item.sortText ?? '', filter: item.filterText ?? item.label, text, from, to, caret: caret < 0 ? text.length : caret };
    });
  }

  // a place of the server in a file of the directory, the file opened: { path, from, to }
  async #place(location) {
    const path = this.path_of(location.uri ?? location.targetUri);
    if (path === null || !await this.open(path)) return null;
    return { path, ...this.#range(path, location.range ?? location.targetSelectionRange) };
  }
  async #places(found) {
    const out = [];
    for (const one of Array.isArray(found) ? found : found ? [found] : []) {
      const place = await this.#place(one);
      if (place) out.push(place);
    }
    return out;
  }

  // where the name at a place is defined, and every place it stands at
  async definition(path, offset) { return this.#places(await this.server.request('textDocument/definition', this.#at(path, offset))); }
  async references(path, offset) {
    return this.#places(await this.server.request('textDocument/references', { ...this.#at(path, offset), context: { includeDeclaration: true } }));
  }
  // the places of the same name in this file (for marking them)
  async same(path, offset) {
    const found = await this.server.request('textDocument/documentHighlight', this.#at(path, offset));
    return (found ?? []).map(h => this.#range(path, h.range));
  }

  // the line a place is in, for a list of places
  line(path, offset) {
    const t = this.texts.get(path), line = line_at(t.starts, offset);
    return { number: line + 1, text: t.text.slice(t.starts[line], line + 1 < t.starts.length ? t.starts[line + 1] - 1 : t.text.length).trim() };
  }

  // The rules that can be for an element, by its name: [{ path, from, to,
  // line, mode }] -- `mode` the mode the rule is in ('' for none), read
  // from the outline of its file.
  async rules(name) {
    const places = await this.#places(await this.server.request('dsssl/rules', { textDocument: { uri: this.uri(this.main) }, name }));
    const out = [];
    for (const place of places) {
      const rule = (await this.outline(place.path)).find(o => o.rule && o.from <= place.from && o.to >= place.to && o.name.length > 0);
      out.push({ ...place, line: this.line(place.path, place.from), mode: rule?.mode ?? '', pattern: rule?.pattern ?? [name] });
    }
    return out;
  }

  // The outline of a file, one entry behind the other: [{ name, detail,
  // depth, from, to, at, rule, pattern, mode, form }] -- `at` the name to
  // go to; for a rule of an element `pattern` is the names it asks for,
  // the element's own last, and `mode` the mode it is in. `form`: what
  // kind of rule an entry is as the engine says kinds -- 'element',
  // 'default', 'root', 'id' --, '' for what is no rule.
  async outline(path) {
    const found = await this.server.request('textDocument/documentSymbol', { textDocument: { uri: this.uri(path) } }) ?? [];
    const out = [], text = this.text(path) ?? '';
    const walk = (list, depth, mode) => {
      for (const s of list) {
        const { from, to } = this.#range(path, s.range);
        const m = /^element\s+(?:\(([^)]*)\)|(\S+))/.exec(s.name);
        const pattern = m ? (m[1] ?? m[2]).trim().split(/\s+/).filter(n => n) : null;
        const inner = /^mode\s+(\S+)/.exec(s.name);
        // (a rule by the word its form begins with: a procedure may be named `root`)
        const form = pattern !== null ? 'element' : (/^\(\s*(default|root|id)(?=[\s()])/i.exec(text.slice(from, from + 40)) ?? [, ''])[1].toLowerCase();
        out.push({ name: s.name, detail: s.detail ?? '', depth, from, to, at: this.offset(path, s.selectionRange.start), rule: pattern !== null, pattern: pattern ?? [], mode, form });
        if (s.children) walk(s.children, depth + 1, inner ? inner[1] : mode);
      }
    };
    walk(found, 0, '');
    return out;
  }

  // the rule of an element a place is in: its entry of the outline, or null
  async rule_at(path, offset) {
    const inside = (await this.outline(path)).filter(o => o.rule && o.from <= offset && o.to >= offset);
    return inside.length > 0 ? inside[inside.length - 1] : null;
  }

  // The rule a place is in, of whatever form -- of an element, a default
  // rule, the root rule, the rule of an ID: its entry of the outline, with
  // `nth` (which of the entries of that name in that mode it is, from 0:
  // by its name, its mode and that number the rule is found again in a
  // text that was changed around it). null in none.
  async form_at(path, offset) {
    const outline = await this.outline(path);
    const inside = outline.filter(o => o.form && o.from <= offset && o.to >= offset);
    if (inside.length === 0) return null;
    const found = inside[inside.length - 1];
    return { ...found, nth: outline.filter(o => o.form && o.name === found.name && o.mode === found.mode).indexOf(found) };
  }
  // ... and found again: the entry of that name, mode and number; null
  // where the file has none any more
  async form_again(path, { name, mode, nth }) {
    const found = (await this.outline(path)).filter(o => o.form && o.name === name && o.mode === mode)[nth];
    return found ? { ...found, nth } : null;
  }

  // ---- what the server offers to put right ---------------------------------------------------------

  // The fixes the server has for a problem of a file (one of `problems`):
  // [{ title, edits }] -- `edits` [{ path, from, to, text }], those of a
  // file the last first, each of the text as it stands: put in in that
  // order they are the fix. None for what the engine said, and for most
  // of what only a hand can decide.
  async fixes(path, problem) {
    if (!problem.code || problem.source === 'dazzle' || !this.capabilities?.codeActionProvider) return [];
    const range = { start: this.position(path, problem.from), end: this.position(path, problem.to) };
    const actions = await this.server.request('textDocument/codeAction', { textDocument: { uri: this.uri(path) }, range, context: { diagnostics: [{ range, code: problem.code, severity: problem.severity, message: problem.message }] } }) ?? [];
    const out = [];
    for (const action of actions) {
      const edits = [];
      let whole = !!action.edit;
      for (const [uri, list] of Object.entries(action.edit?.changes ?? {})) {
        const p = this.path_of(uri);
        if (p === null || !await this.open(p)) { whole = false; break; }
        for (const e of this.#edits(p, list)) edits.push({ path: p, ...e });
      }
      if (whole && edits.length > 0) out.push({ title: action.title, edits });
    }
    return out;
  }

  // ---- the shape of a text ---------------------------------------------------------

  // What can be folded in a file: [[first, last], ...] -- lines from 0,
  // the line it begins in and the last line of it --, as the server says
  // it (a rule, a definition, a mode, any expression over several lines,
  // the declarations before them), and the blocks of comment lines,
  // three and more, which it may not say.
  async folds(path) {
    const t = this.texts.get(path);
    const said = this.capabilities?.foldingRangeProvider ? await this.server.request('textDocument/foldingRange', { textDocument: { uri: this.uri(path) } }) ?? [] : [];
    const out = new Map();
    for (const r of said) if (r.endLine > r.startLine && !(out.get(r.startLine) >= r.endLine)) out.set(r.startLine, r.endLine);
    const comment = line => /^\s*;/.test(t.text.slice(t.starts[line], line + 1 < t.starts.length ? t.starts[line + 1] - 1 : t.text.length));
    for (let line = 0; line < t.starts.length; line++) {
      if (!comment(line)) continue;
      let last = line;
      while (last + 1 < t.starts.length && comment(last + 1)) last++;
      if (last - line >= 2 && !out.has(line)) out.set(line, last);
      line = last;
    }
    return [...out].sort((a, b) => a[0] - b[0]);
  }

  // The expressions around a stretch of a file, each inside the next:
  // [{ from, to }], the nearest first -- what a selection grows to.
  async around(path, from, to = from) {
    if (!this.capabilities?.selectionRangeProvider) return [];
    const found = await this.server.request('textDocument/selectionRange', { textDocument: { uri: this.uri(path) }, positions: [this.position(path, from)] });
    const out = [];
    for (let r = found?.[0]; r; r = r.parent) {
      const range = this.#range(path, r.range);
      if (range.from <= from && range.to >= to && !(range.from === from && range.to === to) && !out.some(o => o.from === range.from && o.to === range.to)) out.push(range);
    }
    return out;
  }

  // A text, or a pattern, in every file of the specification -- the files
  // opened --: [{ path, from, to }], file by file in the order of the
  // specification. It throws where a pattern is none.
  async found(what, options = {}) {
    matches('', what, options);
    const paths = await this.files();
    for (const path of this.texts.keys()) if (!paths.includes(path)) paths.push(path);
    const out = [];
    for (const path of paths) {
      if (!await this.open(path)) continue;
      for (const m of matches(this.texts.get(path).text, what, options)) out.push({ path, ...m });
    }
    return out;
  }

  // ---- what the server changes ---------------------------------------------------------

  // the edits of one file, applied from the last to the first: what was
  // done, each as { from, to, text } of the text as it was BEFORE that one
  #edits(path, edits) {
    const t = this.texts.get(path);
    return edits.map(e => ({ ...this.#range(path, e.range), text: e.newText })).sort((a, b) => b.from - a.from || b.to - a.to)
      .filter(e => t.text.slice(e.from, e.to) !== e.text);
  }

  // The indentation of the lines from..to as the server would set it:
  // [{ from, to, text }], the last first -- to be put into the text one
  // after the other (a surface puts them in so that they can be taken
  // back; `edit` is told by its `on_input`).
  async indentation(path, from, to) {
    const range = { start: { line: this.position(path, from).line, character: 0 }, end: this.position(path, to) };
    const edits = await this.server.request('textDocument/rangeFormatting', { textDocument: { uri: this.uri(path) }, range, options: { tabSize: 8, insertSpaces: true } });
    return this.#edits(path, edits ?? []);
  }

  // The white space of the line the Enter key has just begun (the caret
  // in it): [{ from, to, text }] as `indentation` gives them -- an empty
  // line too is given the room of what will be written in it.
  async begun(path, offset) {
    const edits = await this.server.request('textDocument/onTypeFormatting', { ...this.#at(path, offset), ch: '\n', options: { tabSize: 8, insertSpaces: true } });
    return this.#edits(path, edits ?? []);
  }

  // Whether the name at a place can be another: '' if so, else why not.
  async renamable(path, offset) {
    try { return await this.server.request('textDocument/prepareRename', this.#at(path, offset)) ? '' : 'nothing here has a name of its own'; } catch (error) { return error.message; }
  }

  // The name at a place is `name` from now on, in every file of the
  // specification: the files are opened, and their texts changed. Answers
  // { paths, count, files }, or { refused } with the server's reason --
  // `files` [{ path, before, changes }]: the text of each as it was, and
  // what was changed in it ([{ from, to, text }], the last first).
  async rename(path, offset, name) {
    let answer;
    try { answer = await this.server.request('textDocument/rename', { ...this.#at(path, offset), newName: name }); } catch (error) { return { refused: error.message }; }
    const changes = answer?.changes ?? {};
    const paths = [];
    let count = 0;
    for (const [uri, edits] of Object.entries(changes)) {
      const p = this.path_of(uri);
      if (p === null || !await this.open(p)) return { refused: `${uri} is no file of the directory` };
      paths.push([p, edits]);
    }
    const files = [];
    for (const [p, edits] of paths) {
      const before = this.texts.get(p).text, changes = this.#edits(p, edits);
      let text = before;
      for (const e of changes) { text = text.slice(0, e.from) + e.text + text.slice(e.to); count++; }
      files.push({ path: p, before, changes });
      await this.replace(p, text);
    }
    return { paths: paths.map(([p]) => p), count, files };
  }

  // ---- the directory ---------------------------------------------------------

  // the files whose text is not what lies in the directory
  changed() { return [...this.texts].filter(([, t]) => t.text !== t.lying).map(([path]) => path); }
  // the files another hand wrote while they are changed here
  conflicts() { return [...this.texts].filter(([, t]) => t.there !== null).map(([path]) => path); }

  // a file was written as it stands
  saved(path) {
    const t = this.texts.get(path);
    t.lying = t.text;
    t.there = null;
  }

  // A file lies in the directory with another text (another hand wrote
  // it). 'same': nothing new; 'taken': the text here was what lay there,
  // and is now what lies there; 'held': it is changed here too -- it stays
  // as it is here, and what lies there is kept (`take_theirs` takes it;
  // saving over it is the caller's to refuse).
  async lies(path, text) {
    const t = this.texts.get(path);
    if (!t) return 'same';
    if (text === t.lying && t.there === null) return 'same';
    if (t.text === t.lying || t.text === text) {
      t.lying = text;
      t.there = null;
      await this.replace(path, text);
      return 'taken';
    }
    t.there = text;
    return 'held';
  }

  // what lies in the directory taken for a file that was held against it
  async take_theirs(path) {
    const t = this.texts.get(path);
    if (!t || t.there === null) return false;
    const text = t.there;
    t.lying = text;
    t.there = null;
    await this.replace(path, text);
    return true;
  }
}
