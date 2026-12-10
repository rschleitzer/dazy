// app/page/desk.mjs -- the directory behind the page (app/serve.scaly), and
// a document of it saved where it lies.
//
//   const desk = new Desk();                      // the server the page came from
//   const { files } = await desk.files();         // what a document may need, by '/work/<path>'
//   ... a Core and an Engine over those files, the document opened ...
//   const texts = new Texts(core, desk);
//   await texts.begin();                          // false: the files are not held (texts.why)
//   await texts.save();                           // { written, moved, failed }: paths
//
// Knows no page: the tests hold it under node against a server.

// what is no text of a document, of a stylesheet or of what they read
const NOT_READ = /\.(pdf|rtf|fot|esis|zip|gz|tgz|wasm|o|a|dylib|so|exe|mp4|mov)$/i;

export const same_bytes = (a, b) => {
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

  // the files of the directory: [[path, bytes], ...]
  tree() { return this.#asked('/tree'); }

  // a file, as its bytes
  async read(path) {
    // (never a copy the browser kept: the file as it lies there now)
    const answer = await fetch(this.#file(path), { cache: 'no-store' });
    if (!answer.ok) throw new Error(`${path}: ${answer.status}`);
    return new Uint8Array(await answer.arrayBuffer());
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

// The files of the document a core has open, as they lie in the
// directory: what the core would write of each is held against what lies
// there, and written when it is another.
export class Texts {
  constructor(core, desk, { work = '/work' } = {}) {
    this.core = core;
    this.desk = desk;
    this.work = work;
    this.held = false;
    this.why = null;
    this.paths = [];
    // the bytes of every file as they lie in the directory, as far as
    // this page knows: as they were read, then as they were last written
    this.lying = [];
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

  // the paths of the files that would be written
  async changed() {
    const out = [];
    for (let i = 0; i < this.paths.length; i++)
      if (!same_bytes(await this.core.file_bytes(i), this.lying[i])) out.push(this.paths[i]);
    return out;
  }

  // Every file that is another than it lies there is written. But a file
  // that is no longer what this page read or wrote -- another hand wrote
  // it -- is left alone: `moved`. { written, moved, failed }: paths.
  async save() {
    const written = [], moved = [], failed = [];
    for (let i = 0; i < this.paths.length; i++) {
      const now = await this.core.file_bytes(i);
      if (same_bytes(now, this.lying[i])) continue;
      const path = this.paths[i];
      let there;
      try { there = await this.desk.read(path); } catch { failed.push(path); continue; }
      if (!same_bytes(there, this.lying[i])) { moved.push(path); continue; }
      if (await this.desk.write(path, now)) {
        this.lying[i] = now;
        written.push(path);
      } else failed.push(path);
    }
    return { written, moved, failed };
  }
}
