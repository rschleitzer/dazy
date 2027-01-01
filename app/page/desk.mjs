// app/page/desk.mjs -- the directory behind the page (app/serve.scaly), and
// a document of it saved where it lies.
//
//   const desk = new Desk();                      // the server the page came from
//   const desk = new Desk('', key);               // ... and ONE of the directories it has open
//   const { files } = await desk.files();         // what a document may need, by '/work/<path>'
//   ... a Core and an Engine over those files, the document opened ...
//   const texts = new Texts(core, desk);
//   await texts.begin();                          // false: the files are not held (texts.why)
//   await texts.save();                           // { written, moved, failed }: paths
//   await texts.renew();                          // the document has a file more, or one less
//
//
// And a file that changed in the directory under the page -- another hand
// wrote it -- noticed and taken in:
//   const watch = new Watch(desk, tree);          // the files as the page read them
//   const { changed } = await watch.look();       // what was written since
//   await texts.take_in(changed, lay, had);       // { taken, merged, conflicts, failed, opened }
//
// Knows no page: the tests hold it under node against a server.
import { merge3 } from './merge.mjs';

// THE FONTS OF THE MACHINE a document is set with: of the font files the
// machine has (`fonts`: [[name, bytes], ...], Desk.fonts), those of the
// families a stylesheet names -- a family's name stands in one of the
// `texts` between quotes -- and of the faces an engine takes where a
// family is missing or lacks a character. [[n, name, family], ...]: their
// places in the list, their names and their families. A file is its family and its style ("Times
// New Roman Bold Italic.ttf"); files larger than `limit` are left.
const STYLE = /[ -]?(regular|bold|italic|oblique|bold[ -]?italic|bold[ -]?oblique)$/i;
const USUAL = ['Times New Roman', 'Arial', 'Courier New', 'Liberation Serif', 'DejaVu Sans', 'DejaVu Sans Mono', 'Noto Sans', 'Noto Sans Symbols', 'Apple Symbols'];
// The usual faces as their FILES are named where a file is not its
// family: without the blanks on Linux (LiberationSerif-Regular.ttf,
// DejaVuSans.ttf), and by short names on Windows (times.ttf, timesbd.ttf,
// cour.ttf). The engine reads the family from the file itself.
const USUAL_FILES = ['times', 'timesbd', 'timesi', 'timesbi', 'arialbd', 'ariali', 'arialbi', 'cour', 'courbd', 'couri', 'courbi'];
const squeezed = name => name.toLowerCase().replace(/ /g, '');
export function fonts_wanted(fonts, texts, limit = 12e6) {
  const usual = new Set([...USUAL.map(squeezed), ...USUAL_FILES]), named = new Map(), out = [];
  fonts.forEach(([name, size], n) => {
    if (size > limit) return;
    const family = name.replace(/\.[^.]*$/, '').replace(STYLE, '').replace(/-/g, ' ').trim();
    if (family === '') return;
    if (!named.has(family)) named.set(family, usual.has(squeezed(family)) || texts.some(text => text.includes(`"${family}"`)));
    if (named.get(family)) out.push([n, name, family]);
  });
  return out;
}

// WHICH FILES OF PATTERNS THE ENGINE IS GIVEN (the server's list, [[name,
// size], ...]: hyph-<language>[-<country>].pat.txt, and the .hyp.txt
// beside it with the words parted otherwise): those of the languages the
// texts name first (`xml:lang`, `lang`), then the others, the small ones
// first, as long as all of them together stay under `limit` -- a machine
// may have the patterns of eighty languages, and a book is in two.
// [[name, language], ...]; the language as the file names it ("en-us").
export function patterns_wanted(patterns, texts, limit = 12e6) {
  const named = new Set();
  for (const text of texts) for (const found of text.matchAll(/\blang\s*=\s*["']([A-Za-z]{2,3})(?:[-_][A-Za-z0-9]+)*["']/g)) named.add(found[1].toLowerCase());
  const known = patterns.map(([name, size]) => ({ name, size, language: (/^hyph-([a-z0-9-]+)\.(?:pat|hyp)\.txt$/.exec(name) ?? [])[1] })).filter(p => p.language);
  const first = p => (named.has(p.language.split('-')[0]) ? 0 : 1);
  known.sort((a, b) => first(a) - first(b) || a.size - b.size || a.name.localeCompare(b.name));
  const out = [];
  let taken = 0;
  for (const p of known) {
    if (taken + p.size > limit) continue;
    taken += p.size;
    out.push([p.name, p.language]);
  }
  return out;
}

// what is no text of a document, of a stylesheet or of what they read
const NOT_READ = /\.(pdf|rtf|fot|esis|zip|gz|tgz|wasm|o|a|dylib|so|exe|mp4|mov)$/i;

// whether a file of that name is one the page reads (Desk.files)
export const is_read = path => !NOT_READ.test(path);

// How long the hand must have rested before the whole document is set
// behind it (Editor `settle`), in milliseconds: `whole` what such a
// setting took last (null: not known), `more` whether an element came or
// went since the last one. A key that meets the setting waits for it, so
// the rest is a multiple of what it costs: seven tenths of a second where
// that is no more -- a letter is set in thirty milliseconds --, four
// settings where only text was typed, two where more changed (what counts
// on behind a change is the old number until then), ten seconds at most.
export const rest_of = (whole, more) => Math.max(700, Math.min(10000, Math.round((whole ?? 0) * (more ? 2 : 4))));

// Whether a stylesheet writes files -- HTML, XML -- and makes no pages:
// it, or a file it names in an entity, declares the flow objects an engine
// writes markup with (an element, a document type, a file), and none of
// them makes a page sequence. Such a one is no stylesheet a document is
// edited with: what is seen of it is the bare text of what it writes.
// `text_of(path)` answers the text of a file of the directory, null where
// there is none; what cannot be read is no sign of anything.
export async function writes_files(path, text_of) {
  const seen = new Set(), waiting = [path];
  let writes = false;
  while (waiting.length > 0) {
    const at = waiting.pop();
    if (seen.has(at)) continue;
    seen.add(at);
    const text = await text_of(at);
    if (text === null) continue;
    const said = text.replace(/<!--[^]*?-->/g, '').replace(/^[ \t]*;.*$/gm, '');
    if (/\(\s*make\s+(simple-)?page-sequence(?![\w-])/.test(said)) return false;
    writes ||= /\/\/Flow Object Class::(element|document-type|entity)"/.test(said);
    for (const [, one, other] of said.matchAll(/<!ENTITY\s+(?:%\s+)?\S+\s+(?:SYSTEM|PUBLIC\s+(?:"[^"]*"|'[^']*'))\s+(?:"([^"]+)"|'([^']+)')/g)) {
      const named = one ?? other;
      if (/^(\/|[\w+.-]+:)/.test(named)) continue;
      const way = at.split('/').slice(0, -1);
      let inside = true;
      for (const step of named.split('/')) {
        if (step === '..') { if (way.length === 0) inside = false; way.pop(); }
        else if (step !== '.' && step !== '') way.push(step);
      }
      if (inside) waiting.push(way.join('/'));
    }
  }
  return writes;
}

export const same_bytes = (a, b) => {
  // (null: a file that is not there)
  if (a === null || b === null) return a === b;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
};

export class Desk {
  // `key`: the directory this desk is at, of those the server has open
  // ('' for the one the server was started with). What is asked of a
  // directory is asked under it (`at`); the fonts and the dictionaries
  // are the machine's, and the server's (`base`).
  constructor(base = '', key = '') {
    this.base = base.replace(/\/$/, '');
    this.key = key;
    this.at = key ? `${this.base}/d/${encodeURIComponent(key)}` : this.base;
  }

  #file(path) { return `${this.at}/file/${path.split('/').map(encodeURIComponent).join('/')}`; }

  async #asked(path, of = this.at) {
    const answer = await fetch(of + path, { cache: 'no-store' });
    if (!answer.ok) throw new Error(`${path}: ${answer.status}`);
    return answer.json();
  }

  // what the directory is opened with: { document, stylesheet, declaration,
  // directory, dictionaries } -- `directory`: { key, path }, null where
  // none is open here; the last the languages the server has
  // dictionaries for
  config() { return this.#asked('/config'); }

  // the files of the directory: [[path, bytes, when it was written (ms)], ...]
  tree() { return this.#asked('/tree'); }

  // WHAT THERE IS TO OPEN: { started, dialog, directories } -- the key of
  // the directory the server was started with ('' without one), whether
  // a directory can be asked for on this system, and the directories
  // opened last, [{ key, path }], the last first
  last() { return this.#asked('/desk', this.base); }

  // A DIRECTORY OPENED: the user is asked for one, in the system's own
  // dialog -- the page names no path. { key, path } of the one chosen;
  // { none: true } where none was; { status } for anything else (501: no
  // dialog on this system; 409: one is open already).
  async open() {
    const answer = await fetch(`${this.base}/open`, { method: 'PUT', headers: { 'X-Dazy': '1' } });
    if (answer.status === 200) return answer.json();
    return answer.status === 204 ? { none: true } : { status: answer.status };
  }

  // the settings of the directory written (its .dazy/settings.json):
  // { document, stylesheet, declaration } -- each a file of the directory,
  // and what is not named stays; true when it is
  async settle(settings) {
    const named = Object.entries(settings).filter(([, path]) => path).map(([name, path]) => `${name}=${encodeURIComponent(path)}`).join('&');
    const answer = await fetch(`${this.at}/settings?${named}`, { method: 'PUT', headers: { 'X-Dazy': '1' } });
    return answer.status === 204;
  }

  // a file, as its bytes
  async read(path) {
    // (never a copy the browser kept: the file as it lies there now)
    const answer = await fetch(this.#file(path), { cache: 'no-store' });
    if (!answer.ok) throw new Error(`${path}: ${answer.status}`);
    return new Uint8Array(await answer.arrayBuffer());
  }

  // the PDF of a document of the directory written beside it, under its
  // name (book.xml: book.pdf); true when it is
  async write_pdf(document, bytes, piece = 8 << 20) {
    // (in pieces: the PDF of a book is larger than the server takes at once)
    for (let at = 0; at === 0 || at < bytes.length; at += piece) {
      const answer = await fetch(`${this.at}/pdf/${document.split('/').map(encodeURIComponent).join('/')}?at=${at}`,
        { method: 'PUT', headers: { 'X-Dazy': '1', 'Content-Type': 'application/pdf' }, body: bytes.subarray(at, at + piece) });
      if (answer.status !== 204) return false;
    }
    return true;
  }

  // the two files of a dictionary the server was started with, by its
  // language: { rules, words } as bytes
  async dictionary(language) {
    const read = async ending => {
      const answer = await fetch(`${this.base}/dictionary/${encodeURIComponent(language)}.${ending}`);
      if (!answer.ok) throw new Error(`the dictionary ${language}.${ending}: ${answer.status}`);
      return new Uint8Array(await answer.arrayBuffer());
    };
    return { rules: await read('aff'), words: await read('dic') };
  }

  // The font files of this machine, [[name, bytes], ...], and one of them
  // by its place in that list -- what an engine started on this machine
  // sets with.
  fonts() { return this.#asked('/fonts', this.base); }
  async font(n) {
    const answer = await fetch(`${this.base}/font/${n}`);
    if (!answer.ok) throw new Error(`the font ${n}: ${answer.status}`);
    return new Uint8Array(await answer.arrayBuffer());
  }

  // The files of patterns words are parted by, [[name, size], ...], which
  // the server was started with (--hyphenation) or the settings of the
  // user name, and one of them by its name -- what an engine started on
  // this machine reads from the directories DAZZLE_HYPHENATION names.
  // [] from a server that has no such list.
  async patterns() {
    const answer = await fetch(`${this.base}/hyphenation`, { cache: 'no-store' });
    if (!answer.ok || !(answer.headers.get('content-type') ?? '').includes('json')) return [];
    return answer.json();
  }
  async pattern(name) {
    const answer = await fetch(`${this.base}/hyphenation/${encodeURIComponent(name)}`);
    if (!answer.ok) throw new Error(`the patterns ${name}: ${answer.status}`);
    return new Uint8Array(await answer.arrayBuffer());
  }

  // a file written; true when it is
  async write(path, bytes) {
    const answer = await fetch(this.#file(path), { method: 'PUT', headers: { 'X-Dazy': '1', 'Content-Type': 'application/octet-stream' }, body: bytes });
    return answer.status === 204;
  }

  // a file that is not there made, with the directories above it -- what
  // a part of a document is written into that became a file of its own;
  // true when it is, false also where there is such a file
  async make(path, bytes) {
    const answer = await fetch(`${this.at}/new/${path.split('/').map(encodeURIComponent).join('/')}`,
      { method: 'PUT', headers: { 'X-Dazy': '1', 'Content-Type': 'application/octet-stream' }, body: bytes });
    return answer.status === 204;
  }

  // a file of the directory named anew, to a name no file has; true when
  // it is
  async move(from, path) {
    const answer = await fetch(`${this.at}/move/${path.split('/').map(encodeURIComponent).join('/')}?from=${encodeURIComponent(from)}`,
      { method: 'PUT', headers: { 'X-Dazy': '1' } });
    return answer.status === 204;
  }

  // The files a document may need -- every file of the directory but what
  // is larger than `limit` bytes or no text and no picture --, by the path
  // the libraries know them with (under `work`); `left`: what was not read.
  // `told(read, all)` is called as they come.
  async files({ work = '/work', limit = 8e6, told = null } = {}) {
    const tree = await this.tree();
    const wanted = tree.filter(([path, size]) => size <= limit && !NOT_READ.test(path));
    const left = tree.filter(([path, size]) => !(size <= limit && !NOT_READ.test(path))).map(([path]) => path);
    const files = {};
    let next = 0, read = 0;
    const hand = async () => {
      while (next < wanted.length) {
        const [path] = wanted[next++];
        files[`${work}/${path}`] = await this.read(path);
        read++;
        if (told) told(read, wanted.length);
      }
    };
    await Promise.all(Array.from({ length: 12 }, hand));
    return { files, left, tree };
  }
}

// What was written in the directory since it was last looked at: a file
// is another when its size or the time it was written is.
export class Watch {
  constructor(desk, tree = []) {
    this.desk = desk;
    this.seen = new Map(tree.map(([path, size, written]) => [path, `${size} ${written}`]));
  }

  // { changed, gone }: the paths written or new since the last look, and
  // those that are no longer there. What is seen now is what was seen.
  async look() {
    const tree = await this.desk.tree(), now = new Map(tree.map(([path, size, written]) => [path, `${size} ${written}`]));
    const changed = [], gone = [];
    for (const [path, stamp] of now) if (this.seen.get(path) !== stamp) changed.push(path);
    for (const path of this.seen.keys()) if (!now.has(path)) gone.push(path);
    this.seen = now;
    return { changed, gone };
  }
}

const decoder = new TextDecoder(), encoder = new TextEncoder();
// (a byte order mark stays where it is: it is no part of the lines)
const marked = bytes => bytes.length >= 3 && bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF;
const text_of = bytes => decoder.decode(marked(bytes) ? bytes.subarray(3) : bytes);
const bytes_of = (text, mark) => {
  const body = encoder.encode(text);
  if (!mark) return body;
  const out = new Uint8Array(body.length + 3);
  out.set([0xEF, 0xBB, 0xBF]);
  out.set(body, 3);
  return out;
};

// The files of the document a core has open, as they lie in the
// directory: what the core would write of each is held against what lies
// there, and written when it is another.
export class Texts {
  // `wrote(path, bytes)` is told every file that was written: the page
  // lays it before its libraries, which read the document again from what
  // they have when it is opened anew.
  constructor(core, desk, { work = '/work', wrote = null } = {}) {
    this.core = core;
    this.desk = desk;
    this.work = work;
    this.wrote = wrote;
    this.held = false;
    this.why = null;
    this.paths = [];
    // the bytes of every file as they lie in the directory, as far as
    // this page knows: as they were read, then as they were last written
    // -- null for a file that is not there yet: a part of the document
    // that became a file of its own and was not saved since
    this.lying = [];
    // files that were the document's and are not any more, with what
    // lies there of them: they are the document's again as they lie
    this.left = new Map();
    // files named anew and not saved since: the name each lies under
    this.renamed = new Map();
    // Whether a file is another than it lies there is KEPT (`#other`):
    // of each file what was found, for which bytes lying there and at
    // which number of the core (Core.touched) -- a file is written by
    // the core from the whole tree, a book is fifty files, and `changed`
    // is asked after every key. `written`: how many files the core was
    // asked to write for it, in all (a test counts by it).
    this.kept = [];
    this.written = 0;
  }

  // the path in the directory of a path the core names
  #path(path) {
    return path.startsWith(this.work + '/') ? path.slice(this.work.length + 1) : path.replace(/^\.\//, '');
  }

  // After the document was opened. False when its files are not held:
  // `why` says what the core says (Core.source), and nothing is saved.
  async begin() {
    const source = await this.core.source();
    this.held = source.held;
    this.why = source;
    this.paths = [];
    this.lying = [];
    this.kept = [];
    if (!source.held) {
      if (source.file !== undefined) this.why.path = this.#path(await this.core.file_path(source.file));
      return false;
    }
    const count = await this.core.file_count();
    for (let i = 0; i < count; i++) {
      this.paths.push(this.#path(await this.core.file_path(i)));
      // (not changed yet: what the core writes is what it read)
      this.lying.push(await this.core.file_bytes(i));
    }
    return true;
  }

  // THE DOCUMENT HAS A FILE MORE, OR ONE LESS (Core.file_split,
  // file_join): its files are counted anew. What lies in the directory of
  // each is what lay there; of a new one nothing lies there.
  // `moved`: the number the file had that was named anew (Core.file_rename)
  // -- it lies under its old name until the document is saved.
  async renew({ moved = -1 } = {}) {
    const lay = new Map([...this.left, ...this.paths.map((path, i) => [path, this.lying[i]])]);
    const old = moved >= 0 ? this.paths[moved] : null;
    const paths = [], lying = [];
    const count = await this.core.file_count();
    for (let i = 0; i < count; i++) {
      const path = this.#path(await this.core.file_path(i));
      paths.push(path);
      lying.push(lay.get(path) ?? null);
      lay.delete(path);
    }
    if (old !== null && moved < paths.length) {
      // (the files are in the order the document enters them: the one
      // named anew has its number; named anew twice, it still lies under
      // its first name, and with that name again it lies where it is)
      const lies = this.renamed.get(old) ?? old;
      this.renamed.delete(old);
      if (paths[moved] !== lies) this.renamed.set(paths[moved], lies);
    }
    this.left = new Map([...lay].filter(([, bytes]) => bytes !== null));
    this.paths = paths;
    this.lying = lying;
    // (the files have other numbers)
    this.kept = [];
  }

  // whether a file is written: it is another than it lies there, and a
  // part of the document as it stands -- a file whose element was taken
  // out with the reference to it is none, and lies as it lay
  async #to_write(i, now) {
    if (this.lying[i] !== null && same_bytes(now, this.lying[i])) return false;
    return this.core.file_live(i);
  }

  // ... the same, asked without the bytes: what was found is kept while
  // the same bytes lie there and no step was written into the file since
  // (a core that does not say so is asked every time). `soon`: a file
  // that WAS another and was written into since is said to be another
  // without being written -- a key in a chapter that is changed already
  // --, which is more than there may be (a character typed and erased
  // again leaves the file what it was): `unsure` then, until it is asked
  // without `soon`.
  async #other(i, soon) {
    const stamp = typeof this.core.touched === 'function' ? await this.core.touched(i) : null;
    const kept = this.kept[i];
    if (stamp !== null && kept && kept.lying === this.lying[i]) {
      if (kept.stamp === stamp && !(kept.unsure && !soon)) return kept.other;
      if (soon && kept.other) { kept.stamp = stamp; kept.unsure = true; return true; }
    }
    this.written++;
    let other;
    if (typeof this.core.file_written === 'function') {
      // (the bytes, and whether the file is the document's, of one writing)
      const { bytes, live } = await this.core.file_written(i);
      other = !(this.lying[i] !== null && same_bytes(bytes, this.lying[i])) && live;
    } else other = await this.#to_write(i, await this.core.file_bytes(i));
    this.kept[i] = { stamp, lying: this.lying[i], other, unsure: false };
    return other;
  }

  // The paths of the files that would be written. With `soon`, for
  // whoever asks after every key: never fewer than there are, and more
  // only by a file that was among them and was written into since
  // (`unsure()` says whether there is such a one; asked without `soon`
  // when the hand rests, it is what it is).
  async changed({ soon = false } = {}) {
    const out = [];
    for (let i = 0; i < this.paths.length; i++)
      if (await this.#other(i, soon)) out.push(this.paths[i]);
    return out;
  }
  unsure() { return this.kept.some(kept => kept && kept.unsure); }

  // Every file that is another than it lies there is written. But a file
  // that is no longer what this page read or wrote -- another hand wrote
  // it -- is left alone: `moved`. { written, moved, failed }: paths.
  async save() {
    const written = [], moved = [], failed = [];
    // (the new files first: a file that refers to one is written when
    // that one is there)
    const order = this.paths.map((_, i) => i).sort((a, b) => (this.lying[a] === null ? 0 : 1) - (this.lying[b] === null ? 0 : 1));
    let stopped = false;
    for (const i of order) {
      const now = await this.core.file_bytes(i);
      const path = this.paths[i];
      if (!await this.#to_write(i, now)) continue;
      if (this.lying[i] === null && this.renamed.has(path)) {
        // a file named anew: what lies under its old name lies under the
        // new one then -- if it is still what this page read or wrote
        const lies = this.renamed.get(path), had = this.left.get(lies);
        let there = null;
        try { there = await this.desk.read(lies); } catch { /* gone */ }
        if (there && had && same_bytes(there, had) && await this.desk.move(lies, path)) {
          this.lying[i] = had;
          this.left.delete(lies);
          this.renamed.delete(path);
          if (this.wrote) this.wrote(path, had);
          if (same_bytes(now, had)) { written.push(path); continue; }
        } else if (there && had && !same_bytes(there, had)) { moved.push(lies); stopped = true; continue; }
        else this.renamed.delete(path);
      }
      if (this.lying[i] === null) {
        // a file of the document that is not there yet: made -- and where
        // there is such a file, it is another hand's and stays
        if (await this.desk.make(path, now)) {
          this.lying[i] = now;
          written.push(path);
          if (this.wrote) this.wrote(path, now);
        } else {
          let there = null;
          try { there = await this.desk.read(path); } catch { /* not there, and not made */ }
          (there ? moved : failed).push(path);
          // (what refers to it is not written then)
          stopped = true;
        }
        continue;
      }
      if (stopped) { failed.push(path); continue; }
      let there;
      try { there = await this.desk.read(path); } catch { failed.push(path); continue; }
      if (!same_bytes(there, this.lying[i])) { moved.push(path); continue; }
      if (await this.desk.write(path, now)) {
        this.lying[i] = now;
        written.push(path);
        if (this.wrote) this.wrote(path, now);
      } else failed.push(path);
    }
    return { written, moved, failed };
  }

  // A FILE THAT LIES THERE BECOMES A PART OF THE DOCUMENT, at a place
  // between elements (unit `at` of `holder`; `name` from where the
  // document lies). The core says the files as they would be with the
  // reference to it; they are laid before the libraries with what was
  // changed here and not saved, and the document is opened anew
  // (`lay(files, true)`, as for `take_in`) -- the parser says whether it
  // takes what the file holds there. { why, opened }: 0, or why not
  // (FILE_WHY; 9: the document does not take it there, and is opened
  // again as it was). What could be taken back cannot any more; the
  // document is one that is changed, to be saved.
  async include(holder, at, name, lay) {
    const { why, files } = await this.core.file_include(holder, at, name);
    if (why !== 0) return { why, opened: false };
    const lying = new Map([...this.left, ...this.paths.map((path, i) => [path, this.lying[i]])]);
    const next = {}, back = {};
    const said = new Map(Object.entries(files).map(([path, text]) => [this.#path(path), text]));
    for (let i = 0; i < this.paths.length; i++) {
      const path = this.paths[i], mine = await this.core.file_bytes(i);
      if (said.has(path)) {
        next[path] = bytes_of(said.get(path).replace(/^\uFEFF/, ''), marked(mine));
        back[path] = mine;
      } else if (await this.#to_write(i, mine)) next[path] = back[path] = mine;
    }
    const restore = async () => {
      await this.begin();
      this.paths.forEach((path, i) => { if (lying.has(path)) this.lying[i] = lying.get(path); });
      this.left = new Map([...lying].filter(([path, bytes]) => bytes !== null && !this.paths.includes(path)));
    };
    if (!await lay(next, true)) {
      await lay(back, true);
      await restore();
      return { why: 9, opened: true };
    }
    await restore();
    return { why: 0, opened: true };
  }

  // FILES THAT CHANGED IN THE DIRECTORY, TAKEN IN. `paths` are those that
  // were written there (Watch.look). `lay(files, whole)` is the page's: it
  // lays the bytes given ({ path: bytes }) before its libraries and, with
  // `whole`, opens the document again -- it answers whether the document
  // is open and set. `had(path)` says the bytes the page has of a file
  // that is none of the document's (null: none).
  //  - A file of the document that was not changed here is taken as it
  //    lies there.
  //  - One that was changed here too is brought together with what lies
  //    there, line by line (merge3): what each hand changed is kept, and
  //    the document is then one that is changed -- a save writes it.
  //  - WHAT LIES THERE GOES BEFORE WHAT WAS DONE HERE: where both hands
  //    changed the same lines, those lines are taken as they lie there,
  //    and what was typed in them is gone (`overruled`: the files it was
  //    so in); and where the two brought together are no document that
  //    opens, the file is taken as it lies there, whole (`dropped`).
  //  - Any other file (a stylesheet, a picture, a file the document now
  //    names) is taken as it lies there; where no file of the document
  //    changed the document stays open, and its pages are set again.
  // `typed(path)` says of such a file that the document TYPE is read from
  // it: then the document is opened again as for a file of its own -- its
  // declarations are the parser's, and the page may have made things of
  // them.
  // What was changed here in files that did not change there is carried
  // over. Where the document is opened anew, what could be taken back
  // cannot any more. { taken, merged, overruled, dropped, failed, opened
  // }: paths, and whether the document was opened anew -- `failed` when
  // what lies there now is no document, or does not set (it stays as it
  // was).
  async take_in(paths, lay, had = () => null, typed = () => false) {
    const next = {}, back = {}, there = new Map(), taken = [], merged = [], overruled = [];
    const mine = [];
    let whole = false;
    for (let i = 0; i < this.paths.length; i++) mine.push(await this.core.file_bytes(i));
    for (const path of paths) {
      let lies;
      try { lies = await this.desk.read(path); } catch { continue; }
      const i = this.paths.indexOf(path);
      if (i < 0) {
        const has = had(path);
        if (has && same_bytes(has, lies)) continue;
        next[path] = lies;
        if (has) back[path] = has;
        taken.push(path);
        // (a file the document type is read from: the document is read again with it)
        if (typed(path)) whole = true;
        continue;
      }
      if (same_bytes(lies, this.lying[i])) continue;
      // (a file this document was to make, and another hand made one of
      // that name: that one is the file)
      if (this.lying[i] === null) { next[path] = lies; overruled.push(path); }
      else if (same_bytes(mine[i], this.lying[i]) || !await this.core.file_live(i)) next[path] = lies;
      else {
        const both = merge3(text_of(this.lying[i]), text_of(mine[i]), text_of(lies), 'theirs');
        next[path] = bytes_of(both.text, marked(lies));
        if (both.conflicts > 0) overruled.push(path);
        if (!same_bytes(next[path], lies)) merged.push(path);
      }
      there.set(path, lies);
      taken.push(path);
      whole = true;
    }
    if (taken.length === 0) return { taken, merged, overruled, dropped: [], failed: [], opened: false };
    if (whole) {
      // what was changed here and not there goes along; and the way back
      for (let i = 0; i < this.paths.length; i++) {
        const path = this.paths[i];
        if (!(path in next) && await this.#to_write(i, mine[i])) { next[path] = mine[i]; there.set(path, this.lying[i]); }
        if (path in next) back[path] = mine[i];
      }
    }
    const lying = new Map(this.paths.map((path, i) => [path, this.lying[i]]));
    const opened = async () => {
      await this.begin();
      this.paths.forEach((path, i) => { if (there.has(path)) this.lying[i] = there.get(path); });
    };
    if (await lay(next, whole)) {
      if (whole) await opened();
      return { taken, merged, overruled, dropped: [], failed: [], opened: whole };
    }
    // The two hands brought together are no document: each file both
    // changed as it lies there, whole.
    const dropped = merged.slice();
    if (dropped.length > 0) {
      for (const path of dropped) next[path] = there.get(path);
      if (await lay(next, whole)) {
        await opened();
        return { taken, merged: [], overruled, dropped, failed: [], opened: whole };
      }
    }
    // (no document, or none that sets: as it was, with what was changed here)
    await lay(back, whole);
    if (whole) {
      await this.begin();
      this.paths.forEach((path, i) => { if (lying.has(path)) this.lying[i] = lying.get(path); });
    }
    return { taken: [], merged: [], overruled: [], dropped: [], failed: taken, opened: whole };
  }

  // FILES OF THE DOCUMENT THAT ARE GONE FROM THE DIRECTORY (Watch.look):
  // the document has them, and they are made again when it is saved. The
  // paths that are the document's.
  async gone(paths) {
    const out = [];
    for (const path of paths) {
      const i = this.paths.indexOf(path);
      if (i < 0 || this.lying[i] === null || !await this.core.file_live(i)) continue;
      this.lying[i] = null;
      out.push(path);
    }
    return out;
  }
}
