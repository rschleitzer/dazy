// app/page/outfit.mjs -- the outfit for DocBook in the directory a page
// works in: the copy a book keeps of what it is read, set and edited with
// (docbook/outfit.py writes one: the document type, the SGML declaration,
// the catalogue, the stylesheets, the hints), known by its stamp
// (`dazy.outfit`: its version and every file with the SHA-256 of its
// text), held against the outfit this page was built with.
//
//   const outfit = new Outfit(desk);                 // the page's own under outfit/docbook/
//   const own = await outfit.own();                  // { version, date, files } -- null: built without one
//   const copies = await outfit.copies(tree);        // [{ at, version, date, files }]: the stamps in the directory
//   const copy = Outfit.nearest(copies, 'book.xml'); // the one a document is set with, by where it lies
//   const state = await outfit.state(copy.at);       // { version, date, changed, has, newer, older }
//   const done = await outfit.lay(copy.at);          // the page's own written there: { done, ... }
//   const book = await outfit.begin();               // an empty book: docbook/ and book.xml
//
// THE BOOK IS SET WITH ITS COPY, whatever this page has: the page that is
// edited stays the page that is printed. The page SAYS when it has a newer
// outfit, and writes it only when it is asked to (`lay`) -- never over a
// copy that was changed: what a book wants otherwise stands in a
// stylesheet of its own over dsssl/dazy.dsl, and a copy that differs from
// what its stamp says is somebody's work.
//
// Knows no page: the tests hold it under node against a server.

export const STAMP = 'dazy.outfit';
const NAME = 'DocBook';

// a stamp read: { version, date, files: { name: digest } }; null for what is none
export function stamp_of(text) {
  if (typeof text !== 'string') return null;
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  if (lines[0].trim() !== `dazy outfit: ${NAME}`) return null;
  const stamp = { version: 0, date: '', files: {} };
  for (const line of lines.slice(1)) {
    const entry = /^([0-9a-f]{64}) {2}(\S.*)$/.exec(line);
    if (entry) stamp.files[entry[2]] = entry[1];
    else if (/^version: \d+$/.test(line)) stamp.version = Number(line.slice(9));
    else if (line.startsWith('date: ')) stamp.date = line.slice(6).trim();
  }
  return stamp.version > 0 ? stamp : null;
}

// the SHA-256 of a text, a line end of two characters counted as one (a
// checkout that converts line ends has not changed a file)
export async function digest_of(bytes) {
  let plain = bytes;
  if (bytes.includes(13)) {
    plain = new Uint8Array(bytes.length);
    let n = 0;
    for (let i = 0; i < bytes.length; i++) if (!(bytes[i] === 13 && bytes[i + 1] === 10)) plain[n++] = bytes[i];
    plain = plain.subarray(0, n);
  }
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', plain));
  return Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('');
}

const same = (a, b) => a.length === b.length && a.every((byte, i) => byte === b[i]);
const under = (at, name) => (at ? `${at}/${name}` : name);
const above = path => path.slice(0, Math.max(0, path.lastIndexOf('/')));
const decoded = bytes => new TextDecoder().decode(bytes);

// an empty book, for a document type named by its public identifier and
// by where it lies from the document
const book_of = (public_id, dtd) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE book PUBLIC "${public_id}" "${dtd}">
<book xmlns="http://docbook.org/ns/docbook" version="5.2">
  <title></title>
  <chapter>
    <title></title>
    <para></para>
  </chapter>
</book>
`;

export class Outfit {
  // `desk`: the directory (Desk); `own`: where the page has its outfit,
  // from where the page itself lies
  constructor(desk, { own = 'outfit/docbook' } = {}) {
    this.desk = desk;
    this.base = `${desk.base}/${own}`;
    this.mine = undefined;
  }

  // a file of the page's own outfit (null: it has none of that name)
  async #own_file(name) {
    const answer = await fetch(`${this.base}/${name.split('/').map(encodeURIComponent).join('/')}`, { cache: 'no-store' });
    return answer.ok ? new Uint8Array(await answer.arrayBuffer()) : null;
  }

  // a file of the directory as it lies there now (null: none)
  async #lying(path) {
    try { return await this.desk.read(path); } catch { return null; }
  }

  // THE OUTFIT THIS PAGE HAS: its stamp. null where the page was built
  // without one -- then nothing is said and nothing is written.
  async own() {
    if (this.mine === undefined) {
      const bytes = await this.#own_file(STAMP);
      this.mine = bytes ? stamp_of(decoded(bytes)) : null;
    }
    return this.mine;
  }

  // THE COPIES IN THE DIRECTORY: every stamp of its files (`tree`: what
  // Desk.tree gives), [{ at, version, date, files }] -- `at` the directory
  // the copy lies in, from the top of the one that is open ('' for the top)
  async copies(tree = null) {
    const out = [];
    for (const [path] of tree ?? await this.desk.tree()) {
      if (path !== STAMP && !path.endsWith('/' + STAMP)) continue;
      const bytes = await this.#lying(path);
      const stamp = bytes ? stamp_of(decoded(bytes)) : null;
      if (stamp) out.push({ at: above(path), ...stamp });
    }
    return out.sort((a, b) => a.at.localeCompare(b.at));
  }

  // a file of a copy, from the top of the directory
  static file(copy, name) { return under(copy.at, name); }

  // why `lay` or `begin` did not do it, in words
  static why(result) {
    const names = (result.names ?? []).join(', ');
    return result.why === 'changed' ? `the copy was changed (${names}), and a changed copy is not written over`
      : result.why === 'newer' ? 'the copy there is newer than the outfit this dazy has'
        : result.why === 'others' ? `${names} ${result.names.length === 1 ? 'lies' : 'lie'} there and ${result.names.length === 1 ? 'is' : 'are'} no copy of the outfit: not written over`
          : result.why === 'there' ? `${result.name} lies there already`
            : result.why === 'none' ? 'this dazy was built without the outfit'
              : `the server did not write ${names}`;
  }

  // THE COPY A DOCUMENT IS SET WITH, by where the two lie: the copy
  // beside the document or beside a directory the document is in, the
  // nearest of several; of two that are as near, none. Without a document,
  // the only copy there is. (null: none.)
  static nearest(copies, document = '') {
    if (!document) return copies.length === 1 ? copies[0] : null;
    const where = above(document);
    let best = null, depth = -1, tie = false;
    for (const copy of copies) {
      const beside = above(copy.at);
      if (!(beside === '' || where === beside || where.startsWith(beside + '/'))) continue;
      const d = beside === '' ? 0 : beside.split('/').length;
      if (d > depth) { best = copy; depth = d; tie = false; } else if (d === depth) tie = true;
    }
    return tie ? null : best;
  }

  // The files of the copies that are no stylesheets a page is set with:
  // what a copy's dsssl/dazy.dsl and dsssl/html.dsl are made of, html.dsl
  // itself -- it makes HTML, no pages --, and what is no stylesheet at
  // all. A page that offers the stylesheets of a directory leaves them
  // out.
  async parts(copies) {
    const out = new Set();
    for (const copy of copies) {
      const named = new Set(['dsssl/html.dsl']);
      for (const sheet of ['dsssl/dazy.dsl', 'dsssl/html.dsl']) {
        const main = await this.#lying(under(copy.at, sheet));
        if (main) for (const [, file] of decoded(main).matchAll(/<!ENTITY\s+\S+\s+SYSTEM\s+"([^"]+)"\s*>/g)) named.add('dsssl/' + file);
      }
      for (const name of Object.keys(copy.files)) if (named.has(name)) out.add(under(copy.at, name));
    }
    return out;
  }

  // WHAT A COPY IS: { at, version, date, changed, has, newer, older } --
  // `changed`: the files that do not lie there as its stamp says (gone
  // ones too; one that is what this page's outfit has is none: a copy half
  // written is not a changed one), `has`: the version this page has (0:
  // none), `newer`: this page has a newer one, `older`: an older one.
  // `lying(path)`: the bytes of a file of the directory, null for none
  // (default: read from the directory now). null: no copy at `at`.
  async state(at, lying = null) {
    const read = lying ?? (path => this.#lying(path));
    const text = await read(under(at, STAMP));
    const stamp = text ? stamp_of(decoded(text)) : null;
    if (!stamp) return null;
    const own = await this.own();
    const changed = [];
    for (const name of Object.keys(stamp.files).sort()) {
      const bytes = await read(under(at, name));
      const had = bytes ? await digest_of(bytes) : null;
      if (had !== stamp.files[name] && (had === null || !own || had !== own.files[name])) changed.push(name);
    }
    const has = own ? own.version : 0;
    return { at, version: stamp.version, date: stamp.date, changed, has, newer: has > stamp.version, older: has > 0 && has < stamp.version };
  }

  // THE PAGE'S OUTFIT WRITTEN INTO THE DIRECTORY, at `at`: where no copy
  // is, and in the place of an older copy that is unchanged. On demand
  // only -- the page calls it for a button. { done, version, written,
  // left, why, names }:
  //   done     the directory has the page's outfit there now
  //   written  the files written or made (with the stamp, which is last)
  //   left     files the older copy had and this outfit has not: they
  //            stay, and are the copy's no longer
  //   why      where it is not done: 'none' (the page has no outfit),
  //            'changed' (the copy was changed: `names`), 'newer' (the
  //            copy is newer than the page's), 'others' (no copy, and
  //            files of these names that are others: `names`), 'failed'
  //            (the server did not write: `names`)
  async lay(at) {
    const own = await this.own();
    if (!own) return { done: false, why: 'none', names: [] };
    const tree = new Set((await this.desk.tree()).map(([path]) => path));
    const state = tree.has(under(at, STAMP)) ? await this.state(at) : null;
    const version = own.version;
    if (state && state.changed.length > 0) return { done: false, why: 'changed', names: state.changed, version };
    if (state && state.older) return { done: false, why: 'newer', names: [], version };
    // the files of the page's outfit, each as it is to lie there
    const data = {};
    for (const name of Object.keys(own.files)) {
      data[name] = await this.#own_file(name);
      if (!data[name] || await digest_of(data[name]) !== own.files[name]) return { done: false, why: 'none', names: [name], version };
    }
    const there = {};
    for (const name of Object.keys(own.files)) there[name] = tree.has(under(at, name)) ? await this.#lying(under(at, name)) : null;
    if (!state) {
      // (no copy there: nothing that lies there is written over)
      const others = Object.keys(own.files).filter(name => there[name] && !same(there[name], data[name])).sort();
      if (others.length > 0) return { done: false, why: 'others', names: others, version };
    }
    // (what the older copy had: its stamp, before it is written over)
    const lies = tree.has(under(at, STAMP)) ? await this.#lying(under(at, STAMP)) : null;
    const was = state && lies ? stamp_of(decoded(lies)) : null;
    const written = [], failed = [];
    for (const name of Object.keys(own.files).sort()) {
      if (there[name] && same(there[name], data[name])) continue;
      const ok = there[name] ? await this.desk.write(under(at, name), data[name]) : await this.desk.make(under(at, name), data[name]);
      (ok ? written : failed).push(name);
    }
    if (failed.length > 0) return { done: false, why: 'failed', names: failed, written, version };
    // the stamp last: a copy half written is known by the old one
    const stamp = await this.#own_file(STAMP);
    if (!lies || !same(lies, stamp)) {
      if (!(lies ? await this.desk.write(under(at, STAMP), stamp) : await this.desk.make(under(at, STAMP), stamp))) return { done: false, why: 'failed', names: [STAMP], written, version };
      written.push(STAMP);
    }
    return { done: true, version, written, left: Object.keys(was?.files ?? {}).filter(name => !(name in own.files)).sort() };
  }

  // AN EMPTY BOOK BEGUN: the outfit at `at` (laid where no copy is; a
  // copy that is there is the one the book gets) and a document `name`
  // that names its document type there -- a book of one chapter of one
  // paragraph, with nothing in them. Only where no file of that name
  // lies. { done, name, at, laid, why }: `why` as `lay` says it, or
  // 'there' (a file of that name lies there).
  async begin(at = 'docbook', name = 'book.xml') {
    const tree = new Set((await this.desk.tree()).map(([path]) => path));
    if (tree.has(name)) return { done: false, why: 'there', name, at };
    let laid = null;
    if (!tree.has(under(at, STAMP))) {
      laid = await this.lay(at);
      if (!laid.done) return { done: false, why: laid.why, names: laid.names, name, at };
    }
    // (the document type as the copy's catalogue names it)
    const catalog = await this.#lying(under(at, 'catalog'));
    const named = catalog ? /^PUBLIC\s+"([^"]+)"\s+"dazy\.dtd"/m.exec(decoded(catalog)) : null;
    if (!named) return { done: false, why: 'failed', names: [under(at, 'catalog')], name, at };
    // (from where the document lies to where the copy does)
    const from = above(name) === '' ? [] : above(name).split('/'), to = under(at, 'dazy.dtd').split('/');
    while (from.length > 0 && to.length > 1 && from[0] === to[0]) { from.shift(); to.shift(); }
    const dtd = [...from.map(() => '..'), ...to].join('/');
    if (!await this.desk.make(name, new TextEncoder().encode(book_of(named[1], dtd)))) return { done: false, why: 'failed', names: [name], name, at };
    return { done: true, name, at, laid };
  }
}
