// The document of an editor, kept by a page: web/core.scaly built as a
// library (web/build.sh writes core.wasm) and held in one instance by the
// standard library's library.mjs.
//
//   import { MemoryFiles } from './wasi.mjs';
//   import { Core } from './core.mjs';
//   const files = new MemoryFiles({ '/work/xml.dcl': declaration, '/work/letter.xml': text });
//   const core = new Core(module, { cwd: '/work', files });
//   const { status, messages } = await core.open('letter.xml', { declaration: 'xml.dcl' });
//   await core.replace_text(holder, at, at, 'a')      // true: taken
//   await core.xml()                                   // the document as it stands
//
// One document is open at a time. Nodes are numbers; -1 is "none". A place
// is a holder (the document, an element) and an offset in the units of its
// content: a character of its own texts counts one, a child element one.
//
// A step answers true when it was taken and false when it was refused;
// `refusal()` says why. Its last argument is who asks: the user (the
// default), who is kept out of what the rules protect, or the host
// (`true`).
//
// A call that ends the library -- a trap, a panic -- throws: the instance is
// gone and the document with it.
import { MemoryFiles } from './wasi.mjs';
import { Library } from './library.mjs';

// why a step was refused (`refusal().reason`), and what was not valid
// (`refusal().detail` of INVALID)
export const REFUSED = { NODE: 1, RANGE: 2, ATTACHED: 3, INSIDE: 4, NAME: 5, SIBLING: 6, STEP: 7, INVALID: 8, PROTECTED: 9, CELL: 10 };
export const INVALID = { ROOT: 1, UNDECLARED: 2, CONTENT: 3, ATTRIBUTE: 4, VALUE: 5, REQUIRED: 6, ID: 7, IDREF: 8 };
// the kinds of node
export const KIND = { DOCUMENT: 0, ELEMENT: 1, TEXT: 2, FRAGMENT: 3 };
// what a rule makes of an element
export const LOCKED = 1, ATOMIC = 2, FREE = 0;

// the lines Document `declared` writes
function declared_lines(said) {
  return said.split('\n').filter(line => line).map(line => {
    const [name, flags, tokens] = line.split('\t');
    return { name, required: flags.includes('R'), fixed: flags.includes('F'), id: flags.includes('I'), refers: flags.includes('X'), tokens: tokens ? tokens.split(' ') : null };
  });
}

export class Core {
  constructor(module, { env = {}, cwd = '/', files = new MemoryFiles() } = {}) {
    this.files = files;
    this.library = new Library(module, { name: 'dazy', env, cwd, files });
  }

  // the bytes of the library's memory in use, 0 without an instance
  memory_bytes() {
    return this.library.memory_bytes();
  }

  // ONE QUESTION AFTER THE OTHER. An answer that takes more than one call
  // (a text: where it lies, then how long it is; a step, then what it
  // crossed) is one thing, whoever else asks meanwhile: what is asked
  // waits its turn here.
  #turn = Promise.resolve();
  #one(asked) {
    const answer = this.#turn.then(asked);
    this.#turn = answer.catch(() => {});
    return answer;
  }

  // a call of the library; `texts` are laid into its memory for the call,
  // each as its address and its length behind `numbers`
  async #call(routine, numbers = [], texts = []) {
    await this.library.ready();
    const laid = texts.flatMap(t => { const p = this.library.put(t); return [p.at, p.length]; });
    const { value, status, stderr } = await this.library.call(routine, ...numbers, ...laid);
    if (status !== 0) throw new Error(`${routine} ended the library: ${status}${stderr ? '\n' + stderr : ''}`);
    return value;
  }

  // a routine that answers a number
  #ask(routine, numbers = [], texts = []) {
    return this.#one(() => this.#call(routine, numbers, texts));
  }

  // what the call before said, as text
  async #text() {
    const at = await this.#call('dazy_said');
    return this.library.text(at, await this.#call('dazy_length'));
  }

  // a routine that answers text
  #said(routine, numbers = [], texts = []) {
    return this.#one(async () => {
      const at = await this.#call(routine, numbers, texts);
      return this.library.text(at, await this.#call('dazy_length'));
    });
  }

  // Opens the document at `path` (a file of `files`): `declaration` the SGML
  // declaration read before it ('' for none; for XML the file xml.dcl),
  // `encoding` how its bytes are read ('XML': as its XML declaration says).
  // status 0: open. 1: the parser had something to say (`messages`), 2: no
  // DTD, 3: no document element, 4: not valid. A document that was open is
  // closed either way.
  open(path, { declaration = '', encoding = 'XML' } = {}) {
    return this.#one(async () => {
      await this.library.ready();
      const d = this.library.put(declaration), e = this.library.put(encoding), p = this.library.put(path);
      const { value, status, stderr } = await this.library.call('dazy_open', d.at, d.length, e.at, e.length, p.at, p.length);
      if (status !== 0) throw new Error(`dazy_open ended the library: ${status}${stderr ? '\n' + stderr : ''}`);
      return { status: value, messages: stderr };
    });
  }
  async close() { await this.#ask('dazy_close'); }

  // ---- the document, read ----
  count() { return this.#ask('dazy_count'); }
  kind(node) { return this.#ask('dazy_kind', [node]); }
  parent(node) { return this.#ask('dazy_parent', [node]); }
  first(node) { return this.#ask('dazy_first', [node]); }
  next(node) { return this.#ask('dazy_next', [node]); }
  units(node) { return this.#ask('dazy_units', [node]); }
  characters(node) { return this.#ask('dazy_characters', [node]); }
  offset(node) { return this.#ask('dazy_offset', [node]); }
  async in_document(node) { return await this.#ask('dazy_in_document', [node]) === 1; }
  name(node) { return this.#said('dazy_name', [node]); }
  text(node) { return this.#said('dazy_text', [node]); }
  // an element's own characters: those of its texts, not of its child elements
  own_text(node) { return this.#said('dazy_own_text', [node]); }
  // a node as XML; without one, the document
  xml(node = 0) { return this.#said('dazy_xml', [node]); }
  // ---- the files ----
  // Why the files the document was read from are not held, 0 if they are:
  // then the document is written as those files (`file`), else as `xml()`
  // says it. `at`: where a file and the document parted.
  async source() {
    const why = await this.#ask('dazy_source');
    return why === 0 ? { held: true, why } : { held: false, why, file: await this.#ask('dazy_source_file'), at: await this.#ask('dazy_source_at') };
  }
  // how many files the document was read from: its own, file 0, and those
  // of its entities; 0 if they are not held
  file_count() { return this.#ask('dazy_files'); }
  // the path a file was read from
  file_path(file) { return this.#said('dazy_file_path', [file]); }
  // a file as it is to be written for the document as it stands
  file(file = 0) { return this.#said('dazy_file', [file]); }
  async file_changed(file) { return await this.#ask('dazy_file_changed', [file]) === 1; }
  // A number that is another when a file may be written otherwise than
  // when it was last asked -- so a file is written again (`file_bytes`:
  // from the whole tree) only where a step was written into it: a book is
  // fifty files, and a key is in one of them. Without a file: when any
  // file may. It says more than there is (a step that moves an element
  // which is a file says every file), never less.
  touched(file = -1) { return this.#ask('dazy_touched', [file]); }
  // A FILE THAT IS ONE ELEMENT -- a chapter in a file of its own -- goes
  // where its element goes. The file an element is: its number, -1 for
  // an element that is none.
  file_of(node) { return this.#ask('dazy_file_of', [node]); }
  // a file as it is named from where the document lies
  file_name(file) { return this.#said('dazy_file_name', [file]); }
  // An element becomes a file of its own, `name` from where the document
  // lies ('chapters/intro.xml'): a reference stands in its place and the
  // document's own file declares it. No step of the document -- nothing
  // takes it back but `file_join`. The files are counted anew after it.
  // 0 done, else why not: 1 no element that can be a file, 2 the files
  // are not held, 3 it is a file already, 4 no name of a file there, 5
  // there is such a file, 6 the files written so are not the document.
  file_split(node, name) { return this.#ask('dazy_file_split', [node], [name]); }
  // A file of the document stops being one: what it holds is written
  // where the reference to it stood, and the file lies where it lay.
  file_join(file) { return this.#ask('dazy_file_join', [file]); }
  // A file of the document is named anew, from where the document lies:
  // its declaration says so, and the library has it under that name. What
  // lies under the old name is the host's to move. 0 done; 7 it is not
  // declared in the document's own file; else as `file_split`.
  file_rename(file, name) { return this.#ask('dazy_file_rename', [file], [name]); }
  // Whether a file is of the document as it stands: the reference to it
  // is written. A file whose element was taken out with the reference to
  // it is not -- it lies where it lay, and is not to be written.
  async file_live(file) { return await this.#ask('dazy_file_live', [file]) === 1; }
  // the file that begins before an element, where one does; -1 for none
  file_begins(node) { return this.#ask('dazy_file_begins', [node]); }
  // A FILE THAT LIES THERE BECOMES A PART OF THE DOCUMENT at a place
  // between elements (unit `at` of `holder`). The library has not what the
  // file holds, so this is no step of the document: { why: 0, files } says
  // the files as they would be with the reference to it ({ path: text }),
  // for a host to lay before a parser and open the document anew -- which
  // says whether the document takes what the file holds there. Else why
  // not: 8 there is no such file, 3 it is a part of the document, and as
  // `file_split`.
  file_include(holder, at, name) {
    return this.#one(async () => {
      const why = await this.#call('dazy_file_include', [holder, at], [name]);
      if (why !== 0) return { why, files: {} };
      const said = await this.#call('dazy_file_included');
      const parts = this.library.text(said, await this.#call('dazy_length')).split('\x01'), files = {};
      for (let i = 0; i + 1 < parts.length; i += 2) files[parts[i]] = parts[i + 1];
      return { why, files };
    });
  }
  // ... as the bytes a file is written with (a text made of them and
  // written again has lost a byte order mark)
  file_bytes(file = 0) {
    return this.#one(async () => {
      const at = await this.#call('dazy_file', [file]);
      return this.library.bytes(at, await this.#call('dazy_length')).slice();
    });
  }
  // ... and with them whether the file is of the document as it stands
  // (`file_live`), from the one writing: { bytes, live }
  file_written(file = 0) {
    return this.#one(async () => {
      const at = await this.#call('dazy_file', [file]);
      const bytes = this.library.bytes(at, await this.#call('dazy_length')).slice();
      const live = await this.#call('dazy_file_was_live', [file]);
      return { bytes, live: live < 0 ? await this.#call('dazy_file_live', [file]) === 1 : live === 1 };
    });
  }
  // the value of an attribute, null for an element without it
  attribute(node, name) {
    // (the value is what that call said)
    return this.#one(async () => await this.#call('dazy_attribute', [node], [name]) === 1 ? this.#text() : null);
  }

  // ---- islands ----
  // elements of this name are islands: parts of the document that are
  // written as texts of their own
  island(name) { return this.#ask('dazy_island', [], [name]); }
  // the place in a slot to the beginning (or the end) of the island it is
  // in; false outside of an island
  async island_edge(slot, end) { return await this.#ask('dazy_island_edge', [slot, end ? 1 : 0]) === 1; }

  // ---- spelling ----
  // Reads a dictionary from two of `files`: the rules (.aff) and the words
  // (.dic), as the free spelling dictionaries are written -- for a
  // `language` ('de', 'en-US'), or with '' for whatever is in no other
  // dictionary's language. 0: read; 1 its encoding, 2 the way its flags are
  // written is not read here, 3 its flags are numbered sets, 4 no word in
  // it. One read before for that language is given up. The dictionaries
  // stay when a document is closed; each has a number, in the order they
  // were first read (0, 1, ...).
  spell_load(rules, words, language = '') { return this.#ask('dazy_spell_load', [], [rules, words, language]); }
  // how many dictionaries are read
  spell_count() { return this.#ask('dazy_spell_count'); }
  // how many words one has (-2: no such dictionary)
  spell_words(dictionary = 0) { return this.#ask('dazy_spell_words', [dictionary]); }
  // what its rules ask that is not understood here (the names of the lines)
  async spell_unknown(dictionary = 0) { return (await this.#said('dazy_spell_unknown', [dictionary])).split('\n').filter(name => name !== ''); }
  // whether a word is spelled as a dictionary has it
  async spell_check(word, dictionary = 0) { return await this.#ask('dazy_spell_check', [dictionary], [word]) === 1; }
  // What the open document says of its languages (told anew for every
  // document that is opened): an attribute of this name says what language
  // a part is in (`xml:lang`) ...
  spell_language_attribute(name) { return this.#ask('dazy_spell_language_attribute', [], [name]); }
  // ... what says none is in this language ...
  spell_language(name) { return this.#ask('dazy_spell_language', [], [name]); }
  // ... and the text of elements of this name is not looked at
  spell_skip(name) { return this.#ask('dazy_spell_skip', [], [name]); }
  // What is written as no word of a language is, is not looked at:
  // 'capitals' a word all in capitals (DTD), 'mixed' one with a capital
  // behind a small letter (DocBook, lineWidth). (What has a digit or an
  // underscore never is.)
  // ... and 'addresses': an address written out (a word with "://" behind
  // it, and what follows up to the next white space).
  spell_ignore(how) { return this.#ask('dazy_spell_ignore', [{ capitals: 1, mixed: 2, addresses: 3 }[how] ?? 0]); }
  // A word does not reach over the tags of elements of this name: what
  // stands before one and what it begins with are two words, though no
  // white space parts them (an index term that is shown in its line).
  spell_apart(name) { return this.#ask('dazy_spell_apart', [], [name]); }

  // The words of the open document that are not spelled as the dictionary
  // of their language has them: [{ from: { holder, at }, to: { holder, at },
  // dictionary, first, last }] -- the places before a word's first
  // character and behind its last, the number of the dictionary, and the
  // edges that show the word on a page: { element, own } of its first and
  // of its last character (null where there is none). A text in a language
  // no dictionary is for is not looked at: the dictionary whose language
  // is the text's, else one that is the same up to the first hyphen, else
  // the one for any language; a text that says no language is held against
  // the first.
  async spell_wrong() {
    const said = await this.#said('dazy_spell_wrong');
    return said.split('\n').filter(line => line !== '').map(line => {
      const [fh, fa, th, ta, dictionary, e1, o1, e2, o2] = line.split(' ').map(Number);
      return { from: { holder: fh, at: fa }, to: { holder: th, at: ta }, dictionary,
        first: e1 < 0 ? null : { element: e1, own: o1 }, last: e2 < 0 ? null : { element: e2, own: o2 } };
    });
  }
  // the words that might be meant by one that is wrong, the likeliest first
  async spell_suggest(word, dictionary = 0) { return (await this.#said('dazy_spell_suggest', [dictionary], [word])).split('\n').filter(w => w !== ''); }
  // a word of the user's: right from now on, in every dictionary
  async spell_add(word) { return await this.#ask('dazy_spell_add', [], [word]) === 1; }

  // ---- steps ----
  async #step(routine, host, numbers, texts = []) {
    return await this.#ask(routine, [host ? 1 : 0, ...numbers], texts) === 1;
  }
  // the units from..to of a holder become the text: typing (from = to),
  // deleting (''), typing over
  replace_text(holder, from, to, text, host = false) { return this.#step('dazy_replace_text', host, [holder, from, to], [text]); }
  // an element without content and attributes comes in
  insert_element(holder, at, name, host = false) { return this.#step('dazy_insert_element', host, [holder, at], [name]); }
  // the content of an element from `at` on becomes that of a new element of
  // its name behind it
  split(element, at, host = false) { return this.#step('dazy_split', host, [element, at]); }
  // an element and the next one, of its name, become one
  join(element, host = false) { return this.#step('dazy_join', host, [element]); }
  // the units from..to of a holder go into a new element of that name
  wrap(holder, from, to, name, host = false) { return this.#step('dazy_wrap', host, [holder, from, to], [name]); }
  // the content of an element takes its place
  unwrap(element, host = false) { return this.#step('dazy_unwrap', host, [element]); }
  set_attribute(element, name, value, host = false) { return this.#step('dazy_set_attribute', host, [element], [name, value]); }
  remove_attribute(element, name, host = false) { return this.#step('dazy_remove_attribute', host, [element], [name]); }
  // how many times something was refused since the document was opened:
  // asked before a command and after it, it says whether `refusal` is of
  // that command
  refusals() { return this.#ask('dazy_refused_count'); }
  // why the last step asked was refused, and the node that was in the way
  // (`missed`, of content a declaration does not allow: { how, name, takes }
  // -- how: 'element' not taken (its `name`), 'text' not taken, 'more'
  // must follow, 'nothing' is held; `takes`: what the declaration takes at
  // that place, names and 'text'. null for another reason.)
  async refusal() {
    const said = (await this.#said('dazy_refused_said')).split('\t');
    const missed = said.length < 3 ? null : { how: { e: 'element', t: 'text', m: 'more', n: 'nothing' }[said[0]] ?? '', name: said[1], takes: said[2].split(' ').filter(name => name) };
    return { reason: await this.#ask('dazy_refused_reason'), detail: await this.#ask('dazy_refused_detail'), node: await this.#ask('dazy_refused_node'), missed };
  }

  // ---- rules ----
  // Elements of that name ('' for any) with that attribute of that value
  // ('' for whatever attributes they have) are closed to the user: LOCKED,
  // nothing in them changes; ATOMIC, they come and go as a whole.
  async protect(kind, name, attribute = '', value = '') {
    return await this.#ask('dazy_protect', [kind], [name, attribute, value]) === 1;
  }

  // ... and the rule of exactly that name, attribute and value made
  // another kind -- FREE: taken away --, or laid where there is none yet:
  // for what is a whole only as long as the pages show nothing of it
  // (`protect` lays a rule behind the others, and the first one an element
  // meets is its rule).
  async protect_as(kind, name, attribute = '', value = '') {
    return await this.#ask('dazy_protect_as', [kind], [name, attribute, value]) === 1;
  }
  // the elements of a name in the order of the document: [{ index, span }]
  // -- `span`: how many elements it is with those in it
  async named(name) {
    return (await this.#said('dazy_named', [], [name])).split('\n').filter(line => line).map(line => { const [index, span] = line.split('\t').map(Number); return { index, span }; });
  }

  // ---- back and again ----
  // what was taken so far and what comes now are taken back apart
  async group() { await this.#ask('dazy_group'); }
  async can_undo() { return await this.#ask('dazy_can_undo') === 1; }
  async can_redo() { return await this.#ask('dazy_can_redo') === 1; }
  // the last group taken back, or taken again; how many steps that were
  undo() { return this.#ask('dazy_undo'); }
  redo() { return this.#ask('dazy_redo'); }
  // the last group of steps taken back AND NOT TO BE TAKEN AGAIN: how many
  // steps that were (a command that left what the stylesheet does not set)
  revoke() { return this.#ask('dazy_revoke'); }

  // ---- places ----
  // Keeps a place of the document in a slot (0 to 23) and carries it through
  // every step, taken, taken back or taken again. Where content comes in
  // exactly at the place it stays before it, or goes behind it with `behind`.
  async keep(slot, holder, at, behind = false) { return await this.#ask('dazy_keep', [slot, holder, at, behind ? 1 : 0]) === 1; }
  async forget(slot) { await this.#ask('dazy_forget', [slot]); }
  // where the place kept in a slot is now, null for none
  async kept(slot) {
    const holder = await this.#ask('dazy_kept_holder', [slot]);
    return holder < 0 ? null : { holder, at: await this.#ask('dazy_kept_at', [slot]) };
  }

  // WHAT CHANGED since `typed_begin`: null for nothing, 'more', or -- the
  // text of ONE run of an element's own characters (its text between two
  // of its child elements, or between one and an end of it) and nothing
  // else -- { element, from, count, text }: the element by its number in
  // the order of the document, the own characters of it before the run,
  // how many the run had before, and the run as it is now. What an engine
  // that keeps the pages it set is told, to set a key from them.
  typed() {
    return this.#one(async () => {
      const state = await this.#call('dazy_typed');
      if (state === 0) return null;
      if (state !== 1) return 'more';
      const element = await this.#call('dazy_typed_element'), from = await this.#call('dazy_typed_from'), count = await this.#call('dazy_typed_before');
      const at = await this.#call('dazy_typed_text');
      const text = this.library.text(at, await this.#call('dazy_length'));
      return element < 0 || from < 0 ? 'more' : { element, from, count, text };
    });
  }
  typed_begin() { return this.#ask('dazy_typed_begin'); }
  // ... and where it is more than that: null (nothing), 'more', or
  // { parent, at, was, now } -- the content of ONE element is another and
  // nothing else: `parent` that element (its number in the order of the
  // document), and from the element `at` on, `now` elements stand where
  // `was` stood; every other element is the one it was, in what it was
  // in. What an engine that keeps what it made of the document is told,
  // to set the changed one with it.
  changed() {
    return this.#one(async () => {
      const state = await this.#call('dazy_changed');
      if (state === 0) return null;
      if (state !== 1) return 'more';
      const parent = await this.#call('dazy_changed_element'), at = await this.#call('dazy_changed_at'), now = await this.#call('dazy_changed_now'), was = await this.#call('dazy_changed_was');
      return parent < 0 || at <= parent || now < 0 || was < 0 ? 'more' : { parent, at, was, now };
    });
  }

  // ---- origins ----
  // how many elements the document has
  elements() { return this.#ask('dazy_elements'); }
  // the node of the element with that index in the order of the document
  // (the engine's `--origins` name elements so), and the index of a node
  element_node(index) { return this.#ask('dazy_element_node', [index]); }
  element_index(node) { return this.#ask('dazy_element_index', [node]); }
  // the place in an element before its own character `own`, as an offset in
  // its content; a child element exactly there is behind the place, or
  // before it with `behind`
  own_place(element, own, behind = false) { return this.#ask('dazy_own_place', [element, own, behind ? 1 : 0]); }
  // how many own characters an element has before a place in its content
  own_before(element, at) { return this.#ask('dazy_own_before', [element, at]); }

  // ---- what shows a place ----
  // The unit of a holder's content that begins at an offset: { kind, node }
  // -- kind 2 a character (node: the text it is in), 1 a child element, -1
  // where the content ends.
  async unit(holder, at) {
    const kind = await this.#ask('dazy_unit', [holder, at]);
    return { kind, node: kind < 0 ? -1 : await this.#ask('dazy_unit_node') };
  }
  // The character edge that shows a place: of the character before it, or
  // with `after` of the one behind it. { kind, element, own, side } -- kind
  // 1: the edge of a character (element: its index in the order of the
  // document, own: the character among its own, side: 0 left, 1 right);
  // kind 2: an element without content; kind 0: the document ends there.
  async edge(holder, at, after) {
    const kind = await this.#ask('dazy_edge', [holder, at, after ? 1 : 0]);
    if (kind < 1) return { kind, element: -1, own: 0, side: 0 };
    return { kind, element: await this.#ask('dazy_edge_element'), own: await this.#ask('dazy_edge_own'), side: await this.#ask('dazy_edge_side') };
  }

  // ---- moving a place ----
  // elements of this name make paragraphs (the engine's page description
  // says for which elements one was made)
  async block(name) { await this.#ask('dazy_block', [], [name]); }
  // the text of elements of this name keeps its lines and its blanks (a
  // listing): everywhere else a run of white space -- the end of a line of
  // the file and the indentation of the next -- is found as the one space
  // a page sets it as
  async keeps_lines(name) { await this.#ask('dazy_keeps_lines', [], [name]); }
  // the element at an index of the order of the document makes a paragraph
  // (the engine marks those it set one for); true if it has no content
  async block_at(element) { return await this.#ask('dazy_block_at', [element]) === 1; }
  // ... and what the core says of it: 1 it has no content; 0 it has; 2 + an
  // index: it has content but takes no text itself, and the first place
  // for text in it is the element at that index, which has no content
  block_told(element) { return this.#ask('dazy_block_at', [element]); }
  // The place kept in a slot one step on: over a character, or with `word`
  // to the beginning of the next word (back: of the word before).
  // { moved, crossed } -- crossed the code of the character the first step
  // crossed, 0xFFFC for an element without content, 0x0A for the boundary
  // between two paragraphs.
  move(slot, forward, word = false) {
    return this.#one(async () => {
      const moved = await this.#call('dazy_move', [slot, forward ? 1 : 0, word ? 1 : 0]) === 1;
      return { moved, crossed: moved ? await this.#call('dazy_crossed') : -1 };
    });
  }
  // ... a step of one character that RESTS AT THE TAGS of the elements in
  // a line of text: into such an element or out of it and no further
  // (crossed: 0xFFFA, and no character)
  move_resting(slot, forward) {
    return this.#one(async () => {
      const moved = await this.#call('dazy_move_resting', [slot, forward ? 1 : 0]) === 1;
      return { moved, crossed: moved ? await this.#call('dazy_crossed') : -1 };
    });
  }
  // AN ELEMENT LAID EMPTY AT THE CARET for what is typed next, the caret in
  // it (with nothing selected; one that takes text and need hold nothing):
  // true if it was laid. While it is empty and nothing else was done it
  // goes again as if it had never come -- `hollow_drop`, and of itself
  // before the next group of steps begins.
  async hollow_lay(name, attributes = {}) {
    const lines = Object.entries(attributes).map(([n, v]) => `${n}\t${v}\n`).join('');
    return await this.#ask('dazy_hollow_lay', [], [name, lines]) === 1;
  }
  // that element as long as it is empty and nothing was done since, -1
  hollow() { return this.#ask('dazy_hollow'); }
  // it goes again: true if one went (the document is another)
  async hollow_drop() { return await this.#ask('dazy_hollow_drop') === 1; }
  // ---- marks of a KIND ----
  // Two marks may be one element, told apart by an attribute -- italic an
  // `emphasis`, bold an `emphasis` with a `role` --, and a text may have
  // both, one in the other. `mark`, `unmark` (`on` false) and `marked` for
  // the mark that is an element of the name with `attribute` at one of
  // `values` (the first is the one written); `values` [] is the mark that
  // is the element WITHOUT the attribute.
  async mark_as(name, attribute, values, on) { return await this.#ask('dazy_mark_as', [on ? 1 : 0], [name, attribute, values.join('\n')]) === 1; }
  async marked_as(name, attribute, values) { return await this.#ask('dazy_marked_as', [], [name, attribute, values.join('\n')]) === 1; }
  // THE PLACE FOR WHAT IS TYPED NEXT, MADE REAL (with nothing selected,
  // where every place is its own): between `place_begin` and `place_end`
  // the marks the caret is in are parted where it stands (`place_part`: of
  // a name, or of a kind as `mark_as` says one) and the marks it is to
  // have are laid there empty (`place_lay`), all of it ONE thing that
  // goes again as an element laid empty does (`hollow`, `hollow_drop`).
  // Each answers false where it could not be done -- then nothing of it
  // is left. `place_end`: true if a place lies now, false if the document
  // is as it was (the caret may have gone out of a mark that ended there).
  // `placed`: whether such a place -- or an element laid empty -- lies.
  async placed() { return await this.#ask('dazy_placed') === 1; }
  async place_begin() { return await this.#ask('dazy_place_begin') === 1; }
  async place_part(name, attribute = '', values = []) { return await this.#ask('dazy_place_part', [], [name, attribute, values.join('\n')]) === 1; }
  async place_lay(name, attributes = {}) {
    const lines = Object.entries(attributes).map(([n, v]) => `${n}\t${v}\n`).join('');
    return await this.#ask('dazy_place_lay', [], [name, lines]) === 1;
  }
  async place_end() { return await this.#ask('dazy_place_end') === 1; }
  // right behind what was typed at such a place: the elements parted for it
  // that are the same again on both sides of a seam are one again
  place_typed() { return this.#ask('dazy_place_typed'); }
  // the caret into a mark that ends or begins right where it stands
  async place_enter(name, attribute = '', values = []) { return await this.#ask('dazy_place_enter', [], [name, attribute, values.join('\n')]) === 1; }
  // every place is its own from now on (true): what is typed stands where
  // the caret is kept, not where the character before it is
  exact(on = true) { return this.#ask('dazy_exact', [on ? 1 : 0]); }
  // What is copied as text (`selected_text`) is as the page sets it from
  // now on: a run of white space of the file -- the end of a line and the
  // indentation of the next -- one space, none at the ends of a paragraph
  // (but in text that keeps its lines, `keeps_lines`), and a mark (U+FFFC)
  // for an element that comes and goes as a whole and holds no text.
  // Without it the text is as the file has it.
  flowed(on = true) { return this.#ask('dazy_flowed', [on ? 1 : 0]); }
  // the elements said by such a mark in the text last asked for, in their
  // order: their indexes
  async selected_wholes() { return (await this.#said('dazy_selected_wholes')).split('\n').filter(line => line).map(Number); }
  // the place kept in a slot to the beginning of its paragraph (from there:
  // of the one before), or forward to the beginning of the next
  async move_block(slot, forward) { return await this.#ask('dazy_move_block', [slot, forward ? 1 : 0]) === 1; }
  // the selection (slots 0 and 1) around the place in slot 1: the word, or
  // the paragraph
  async select_word() { return await this.#ask('dazy_select', [1]) === 1; }
  async select_paragraph() { return await this.#ask('dazy_select', [2]) === 1; }

  // ---- marks ----
  // An element of this name laid over what is selected (slots 0 and 1), in
  // as many pieces as the elements it reaches into make; false where no
  // piece of it takes one. The selection stays.
  async mark(name) { return await this.#ask('dazy_mark', [], [name]) === 1; }
  // ... and taken from it: split where the selection ends in one,
  // unwrapped where it covers one
  async unmark(name) { return await this.#ask('dazy_unmark', [], [name]) === 1; }
  // whether all the text selected is in elements of this name; with
  // nothing selected, whether what is typed at the caret would be in one
  async marked(name) { return await this.#ask('dazy_marked', [], [name]) === 1; }

  // A mark with a value -- an attribute of its element -- over what is
  // selected: every piece of it comes to stand in an element of the name
  // with the attribute at this value; with a value of null the attribute is
  // taken from them, and an element left without any attribute goes. False
  // where nothing changed.
  async mark_attribute(name, attribute, value) {
    return await this.#ask('dazy_mark_attribute', [value === null ? 0 : 1], [name, attribute, value ?? '']) === 1;
  }
  // the value such a mark has over what is selected (with nothing selected,
  // of what is typed at the caret): the value, null for none anywhere,
  // undefined where it is not the same all over
  mark_value(name, attribute) {
    return this.#one(async () => {
      const state = await this.#call('dazy_mark_value', [], [name, attribute]);
      if (state === 0) return null;
      return state === 1 ? this.#text() : undefined;
    });
  }

  // ---- attributes of paragraphs ----
  // the paragraph a node is or is in, -1 outside of one
  block_of(node) { return this.#ask('dazy_block_of', [node]); }
  // An attribute set on every paragraph the selection (slots 0 and 1)
  // touches, or with a value of null taken from each. A paragraph that
  // takes no such attribute or value is left; false if none took it.
  async block_attribute(name, value) { return await this.#ask('dazy_block_attribute', [value === null ? 0 : 1], [name, value ?? '']) === 1; }
  // ... one step on (direction 1) or back (-1) in a list of values, each
  // paragraph from the value it has: without the attribute the first value
  // comes, back from the first the attribute goes
  async block_step(name, values, direction) { return await this.#ask('dazy_block_step', [direction > 0 ? 1 : 0], [name, values.join(' ')]) === 1; }

  // ---- lists ----
  // Every paragraph the selection touches becomes an item of a list: the
  // element `list` around the element `item`, which a plain paragraph
  // (`plain`) and the item of a list of another kind (`lists`: the names of
  // all the elements that are lists) become. False if none did.
  async list_on(list, item, plain, lists) { return await this.#ask('dazy_list_on', [], [`${list} ${item} ${plain}`, lists.join(' ')]) === 1; }
  // ... and every item of a list it touches a plain paragraph again
  async list_off(plain, lists) { return await this.#ask('dazy_list_off', [], [plain, lists.join(' ')]) === 1; }
  // whether every paragraph the selection touches is an item of one of
  // these lists
  async listed(lists) { return await this.#ask('dazy_listed', [], [lists.join(' ')]) === 1; }
  // Sections, `levels` their names from the outermost in (or the one name
  // of sections that stand in sections), `title` and `plain` the heading
  // and the plain paragraph. The paragraph of the caret the heading of a
  // new section, one deeper than the one it is in, that holds what
  // follows up to the next section ...
  async section_here(levels, title, plain) { return await this.#ask('dazy_section', [0], [levels.join(' '), `${title} ${plain}`]) === 1; }
  // ... the section of the caret the last section in the one before it
  // (`out`: a section behind the one it stood in, what stood behind it
  // there its own) ...
  async section_level(levels, out) { return await this.#ask('dazy_section', [out ? 2 : 1], [levels.join(' '), '']) === 1; }
  // ... the heading of the caret a plain paragraph, and its section gone
  // into what stands before it
  async section_join(levels, title, plain) { return await this.#ask('dazy_section', [3], [levels.join(' '), `${title} ${plain}`]) === 1; }
  // whether the document is valid as it stands (the core takes no step
  // that leaves it otherwise: asked by tests)
  async valid() { return await this.#ask('dazy_valid') === 0; }
  // The same of lists whose items HOLD paragraphs (DocBook's): a plain
  // paragraph gets the element `item` around it and `list` around that;
  // an item leaves its list and goes, what it held standing in its place.
  async held_on(list, item, plain, lists) { return await this.#ask('dazy_held_on', [], [`${list} ${item} ${plain}`, lists.join(' ')]) === 1; }
  async held_off(lists) { return await this.#ask('dazy_held_off', [], [lists.join(' ')]) === 1; }
  async held(lists) { return await this.#ask('dazy_held', [], [lists.join(' ')]) === 1; }
  // the Enter key in such an item: the paragraph two at the caret, and the
  // item two between them
  async item_break(lists) { return await this.#ask('dazy_item_break', [], [lists.join(' ')]) === 1; }
  // the item of the caret one deeper -- the one item of a list at the end
  // of the item before it -- or, `out`, an item of the list around its own
  async item_level(lists, out) { return await this.#ask('dazy_item_level', [out ? 1 : 0], [lists.join(' ')]) === 1; }

  // What is selected with what it is in, for who copies more than text:
  // [{ paragraph, parent }, { open }, { close }, { text }] -- a paragraph
  // begins (its element and what holds it), an element in a paragraph
  // begins and ends, text.
  async selected_tokens() {
    const said = await this.#said('dazy_selected_tokens');
    return said.split('\n').filter(line => line).map(line => {
      const kind = line[0], rest = line.slice(2);
      if (kind === 'P') { const [paragraph, parent = ''] = rest.split(' '); return { paragraph, parent }; }
      if (kind === 'S') {
        // (behind the name the attributes of the element: a mark may be told by one)
        const [open, ...more] = rest.split('\t'), attributes = {};
        const plain = text => text.replace(/\\(.)/g, (_, c) => (c === 'n' ? '\n' : c === 't' ? '\t' : c));
        for (let i = 0; i + 1 < more.length; i += 2) attributes[more[i]] = plain(more[i + 1]);
        return { open, attributes };
      }
      if (kind === 'E') return { close: true };
      return { text: rest.replace(/\\(.)/g, (_, c) => (c === 'n' ? '\n' : c)) };
    });
  }

  // ---- finding and replacing ----
  // The next place a text stands at, from the end of what is selected on
  // (`forward` false: the one before its beginning), selected: 1 found, 2
  // found after going round the end of the document (`round`), 0 not
  // found. With `exact` a capital letter is no small one. Text is found
  // over the elements that begin and end in it, not over two paragraphs
  // and not in an element that comes and goes as a whole. A blank in it
  // stands for a run of white space of the document, found whole (the end
  // of a line of the file and the indentation of the next: one space on
  // the page) -- but in text that keeps its lines (`keeps_lines`).
  find(text, forward = true, exact = false, round = true) { return this.#ask('dazy_find', [forward ? 1 : 0, exact ? 1 : 0, round ? 1 : 0], [text]); }
  // whether what is selected is that text, as `find` finds it
  async found_is(text, exact = false) { return await this.#ask('dazy_found_is', [exact ? 1 : 0], [text]) === 1; }
  // what is selected becomes another text, which is in what its first
  // character is in (found bold, it is bold); the caret is behind it
  async replace_found(text) { return await this.#ask('dazy_replace_found', [], [text]) === 1; }
  // every place a text stands at becomes another text (what the user may
  // not change is left); how many
  replace_all(text, replacement, exact = false) { return this.#ask('dazy_replace_all', [exact ? 1 : 0], [text, replacement]); }

  // ---- beside the page ----
  // The attributes an element is declared to have: [{ name, required,
  // fixed, id, refers, tokens }] -- `tokens` the values of a group, null for an
  // attribute that takes text; `refers`: its value is the ID of an element.
  async declared(node) { return declared_lines(await this.#said('dazy_declared', [node])); }
  // WHAT THE DOCUMENT TYPE SAYS TO WHOEVER EDITS ITS DOCUMENTS: the
  // processing instructions of its prolog whose target is `ed` (or begins
  // with `ed-`), each as it was written -- see web/hints.mjs for what they
  // say
  async hints() { return (await this.#said('dazy_hints')).split('\n').filter(line => line); }
  // The elements the document type declares, in the order it comes to
  // name them: [{ name, content, holds }] -- `content`: 'mixed' (text
  // and elements), 'elements', 'empty', 'any' or 'text'; `holds`: the
  // names its content model names.
  async elements_declared() {
    const kinds = { m: 'mixed', e: 'elements', 0: 'empty', a: 'any', c: 'text' };
    return (await this.#said('dazy_elements_declared')).split('\n').filter(line => line).map(line => {
      const [name, content, holds = ''] = line.split('\t');
      return { name, content: kinds[content] ?? 'elements', holds: holds ? holds.split(' ') : [] };
    });
  }
  // the value an attribute of an element is declared with -- a default, a
  // fixed value: what it has where the document says none --, "" for none
  declared_value(node, name) { return this.#said('dazy_declared_value', [node], [name]); }
  // ... and those an element of a name is declared to have
  async declared_named(name) { return declared_lines(await this.#said('dazy_declared_named', [], [name])); }

  // ---- the catalogue ----
  // the paragraph preferred where a content model leaves the choice of
  // what an element is made with
  prefer(name) { return this.#ask('dazy_prefer', [], [name]); }
  // What the document takes at a unit of an element's content, with what
  // stands before and behind it there, in the order of the content model:
  // [{ name, text, made, required }] -- `text`: it takes text; `made`: it
  // can be made there with the least it must hold; `required`: the
  // attributes it must have.
  // The elements the document uses in text -- those that stand in an
  // element which takes text --, each with how often it does and whether
  // it takes text itself: [{ name, count, text }], in the order in which
  // the names were first met.
  async used() {
    const said = await this.#said('dazy_used');
    return said.split('\n').filter(line => line).map(line => { const [name, count, flags = ''] = line.split('\t'); return { name, count: Number(count), text: flags.includes('t') }; });
  }
  // The values an attribute has in the document on the elements of a
  // name, the one that stands most often first (at most 24).
  async values_used(element, attribute) {
    return (await this.#said('dazy_values_used', [], [element, attribute])).split('\n').filter(line => line);
  }

  // the element of an ID (the first in the order of the document), -1
  // without one
  with_id(id) { return this.#ask('dazy_with_id', [], [id]); }
  // the first place for text in an element: the element itself where its
  // declaration takes text, else the first in it that does, -1 for none
  first_for_text(node) { return this.#ask('dazy_first_for_text', [node]); }

  async catalogue(holder, at) {
    const said = await this.#said('dazy_catalogue', [holder, at]);
    return said.split('\n').filter(line => line).map(line => {
      const [name, flags, required] = line.split('\t');
      return { name, text: flags.includes('t'), made: flags.includes('m'), required: required ? required.split(' ') : [] };
    });
  }
  // An element of a name comes in there, with the least it must hold to
  // be valid and with attributes ({ name: value }); the caret goes into the
  // first place for text it has, behind it where it has none. False where
  // the document does not take it.
  async make(holder, at, name, attributes = {}) {
    const lines = Object.entries(attributes).map(([n, v]) => `${n}\t${v}\n`).join('');
    return await this.#ask('dazy_make', [holder, at], [name, lines]) === 1;
  }
  // ---- around elements ----
  // What can be laid around the units from..to of an element's content,
  // which are whole children of it, in the order of its content model:
  // [{ name, text, made, required, before, behind }] -- as `catalogue`
  // says them, and `before`, `behind`: the names of what the element must
  // hold besides, before those children and behind them (the title of a
  // section).
  async wrappers(holder, from, to) {
    const said = await this.#said('dazy_wrappers', [holder, from, to]);
    return said.split('\n').filter(line => line).map(line => {
      const [name, flags, required, before, behind] = line.split('\t');
      return { name, text: flags.includes('t'), made: flags.includes('m'), required: required ? required.split(' ') : [],
        before: before ? before.split(' ') : [], behind: behind ? behind.split(' ') : [] };
    });
  }
  // Those units go into a new element of a name, with attributes and with
  // the least it must hold besides; the caret goes into the first place
  // for text of what came in with it, and where there is none the new
  // element is selected. False where the document does not take it.
  async wrap_in(holder, from, to, name, attributes = {}) {
    const lines = Object.entries(attributes).map(([n, v]) => `${n}\t${v}\n`).join('');
    return await this.#ask('dazy_wrap_in', [holder, from, to], [name, lines]) === 1;
  }
  // The tags of an element go: what it holds stands in its place, and is
  // selected. False where the document does not take that.
  async unwrap_element(node) { return await this.#ask('dazy_unwrap_element', [node]) === 1; }
  // ---- between elements ----
  // A place in an element that takes no text is between elements: where
  // a tag would stand if the page showed tags. No step of a caret over
  // characters (`move`) rests there; these do.
  // whether the places in a node are such places
  async between(node) { return await this.#ask('dazy_between', [node]) === 1; }
  // The place kept in a slot one step on or back among the elements: with
  // `deep` over ONE TAG -- into the element that begins there, or out of
  // the holder where that ends --, without it over a whole element. An
  // element that comes and goes as a whole, or is declared to hold
  // nothing, is one step either way. False where the step would leave
  // the document element.
  async step_between(slot, forward, deep) { return await this.#ask('dazy_step_between', [slot, forward ? 1 : 0, deep ? 1 : 0]) === 1; }
  // the place kept in a slot out of what it is in: before the element it
  // is in, or behind it -- from text, the outermost of those around it
  // that take text
  async leave(slot, behind) { return await this.#ask('dazy_leave', [slot, behind ? 1 : 0]) === 1; }
  // A place between elements, for who shows it: { within, before, behind,
  // tags_before, tags_behind, first, span, next } -- the names of the
  // holder, of the element that ends before the place and of the one that
  // begins behind it ('' at an end of the holder); how many tags stand
  // between the place and the nearest thing a page shows, each way; and,
  // in the order of the document, the index of the holder, how many
  // elements it is with those in it, and the index of the first element
  // behind the place. null for a place that is none.
  async place_between(holder, at) {
    const said = await this.#said('dazy_place_between', [holder, at]);
    if (said === '') return null;
    const [within, before, behind, tags_before, tags_behind, first, span, next] = said.split('\t');
    return { within, before, behind, tags_before: Number(tags_before), tags_behind: Number(tags_behind), first: Number(first), span: Number(span), next: Number(next) };
  }
  // THE STRUCTURE, level by level: the elements a node holds (node 0, the
  // document: its one element), [{ node, name, holds, text, whole, locked,
  // begins, file, file_name }] -- `holds`: it holds elements; `text`: it
  // takes text; `whole`: it comes and goes as a whole; `begins`: the first
  // characters (at most `most`) of the first element in it that takes
  // text; `file`: the file it is, where it is a file of its own
  // (`file_whole`), or the file that begins with it and holds more (-1 for
  // neither), and `file_name` that file's name from where the document
  // lies.
  async children(node, most = 48) {
    const said = await this.#said('dazy_children', [node, most]);
    return said.split('\n').filter(line => line).map(line => {
      const [number, name, flags, begins, file, file_name, how] = line.split('\t');
      return { node: Number(number), name, holds: flags.includes('e'), text: flags.includes('t'), whole: flags.includes('w'), locked: flags.includes('l'), begins: (begins ?? '').trim(),
        file: file === undefined ? -1 : Number(file), file_name: file_name ?? '', file_whole: how === 'w' };
    });
  }
  // how many elements an element is with those in it
  element_span(node) { return this.#ask('dazy_element_span', [node]); }
  // how many bytes (UTF-8) of the document as it is written (`xml()`)
  // stand before a node of it, -1 for a node that is not in it
  source_from(node) { return this.#ask('dazy_source_from', [node]); }

  // ---- tables ----
  // Elements of this name are cells of a table. They stay where they are:
  // what is selected from one cell into another, or from outside into
  // one, is not taken out, and the Enter key makes no second cell.
  async cell(name) { await this.#ask('dazy_cell', [], [name]); }
  // the nearest element of a name the caret (slot 1) is in: its node, -1
  above(name) { return this.#ask('dazy_above', [], [name]); }
  // The commands of a table take `names`: the elements that are the
  // table, its row and its cell, and (to put in a table) the plain
  // paragraph: ['table', 'row', 'cell', 'p'].
  // a table of so many rows and columns, its cells without content, behind
  // the paragraph of the caret (or behind what holds it, where the
  // document takes a table); the caret is then in its first cell
  async table_insert(names, rows, columns) { return await this.#ask('dazy_table_insert', [rows, columns], [names.join(' ')]) === 1; }
  // a row like the row of the caret behind it (`after` false: before it)
  async table_row(names, after) { return await this.#ask('dazy_table_row', [after ? 1 : 0], [names.join(' ')]) === 1; }
  // a column behind the column of the caret, or before it
  async table_column(names, after) { return await this.#ask('dazy_table_column', [after ? 1 : 0], [names.join(' ')]) === 1; }
  // the row of the caret goes (the last one with its table)
  async table_row_delete(names) { return await this.#ask('dazy_table_row_delete', [], [names.join(' ')]) === 1; }
  // the column of the caret goes (the last one with its table)
  async table_column_delete(names) { return await this.#ask('dazy_table_column_delete', [], [names.join(' ')]) === 1; }
  // the content of the next cell selected, or of the cell before; behind
  // the last cell of the table a row comes in
  // the Enter key in a cell that holds its text itself, where cells may
  // hold paragraphs: what it holds a paragraph, and that two at the caret
  async cell_break(plain) { return await this.#ask('dazy_cell_break', [], [plain]) === 1; }
  async table_next(names, forward) { return await this.#ask('dazy_table_next', [forward ? 1 : 0], [names.join(' ')]) === 1; }

  // the outermost element a node is or is in that comes and goes as a
  // whole (an atomic one, see `protect`): its node, -1 for none
  atom(node) { return this.#ask('dazy_atom', [node]); }
  // whether a node is in what the user may not change (a locked element
  // is it, or is around it)
  async locked(node) { return await this.#ask('dazy_locked', [node]) === 1; }

  // ---- commands ----
  // Each is the user's, is taken as a whole or refused (false: see
  // `refused`), and a refused one has changed nothing.
  // what stands between the places in slots 0 and 1 goes -- out of the
  // elements it reaches into, and two paragraphs it reaches into become one
  async erase() { return await this.#ask('dazy_erase') === 1; }
  // text typed at the caret (slot 1), in the place of what is selected; it
  // goes on as the character before the caret is (in the element that ends
  // there, not in the one that begins there)
  async type(text) { return await this.#ask('dazy_type', [], [text]) === 1; }
  // an element without content, by name, at the caret in the place of
  // what is selected (a line break within a paragraph)
  async place_element(name) { return await this.#ask('dazy_place_element', [], [name]) === 1; }
  // ... one that is not valid without an attribute (a reference): it comes
  // in with that attribute at a value
  async place_with(name, attribute, value) { return await this.#ask('dazy_place_with', [], [name, attribute, value]) === 1; }
  // A list of terms, `names` the list, its entry, the term, the item that
  // holds what is said of it, the plain paragraph. The plain paragraph of
  // the caret becomes the term of an entry with an empty paragraph under
  // it; in an entry a new entry comes in behind it, the caret in its term.
  async entry_on(names) { return await this.#ask('dazy_entry', [0], [names.join(' ')]) === 1; }
  // ... the entry of the caret goes: its terms plain paragraphs, and what
  // was said of them behind
  async entry_off(names) { return await this.#ask('dazy_entry', [1], [names.join(' ')]) === 1; }
  // the text between the places in slots 0 and 1, as a hand copies it:
  // with a line feed where a paragraph ends and where an element named
  // `line_break` stands
  selected_text(line_break = '') { return this.#said('dazy_selected', [], [line_break]); }
  // text put in at the caret in the place of what is selected: every line
  // of it in a paragraph of its own (behind a space where the document
  // takes no second paragraph)
  async paste(text) { return await this.#ask('dazy_paste', [], [text]) === 1; }
  // the Enter key: what is selected goes, the paragraph of the caret
  // becomes two there
  async break_paragraph() { return await this.#ask('dazy_break') === 1; }
  // ... where the document takes no second paragraph of the kind behind the
  // first (a heading): what stands behind the caret becomes an element of
  // this name behind it
  async break_paragraph_as(name) { return await this.#ask('dazy_break_as', [], [name]) === 1; }

  // ---- memory ----
  // the document on a fresh page, with the last `keep` steps that can be
  // taken back (whole groups only); what a long session left behind goes
  async compact(keep = 100) { await this.#ask('dazy_compact', [keep]); }
}
