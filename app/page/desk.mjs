// app/page/desk.mjs -- the directory behind the page (app/serve.scaly), and
// a document of it saved where it lies.
//
//   const desk = new Desk();                      // the server the page came from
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

// what is no text of a document, of a stylesheet or of what they read
const NOT_READ = /\.(pdf|rtf|fot|esis|zip|gz|tgz|wasm|o|a|dylib|so|exe|mp4|mov)$/i;

// whether a file of that name is one the page reads (Desk.files)
export const is_read = path => !NOT_READ.test(path);

export const same_bytes = (a, b) => {
  // (null: a file that is not there)
  if (a === null || b === null) return a === b;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
};

export class Desk {
  constructor(base = '') {
    this.base = base.replace(/\/$/, '');
  }

  #file(path) { return `${this.base}/file/${path.split('/').map(encodeURIComponent).join('/')}`; }

  async #asked(path) {
    const answer = await fetch(this.base + path, { cache: 'no-store' });
    if (!answer.ok) throw new Error(`${path}: ${answer.status}`);
    return answer.json();
  }

  // what the server was started with: { document, stylesheet, declaration,
  // dictionaries } -- the last the languages it has dictionaries for
  config() { return this.#asked('/config'); }

  // the files of the directory: [[path, bytes, when it was written (ms)], ...]
  tree() { return this.#asked('/tree'); }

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
      const answer = await fetch(`${this.base}/pdf/${document.split('/').map(encodeURIComponent).join('/')}?at=${at}`,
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

  // a file written; true when it is
  async write(path, bytes) {
    const answer = await fetch(this.#file(path), { method: 'PUT', headers: { 'X-Dazy': '1', 'Content-Type': 'application/octet-stream' }, body: bytes });
    return answer.status === 204;
  }

  // a file that is not there made, with the directories above it -- what
  // a part of a document is written into that became a file of its own;
  // true when it is, false also where there is such a file
  async make(path, bytes) {
    const answer = await fetch(`${this.base}/new/${path.split('/').map(encodeURIComponent).join('/')}`,
      { method: 'PUT', headers: { 'X-Dazy': '1', 'Content-Type': 'application/octet-stream' }, body: bytes });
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
  async renew() {
    const lay = new Map([...this.left, ...this.paths.map((path, i) => [path, this.lying[i]])]);
    const paths = [], lying = [];
    const count = await this.core.file_count();
    for (let i = 0; i < count; i++) {
      const path = this.#path(await this.core.file_path(i));
      paths.push(path);
      lying.push(lay.get(path) ?? null);
      lay.delete(path);
    }
    this.left = new Map([...lay].filter(([, bytes]) => bytes !== null));
    this.paths = paths;
    this.lying = lying;
  }

  // the paths of the files that would be written
  async changed() {
    const out = [];
    for (let i = 0; i < this.paths.length; i++)
      if (this.lying[i] === null || !same_bytes(await this.core.file_bytes(i), this.lying[i])) out.push(this.paths[i]);
    return out;
  }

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
      if (same_bytes(now, this.lying[i])) continue;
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
  //  - Lines both changed are a conflict: nothing is taken in then, the
  //    document stays as it is, and the file is not written over (`save`).
  //  - Any other file (a stylesheet, a picture, a file the document now
  //    names) is taken as it lies there; where no file of the document
  //    changed the document stays open, and its pages are set again.
  // What was changed here in files that did not change there is carried
  // over. Where the document is opened anew, what could be taken back
  // cannot any more. { taken, merged, conflicts, failed, opened }: paths,
  // and whether the document was opened anew -- `failed` when what lies
  // there now is no document, or does not set (it stays as it was).
  async take_in(paths, lay, had = () => null) {
    const next = {}, back = {}, there = new Map(), taken = [], merged = [], conflicts = [];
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
        continue;
      }
      if (same_bytes(lies, this.lying[i])) continue;
      // (a file this document is to make, and another hand made one of
      // that name: neither gives way)
      if (this.lying[i] === null) { conflicts.push(path); continue; }
      if (same_bytes(mine[i], this.lying[i])) next[path] = lies;
      else {
        const both = merge3(text_of(this.lying[i]), text_of(mine[i]), text_of(lies));
        if (both.conflicts > 0) { conflicts.push(path); continue; }
        next[path] = bytes_of(both.text, marked(lies));
        merged.push(path);
      }
      there.set(path, lies);
      taken.push(path);
      whole = true;
    }
    if (conflicts.length > 0) return { taken: [], merged: [], conflicts, failed: [], opened: false };
    if (taken.length === 0) return { taken, merged, conflicts, failed: [], opened: false };
    if (whole) {
      // what was changed here and not there goes along; and the way back
      for (let i = 0; i < this.paths.length; i++) {
        const path = this.paths[i];
        if (!(path in next) && !same_bytes(mine[i], this.lying[i])) { next[path] = mine[i]; there.set(path, this.lying[i]); }
        if (path in next) back[path] = mine[i];
      }
    }
    const lying = new Map(this.paths.map((path, i) => [path, this.lying[i]]));
    if (!await lay(next, whole)) {
      // (no document, or none that sets: as it was, with what was changed here)
      await lay(back, whole);
      if (whole) {
        await this.begin();
        this.paths.forEach((path, i) => { if (lying.has(path)) this.lying[i] = lying.get(path); });
      }
      return { taken: [], merged: [], conflicts: [], failed: taken, opened: whole };
    }
    if (whole) {
      await this.begin();
      this.paths.forEach((path, i) => { if (there.has(path)) this.lying[i] = there.get(path); });
    }
    return { taken, merged, conflicts, failed: [], opened: whole };
  }
}
