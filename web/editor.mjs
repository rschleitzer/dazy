// An editor without a screen: the document in the core, the page the
// engine sets from it, a caret -- and every thing a hand does to a text as a
// command by name.
//
//   const editor = new Editor({ core, engine, prolog, stylesheet: 'letter.dsl', declaration: 'xml.dcl' });
//   await editor.open('letter.xml');
//   await editor.click(0, x, y);          // the caret goes where the page was clicked
//   await editor.insert('a');             // typing
//   await editor.erase(-1);               // the backspace key
//   await editor.step(1, { word: true }); // Ctrl+Right
//   await editor.line(-1, { extend: true });   // Shift+Up
//   await editor.undo();
//   editor.description                    // the pages as they are now (pages.mjs draws them)
//   await editor.caret()                  // { page, x, top, height }: where to draw the caret
//
// What a view adds is keys, a canvas and the caret's blinking (view.mjs);
// everything here runs under node (tests/web).
//
// THE PAGE is set anew after every command that changed the document: the
// XML the core writes goes to the engine, behind `prolog` (what stands
// before the document element is the host's, not the core's), and the
// engine's page description with origins comes back.
//
// THE CARET is a place of the document kept by the core (slot 1; slot 0 is
// the anchor of the selection), so it is carried through every step, taken
// back or taken again. Where it is DRAWN is read from the page: the edge of
// the character beside the place (Geometry). A place between two characters
// has two edges that are mostly one point -- but not at a line break, and
// not where the character before is not set at all; `bound` says which of
// the two the caret is held to ('before': the character before it, as after
// typing; 'after': the one behind it, as after a click on a character's
// left half).
//
// BETWEEN ELEMENTS. A place in an element that takes no text -- before the
// first paragraph of a section, between two items of a list, behind the
// last chapter of a book -- is where a tag would stand if the page showed
// tags. The page shows none, and no step over characters rests there; the
// caret is put there by name (`leave`: out of what it is in; `go_between`),
// and there a step is a step over ONE TAG -- left and right, and up and
// down, which come into a paragraph on its first line or its last
// (`step`, `line`); the larger step up or down is one over a whole element
// (`paragraph`). `caret()` says where the page
// has room for such a place and which tags it stands between; what the
// document takes there is `catalogue()`. Text typed there is refused -- it
// is no text of the document: a page that shows the catalogue narrows it
// by what is typed (View `on_between`) --, and the Enter key begins the
// paragraph of these documents there. Elements selected as wholes there
// go into a new element (`wrappers`, `wrap_in`), and the tags of an
// element go (`unwrap_element`).
//
// THE SELECTION is two places: the anchor and the caret. Every movement is
// a map from a place to a place, and takes `extend`: without it the anchor
// goes where the caret goes, with it (the Shift key) the anchor stays. No
// movement is written twice for that, and none can exist without its
// selecting form.
import { Geometry, shift_page } from './geometry.mjs';
import { from_html, to_html } from './clipboard.mjs';

// the places the editor keeps in the core: the two ends of the selection,
// and one to look around with
const ANCHOR = 0, FOCUS = 1, SCOUT = 2, LINK = 3;
// (the slots of the places `jump` went from, sixteen of them)
const BEEN = Array.from({ length: 16 }, (_, n) => 8 + n);
// XLink's namespace, and an address as it is written in running text
const XLINK = 'http://www.w3.org/1999/xlink';
const ADDRESS = /\b(?:https?:\/\/|mailto:)[^\s<>"]+/g;

// in the text of a paragraph (`reading`): what stands for an element
// without content, and the hyphen a line may be broken at
const OBJECT = String.fromCodePoint(0xFFFC), SOFT_HYPHEN = String.fromCodePoint(0xAD);

// What stands before the document element of an XML document: the XML
// declaration, the document type declaration with its subset, comments.
// It is the host's to keep: the core writes the document element only.
export function prolog_of(text) {
  const doctype = /<!DOCTYPE\s+([^\s>\[]+)/.exec(text);
  if (!doctype) return '';
  const start = text.indexOf('<' + doctype[1], doctype.index + doctype[0].length);
  return start < 0 ? '' : text.slice(0, start);
}

const DECODER = new TextDecoder();
// what a page sets as a space, where it does not keep lines and blanks
const WHITE = new Set([0x20, 0x09, 0x0A, 0x0D]);

// why an element does not become a file of its own, a file does not stop
// being one or is not named anew, or a file that lies there does not
// become a part of the document (Core.file_split and its neighbours)
export const FILE_WHY = { 1: 'this cannot be a file of its own, or is none', 2: 'the files of this document are not held: it is not saved in place', 3: 'it is a file of the document already',
  4: 'no name of a file where the document lies: a path below it, without "..", quotes or &', 5: 'there is a file of that name', 6: 'the files written so would not be this document',
  7: 'the file is not declared in the document\'s own file', 8: 'there is no such file', 9: 'the document does not take what that file holds there' };

export class Editor {
  constructor({ core, engine, prolog = '', stylesheet, declaration = '', work = '/work', arguments: more = [], line_break = '', marks = {}, values = {}, attributes = {}, paragraph = '', lists = {}, table = null, islands = [], dissolving = [], enter = {}, blocks = [], verbatim = [], inline = {}, sections = null, entries = null, references = null, spelling = null, stops = false, exact = false, written = false, flowed = false, carries = false, address = null, onward = false }) {
    this.core = core;
    this.engine = engine;
    // THE ARROW KEYS REST BETWEEN ELEMENTS (`stops`): a step left or right
    // out of a paragraph, and a step down out of its last line or up out
    // of its first, does not go into the next one at once -- it rests at
    // the place between the elements first, and goes on from there over
    // one tag at a time (see BETWEEN ELEMENTS above). For who edits the
    // structure of a document with the text; without it such a step is
    // into the next paragraph, as a text alone is edited. A step that
    // extends the selection, a step over a word and the keys that erase
    // never rest there.
    this.stops = stops;
    // EVERY PLACE IS ITS OWN (`exact`): where an element in a line of text
    // begins or ends, a point of the page is more than one place of the
    // document -- behind the 2 of H2O in its subscript, and before the O
    // outside of it. An editor that is not told so puts the caret at one
    // of them, whichever a step comes to, and types as the character
    // before the caret is. One that is: a step of the caret rests at every
    // tag there (`step`), what is typed stands where the caret is, and the
    // caret shows where that is by its shape -- as high as the text there,
    // where it stands, slanted where that is (`caret`: `ink`).
    this.exact = exact;
    // WHAT A STYLESHEET WROTE FOR AN ELEMENT IS THAT ELEMENT TO A CLICK
    // (`written`): an element that comes and goes as a whole and has no
    // character of its own -- a reference, for which a stylesheet writes
    // the number or the title of what it refers to -- is selected by a
    // click on that text, as one that has text is by a click on its text.
    // Without it the click is at the nearest character of the document,
    // beside the element.
    this.written = written;
    // WHAT IS COPIED AS TEXT IS AS THE PAGE SETS IT (`flowed`): a
    // paragraph written by hand is broken into lines in its file and
    // indented, and the text of a copy carried those line ends and
    // blanks -- put in as text it was three paragraphs. With it a run of
    // white space is one space and none stands at the ends of a paragraph
    // (text that keeps its lines, `verbatim`, keeps them), and an element
    // that goes as a whole and holds no text -- a reference -- is copied
    // as the text the page shows for it (`Geometry.written`), as text and
    // as HTML. Without it what is copied is as the file has it.
    this.flowed = flowed;
    // THE CLIPBOARD CARRIES MORE THAN BOLD, ITALIC AND LISTS (`carries`):
    // what comes in as code (code, tt, kbd, samp of HTML), set low or set
    // high is the mark `code`, `sub`, `sup` of the handles where they
    // have one, and goes out as such; and the text of a link comes in as
    // the element the editor was given for an address -- `address`:
    // { element, attribute }, else the mark `link` of the handles with
    // the attribute of it that is an address -- where the document type
    // has it and takes it there and every place is its own (`exact`):
    // one element over all of that text, the marks in it; and what is
    // copied of such an element goes out with its address. Without it
    // all of that is text.
    this.carries = carries;
    this.address = address;
    this.address_form = undefined;
    // THE ENTER KEY GOES ON (`onward`): in a heading behind which the
    // document type takes no paragraph -- the title of a book, behind
    // which its chapters stand -- it goes to the next place for text
    // behind the heading, in what the heading is in (the title of the
    // first chapter); nothing is made, and where nothing stands behind
    // the heading the key is refused as before. Without it the key is
    // refused there.
    this.onward = onward;
    // which command the document last refused, where the reason the core
    // gives is told apart only by the command ('item deeper', 'item out',
    // 'section deeper', 'section out'): for whoever says why (View
    // `on_refused`, as `asked`). Null before every command of a view.
    this.declined = null;
    // (the names told to the core as elements that part words: `whole_unless_shown`)
    this.parting = new Set();
    // What these documents say of their languages, for the spelling (see
    // `dictionary`): `language` the attributes that say what language a
    // part is in ('xml:lang'), `rest` the language of what says none, and
    // `skip` the elements whose text is not looked at -- what is written
    // in no language of people: code, the name of a file. `ignore`: what
    // is no word by how it is written -- 'capitals' (DTD), 'mixed'
    // (DocBook, lineWidth), 'addresses' (https://example.org/a/b: the
    // word before "://" and what follows up to the next white space).
    this.spelling = { language: [], rest: '', skip: [], ignore: [], ...(spelling ?? {}) };
    this.prolog = prolog;
    this.stylesheet = stylesheet;
    this.declaration = declaration;
    this.work = work;
    this.more = more;
    // the name of an element that breaks a line within a paragraph ('':
    // the documents have none); the stylesheet does not say it
    this.line_break = line_break;
    // Elements that come and go as a whole (the host's rule) which the
    // backspace key behind them does not take: it dissolves them, and
    // their text stays as text (see `dissolve`).
    this.dissolving = new Set(dissolving);
    // The marks of these documents: what a hand calls one ('bold') and the
    // element that is it ('b'). The editor knows no mark of its own. A mark
    // may be told by the value of an attribute of its element (bold:
    // { element: 'emphasis', attribute: 'role', values: ['strong', 'bold'] }
    // -- the first value is the one written); the mark that is the element
    // alone (italic: 'emphasis') is then the element without that
    // attribute, and a text may have both, one element in the other,
    // each switched by itself (`#kind`). `inline`
    // are marks like these: the many a document type has that are no keys
    // and no buttons, a list to choose from.
    this.told = {};
    this.apart = {};
    const plain_marks = {}, told_marks = {};
    for (const [handle, known] of Object.entries({ ...marks, ...inline })) {
      if (typeof known === 'string') { plain_marks[handle] = known; continue; }
      told_marks[handle] = known.element;
      this.told[handle] = { attribute: known.attribute, values: known.values ?? [known.value] };
      this.apart[known.element] = known.attribute;
    }
    // (an element's plain mark behind those told apart: it is the one found by the element's name)
    this.marks = { ...told_marks, ...plain_marks };
    // Sections: the element that is the heading of one, and the names of
    // the sections from the outermost in -- ['sect1', 'sect2', ...], or
    // ['section'] for sections that stand in sections of their own name;
    // a document type that has both gives both ([[...], [...]]).
    this.sections = sections ? { title: sections.title, ladders: Array.isArray(sections.levels[0]) ? sections.levels : [sections.levels] } : null;
    // A list of terms: { list: 'variablelist', entry: 'varlistentry',
    // term: 'term', item: 'listitem' }.
    this.entries = entries && paragraph ? entries : null;
    this.entry_names = this.entries ? [entries.list, entries.entry, entries.term, entries.item, paragraph] : [];
    // What refers to an element by its ID, and comes and goes as a whole:
    // { element: 'xref', attribute: 'linkend' }.
    this.references = references;
    // (the document as it was last set, as text)
    this.text = '';
    // The marks that have a value, by what a hand calls them: { size:
    // { element: 'span', attributes: ['size'] }, colour: { element: 'span',
    // attributes: ['red', 'green', 'blue'] } } -- the value of one is a
    // value for each of its attributes. Marks of one element are attributes
    // of the same elements, each set and taken on its own; an element left
    // without any attribute goes.
    this.values = values;
    // The attributes of a paragraph a hand sets, by what it calls them:
    // { align: { attribute: 'align' }, indent: { attribute: 'indent',
    // steps: ['1', '2', '3'] } } -- `steps` for one that goes on and back.
    this.attributes = attributes;
    // The lists, by what a hand calls them: the element that is the list
    // and the element that is its item ({ bullets: { list: 'ul', item:
    // 'li' }, numbers: { list: 'ol', item: 'li' } }), and `paragraph`,
    // the element an item becomes that is no item any more. Without the
    // two there are no lists to make.
    this.lists = paragraph ? lists : {};
    this.plain = paragraph;
    this.list_names = Array.from(new Set(Object.values(this.lists).map(known => known.list)));
    // (lists whose items HOLD paragraphs -- `holds` -- and are none:
    // DocBook's. The paragraph keeps its name, the item comes around it.)
    this.held = Object.values(this.lists).some(known => known.holds);
    // The table of these documents: the elements that are the table, its
    // row and its cell, and the attribute of the table a hand switches
    // its borders with ({ table: 'table', row: 'row', cell: 'cell',
    // border: { attribute: 'border', on: 'yes' } }); null for documents
    // without tables.
    this.table = table;
    this.table_names = table ? [table.table, table.row, table.cell, paragraph].filter(name => name) : [];
    // (a table as CALS has it: an element around the table, one its rows
    // stand in, the attribute that counts its columns, the element that
    // describes one and the attribute of that which names it; and
    // `paragraphs`: a cell may hold paragraphs, which the Enter key makes)
    if (table && paragraph && (table.around || table.body || table.columns || table.column))
      this.table_names.push(table.around || '-', table.body || '-', table.columns || '-', table.column || '-', table.column_name || '-');
    // the elements that are islands: parts of the document written as
    // texts of their own (what "the beginning", "the end" and "everything"
    // are, where the caret is in one)
    this.islands = islands;
    // What the Enter key makes behind a paragraph of which the document
    // takes no second: { title: 'para' } -- in a heading, what stands
    // behind the caret becomes a paragraph under it. A document type that
    // lets a command more than one answer says here which.
    this.enter_as = enter;
    // Elements that are paragraphs whatever the pages say: the engine
    // names the element a paragraph was made for, but not for one that a
    // stylesheet sets in a mode -- a heading of a book, which it shows in
    // the contents too.
    this.blocks = blocks;
    // The elements whose text keeps its lines and its blanks (a listing):
    // the Enter key in one is the end of a line. Everywhere else a run of
    // white space -- the end of a line of the file and the indentation of
    // the next -- is the one space the page sets it as (see #step_on).
    this.verbatim = new Set(verbatim);
    // marks switched with nothing selected: what is typed next has them
    // the other way than the text it is typed into
    this.pending = new Set();
    // (the place made for what is typed next, where every place is its
    // own: see `#turn`)
    // (the slots of the places a jump went from -- see `jump`)
    this.places = { been: [], ahead: [], free: [...BEEN] };
    this.made = null;
    // marks with a value set with nothing selected (by what a hand calls
    // them; null: taken away): what is typed next has them so
    this.waiting = new Map();
    this.description = null;
    this.geometry = null;
    this.bound = 'after';
    // a run of typing is taken back as one
    this.typing = false;
    // the x a run of steps up and down keeps to, null outside of one
    this.column = null;
    // called after every setting with the editor
    this.on_set = null;
    // THE PAGE FOLLOWS THE HAND. A setting takes its time -- a book's a
    // second --, and a hand that types does not wait for it: `hurry`,
    // where whoever runs the commands sets it, answers whether another
    // command is waiting already, and then a command that changed the
    // document leaves the page as it is (`stale`). The page is set before
    // anything reads it (`fresh`): a click, a step up or down, the caret
    // drawn. What is typed is in the document at once, and on the page
    // with the next setting.
    this.hurry = null;
    this.stale = false;
    // with an engine that keeps its pages: the numbers of the pages that
    // are other since the screen last looked (null: all of them), whether
    // the pages are those of keys set from what it kept, and how many
    // times the whole document was set and a key from what was kept
    this.changed = null;
    this.loose = false;
    this.synced = false;
    this.settings = 0;
    this.keys = 0;
    this.changes = 0;
    // (how often all the pages were looked through for a paragraph that
    // went: a test counts by it)
    this.looked = 0;
    // how long the last setting of the whole document took, with an
    // engine that keeps (milliseconds; null before one): whoever sets the
    // document when the hand rests (`settle`) knows by it what a key
    // waits that meets the setting
    this.whole_ms = null;
    this.blocks_told = null;
  }

  // the page of the document as it stands: set now if it is not
  async fresh() {
    if (this.stale) await this.set();
  }

  // after a change: the page set anew, or left for whoever reads it next
  async #renew() {
    if (this.hurry && this.hurry()) { this.stale = true; return; }
    await this.set();
  }

  // Opens the document at `path` (a file of the core's files). Answers what
  // Core.open answers; status 0: the document is set and the caret stands
  // before its first character.
  async open(path) {
    this.synced = false;
    this.address_form = undefined;
    const opened = await this.core.open(path, { declaration: this.declaration });
    if (opened.status !== 0) return opened;
    if (this.table) await this.core.cell(this.table.cell);
    if (this.plain) await this.core.prefer(this.plain);
    if (this.exact) await this.core.exact(true);
    if (this.flowed) await this.core.flowed(true);
    for (const name of this.spelling.language) await this.core.spell_language_attribute(name);
    if (this.spelling.rest) await this.core.spell_language(this.spelling.rest);
    for (const name of this.spelling.skip) await this.core.spell_skip(name);
    for (const how of this.spelling.ignore) await this.core.spell_ignore(how);
    for (const name of this.parting) await this.core.spell_apart(name);
    for (const name of this.islands) await this.core.island(name);
    for (const name of this.blocks) await this.core.block(name);
    for (const name of this.verbatim) await this.core.keeps_lines(name);
    await this.set();
    const first = this.geometry.line_beside(-1, 1);
    if (first >= 0) await this.#go(this.geometry.line_start(first), false);
    return opened;
  }

  // Whether the one run of text that changed (Core.typed) left its
  // element WITHOUT CONTENT, or was all it has now. What a stylesheet
  // makes of an element without content is not what it makes of one with
  // another text -- the cell of a table gets its paragraph from the rule
  // of its row only while it holds text --, so such an element is not set
  // by itself: `how` is what the engine is told to set again -- the
  // element as one that went and came IN WHAT IT IS IN ({ parent, at,
  // was, now }, as Core.changed says a change). `filled`: it had none and
  // has its first text (false: it has none any more). null for a text
  // that is another text.
  async #emptied(typed) {
    const node = await this.core.element_node(typed.element);
    if (node < 0) return null;
    const first = await this.core.first(node);
    // (all it has: one text, no longer than what was typed, where none stood)
    const filled = first >= 0 && typed.from === 0 && typed.count === 0 && await this.core.kind(first) === 2 && await this.core.next(first) < 0 && await this.core.characters(first) <= Array.from(typed.text).length;
    if (first >= 0 && !filled) return null;
    const parent = await this.core.parent(node);
    if (await this.core.kind(parent) !== 1) return null;
    return { filled, how: { parent: await this.core.element_index(parent), at: typed.element, was: 1, now: 1 } };
  }

  // The document as it stands, set.
  //
  // WITH AN ENGINE THAT KEEPS what it made (dazzle's `Session`: it has
  // `set` and `type`) not everything is done for every key:
  //  - the pages come one by one, and only those that are other than they
  //    were are read (`changed`: their numbers since the screen last
  //    looked, null for all of them);
  //  - where nothing changed since the pages were set but the text of one
  //    run of an element (the core says so: `typed`), the engine sets the
  //    key from the pages it kept, without the stylesheet. That is what
  //    the pages are if the stylesheet makes of the new text what it made
  //    of the old -- `loose` then, until the whole document is set again
  //    (`settle`, for whoever knows that the hand rests; any change that
  //    is more than text does it by itself).
  async set({ whole = false } = {}) {
    this.stale = false;
    const keeps = typeof this.engine.set === 'function';
    if (keeps && this.synced && !whole) {
      const typed = await this.core.typed();
      const run = typed !== null && typed !== 'more';
      // (An element that has no content any more is styled anew, in what
      // it is in. One that had none and has its first text is given to
      // the engine as a key all the same: an engine of 2026-12-25 sets it
      // from what it kept where the stylesheet made a paragraph for the
      // empty element -- the first key behind the Enter key --, and says
      // 'whole' where it did not: a cell, the first paragraph of an item.)
      const emptied = run && typeof this.engine.change === 'function' ? await this.#emptied(typed) : null;
      if (run && (emptied === null || emptied.filled)) {
        const set = await this.engine.type(typed.element, typed.from, typed.count, typed.text);
        if (set.status === 0) {
          await this.core.typed_begin();
          this.loose = true;
          this.keys++;
          await this.#take(set, false);
          return;
        }
        // (Any other answer -- 'whole', or what the engine's run ended
        // with: it kept nothing to set a key from, as for a document it
        // runs twice because a page says how many pages there are -- means
        // one thing: the document is to be set. Whether that can be done
        // the setting below says, with the engine's own words.)
      }
      // More than text, but the content of one element and nothing else:
      // the engine sets the changed document with what it kept of the one
      // before -- what is not in that element is taken as it was made.
      // And TEXT THE ENGINE DOES NOT SET FROM ITS PAGES: an element left
      // without content or given its first, said as that element come
      // anew in what it is in; and the first character of a run that was
      // empty beside other content (before a phrase a paragraph begins
      // with), a run that shows in pieces -- the core says such a change
      // as the content of its element with no element come or gone, and
      // the engine makes that element anew. The whole document is set
      // only where the engine refuses that too.
      const changed = emptied ? emptied.how : (typed !== null && typeof this.engine.change === 'function' ? await this.core.changed() : null);
      if (changed !== null && changed !== 'more') {
        const xml = await this.core.xml();
        this.engine.files.write(`${this.work}/dazy-document.xml`, this.prolog + xml + '\n');
        const set = await this.engine.change(this.#arguments(true), changed);
        if (set.status === 0 && !set.stderr) {
          this.text = xml;
          await this.core.typed_begin();
          // (an engine that gave its memory back by setting the document
          // whole in the place of the change says so: those are the
          // pages of the document, and nothing is left to settle)
          this.loose = set.whole !== true;
          this.changes++;
          await this.#take(set, false);
          return;
        }
        // (not 0: the document is to be set, as for a key)
      }
    }
    // (until the pages are those of the document as it is now, no key is
    // set from what the engine kept)
    this.synced = false;
    await this.core.typed_begin();
    const xml = await this.core.xml();
    this.text = xml;
    this.engine.files.write(`${this.work}/dazy-document.xml`, this.prolog + xml + '\n');
    const args = this.#arguments(keeps);
    this.loose = false;
    this.settings++;
    if (keeps) {
      const began = Date.now();
      const set = await this.engine.set(args);
      if (set.status !== 0 || set.stderr) throw new Error(`the engine did not set the document: status ${set.status}\n${set.stderr}`);
      await this.#take(set, true);
      this.whole_ms = Date.now() - began;
      return;
    }
    const { status, stderr } = await this.engine.run(args);
    if (status !== 0 || stderr) throw new Error(`the engine did not set the document: status ${status}\n${stderr}`);
    this.description = JSON.parse(this.engine.files.text(`${this.work}/dazy-document.json`));
    this.changed = null;
    await this.#placed(this.description.pages, true);
  }

  // what the engine is run with
  #arguments(apart) {
    const args = ['-t', 'canvas', '--origins', ...(apart ? ['--apart'] : []), '-o', 'dazy-document.json', '-d', this.stylesheet, ...this.more];
    if (this.declaration) args.push(this.declaration);
    args.push('dazy-document.xml');
    return args;
  }

  // The whole document set, if the pages are those of keys set from what
  // the engine kept: what the stylesheet makes of the text as it is now.
  async settle() {
    if (this.loose || this.stale) await this.set({ whole: true });
  }

  // The stylesheet is another (a file of it was written): read again, and
  // the document set with it.
  async restyle() {
    if (typeof this.engine.renew === 'function') await this.engine.renew();
    await this.set({ whole: true });
  }

  // what an engine that keeps its pages said of a setting: what the pages
  // share, how many there are, and those that are other than they were
  async #take(set, whole) {
    const head = JSON.parse(set.head);
    const pages = this.description ? this.description.pages : [];
    const other = [];
    // (elements came or went: the pages not said are as they were but for
    // the indexes of the elements behind the change -- and so is what was
    // asked of the core about the elements a paragraph was made for)
    if (set.shift && !whole) {
      const said = new Set(set.changed.map(([number]) => number));
      for (let i = 0; i < pages.length && i < set.count; i++) if (!said.has(i)) shift_page(pages[i], set.shift);
      const { at, was, now } = set.shift;
      const moved = e => e >= at + was ? e + now - was : e >= at ? -1 : e;
      const told = this.blocks_told, stood = new Map();
      for (const [element, inner] of told.stood) if (moved(element) >= 0 && moved(inner) >= 0) stood.set(moved(element), moved(inner));
      const of = set => new Set(Array.from(set, moved).filter(e => e >= 0));
      this.blocks_told = { seen: of(told.seen), bare: of(told.bare), stood, moded: of(told.moded), lone: of(told.lone) };
    }
    // (what the pages that are other marked as paragraphs before, as the
    // elements are counted now: of those alone a paragraph may have gone)
    const marked = whole ? null : new Set();
    const now_at = set.shift && !whole ? (({ at, was, now }) => e => e >= at + was ? e + now - was : e >= at ? -1 : e)(set.shift) : e => e;
    for (const [number, bytes] of set.changed) {
      if (marked && pages[number]) for (const mark of pages[number].marks || []) if (mark[3] === 1 && now_at(mark[0]) >= 0) marked.add(now_at(mark[0]));
      pages[number] = JSON.parse(DECODER.decode(bytes));
      // (a page of the description, as one that came with all the others)
      delete pages[number].page;
      other.push(pages[number]);
      if (this.changed) this.changed.add(number);
    }
    if (pages.length !== set.count) {
      pages.length = set.count;
      this.changed = null;
    }
    this.description = { ...head, pages };
    this.synced = true;
    await this.#placed(whole ? pages : other, whole, marked);
  }

  // The places of the pages: what makes a paragraph the stylesheet
  // decides -- the engine marks the elements one was made for, and the
  // core is told (of the pages given: all of them, or those that are
  // other); those of them without content are lines of their own all the
  // same (Geometry).
  async #placed(pages, whole, marked = null) {
    if (whole) this.blocks_told = { seen: new Set(), bare: new Set(), stood: new Map(), moded: new Set(), lone: new Set() };
    const { seen, bare, stood, moded, lone } = this.blocks_told;
    const asked = new Set(), newly = [];
    for (const page of pages)
      for (const [element, , , paragraph] of page.marks || []) {
        if (paragraph !== 1 || asked.has(element)) continue;
        asked.add(element);
        seen.add(element);
        const told = await this.core.block_told(element);
        bare.delete(element);
        stood.delete(element);
        if (told === 1) bare.add(element);
        else if (told >= 2) { stood.set(element, told - 2); newly.push(element); }
      }
    // (and what no page marks as a paragraph any more is none: an element
    // whose content went, where the stylesheet makes none for it then)
    // (`marked`: what the pages given marked before they were other --
    // only one of those can have lost its paragraph, and all the pages
    // are looked through only where one of them is marked on none of the
    // pages given: a key in a book is one page, and not five hundred)
    if (!whole) {
      let lost = false;
      if (marked) { for (const element of marked) if (seen.has(element) && !asked.has(element)) { lost = true; break; } }
      if (!marked || lost) {
        const now = new Set();
        for (const page of this.description.pages) for (const mark of page.marks || []) if (mark[3] === 1) now.add(mark[0]);
        for (const element of [...seen]) if (!now.has(element)) { seen.delete(element); bare.delete(element); stood.delete(element); }
        this.looked++;
      }
    }
    // (a paragraph set for an element that holds an empty one and nothing
    // before it -- a note with a paragraph that is still to be written --
    // is where that empty one shows, unless it has a paragraph itself)
    for (const element of newly) {
      const inner = stood.get(element);
      if (seen.has(inner)) stood.delete(element);
      else await this.core.block_at(inner);
    }
    // (And a paragraph made IN A MODE for an element without content --
    // the first paragraph of an item that just came in, set behind its
    // bullet by the rule of the item; a heading with nothing in it yet:
    // the engine names the element with the line and marks none, and the
    // line holds no character of the document. Such an element is asked
    // too; `lone`: those that have no content.)
    const alone = l => l[6] < 0 && l[8] >= 0 && l[7] !== 1 && l[5].every(r => r[5] < 0 || r[4] < 1);
    const looked = new Set();
    for (const page of pages)
      for (const l of page.lines || []) {
        if (!alone(l) || looked.has(l[8])) continue;
        looked.add(l[8]);
        if (await this.core.block_at(l[8])) lone.add(l[8]);
        else lone.delete(l[8]);
      }
    if (!whole && lone.size > 0) {
      const now = new Set();
      for (const page of this.description.pages) for (const l of page.lines || []) if (alone(l)) now.add(l[8]);
      for (const element of [...lone]) if (!now.has(element)) lone.delete(element);
    }
    this.geometry = new Geometry(this.description, { bare, stood, lone });
    // (and the elements a paragraph was made for in a mode, where their
    // characters have their place)
    for (const element of this.geometry.moded) {
      if (seen.has(element) || moded.has(element)) continue;
      moded.add(element);
      await this.core.block_at(element);
    }
    if (this.on_set) this.on_set(this);
  }

  // THE DOCUMENT AS IT STANDS, AS A PDF: the bytes the engine writes for
  // it with the stylesheet that sets the pages shown -- the same engine,
  // the same text, so its pages are those pages.
  async pdf() {
    await this.fresh();
    // (after keys set from what the engine kept, its file is the document of before)
    this.engine.files.write(`${this.work}/dazy-document.xml`, this.prolog + await this.core.xml() + '\n');
    const args = ['-t', 'pdf', '-o', 'dazy-document.pdf', '-d', this.stylesheet, ...this.more];
    if (this.declaration) args.push(this.declaration);
    args.push('dazy-document.xml');
    const { status, stderr } = await this.engine.run(args);
    if (status !== 0 || stderr) throw new Error(`the engine did not write the PDF: status ${status}\n${stderr}`);
    return this.engine.files.read(`${this.work}/dazy-document.pdf`);
  }

  // ---- places and edges ----

  // the place an edge of the page is: { holder, at }
  async #place(edge) {
    const holder = await this.core.element_node(edge.element);
    if (edge.empty) return { holder, at: 0 };
    const right = edge.side === 'right';
    return { holder, at: await this.core.own_place(holder, edge.own + (right ? 1 : 0), !right) };
  }

  // The caret (and, unless the selection is extended, its anchor) to an
  // edge. An edge inside an element that comes and goes as a whole is no
  // place for a caret: it goes before that element or behind it, whichever
  // is nearer -- or, with `whole` (a click), the element is selected.
  async #go(edge, extend, whole = false) {
    if (!edge) return false;
    let { holder, at } = await this.#place(edge);
    if (at < 0) return false;
    let bound = edge.side === 'right' ? 'before' : 'after';
    const atom = await this.core.atom(holder);
    if (atom >= 0) {
      const parent = await this.core.parent(atom), offset = await this.core.offset(atom);
      this.typing = false;
      if (whole && !extend) {
        await this.core.keep(ANCHOR, parent, offset, true);
        await this.core.keep(FOCUS, parent, offset + 1, true);
        this.bound = 'before';
        return true;
      }
      const behind = await this.#behind(parent, offset, edge);
      holder = parent;
      at = offset + (behind ? 1 : 0);
      bound = behind ? 'before' : 'after';
    }
    await this.core.keep(FOCUS, holder, at, true);
    if (!extend) await this.core.keep(ANCHOR, holder, at, true);
    this.bound = bound;
    this.typing = false;
    await this.#away();
    return true;
  }

  // whether an edge in the element at an offset of a holder is nearer to
  // the end of that element than to its beginning
  async #behind(holder, offset, edge) {
    await this.fresh();
    const first = await this.core.edge(holder, offset, true), last = await this.core.edge(holder, offset + 1, false);
    const begins = first.kind === 1 ? this.geometry.left(first.element, first.own) : null;
    const ends = last.kind === 1 ? this.geometry.right(last.element, last.own) : null;
    if (!begins || !ends || edge.line === undefined) return false;
    if (begins.line !== ends.line) return edge.line !== begins.line;
    return edge.x > (begins.x + ends.x) / 2;
  }

  // THE CARET HAS GONE ELSEWHERE: what was switched for what is typed next
  // is forgotten, and an element laid empty for it (`mark_element`, where
  // every place is its own) goes again as if it had never come -- the
  // pages are set without it.
  async #away() {
    this.pending.clear(); this.waiting.clear();
    this.made = null;
    if (this.exact && await this.core.hollow_drop()) await this.#renew();
  }

  // THE HAND RESTS: an element laid empty for what is typed next goes
  // (true if one went) -- before the document is written, which is not to
  // hold what nobody typed into. What was switched for what is typed next
  // stays switched.
  async rest() {
    if (!this.exact || !await this.core.hollow_drop()) return false;
    await this.#renew();
    return true;
  }

  // after a movement of the caret that the core made: the anchor follows
  // unless the selection is extended
  async #moved(extend, bound) {
    this.bound = bound;
    this.typing = false;
    await this.#away();
    if (!extend) await this.#collapse();
    return true;
  }

  // the caret as an edge of the page (see #shown), null where it shows nowhere
  async #caret_edge() {
    const focus = await this.core.kept(FOCUS);
    return focus ? this.#shown(focus.holder, focus.at) : null;
  }

  // the line the caret is in (an index into the geometry's lines), -1 for none
  async #caret_line() {
    const edge = await this.#caret_edge();
    if (!edge) return -1;
    return edge.mark ? this.geometry.line_at(edge.page, edge.y) : edge.line;
  }

  // Where a place shows on the page: the edge of the character before it
  // or behind it, whichever `bound` prefers and the page has; for a place in
  // an element without text, where that element begins. null for a place
  // the page does not show.
  async #shown(holder, at) {
    await this.fresh();
    const order = this.bound === 'before' ? [false, true] : [true, false];
    let mark = null, unset = null;
    // (Where footnotes stand at the foot of their pages, a place is not
    // shown by a character of another flow: the place behind a footnote
    // is in the line that calls it, not behind the footnote's last
    // character at the foot of the page -- and the first place in a
    // footnote not in that line.)
    const flowing = this.geometry.notes.size > 0, flow = flowing ? await this.#flow(holder) : undefined;
    let elsewhere = null;
    // (Nor by a character of what the pages show nothing of where it
    // stands -- `whole_unless_shown`: the place behind an index term is
    // before the word that follows it, not behind the term's last
    // character in the index at the back of the book. Only where such
    // names were told, and the place itself is in none of them.)
    const unseen = this.parting.size > 0 && !await this.#unseen(holder);
    const look = async (h, a, after) => {
      const e = await this.core.edge(h, a, after);
      if (e.kind === 1) {
        const edge = e.side === 0 ? this.geometry.left(e.element, e.own) : this.geometry.right(e.element, e.own);
        if (edge && flowing && this.geometry.note_of(edge.line) !== flow) { elsewhere ??= edge; return null; }
        if (edge && unseen && await this.#unseen(await this.core.element_node(e.element))) { elsewhere ??= edge; return null; }
        if (edge) return edge;
        if (unset === null) unset = e.element;
      } else if (e.kind === 2) {
        // a paragraph without content is a line of its own
        const bare = this.geometry.empty(e.element);
        if (bare) return bare;
        if (!mark) mark = this.geometry.mark(e.element);
      }
      return null;
    };
    for (const after of order) {
      const edge = await look(holder, at, after);
      if (edge) return edge;
    }
    // Neither character beside the place is set: white space the layout
    // dropped, at the beginning of a paragraph or where a line was broken.
    // The nearest one that is set, in the paragraph, shows the place.
    if (unset !== null) {
      for (const after of order) {
        await this.core.keep(SCOUT, holder, at, true);
        for (let i = 0; i < 64; i++) {
          const { moved, crossed } = await this.core.move(SCOUT, after, false);
          if (!moved || crossed === 0x0A || crossed === 0xFFFC) break;
          const scout = await this.core.kept(SCOUT);
          const edge = await look(scout.holder, scout.at, after);
          if (edge) { await this.core.forget(SCOUT); return edge; }
        }
      }
      await this.core.forget(SCOUT);
      // nothing in the paragraph is set: where its element begins
      if (!mark) mark = this.geometry.mark(unset);
    }
    return mark ? { ...mark, mark: true } : elsewhere;
  }

  // whether a node is in an element that is a whole only while the pages
  // show nothing of it where it stands, and is one now
  async #unseen(node) {
    const atom = node >= 0 ? await this.core.atom(node) : -1;
    return atom >= 0 && this.parting.has(await this.core.name(atom));
  }

  // THE FLOW A NODE IS IN, where footnotes stand at the foot of their
  // pages (see web/geometry.mjs): the footnote it is in -- the index of the
  // element that footnote was made for --, undefined for the text of the
  // pages. Asked of the document, not of the page: an element without a
  // line is in a flow too.
  async #flow(node) {
    const notes = this.geometry.notes;
    if (notes.size === 0) return undefined;
    for (let n = node; await this.core.kind(n) === 1; n = await this.core.parent(n)) {
      const index = await this.core.element_index(n);
      if (notes.has(index)) return index;
    }
    return undefined;
  }

  // whether a place that is in no footnote comes behind one in the
  // document: behind where it is called
  async #behind_note(place, note) {
    if (await this.core.element_index(place.holder) > note) return true;
    for (let n = await this.core.element_node(note); await this.core.kind(n) === 1;) {
      const parent = await this.core.parent(n);
      if (parent === place.holder) return place.at > await this.core.offset(n);
      n = parent;
    }
    return false;
  }

  // where the caret is to be drawn: { page, x, top, height }, null where the
  // page does not show it; with `over: true` in a paragraph without
  // content under the last line a page has room for
  // Of a caret between elements: { page, x, top, width, height: 0, between:
  // { within, before, behind } } -- a line across the page where such a
  // place has room (Geometry `gap`), and the names of the element it is
  // in, of the one that ends before it and of the one that begins behind
  // it ('' at an end of the element it is in).
  async caret() {
    const focus = await this.core.kept(FOCUS);
    if (!focus) return null;
    const place = await this.core.place_between(focus.holder, focus.at);
    if (place) {
      await this.fresh();
      const side = place.before === place.behind ? null : place.behind === '' ? 'under' : place.before === '' ? 'over' : null;
      const gap = this.geometry.gap(place.next, { before: place.tags_before, behind: place.tags_behind, first: place.first, last: place.first + place.span - 1, side, note: await this.#flow(focus.holder) });
      return gap ? { ...gap, height: 0, between: { within: place.within, before: place.before, behind: place.behind } } : null;
    }
    const edge = await this.#shown(focus.holder, focus.at);
    if (!edge) return null;
    if (edge.mark) {
      // an element without a line: a caret as high as the page's first
      // line, from where the element begins
      const any = this.geometry.box(this.geometry.line_beside(-1, 1));
      const caret = { page: edge.page, x: edge.x, top: edge.y, height: any ? any.height : 12000 };
      // (an element without a character IN A LINE: the engine says with
      // its mark how it sets its text, and the caret is as that text
      // would be)
      if (this.exact && edge.size > 0)
        caret.ink = { top: edge.baseline - Math.round(edge.size * 0.84), height: Math.round(edge.size * 1.08), slant: (edge.how & 1) === 1, bold: (edge.how & 2) === 2 };
      return caret;
    }
    const box = this.geometry.box(edge.line);
    const caret = { page: box.page, x: edge.x, top: box.top, height: await this.#like_height(edge.line) ?? box.height };
    // (a paragraph without content at the foot of a page that is full:
    // the caret is under the last line, where the page has no room for a
    // line, and says so -- what is typed there begins the next page)
    if (this.geometry.lines[edge.line]?.over) caret.over = true;
    if (this.exact) {
      // (a paragraph without content: the engine says with its mark how
      // it would set its text, and the caret is as that text would be)
      const shape = this.geometry.lines[edge.line]?.shape;
      const ink = shape ? { top: shape.baseline - Math.round(shape.size * 0.84), height: Math.round(shape.size * 1.08), slant: (shape.how & 1) === 1, bold: (shape.how & 2) === 2 }
        : await this.#ink(focus.holder, focus.at, edge);
      if (ink) caret.ink = ink;
    }
    return caret;
  }

  // A PARAGRAPH WITHOUT CONTENT THE ENGINE MADE NO LINE FOR is as high as
  // the line beside it (Geometry), and that may be a heading's: the caret
  // in an empty paragraph before a heading stood as high as the heading.
  // It is as high as a line of the nearest paragraph LIKE it -- made for
  // an element of its name, in an element of the name of the one it is in
  // --, where the pages have one; null where they have none, and the
  // caret is as it was. That is for an engine that says six numbers with
  // such a mark: one that says ten says the line the paragraph would
  // have (`sized`), and the caret is as high as that.
  async #like_height(at) {
    const g = this.geometry, core = this.core, line = g.lines[at];
    if (!line || !line.made || line.sized || !(line.empty >= 0)) return null;
    const kinds = new Map();
    const kind = async element => {
      if (!kinds.has(element)) {
        const node = await core.element_node(element), parent = node >= 0 ? await core.parent(node) : -1;
        kinds.set(element, node < 0 ? null : `${parent >= 0 && await core.kind(parent) === 1 ? await core.name(parent) : ''}/${await core.name(node)}`);
      }
      return kinds.get(element);
    };
    const own = await kind(line.empty);
    if (own === null) return null;
    for (let d = 1; d < 400 && kinds.size < 48; d++) {
      for (const i of [at + d, at - d]) {
        const l = g.lines[i];
        if (!l || l.made || l.paragraph < 0 || l.note !== line.note || l.runs.length === 0 || !(l.height > 0)) continue;
        if (await kind(l.paragraph) === own) return l.height;
      }
    }
    return null;
  }

  // THE SHAPE OF THE CARET where every place is its own: { top, height,
  // slant, bold } -- as high as the text of the element the caret is in,
  // where that text stands (lower in a subscript), slanted where it is
  // and heavier where it is bold. By
  // the element's own character beside the place, the one the caret is
  // held to first; of an element with none there, by its nearest own text
  // in that line or anywhere; and by the character the caret shows at
  // where the element has no text of its own at all.
  async #ink(holder, at, edge) {
    const g = this.geometry, index = await this.core.element_index(holder);
    // (a run of white space has no text of the page to say how it is set)
    let run = null, near = -1;
    for (const after of this.bound === 'before' ? [false, true] : [true, false]) {
      const e = await this.core.edge(holder, at, after);
      if (e.kind !== 1 || e.element !== index) continue;
      if (near < 0) near = e.own;
      const found = g.run_of(e.element, e.own);
      if (found && found.op) { run = found; break; }
    }
    if (!run) {
      // its nearest own text that is set: in the line of the caret first
      const own = (g.runs.get(index) ?? []).filter(r => r.op);
      const far = r => (r.line === edge.line ? 0 : 1e9) + (near < 0 ? 0 : near < r.own ? r.own - near : near >= r.own + r.count ? near - (r.own + r.count - 1) : 0);
      for (const r of own) if (!run || far(r) < far(run)) run = r;
      if (!run) { const shown = g.run_of(edge.element, edge.own); if (shown && shown.op) run = shown; }
    }
    if (!run) return null;
    const size = run.op[4], baseline = run.op[2], font = this.description.fonts[run.op[3]] ?? {};
    const names = Object.values(font).filter(value => typeof value === 'string').join(' ');
    return { top: baseline - Math.round(size * 0.84), height: Math.round(size * 1.08), slant: /italic|oblique/i.test(names), bold: /bold|black|heavy/i.test(names) };
  }

  // the caret and the anchor as places: { anchor: { holder, at }, focus: ... }
  async selection() {
    return { anchor: await this.core.kept(ANCHOR), focus: await this.core.kept(FOCUS) };
  }

  // whether something is selected: anchor and caret are two places
  async selected() {
    const { anchor, focus } = await this.selection();
    return !!anchor && !!focus && (anchor.holder !== focus.holder || anchor.at !== focus.at);
  }

  // the two ends of the selection as edges of the page, the one that comes
  // first on the page first: { first, last, forward } (forward: the caret is
  // the last); null without a selection the page shows
  async #ends() {
    if (!await this.selected()) return null;
    const { anchor, focus } = await this.selection();
    // both by the character behind them (an end where a line was broken
    // shows before the next line then, which adds nothing to the boxes)
    const keep = this.bound;
    this.bound = 'after';
    const a = await this.#shown(anchor.holder, anchor.at), b = await this.#shown(focus.holder, focus.at);
    this.bound = keep;
    if (!a || !b || a.mark || b.mark) return null;
    let forward = a.line < b.line || (a.line === b.line && a.x <= b.x);
    // (The two in two flows -- the text of the pages, a footnote at the
    // foot of one: as the DOCUMENT has them. A footnote is read on its
    // page behind text that follows where it is called.)
    const g = this.geometry;
    if (g.notes.size > 0 && g.note_of(a.line) !== g.note_of(b.line)) {
      const from = await this.#flow(anchor.holder), to = await this.#flow(focus.holder);
      if (from !== to) forward = from === undefined ? !await this.#behind_note(anchor, to) : to === undefined ? await this.#behind_note(focus, from) : from < to;
    }
    return forward ? { first: a, last: b, forward, from: anchor, to: focus } : { first: b, last: a, forward, from: focus, to: anchor };
  }

  // the boxes that show the selection: { page, x, top, width, height } for
  // every line it has a part in
  async selection_boxes() {
    const ends = await this.#ends();
    if (!ends) return [];
    const g = this.geometry, { first, last } = ends;
    const from_note = g.note_of(first.line), to_note = g.note_of(last.line);
    if (g.notes.size === 0 || (from_note === to_note && from_note !== undefined)) return this.#boxes(first, last);
    // WITH FOOTNOTES AT THE FOOT OF PAGES, and not both ends in one of
    // them: of a footnote an end is in, what lies in it from that end or
    // up to it; of the text of the pages, what lies between the ends, or
    // the places those footnotes are called at; and every footnote called
    // between them, whole -- the lines of a footnote are not between two
    // lines of the text, and text set over a footnote is not in it.
    const between = (a, b) => a && b ? this.#boxes(a, b) : [];
    const begin = from_note === undefined ? first : g.call(from_note), end = to_note === undefined ? last : g.call(to_note);
    const boxes = [];
    if (from_note !== undefined) boxes.push(...between(first, g.note_end(from_note)));
    boxes.push(...between(begin, end));
    if (begin && end)
      for (const note of g.notes.keys()) {
        const call = g.call(note);
        if (note === from_note || note === to_note || !call || call.line < begin.line || call.line > end.line) continue;
        // (called exactly where an end shows: the document says on which side)
        const behind_begin = call.line > begin.line || call.x > begin.x
          || (call.x === begin.x && (from_note === undefined ? !await this.#behind_note(ends.from, note) : note > from_note));
        const before_end = call.line < end.line || call.x < end.x
          || (call.x === end.x && (to_note === undefined ? await this.#behind_note(ends.to, note) : note < to_note));
        if (behind_begin && before_end) boxes.push(...between(g.note_start(note), g.note_end(note)));
      }
    if (to_note !== undefined) boxes.push(...between(g.note_start(to_note), last));
    return boxes;
  }

  // the boxes between two places shown on the page, the first before the
  // last, both in one flow (the text of the pages, or one footnote)
  #boxes(first, last) {
    const g = this.geometry, boxes = [];
    for (let line = first.line; line >= 0 && line <= last.line; line = line === last.line ? -1 : g.line_on(line, 1)) {
      const box = g.box(line);
      const from = line === first.line ? first.x : g.line_start(line).x;
      const to = line === last.line ? last.x : g.line_end(line).x;
      if (to > from) boxes.push({ page: box.page, x: from, top: box.top, width: to - from, height: box.height });
      if (line === last.line) break;
    }
    return boxes;
  }

  // ---- spelling ----

  // A dictionary the words of the document are held against: two files of
  // the core's, the rules (.aff) and the words (.dic), as the free spelling
  // dictionaries are written -- for a `language` ('de', 'en-US'), or for
  // whatever is in no other dictionary's language (''). 0 when it is read
  // (see Core.spell_load); what of its rules is not understood,
  // `core.spell_unknown(number)` says. There may be several: a word is
  // held against the dictionary of the language its part of the document
  // says (see `spelling`), a part that says none against the first, and a
  // part in a language no dictionary is for is not looked at.
  dictionary(rules, words, language = '') { return this.core.spell_load(rules, words, language); }

  // The words that are not spelled as the dictionary has them, each with
  // the places before and behind it, its dictionary and the boxes that
  // show it on the page: [{ from, to, dictionary, boxes }]. Not the word
  // that is being typed: the one a run of typing has its caret in or at an
  // end of. And not a word the pages do not show.
  async misspellings() {
    await this.fresh();
    const keep = this.bound;
    this.bound = 'after';
    const focus = this.typing ? await this.core.kept(FOCUS) : null;
    const caret = focus ? await this.#shown(focus.holder, focus.at) : null;
    this.bound = keep;
    const found = [], g = this.geometry;
    const before = (p, q) => p.line < q.line || (p.line === q.line && p.x <= q.x);
    for (const word of await this.core.spell_wrong()) {
      // (where its first and its last character stand, the core has said)
      const a = word.first ? g.left(word.first.element, word.first.own) : null;
      const b = word.last ? g.right(word.last.element, word.last.own) : null;
      if (!a || !b) continue;
      if (caret && !caret.mark && g.note_of(caret.line) === g.note_of(a.line) && before(a, caret) && before(caret, b)) continue;
      found.push({ ...word, boxes: this.#boxes(a, b) });
    }
    return found;
  }

  // The misspelled word at a point of a page, selected, and what might be
  // meant by it: { word, suggestions }; null where no such word is.
  async misspelled_at(page, x, y) {
    for (const wrong of await this.misspellings()) {
      if (!wrong.boxes.some(box => box.page === page && x >= box.x && x <= box.x + box.width && y >= box.top && y <= box.top + box.height)) continue;
      this.typing = false;
      this.column = null;
      await this.#away();
      await this.core.keep(ANCHOR, wrong.from.holder, wrong.from.at, true);
      await this.core.keep(FOCUS, wrong.to.holder, wrong.to.at, false);
      this.bound = 'before';
      const word = await this.copy();
      return { word, suggestions: await this.core.spell_suggest(word, wrong.dictionary) };
    }
    return null;
  }

  // what is selected becomes another word (a suggestion): one thing to take back
  async correct(word) {
    this.typing = false;
    if (!await this.selected() || !await this.insert(word)) return false;
    this.typing = false;
    return true;
  }

  // a word is right from now on (for as long as the dictionary is loaded:
  // whoever shows the editor keeps the user's words and gives them again)
  learn(word) { return this.core.spell_add(word); }

  // ---- commands ----

  // a click at a point of a page (the description's lengths): the caret goes
  // to the nearest character edge; with `extend` the anchor stays. A click
  // on an element that comes and goes as a whole selects it.
  async click(page, x, y, extend = false) {
    await this.fresh();
    this.column = null;
    if (this.written && !extend) {
      const atom = await this.#written_at(page, x, y);
      if (atom >= 0) {
        await this.#away();
        const parent = await this.core.parent(atom), offset = await this.core.offset(atom);
        await this.core.keep(ANCHOR, parent, offset, true);
        await this.core.keep(FOCUS, parent, offset + 1, true);
        this.bound = 'before';
        this.typing = false;
        return true;
      }
    }
    if (!await this.#go(this.geometry.hit(page, x, y), extend, true)) return false;
    if (!await this.selected()) {
      await this.#out_of_white();
      await this.#collapse();
    }
    return true;
  }

  // The element that comes and goes as a whole at a point of a page (where
  // a click would select it): its node, -1 where none is.
  async atom_at(page, x, y) {
    await this.fresh();
    if (this.written) {
      const atom = await this.#written_at(page, x, y);
      if (atom >= 0) return atom;
    }
    const edge = this.geometry.hit(page, x, y);
    if (!edge) return -1;
    const { holder, at } = await this.#place(edge);
    return at < 0 ? -1 : this.core.atom(holder);
  }

  // the element that comes and goes as a whole whose text, written by the
  // stylesheet, a point of a page is in (see `written`): its node, -1
  async #written_at(page, x, y) {
    for (const element of this.geometry.made_at(page, x, y).reverse()) {
      const node = await this.core.element_node(element);
      if (node < 0 || await this.core.first(node) >= 0) continue;
      const atom = await this.core.atom(node);
      if (atom >= 0) return atom;
    }
    return -1;
  }

  // What an element says, line by line: its text, a new line where it has
  // a line break.
  async #lines(node) {
    const lines = [''];
    const read = async element => {
      for (let child = await this.core.first(element); child >= 0; child = await this.core.next(child)) {
        if (await this.core.kind(child) !== 1) lines[lines.length - 1] += await this.core.text(child);
        else if (this.line_break && await this.core.name(child) === this.line_break) lines.push('');
        else await read(child);
      }
    };
    await read(node);
    return lines;
  }

  // The content of an element becomes a text, a line break where the text
  // has a line feed (without an element for it, a space): one thing to
  // take back. This is a step of the host -- it is taken where the user
  // may change nothing, so a field that comes and goes as a whole, also
  // one in a part that is locked, is filled this way; whoever calls says
  // what may be filled. With it, attributes of the element are set (a
  // value) or taken from it (null): what a field says about what it holds.
  // The element is selected then. False where the document does not take
  // the text or an attribute there, and where nothing would change.
  async fill(node, text, attributes = {}) {
    if (await this.core.kind(node) !== 1 || !await this.core.in_document(node)) return false;
    const lines = this.line_break ? text.split('\n') : [text.replace(/\n/g, ' ')];
    const said = [];
    for (const [name, value] of Object.entries(attributes)) if (await this.core.attribute(node, name) !== value) said.push([name, value]);
    const same = JSON.stringify(await this.#lines(node)) === JSON.stringify(lines);
    if (same && said.length === 0) return false;
    this.column = null;
    this.typing = false;
    this.pending.clear(); this.waiting.clear();
    await this.core.group();
    const { taken, steps } = await this.#say(node, lines, said, same);
    if (!taken) {
      // (what the document did not take: the steps before it go back)
      if (steps > 0) await this.core.undo();
      return false;
    }
    await this.set();
    await this.go_to(node);
    return true;
  }

  // What an element is to have and to say: attributes set (a value) or
  // taken (null), and, unless `same`, its content the lines with a line
  // break between them. Steps of the host, in the group that is open;
  // { taken: whether the document took them all, steps: how many it took }.
  async #say(node, lines, said, same) {
    let steps = 0;
    const step = async taken => { if (taken) steps++; return taken; };
    let taken = true;
    for (const [name, value] of said) {
      if (!taken) break;
      taken = await step(await (value === null ? this.core.remove_attribute(node, name, true) : this.core.set_attribute(node, name, value, true)));
    }
    if (taken && !same) taken = await step(await this.core.replace_text(node, 0, await this.core.units(node), lines[0], true));
    for (let i = 1; taken && !same && i < lines.length; i++) {
      taken = await step(await this.core.insert_element(node, await this.core.units(node), this.line_break, true));
      if (taken && lines[i].length > 0) taken = await step(await this.core.replace_text(node, await this.core.units(node), await this.core.units(node), lines[i], true));
    }
    return { taken, steps };
  }

  // An element by name comes in at the caret, in the place of what is
  // selected, saying a text (a line break where the text has a line feed)
  // and having attributes; the caret is behind it -- one thing to take
  // back. A command of the user: false, and nothing changed, where the
  // document takes no such element (a part that is locked, a place its
  // declaration has none for) or not what it is to have. The element comes
  // in empty and has its attributes then: one that is not valid without an
  // attribute is not placed this way.
  async place(name, text = '', attributes = {}) {
    this.column = null;
    this.typing = false;
    if (!await this.core.kept(FOCUS)) return false;
    await this.core.group();
    // (one that is not valid without an attribute comes in with it)
    const needed = Object.entries(attributes).find(([, value]) => value !== null);
    if (!await this.core.place_element(name) && !(needed && await this.core.place_with(name, needed[0], String(needed[1])))) return false;
    // (the element is what stands before the caret now)
    const focus = await this.core.kept(FOCUS);
    const unit = focus && focus.at > 0 ? await this.core.unit(focus.holder, focus.at - 1) : null;
    const lines = this.line_break ? text.split('\n') : [text.replace(/\n/g, ' ')];
    const said = Object.entries(attributes).filter(([, value]) => value !== null);
    const placed = unit !== null && unit.kind === 1 && await this.core.name(unit.node) === name;
    if (!placed || !(await this.#say(unit.node, lines, said, text === '')).taken) {
      await this.core.undo();
      return false;
    }
    await this.#changed();
    this.bound = 'after';
    return true;
  }

  // An element that comes and goes as a whole gives way to what it says:
  // its text takes its place, with its line breaks, and the caret is
  // behind it -- one thing to take back. A command of the user: false
  // where the document may not lose the element (a part that is locked).
  async dissolve(node) {
    if (await this.core.atom(node) !== node) return false;
    const lines = await this.#lines(node);
    if (!await this.go_to(node)) return false;
    await this.core.group();
    let taken = await this.core.erase();
    const gone = taken;
    for (let i = 0; taken && i < lines.length; i++) {
      if (i > 0) taken = await this.core.place_element(this.line_break);
      if (taken && lines[i].length > 0) taken = await this.core.type(lines[i]);
    }
    if (!taken) {
      // (what the document did not take behind the element: it comes back)
      if (gone) await this.core.undo();
      return false;
    }
    return this.#changed();
  }

  // One step of the caret over what a reader sees as one thing. A text
  // written by hand is broken into lines in its file and indented, and a
  // page sets the end of a line and the blanks behind it as one space: so
  // a run of white space is crossed in one step, and erased as one -- the
  // caret does not rest in it, where what is typed would come to stand
  // between the two characters of a line end. In text that keeps its lines
  // (`verbatim`) only the two characters of a line end are one. Answers
  // what the core's first step answered.
  async #step_on(forward, rest = false) {
    const start = await this.core.kept(FOCUS);
    const first = rest ? await this.core.move_resting(FOCUS, forward) : await this.core.move(FOCUS, forward, false);
    if (!first.moved || !WHITE.has(first.crossed)) return first;
    const block = await this.core.block_of(start.holder);
    let here = await this.core.kept(FOCUS);
    // (between two paragraphs: no character was crossed)
    if (block < 0 || await this.core.block_of(here.holder) !== block) return first;
    const keeps = this.verbatim.has(await this.core.name(block));
    for (let i = 0; i < 4096; i++) {
      if (keeps && (i > 0 || first.crossed !== (forward ? 0x0D : 0x0A))) break;
      const next = await this.core.move(FOCUS, forward, false);
      if (!next.moved) break;
      const there = await this.core.kept(FOCUS);
      const goes_on = await this.core.block_of(there.holder) === block && (keeps ? next.crossed === (forward ? 0x0A : 0x0D) : WHITE.has(next.crossed));
      if (!goes_on) {
        await this.core.keep(FOCUS, here.holder, here.at, true);
        break;
      }
      here = there;
    }
    return first;
  }

  // Whether a step of the caret that began at `from` left the paragraph it
  // began in. The core answers a line feed for two things a step crosses:
  // the boundary of two paragraphs, and the second character of a line end
  // in a paragraph's text -- and a paragraph may hold paragraphs (a
  // footnote), into which a step goes over a boundary too. Only the first
  // leaves the paragraph: whoever takes a line feed crossed for "the caret
  // stood at the beginning of its paragraph" asks here.
  async #left(from) {
    const block = await this.core.block_of(from.holder);
    for (let node = (await this.core.kept(FOCUS)).holder; node >= 0; node = await this.core.parent(node))
      if (node === block) return false;
    return true;
  }

  // The caret is not left inside a run of white space (a click may put it
  // there): it goes to the end of the run.
  async #out_of_white() {
    const at = await this.core.kept(FOCUS);
    if (!at) return;
    const block = await this.core.block_of(at.holder);
    if (block < 0 || this.verbatim.has(await this.core.name(block))) return;
    const back = await this.core.move(FOCUS, false, false);
    const inside = back.moved && WHITE.has(back.crossed) && await this.core.block_of((await this.core.kept(FOCUS)).holder) === block;
    await this.core.keep(FOCUS, at.holder, at.at, true);
    if (!inside) return;
    let here = at;
    for (let i = 0; i < 4096; i++) {
      const next = await this.core.move(FOCUS, true, false);
      if (!next.moved) break;
      const there = await this.core.kept(FOCUS);
      if (!WHITE.has(next.crossed) || await this.core.block_of(there.holder) !== block) {
        await this.core.keep(FOCUS, here.holder, here.at, true);
        break;
      }
      here = there;
    }
  }

  // A step of the caret: a character forward (direction 1) or back (-1), or
  // with `word` to the beginning of the next word, or of the word before.
  // Without `extend`, on a selection, a plain step takes no step: the caret
  // goes to the end of the selection that lies in its direction.
  async step(direction, { word = false, extend = false } = {}) {
    this.column = null;
    if (!extend && !word) {
      const ends = await this.#ends();
      if (ends) {
        if ((direction > 0) !== ends.forward) {
          // the caret to where the anchor is
          const anchor = await this.core.kept(ANCHOR);
          await this.core.keep(FOCUS, anchor.holder, anchor.at, true);
        }
        return this.#moved(false, direction > 0 ? 'before' : 'after');
      }
    }
    // (between elements: over one tag)
    if (!word && await this.#among()) {
      if (!await this.core.step_between(FOCUS, direction > 0, true)) {
        if (!extend) await this.#collapse();
        return false;
      }
      return this.#moved(extend, direction > 0 ? 'after' : 'before');
    }
    const start = this.stops && !word && !extend ? await this.core.kept(FOCUS) : null;
    // (where every place is its own, a step that does not extend rests at
    // the tags of the elements in the line)
    const { moved, crossed } = word ? await this.core.move(FOCUS, direction > 0, true) : await this.#step_on(direction > 0, this.exact && !extend);
    // (with `stops`: out of a paragraph the step rests between the
    // elements -- behind the paragraph, or before it -- where the
    // paragraph stands among elements; not where the step went into a
    // paragraph that stands IN this one)
    if (start && (!moved || crossed === 0x0A)) {
      const block = await this.core.block_of(start.holder);
      const parent = block >= 0 ? await this.core.parent(block) : -1;
      let within = false;
      if (moved) for (let node = (await this.core.kept(FOCUS)).holder; node >= 0 && !within; node = await this.core.parent(node)) within = node === block;
      if (parent >= 0 && !within && await this.core.between(parent) && await this.core.atom(parent) < 0
        && await this.core.keep(FOCUS, parent, await this.core.offset(block) + (direction > 0 ? 1 : 0), true))
        return this.#moved(false, 'after');
    }
    if (!moved) {
      if (!extend) await this.#collapse();
      return false;
    }
    // held to the character that was crossed; at the beginning of a word
    // to the word. (Where a paragraph ends between the two, the core shows
    // the place by the character it has in its own paragraph.)
    return this.#moved(extend, !word && direction > 0 ? 'before' : 'after');
  }

  // to the beginning of the paragraph (from there: of the one before), or
  // of the next one
  // Between elements: over a whole element, and out of the one the caret
  // is in where that ends.
  async paragraph(direction, { extend = false } = {}) {
    this.column = null;
    if (await this.#among()) return this.#over(direction, extend);
    if (!await this.core.move_block(FOCUS, direction > 0)) {
      if (!extend) await this.#collapse();
      return false;
    }
    return this.#moved(extend, 'after');
  }

  // A line up (-1) or down (1), to the character nearest to where the run
  // of such steps began; `lines` at once for a page up or down.
  // Between elements a step up or down is one over ONE TAG, as a step left
  // or right is -- but into a paragraph it comes on the first line (up: on
  // the last), at the x the run keeps; with `extend` it is over a whole
  // element, which is selected so. And with `stops` a step out of the last
  // line of a paragraph (up: out of its first) rests between the elements
  // first: behind the paragraph, or before it.
  async line(direction, { extend = false, lines = 1 } = {}) {
    if (lines === 1 && await this.#among()) {
      if (extend) { this.column = null; return this.#over(direction, true); }
      await this.fresh();
      if (this.column === null) this.column = (await this.caret())?.x ?? null;
      const column = this.column;
      if (!await this.core.step_between(FOCUS, direction > 0, true)) {
        await this.#collapse();
        return false;
      }
      await this.#moved(false, direction > 0 ? 'after' : 'before');
      // (into text: to the edge of that line nearest to the x -- of a line
      // that is the element's own, or the caret stays at its end)
      const focus = await this.core.kept(FOCUS);
      if (column !== null && !await this.core.between(focus.holder)) {
        const at = await this.#caret_line(), block = await this.core.block_of(focus.holder);
        const own = block >= 0 ? this.geometry.block_lines.get(await this.core.element_index(block)) ?? [] : [];
        if (at >= 0 && own.includes(at)) await this.#go(this.geometry.edge_at(at, column), false);
      }
      return true;
    }
    await this.fresh();
    const edge = await this.#caret_edge();
    let line = await this.#caret_line();
    if (!edge || line < 0) return false;
    // the x is kept for the steps up and down that follow (every other
    // command forgets it)
    if (this.column === null) this.column = edge.x;
    const column = this.column;
    // (with `stops`: out of the paragraph, where it stands among elements
    // and not beside another paragraph in a row of a table)
    if (this.stops && !extend && lines === 1) {
      const g = this.geometry, here = g.lines[line].paragraph, beyond = g.line_vertical(line, direction, column);
      if (here >= 0 && !g.row_of.has(here) && (beyond < 0 || g.lines[beyond].paragraph !== here)) {
        const block = await this.core.block_of((await this.core.kept(FOCUS)).holder);
        const parent = block >= 0 ? await this.core.parent(block) : -1;
        if (parent >= 0 && await this.core.between(parent) && await this.core.atom(parent) < 0
          && await this.core.keep(FOCUS, parent, await this.core.offset(block) + (direction > 0 ? 1 : 0), true))
          return this.#moved(false, 'after');
      }
    }
    let moved = false;
    for (let i = 0; i < lines; i++) {
      const next = this.geometry.line_vertical(line, direction, column);
      if (next < 0) break;
      line = next;
      moved = true;
    }
    if (!moved) {
      if (!extend) await this.#collapse();
      return false;
    }
    return this.#go(this.geometry.edge_at(line, column), extend);
  }

  // to the beginning (false) or the end (true) of the line the caret is in
  async line_edge(end, { extend = false } = {}) {
    await this.fresh();
    this.column = null;
    const line = await this.#caret_line();
    if (line < 0) return false;
    return this.#go(end ? this.geometry.line_end(line) : this.geometry.line_start(line), extend);
  }

  // to the beginning or the end of the document -- in an island, of the island
  document_edge(end, { extend = false } = {}) { return this.#edge(end, extend, true); }
  async #edge(end, extend, island) {
    this.column = null;
    if (island && await this.core.island_edge(FOCUS, end)) {
      if (!extend) await this.#collapse();
      this.bound = end ? 'before' : 'after';
      this.typing = false;
      await this.#away();
      return true;
    }
    const g = this.geometry;
    let line = end ? g.line_beside(g.lines.length, -1) : g.line_beside(-1, 1);
    if (line < 0) return false;
    // (the end of the document is the end of its TEXT: a footnote at the
    // foot of the last page stands behind it on the page and before it in
    // the document)
    for (let text = line; end && text >= 0; text = g.line_beside(text, -1)) if (g.note_of(text) === undefined) { line = text; break; }
    return this.#go(end ? g.line_end(line) : g.line_start(line), extend);
  }

  // everything, from the first character on the pages to the last -- in an
  // island, everything of the island (and outside of one the document, also
  // where that begins with an island)
  async select_all() {
    const island = await this.core.island_edge(FOCUS, false);
    if (!await this.#edge(false, false, island)) return false;
    return this.#edge(true, true, island);
  }

  // the word, or the paragraph, at a point of a page (a double and a
  // triple click)
  async select_word(page, x, y) {
    if (!await this.click(page, x, y)) return false;
    // (the click took an element that goes as a whole: that is the word)
    if (await this.selected()) return true;
    if (!await this.core.select_word()) return false;
    return this.#moved(true, 'before');
  }
  async select_paragraph(page, x, y) {
    if (!await this.click(page, x, y)) return false;
    if (!await this.core.select_paragraph()) return false;
    return this.#moved(true, 'before');
  }

  // Text typed at the caret, in the place of what is selected. A run of
  // typing is taken back as one.
  async insert(text) {
    this.column = null;
    if (text.length === 0 || !await this.core.kept(FOCUS)) return false;
    // (a selection is never made while a run of typing goes on: every
    // movement ends the run)
    // (what is typed at a place made for it -- an element laid empty, a
    // mark parted where the caret stands -- is one thing with that place's
    // coming: no group of its own, which would take the place away)
    const placed = this.exact && await this.core.placed();
    if (!this.typing && !placed) await this.core.group();
    // (between elements the document takes no text, and none is made room
    // for: what comes in there is chosen -- `catalogue`, `make`)
    if (!await this.core.type(text)) return false;
    // (an element parted for the place and laid again empty between its
    // halves is one with them again now that it holds text)
    if (placed) { await this.core.place_typed(); this.made = null; }
    this.typing = true;
    if (this.pending.size > 0 || this.waiting.size > 0) await this.#mark_typed(Array.from(text).length);
    return this.#changed();
  }

  // The marks switched before typing, on what was just typed (the `count`
  // characters before the caret): laid over it, or taken from it. (What is
  // typed next goes on as that is: text goes on as the character before it.)
  async #mark_typed(count) {
    const focus = await this.core.kept(FOCUS);
    await this.core.keep(ANCHOR, focus.holder, focus.at - count, false);
    for (const handle of this.pending) await this.#put(handle, !await this.#has(handle));
    for (const [handle, given] of this.waiting) await this.#value(this.values[handle], given);
    // (where every place is its own, the caret goes on IN what was just
    // typed: behind its last character, in the element that has it now --
    // in the element laid over it, or outside of the one it was taken
    // from. Nothing else says so there: text does not go on as the
    // character before it.)
    if (this.exact) {
      const now = await this.core.kept(FOCUS), last = await this.core.edge(now.holder, now.at, false);
      if (last.kind === 1) {
        const holder = await this.core.element_node(last.element), at = await this.core.own_place(holder, last.own + 1, false);
        if (holder >= 0 && at >= 0) await this.core.keep(FOCUS, holder, at, true);
      }
    }
    await this.#collapse();
  }

  // A mark, by what a hand calls it (see `marks`), switched: laid over
  // what is selected, or taken from it where all of it has it. With
  // nothing selected the document does not change: what is typed next has
  // the mark the other way.
  // TWO MARKS MAY BE ONE ELEMENT, told apart by an attribute -- italic an
  // `emphasis`, bold an `emphasis` with a role --, and a text may have
  // both, one element in the other: each is switched by itself (`#kind`).
  async toggle(handle) {
    const name = handle[0] === '=' ? handle.slice(1) : this.marks[handle];
    if (!name || !await this.core.kept(FOCUS)) return false;
    if (!await this.selected()) {
      // (where every place is its own, the place for what is typed next
      // is made in the document, and the caret shows at once how its text
      // will be set; see `#turn`. An element by its name alone has been
      // through this in `mark_element`.)
      if (this.exact && handle[0] !== '=') return this.#turn(handle);
      if (!this.pending.delete(handle)) this.pending.add(handle);
      return true;
    }
    this.typing = false;
    await this.core.group();
    if (!await this.#put(handle, !await this.#has(handle))) return false;
    // (the selection stays what it was)
    await this.set();
    return true;
  }

  // What tells a mark of the handles from the others of its element:
  // { attribute, values } -- `values` those that make it this mark, the
  // first the one written; [] for the mark that is the element WITHOUT
  // the attribute --, null for a mark that has its element to itself (and
  // for an element by its name alone, `=name`).
  #kind(handle) {
    if (handle[0] === '=') return null;
    const told = this.told[handle], apart = this.apart[this.marks[handle]];
    return told ? { attribute: told.attribute, values: told.values } : apart ? { attribute: apart, values: [] } : null;
  }

  // The mark of the handles an element is, by its name and its
  // attributes; undefined for one that is none.
  #mark_of(name, attributes = {}) {
    let plain;
    for (const [handle, element] of Object.entries(this.marks)) {
      if (element !== name) continue;
      const told = this.told[handle];
      // (of two handles for one element the last -- with `carries` the
      // first: the one the clipboard has a name for, "sub" before "subscript")
      if (!told) { if (!this.carries || plain === undefined) plain = handle; }
      else if (told.values.includes(attributes[told.attribute])) return handle;
    }
    const apart = this.apart[name];
    return apart && attributes[apart] !== undefined ? undefined : plain;
  }

  // whether all that is selected has a mark (with nothing selected: what
  // is typed at the caret would have it)
  async #has(handle) {
    // (an element by its name alone, see `mark_element`)
    if (handle[0] === '=') return this.core.marked(handle.slice(1));
    const name = this.marks[handle], kind = this.#kind(handle);
    return kind ? this.core.marked_as(name, kind.attribute, kind.values) : this.core.marked(name);
  }

  // a mark laid over what is selected, or taken from it; whether the
  // document changed
  async #put(handle, on) {
    if (handle[0] === '=') return on ? this.core.mark(handle.slice(1)) : this.core.unmark(handle.slice(1));
    const name = this.marks[handle], kind = this.#kind(handle);
    if (!kind) return on ? this.core.mark(name) : this.core.unmark(name);
    if (await this.core.mark_as(name, kind.attribute, kind.values, on)) return true;
    // (A document type that does not take the element in itself: of its
    // marks a text has one there, and the one laid takes the place of the
    // other -- the attribute set, or taken.)
    if (!on || !await this.core.marked(name)) return false;
    return this.core.mark_attribute(name, kind.attribute, kind.values.length > 0 ? kind.values[0] : null);
  }

  // THE PLACE FOR WHAT IS TYPED NEXT, MADE REAL (where every place is its
  // own, with nothing selected). A mark switched there is not remembered
  // for the next character: the document gets the place that character
  // will stand in, and caret, bar and path say it at once.
  //   switched ON   its element comes in empty, the caret in it (with the
  //                 attribute that makes it this mark, "bold" an emphasis
  //                 with its role); right behind or before such an
  //                 element the caret goes INTO that instead
  //   switched OFF  its element is parted where the caret stands, the
  //                 caret between the halves -- in what it stood in
  //                 besides, laid there again empty; at the end of the
  //                 element the caret just goes out of it
  // Several of them are ONE place (`this.made`: what was switched off
  // and on since the caret came here), made anew from where the caret
  // stood for every switch, so that a mark switched twice is the document
  // as it was. Typed into, the place is the document's, one thing to take
  // back with its text; left without a character it goes again as if it
  // had never been made (`#away`, and the core's `group` before anything
  // else is done). `id`: a handle, or `=name` for an element by its name
  // with the attributes `given`. What the document does not take so is
  // switched for what is typed next as it is elsewhere (`pending`).
  async #turn(id, given = {}) {
    // (switched in that other way before: switched back)
    if (this.pending.delete(id)) return true;
    const lying = await this.core.placed() && this.made ? this.made : { off: [], on: [] };
    const next = { off: [...lying.off], on: [...lying.on] };
    const off = next.off.indexOf(id), on = next.on.findIndex(key => key.id === id);
    if (off >= 0) next.off.splice(off, 1);
    else if (on >= 0) next.on.splice(on, 1);
    else if (await this.#has(id)) next.off.push(id);
    else next.on.push({ id, given });
    this.typing = false;
    if (!await this.#make_place(next)) {
      await this.#make_place(lying);
      this.pending.add(id);
    }
    await this.#collapse();
    this.bound = 'before';
    await this.#renew();
    return true;
  }

  // the place made from where the caret stood before one was: false where
  // the document does not take it (and it is as it was without any)
  async #make_place(place) {
    await this.core.hollow_drop();
    this.made = null;
    if (place.off.length + place.on.length === 0) return true;
    const name_of = id => (id[0] === '=' ? id.slice(1) : this.marks[id]);
    const told = id => { const kind = this.#kind(id); return kind ? [kind.attribute, kind.values] : []; };
    // (Of two marks that are one element the one without the attribute
    // comes in first, around the other: as `mark` lays them over a text.)
    const on = [...place.on], inner = key => (this.#kind(key.id)?.values.length > 0 ? 1 : 0);
    for (let a = 0; a < on.length; a++)
      for (let b = a + 1; b < on.length; b++)
        if (name_of(on[a].id) === name_of(on[b].id) && inner(on[a]) > inner(on[b])) [on[a], on[b]] = [on[b], on[a]];
    let taken = await this.core.place_begin();
    for (const id of place.off) taken = taken && await this.core.place_part(name_of(id), ...told(id));
    for (const key of on) {
      if (!taken) break;
      const kind = this.#kind(key.id);
      if (await this.core.place_enter(name_of(key.id), ...told(key.id))) continue;
      taken = await this.core.place_lay(name_of(key.id), kind && kind.values.length > 0 ? { [kind.attribute]: kind.values[0] } : key.given);
    }
    if (!taken) return false;
    // (nothing made: the caret went into a mark, or out of one, that
    // begins or ends where it stood -- there is no place to take away)
    if (await this.core.place_end()) this.made = place;
    return true;
  }

  // A mark with a value (see `values`) laid over what is selected: a value
  // for each of its attributes (one alone may be given as it is), or null
  // to take the mark from it. With nothing selected the document does not
  // change: what is typed next has the mark so. The selection stays.
  async set_value(handle, values) {
    const known = this.values[handle];
    if (!known || !await this.core.kept(FOCUS)) return false;
    const given = values === null ? null : Array.isArray(values) ? values.map(String) : [String(values)];
    if (given && given.length !== known.attributes.length) return false;
    if (!await this.selected()) {
      this.waiting.set(handle, given);
      return true;
    }
    this.typing = false;
    await this.core.group();
    if (!await this.#value(known, given)) return false;
    // (the selection stays what it was)
    await this.set();
    return true;
  }

  // the attributes of such a mark, one after the other, over what is
  // selected; whether one changed
  async #value(known, given) {
    let taken = false;
    for (const [at, attribute] of known.attributes.entries())
      if (await this.core.mark_attribute(known.element, attribute, given ? given[at] : null)) taken = true;
    return taken;
  }

  // The value such a mark has over what is selected, or what is typed
  // next will have: a value for each of its attributes (null for one that
  // is not there), null without the mark, undefined where it is not the
  // same all over.
  async value_now(handle) {
    const known = this.values[handle];
    if (!known || !await this.core.kept(FOCUS)) return undefined;
    if (!await this.selected() && this.waiting.has(handle)) return this.waiting.get(handle);
    const now = [];
    for (const attribute of known.attributes) {
      const value = await this.core.mark_value(known.element, attribute);
      if (value === undefined) return undefined;
      now.push(value);
    }
    return now.every(value => value === null) ? null : now;
  }

  // An attribute of the paragraphs the selection touches (see
  // `attributes`), set to a value, or with null taken from them. The
  // selection stays.
  async set_attribute(handle, value) {
    const known = this.attributes[handle];
    if (!known || !await this.core.kept(FOCUS)) return false;
    this.typing = false;
    await this.core.group();
    if (!await this.core.block_attribute(known.attribute, value)) return false;
    await this.set();
    return true;
  }

  // ... one step on (1) or back (-1) in its steps: further in, further out
  async step_attribute(handle, direction) {
    const known = this.attributes[handle];
    if (!known || !known.steps || !await this.core.kept(FOCUS)) return false;
    this.typing = false;
    await this.core.group();
    if (!await this.core.block_step(known.attribute, known.steps, direction)) return false;
    await this.set();
    return true;
  }

  // the value the paragraph of the caret has for it, null without one
  async attribute_now(handle) {
    const known = this.attributes[handle], focus = await this.core.kept(FOCUS);
    if (!known || !focus) return null;
    const block = await this.core.block_of(focus.holder);
    return block < 0 ? null : this.core.attribute(block, known.attribute);
  }

  // A list, by what a hand calls it (see `lists`), switched: every
  // paragraph the selection touches becomes an item of one -- one list
  // with those of its kind beside it --, or, where all of them are items
  // of one already, a plain paragraph again. The selection stays.
  async toggle_list(handle) {
    const known = this.lists[handle];
    if (!known || !await this.core.kept(FOCUS)) return false;
    this.typing = false;
    await this.core.group();
    if (!(await this.#listed([known.list])
      ? await this.#list_off()
      : await this.#list_on(known))) return false;
    await this.set();
    return true;
  }

  // the three commands of a list, for items that are paragraphs and for
  // items that hold them
  #listed(names) { return this.held ? this.core.held(names) : this.core.listed(names); }
  #list_off() { return this.held ? this.core.held_off(this.list_names) : this.core.list_off(this.plain, this.list_names); }
  #list_on(known) {
    return this.held ? this.core.held_on(known.list, known.item, this.plain, this.list_names)
      : this.core.list_on(known.list, known.item, this.plain, this.list_names);
  }

  // The item of the caret one deeper (direction 1): the one item of a list
  // of its kind at the end of the item before it. Or less deep (-1): out of
  // a list that stands in an item, an item of the list around -- behind
  // the item its list stood in, and what stood behind it there is its own.
  // For items that hold paragraphs. False where there is none to go into,
  // or no list around.
  async item_level(direction) {
    if (!this.held || !await this.core.kept(FOCUS)) return false;
    this.typing = false;
    await this.core.group();
    if (!await this.core.item_level(this.list_names, direction < 0)) { this.declined = direction < 0 ? 'item out' : 'item deeper'; return false; }
    await this.set();
    return true;
  }

  // whether the caret is in an item that holds paragraphs
  async in_item() {
    return this.held && await this.core.kept(FOCUS) !== null && this.core.held(this.list_names);
  }

  // which list all the paragraphs the selection touches are items of:
  // { bullets: false, numbers: true }
  async lists_now() {
    const now = {};
    for (const [handle, known] of Object.entries(this.lists)) now[handle] = await this.#listed([known.list]);
    return now;
  }

  // The caret, with nothing selected, in an item of a list: the item's
  // node, -1 elsewhere.
  async #item() {
    if (this.list_names.length === 0 || await this.selected() || !await this.#listed(this.list_names)) return -1;
    return this.core.block_of((await this.core.kept(FOCUS)).holder);
  }

  // whether a paragraph is the first thing its item holds (an item that IS
  // a paragraph: always), and whether it is all the item holds
  async #first_of_item(block) { return !this.held || await this.core.offset(block) === 0; }
  async #all_of_item(block) { return !this.held || await this.core.units(await this.core.parent(block)) === 1; }

  // the item of the caret is a plain paragraph again (the Enter key in an
  // item without content, the backspace key at the beginning of one)
  async #leave_list() {
    await this.core.group();
    if (!await this.#list_off()) return false;
    return this.#changed();
  }

  // ---- sections ----

  // the names of the sections of the kind the caret is in; outside of one,
  // of the kind the document has
  async #ladder() {
    const focus = await this.core.kept(FOCUS);
    for (let node = focus.holder; node > 0; node = await this.core.parent(node)) {
      if (await this.core.kind(node) !== 1) continue;
      const name = await this.core.name(node);
      const found = this.sections.ladders.find(ladder => ladder.includes(name));
      if (found) return found;
    }
    return this.sections.ladders.find(ladder => this.text.includes('<' + ladder[0])) ?? this.sections.ladders[0];
  }

  // The paragraph of the caret becomes the heading of a new section, on
  // the level of the section it is in: that one ends before it, and what
  // followed the paragraph there is the new one's. Where the section it is
  // in would be left with its heading alone -- or the caret is in none --
  // the new one is a section IN it. One command to take back. (Whether it
  // would be left so is looked at here and not left to the document type:
  // one that takes a section of a title alone would take it.)
  async section() {
    if (!this.sections || !await this.core.kept(FOCUS)) return false;
    this.typing = false;
    await this.core.group();
    const ladder = await this.#ladder();
    const first = await this.#heads();
    if (!await this.core.section_here(ladder, this.sections.title, this.plain)) return false;
    if (!first) await this.core.section_level(ladder, true);
    await this.set();
    return true;
  }

  // whether the paragraph of the caret is the first thing its section
  // holds behind its heading
  async #heads() {
    const block = await this.core.block_of((await this.core.kept(FOCUS)).holder);
    if (block < 0) return false;
    for (let node = await this.core.first(await this.core.parent(block)); node >= 0 && node !== block; node = await this.core.next(node))
      if (await this.core.kind(node) === 1 && await this.core.name(node) !== this.sections.title) return false;
    return true;
  }

  // The section of the caret one deeper (direction 1): the last section
  // in the section before it, and the sections in it deeper with it. Or
  // less deep (-1): a section behind the one it stood in, and what stood
  // behind it there is its own.
  async section_level(direction) {
    if (!this.sections || !await this.core.kept(FOCUS)) return false;
    this.typing = false;
    await this.core.group();
    if (!await this.core.section_level(await this.#ladder(), direction < 0)) { this.declined = direction < 0 ? 'section out' : 'section deeper'; return false; }
    await this.set();
    return true;
  }

  // whether the caret is in a section
  async in_section() {
    if (!this.sections) return false;
    const focus = await this.core.kept(FOCUS);
    if (!focus) return false;
    const all = this.sections.ladders.flat();
    for (let node = focus.holder; node > 0; node = await this.core.parent(node))
      if (await this.core.kind(node) === 1 && all.includes(await this.core.name(node))) return true;
    return false;
  }

  // What the caret, with nothing selected, stands at the beginning of:
  // 'section' in the heading of one, 'entry' in the first term of an entry
  // of a list of terms; null elsewhere. (The Backspace key there.)
  async #opening() {
    if ((!this.sections && !this.entries) || await this.selected()) return null;
    const block = await this.core.block_of((await this.core.kept(FOCUS)).holder);
    if (block < 0 || await this.core.offset(block) !== 0) return null;
    const name = await this.core.name(block), above = await this.core.name(await this.core.parent(block));
    if (this.sections && name === this.sections.title && this.sections.ladders.some(ladder => ladder.includes(above))) return 'section';
    if (this.entries && name === this.entries.term && above === this.entries.entry) return 'entry';
    return null;
  }

  // ---- a list of terms ----

  // whether the caret is in an entry of a list of terms
  async in_entry() {
    return !!this.entries && !!await this.core.kept(FOCUS) && await this.core.above(this.entries.entry) >= 0;
  }

  // The plain paragraph of the caret becomes the term of an entry of a
  // list of terms, with an empty paragraph under it for what is said of
  // it. In an entry: a new entry behind it, the caret in its term.
  async entry() {
    if (!this.entries || !await this.core.kept(FOCUS)) return false;
    this.typing = false;
    await this.core.group();
    if (!await this.core.entry_on(this.entry_names)) return false;
    return this.#changed();
  }

  // The entry of the caret goes: its term is a plain paragraph, and what
  // was said of it follows.
  async leave_entry() {
    if (!this.entries || !await this.core.kept(FOCUS)) return false;
    this.typing = false;
    await this.core.group();
    if (!await this.core.entry_off(this.entry_names)) return false;
    return this.#changed();
  }

  // ---- references ----

  // What a reference may refer to: the elements of the document that have
  // an ID, [{ id, element }], in the order of the document.
  targets() {
    const found = [];
    for (const [, element, id] of this.text.matchAll(/<([^\s<>\/!?]+)(?=[\s>])[^<>]*?\s(?:xml:)?id="([^"]*)"/g)) found.push({ id, element });
    return found;
  }

  // A reference to the element of an ID comes in at the caret, in the
  // place of what is selected.
  refer(id) {
    if (!this.references) return false;
    return this.place(this.references.element, '', { [this.references.attribute]: id });
  }

  // ---- finding and replacing ----

  // The next place a text stands at, from what is selected on (`backward`:
  // the one before it), selected -- round the end of the document where
  // the search comes to it. With `exact` a capital letter is no small
  // one. 1 found, 2 found after going round, 0 not found.
  async find(text, { backward = false, exact = false } = {}) {
    if (!await this.core.kept(FOCUS)) return 0;
    this.column = null;
    this.typing = false;
    await this.#away();
    const found = await this.core.find(text, !backward, exact, true);
    if (found > 0) this.bound = 'before';
    return found > 0 ? found : 0;
  }

  // whether what is selected is that text, as it is found: a blank of it
  // may be the end of a line of the file
  async #is(text, exact) {
    return await this.selected() && this.core.found_is(text, exact);
  }

  // The place of the text that is selected becomes the replacement (as
  // the first character found is: found bold, it is bold), and the next
  // place is found; with no such place selected the next is found only.
  // { replaced, found } -- found as `find` says it.
  async replace(text, replacement, { exact = false } = {}) {
    let replaced = false;
    if (text !== '' && await this.#is(text, exact)) {
      this.typing = false;
      await this.core.group();
      replaced = await this.core.replace_found(replacement);
      if (replaced) await this.#changed();
      // (what may not be changed stays: on behind it)
      else await this.#collapse();
    }
    return { replaced, found: await this.find(text, { exact }) };
  }

  // Every place the text stands at becomes the replacement, but where
  // the user may not change the document; how many. All of it is taken
  // back as one.
  async replace_all(text, replacement, { exact = false } = {}) {
    if (text === '' || !await this.core.kept(FOCUS)) return 0;
    this.column = null;
    this.typing = false;
    await this.core.group();
    const count = await this.core.replace_all(text, replacement, exact);
    if (count > 0) await this.#changed();
    return count > 0 ? count : 0;
  }

  // ---- beside the page: the structure, the attributes, the source ----

  // the elements of the document in its order: [{ node, name, depth }]
  async outline() {
    const count = await this.core.elements(), out = [], depths = new Map();
    for (let i = 0; i < count; i++) {
      const node = await this.core.element_node(i), parent = await this.core.parent(node);
      const depth = depths.has(parent) ? depths.get(parent) + 1 : 0;
      depths.set(node, depth);
      out.push({ node, name: await this.core.name(node), depth });
    }
    return out;
  }

  // the elements the caret is in, from the document element down to the
  // one that holds it: [{ node, name }]
  async path() {
    const focus = await this.core.kept(FOCUS), out = [];
    if (!focus) return out;
    for (let node = focus.holder; await this.core.kind(node) === 1; node = await this.core.parent(node))
      out.unshift({ node, name: await this.core.name(node) });
    return out;
  }

  // The ONE element that is all that is selected -- an element just laid
  // over a word, one selected as a whole: { node, name }, null where what
  // is selected is anything else. (The caret is in what holds it, and
  // `path` does not name it.)
  async element_selected() {
    const { anchor, focus } = await this.selection();
    if (!anchor || !focus || anchor.holder !== focus.holder || Math.abs(anchor.at - focus.at) !== 1) return null;
    const unit = await this.core.unit(focus.holder, Math.min(anchor.at, focus.at));
    return unit.kind === 1 ? { node: unit.node, name: await this.core.name(unit.node) } : null;
  }

  // The caret into an element: to its beginning -- of one that holds
  // paragraphs, to the beginning of the first of them; one that comes and
  // goes as a whole is selected.
  async go_to(node) {
    if (await this.core.kind(node) !== 1 || !await this.core.in_document(node)) return false;
    this.column = null;
    this.typing = false;
    await this.#away();
    const atom = await this.core.atom(node);
    if (atom >= 0) {
      const parent = await this.core.parent(atom), offset = await this.core.offset(atom);
      // (one that is a whole only while the pages show nothing of it --
      // `whole_unless_shown` --: nothing would show that it is selected,
      // and the next key would take it away. The caret goes behind it.)
      const unseen = this.parting.has(await this.core.name(atom));
      await this.core.keep(ANCHOR, parent, unseen ? offset + 1 : offset, true);
      await this.core.keep(FOCUS, parent, offset + 1, true);
      this.bound = 'before';
      return true;
    }
    if (!await this.core.keep(FOCUS, node, 0, true)) return false;
    if (await this.core.block_of(node) < 0) await this.core.move(FOCUS, true);
    await this.#collapse();
    this.bound = 'after';
    return true;
  }

  // ---- links ----

  // THE LINK at a point of a page (the description's lengths), as the
  // stylesheet made it -- the line of a chapter in a table of contents, a
  // reference, a page number in an index: { node, name, plain } of the
  // element it goes to, or { address, plain } of one that leaves the
  // document; null where none is and where its element is gone. `plain`:
  // the point is in no line with text of the document -- a click there
  // puts the caret nowhere near, and may as well follow.
  async link_at(page, x, y) {
    await this.fresh();
    const link = this.geometry.link_at(page, x, y);
    if (!link) return null;
    const plain = !this.geometry.in_text(page, x, y), to = String(link.to);
    if (!to.startsWith('#')) return { address: to, plain };
    const node = /^#e:\d+$/.test(to) ? await this.core.element_node(Number(to.slice(3))) : await this.core.with_id(to.slice(1));
    return node >= 0 ? { node, name: await this.core.name(node), plain } : null;
  }

  // The caret goes where the link at a point goes: to the first place for
  // text in that element -- the beginning of the heading of a section, by
  // what the document type declares to take text, not by a name --, and
  // where nothing in it takes text to the element (see `go_to`). True if
  // it went.
  async follow(page, x, y) {
    const link = await this.link_at(page, x, y);
    return link && link.node >= 0 ? this.go_into(link.node) : false;
  }

  // ---- there and back ----

  // A JUMP: `go` takes the caret elsewhere (`go_to`, `land`) and answers
  // whether it did, and the place it went from is kept, for `go_back`. The
  // core carries the places through every step, so one is where it was
  // whatever was typed since. Sixteen are kept; the oldest goes first. A
  // new jump forgets what `go_forth` would have gone to.
  async jump(go) {
    const from = await this.core.kept(FOCUS);
    if (!from) return go();
    if (this.places.free.length === 0) this.places.free.push((this.places.been.length > 0 ? this.places.been : this.places.ahead).shift());
    const slot = this.places.free.pop();
    await this.core.keep(slot, from.holder, from.at, true);
    let went = false;
    try { went = await go(); } finally {
      const was = went ? await this.core.kept(slot) : null, is = went ? await this.core.kept(FOCUS) : null;
      if (was && is && (was.holder !== is.holder || was.at !== is.at)) {
        this.places.been.push(slot);
        for (const one of this.places.ahead.splice(0)) await this.#let_go(one);
      } else await this.#let_go(slot);
    }
    return went;
  }

  // the caret back to where the last jump went from, and forth again to
  // where it was then; false where there is no such place
  async go_back() { return this.#to_kept(this.places.been, this.places.ahead); }
  async go_forth() { return this.#to_kept(this.places.ahead, this.places.been); }
  get can_go_back() { return this.places.been.length > 0; }
  get can_go_forth() { return this.places.ahead.length > 0; }

  async #let_go(slot) { await this.core.forget(slot); this.places.free.push(slot); }

  async #to_kept(from, to) {
    // (an element laid empty at the caret goes first: that is a step, and
    // it moves the places)
    if (from.length > 0) await this.#away();
    while (from.length > 0) {
      const slot = from.pop(), place = await this.core.kept(slot), here = await this.core.kept(FOCUS);
      // (a place of a document that was opened anew is none; and one where
      // the caret is already is passed over)
      if (!place || !await this.core.in_document(place.holder) || (here && here.holder === place.holder && here.at === place.at)) { await this.#let_go(slot); continue; }
      this.column = null;
      this.typing = false;
      await this.core.keep(ANCHOR, place.holder, place.at, true);
      await this.core.keep(FOCUS, place.holder, place.at, true);
      this.bound = 'after';
      // (the slot keeps where the caret was)
      if (here) { await this.core.keep(slot, here.holder, here.at, true); to.push(slot); } else await this.#let_go(slot);
      return true;
    }
    return false;
  }

  // the caret to the first place for text in an element, and to the
  // element where nothing in it takes text (see `go_to`)
  async go_into(node) {
    const place = await this.core.first_for_text(node);
    return this.go_to(place >= 0 ? place : node);
  }

  // THE CARET TO WHERE AN ELEMENT STANDS, for a link that leads to it and
  // a list that names it (a page number of an index, a line of the index
  // beside the pages): as `go_into` -- but to an element that is a whole
  // only while the pages show nothing of it where it stands
  // (`whole_unless_shown`: an index term a stylesheet leaves out), and to
  // what is in one, the caret goes BEHIND it and behind those like it
  // that follow it at once, and is shown by what stands there: before the
  // word the term is for. (Into it, its text would be the place -- and
  // the only place the pages have for that is the line of the index.)
  // One that stands between two paragraphs: at the beginning of the text
  // that follows it.
  async land(node) {
    if (await this.core.kind(node) !== 1 || !await this.core.in_document(node)) return false;
    const atom = await this.core.atom(node);
    if (atom < 0 || !this.parting.has(await this.core.name(atom))) return this.go_into(node);
    const parent = await this.core.parent(atom);
    let at = await this.core.offset(atom) + 1;
    for (let n = 0; n < 32; n++) {
      const unit = await this.core.unit(parent, at);
      if (unit.kind !== 1 || await this.core.atom(unit.node) !== unit.node || !this.parting.has(await this.core.name(unit.node))) break;
      at++;
    }
    // (nothing follows it in what it stands in: before it and those like
    // it that stand before it, shown by what stands before them)
    let bound = 'after';
    const next = await this.core.unit(parent, at);
    if (next.kind === 1 && await this.core.between(parent)) return this.go_into(next.node);
    if (next.kind < 0) {
      at = await this.core.offset(atom);
      for (let n = 0; n < 32 && at > 0; n++) {
        const unit = await this.core.unit(parent, at - 1);
        if (unit.kind !== 1 || await this.core.atom(unit.node) !== unit.node || !this.parting.has(await this.core.name(unit.node))) break;
        at--;
      }
      bound = 'before';
    }
    this.column = null;
    this.typing = false;
    await this.#away();
    await this.core.keep(ANCHOR, parent, at, true);
    await this.core.keep(FOCUS, parent, at, true);
    this.bound = bound;
    return true;
  }

  // WHAT STANDS BETWEEN TWO PLACES OF THE DOCUMENT SELECTED, the caret
  // behind it -- for whoever found something in the document by itself
  // (where the words of an entry of the index stand). False, and nothing
  // selected anew, where one of the two is no place of the document.
  async select_between(from, to) {
    for (const place of [from, to]) if (await this.core.kind(place.holder) !== 1 || !await this.core.in_document(place.holder) || place.at < 0 || place.at > await this.core.units(place.holder)) return false;
    this.column = null;
    this.typing = false;
    await this.#away();
    await this.core.keep(ANCHOR, from.holder, from.at, true);
    await this.core.keep(FOCUS, to.holder, to.at, true);
    this.bound = 'before';
    return true;
  }

  // WHERE A POINT OF A PAGE LEADS, for a hand that asks (a click with the
  // command key): { node, name, by } of an element of the document, or
  // { address, by } of what leaves it; null where it leads nowhere.
  //  - 'page': the link the stylesheet made there (`link_at`);
  // and where it made none, by the DOCUMENT -- the character under the
  // point, the element it is in and those around that one as far as they
  // take text:
  //  - 'reference': an attribute the document type declares to refer to
  //    an ID (IDREF, IDREFS -- the first ID in it an element has);
  //  - 'href': XLink's -- an attribute `href` whose prefix stands for
  //    XLink's namespace, in the document or by the document type; a
  //    value that begins with # is the element of that ID;
  //  - 'text': an address written in the text there (http, https, mailto).
  // No name of an element or an attribute of a document type is in it.
  async leads_at(page, x, y) {
    const link = await this.link_at(page, x, y);
    if (link) return { ...link, by: 'page' };
    const at = this.geometry.character_at(page, x, y);
    if (!at) return null;
    const inner = await this.core.element_node(at.element);
    if (inner < 0) return null;
    const found = await this.#refers(inner);
    if (found) return found;
    const text = await this.core.own_text(inner);
    for (const match of text.matchAll(ADDRESS)) {
      const address = match[0].replace(/[.,;:!?)\]}'"\u201d\u2019]+$/, '');
      if (at.own >= match.index && at.own < match.index + address.length) return { address, by: 'text' };
    }
    for (let node = await this.core.parent(inner); node >= 0 && await this.core.kind(node) === 1 && !await this.core.between(node); node = await this.core.parent(node)) {
      const around = await this.#refers(node);
      if (around) return around;
    }
    return null;
  }

  // what an element refers to: { node, name } or { address }, null for
  // nothing (as `leads_at` says it of a point of a page)
  async refers(node) { return this.#refers(node); }

  // what an element refers to by its attributes (see `leads_at`), null
  // for one that refers to nothing
  async #refers(node) {
    const declared = await this.core.declared(node);
    for (const d of declared) {
      if (!d.refers) continue;
      const value = await this.core.attribute(node, d.name);
      for (const id of (value ?? '').split(/\s+/).filter(id => id !== '')) {
        const to = await this.core.with_id(id);
        if (to >= 0) return { node: to, name: await this.core.name(to), by: 'reference' };
      }
    }
    for (const d of declared) {
      const prefix = /^([^:]+):href$/.exec(d.name)?.[1];
      if (!prefix) continue;
      const value = await this.core.attribute(node, d.name);
      if (value === null || value === '' || await this.#namespace(node, prefix) !== XLINK) continue;
      if (!value.startsWith('#')) return { address: value, by: 'href' };
      const to = await this.core.with_id(value.slice(1));
      if (to >= 0) return { node: to, name: await this.core.name(to), by: 'href' };
    }
    return null;
  }

  // the namespace a prefix stands for at an element: what the element or
  // one around it says (`xmlns:` and the prefix), else what the document
  // type declares it with there; null for a prefix that stands for none
  async #namespace(node, prefix) {
    const name = `xmlns:${prefix}`;
    for (let e = node; e >= 0 && await this.core.kind(e) === 1; e = await this.core.parent(e)) {
      const said = await this.core.attribute(e, name) ?? await this.core.declared_value(e, name);
      if (said) return said;
    }
    return null;
  }

  // THE EXTENT of an element on the pages: the boxes { page, x, top,
  // width, height } it takes there (see Geometry `extent`) -- for whoever
  // shows where an element begins and ends without putting anything into
  // the text. Of an element none of whose characters is set: what the
  // stylesheet wrote where it begins (the text of a reference), and for
  // one the page shows nothing of a box of no width where it begins --
  // or, where the page does not say where it begins, what lies between
  // the characters before and behind it. None for what is not in the
  // document.
  async extent(node) {
    if (await this.core.kind(node) !== 1 || !await this.core.in_document(node)) return [];
    await this.fresh();
    const first = await this.core.element_index(node);
    if (first < 0) return [];
    const boxes = this.geometry.extent(first, first + await this.core.element_span(node) - 1);
    if (boxes.length > 0) return boxes;
    const made = this.geometry.made(first);
    if (made) return [made];
    const mark = this.geometry.mark(first), any = this.geometry.box(this.geometry.line_beside(-1, 1));
    if (mark) return [{ page: mark.page, x: mark.x, top: mark.y, width: 0, height: any ? any.height : 12000 }];
    // (the page does not say where it begins -- an element set in a mode:
    // between the character before it and the one behind it)
    const parent = await this.core.parent(node), offset = await this.core.offset(node);
    const edge = async (at, after) => {
      const e = await this.core.edge(parent, at, after);
      return e.kind !== 1 ? null : e.side === 0 ? this.geometry.left(e.element, e.own) : this.geometry.right(e.element, e.own);
    };
    const from = await edge(offset, false), to = await edge(offset + 1, true);
    const at = from ?? to;
    if (!at) return [];
    const box = this.geometry.box(at.line);
    const end = !from ? at.x : to && to.line === from.line && to.x >= from.x ? to.x : Math.max(from.x, box.x + box.width);
    return [{ page: box.page, x: at.x, top: box.top, width: end - at.x, height: box.height }];
  }

  // ---- between elements ----

  // between elements, a step over a whole element (and out of the one
  // the caret is in where that ends)
  async #over(direction, extend) {
    if (!await this.core.step_between(FOCUS, direction > 0, false)) {
      if (!extend) await this.#collapse();
      return false;
    }
    return this.#moved(extend, direction > 0 ? 'after' : 'before');
  }

  // whether the caret is between elements
  async #among() {
    const focus = await this.core.kept(FOCUS);
    return !!focus && this.core.between(focus.holder);
  }

  // The caret's place where it is between elements: { holder, at, within,
  // before, behind } -- the element it is in (a node) and the unit of its
  // content it stands before; and the names of that element, of the one
  // that ends before the caret and of the one that begins behind it (''
  // at an end of the element it is in). null for a caret in text.
  async between() {
    const focus = await this.core.kept(FOCUS);
    const place = focus ? await this.core.place_between(focus.holder, focus.at) : null;
    return place ? { holder: focus.holder, at: focus.at, within: place.within, before: place.before, behind: place.behind } : null;
  }

  // The caret out of what it is in, to the nearest place between
  // elements: behind the element it is in (direction 1) or before it (-1)
  // -- from text, the paragraph; from a place between elements, the
  // element around it. False where that would leave the document element.
  async leave(direction, { extend = false } = {}) {
    this.column = null;
    if (!await this.core.leave(FOCUS, direction > 0)) {
      if (!extend) await this.#collapse();
      return false;
    }
    return this.#moved(extend, 'after');
  }

  // The caret to a place between elements: before the unit `at` of the
  // content of an element (a node) that takes no text. False for any
  // other place, and for one in what comes and goes as a whole.
  async go_between(node, at) {
    if (!await this.core.between(node) || await this.core.atom(node) >= 0) return false;
    if (!await this.core.keep(FOCUS, node, at, true)) return false;
    this.column = null;
    return this.#moved(false, 'after');
  }

  // An element selected as a whole, the caret before it -- as a hand
  // selects it to take it away. False for what is no element of the
  // document, and for the document element.
  async select_element(node) {
    if (await this.core.kind(node) !== 1 || !await this.core.in_document(node)) return false;
    const parent = await this.core.parent(node), offset = await this.core.offset(node);
    if (await this.core.kind(parent) !== 1) return false;
    await this.core.keep(ANCHOR, parent, offset + 1, true);
    await this.core.keep(FOCUS, parent, offset, true);
    this.column = null;
    return this.#moved(true, 'after');
  }

  // whether an element has a character in it, its own or of what it holds
  async #says(node) {
    for (let child = await this.core.first(node); child >= 0; child = await this.core.next(child)) {
      if (await this.core.kind(child) !== 1) { if (await this.core.characters(child) > 0) return true; }
      else if (await this.#says(child)) return true;
    }
    return false;
  }

  // An element taken out of the document, with all that is in it: one
  // thing to take back, the caret where it stood. False where the document
  // cannot lose it (the heading of a section, something that is referred
  // to) or the user may not change it -- the selection is as it was then.
  async erase_element(node) {
    const { anchor, focus } = await this.selection();
    if (!await this.select_element(node)) return false;
    if (await this.erase(-1)) return true;
    if (focus) await this.core.keep(FOCUS, focus.holder, focus.at, true);
    if (anchor) await this.core.keep(ANCHOR, anchor.holder, anchor.at, true);
    return false;
  }

  // ---- around elements ----
  //
  // Elements selected as wholes -- between elements, with the Shift key
  // or by `select_element` -- go into a new element in their place: a
  // paragraph into a note, paragraphs into a section. What can be laid
  // around them the DTD's automaton says, as it says the catalogue; and
  // the other way the tags of an element go and what it holds stays.
  // `around` is 'selection', or { node }: one element, whatever is
  // selected.

  // The elements selected as wholes: { holder, from, to, first, last } --
  // the element they are in (a node), the units of its content they are,
  // and the names of the first and the last of them. null where nothing
  // is selected so.
  async elements_selected() {
    const { anchor, focus } = await this.selection();
    if (!anchor || !focus || anchor.holder !== focus.holder || anchor.at === focus.at) return null;
    if (!await this.core.between(focus.holder)) return null;
    const from = Math.min(anchor.at, focus.at), to = Math.max(anchor.at, focus.at);
    const name = async at => { const unit = await this.core.unit(focus.holder, at); return unit.kind === 1 ? this.core.name(unit.node) : ''; };
    return { holder: focus.holder, from, to, first: await name(from), last: await name(to - 1) };
  }

  async #around(around) {
    if (around === 'selection') return this.elements_selected();
    const { node } = around ?? {};
    if (await this.core.kind(node) !== 1 || !await this.core.in_document(node)) return null;
    const holder = await this.core.parent(node), from = await this.core.offset(node);
    if (await this.core.kind(holder) !== 1) return null;
    return { holder, from, to: from + 1 };
  }

  // What can be laid around them, in the order of the content model of
  // what they are in: [{ name, text, made, required, before, behind }] --
  // as `catalogue` says them, and what the element must hold besides,
  // before them and behind them (names: the title of a section).
  async wrappers(around = 'selection') {
    const range = await this.#around(around);
    return range ? this.core.wrappers(range.holder, range.from, range.to) : [];
  }

  // They go into a new element of that name, with `attributes` and with
  // the least it must hold besides: one thing to take back. The caret
  // goes into the first place for text of what came in with it (the
  // title); where there is none, the new element is selected as a whole.
  // False where the document does not take it around them.
  async wrap_in(name, { around = 'selection', attributes = {} } = {}) {
    const range = await this.#around(around);
    if (!range) return false;
    this.column = null;
    this.typing = false;
    this.pending.clear(); this.waiting.clear();
    await this.core.group();
    if (!await this.core.wrap_in(range.holder, range.from, range.to, name, attributes)) return false;
    // (the selection is the core's: the new element, or a caret in its title)
    this.bound = 'after';
    await this.#renew();
    return true;
  }

  // The tags of an element go: what it holds stands in its place, and is
  // selected. False where the document does not take what it holds there
  // (a section's title among paragraphs), and for the document element.
  async unwrap_element(node) {
    this.column = null;
    this.typing = false;
    this.pending.clear(); this.waiting.clear();
    await this.core.group();
    if (!await this.core.unwrap_element(node)) return false;
    this.bound = 'after';
    await this.#renew();
    return true;
  }

  // ---- the files of the document ----
  //
  // A document of many files is one document here; a file that is ONE
  // element -- a chapter in a file of its own -- is known as that
  // (`core.children` says it of a row, `core.file_of` of an element), and
  // goes where its element goes. These two are no steps of the document:
  // it is the same before and behind them, nothing takes them back but
  // the other, and no page is set. `on_files` is called where the
  // document has a file more or one less: a host that saves the files
  // counts them anew. (A file that lies there and becomes a part of the
  // document is the host's to bring in -- `core.file_include` says the
  // files as they would be, and the document is opened anew from them.)

  // The name proposed for the file an element becomes: beside the files
  // of its neighbours -- else of the file it is in --, after its id, or
  // after its name and the how manieth of that name it is.
  async file_proposed(node) {
    const name = await this.core.name(node), parent = await this.core.parent(node);
    const rows = await this.core.children(parent, 1);
    let beside = rows.find(row => row.file >= 0 && row.file_whole)?.file_name ?? null;
    for (let above = parent; beside === null && await this.core.kind(above) === 1; above = await this.core.parent(above)) {
      const file = await this.core.file_of(above);
      if (file >= 0) beside = await this.core.file_name(file);
    }
    const folder = beside ? beside.slice(0, beside.lastIndexOf('/') + 1) : '';
    let stem = '';
    for (const id of ['id', 'xml:id']) if (!stem) stem = (await this.core.attribute(node, id)) ?? '';
    if (!stem) stem = `${name}-${rows.filter(row => row.name === name).findIndex(row => row.node === node) + 1}`;
    return { folder, name: `${folder}${stem.replace(/[^\w.-]+/g, '-')}.xml` };
  }

  // An element becomes a file of its own, `name` from where the document
  // lies ('chapters/intro.xml'). 0 done, else why not (Core.file_split).
  async file_split(node, name) {
    const why = await this.core.file_split(node, name);
    if (why === 0 && this.on_files) await this.on_files();
    return why;
  }

  // The file an element is -- or the one that begins with it -- stops
  // being one: what it holds stands in the file around it. 0 done, else
  // why not.
  async file_join(node) {
    let file = await this.core.file_of(node);
    if (file < 0) file = await this.core.file_begins(node);
    if (file < 0) return 1;
    const why = await this.core.file_join(file);
    if (why === 0 && this.on_files) await this.on_files();
    return why;
  }

  // ... is named anew, `name` from where the document lies: the document's
  // own file says so. `on_files` is told the number the file had: what
  // lies under its old name is the host's to move.
  async file_rename(node, name) {
    let file = await this.core.file_of(node);
    if (file < 0) file = await this.core.file_begins(node);
    if (file < 0) return 1;
    const why = await this.core.file_rename(file, name);
    if (why === 0 && this.on_files) await this.on_files({ moved: file });
    return why;
  }

  // ---- the catalogue ----
  //
  // What the document takes at a place, asked of the DTD's own automaton,
  // and an element of it that comes in. A place (`where`) is the caret
  // ('caret'), or { node, side }: before an element or behind it ('before',
  // 'behind') -- an element the caret is in, as `path` names them.

  async #where(where) {
    if (where === 'caret') {
      const focus = await this.core.kept(FOCUS);
      return focus ? { holder: focus.holder, at: focus.at } : null;
    }
    const { node, side } = where ?? {};
    if (await this.core.kind(node) !== 1 || !await this.core.in_document(node)) return null;
    const holder = await this.core.parent(node), at = await this.core.offset(node);
    if (await this.core.kind(holder) !== 1) return null;
    return { holder, at: side === 'before' ? at : at + 1 };
  }

  // The elements the document takes at a place, with what stands before
  // and behind it there, in the order of the content model: [{ name,
  // text, made, required }] -- `text`: it takes text (at the caret it is a
  // mark: `mark_named`); `made`: `make` can make it there; `required`: the
  // attributes it must be made with.
  async catalogue(where = 'caret') {
    const place = await this.#where(where);
    return place ? this.core.catalogue(place.holder, place.at) : [];
  }

  // An element of the catalogue comes in at a place, with the least it
  // must hold to be valid -- where its content model leaves a choice, the
  // paragraph of these documents (`paragraph`) -- and with `attributes`
  // ({ name: value }). The caret goes into the first place for text it
  // has, or behind it. False where the document does not take it so.
  async make(name, { where = 'caret', attributes = {} } = {}) {
    const place = await this.#where(where);
    if (!place) return false;
    this.column = null;
    this.typing = false;
    await this.core.group();
    if (!await this.core.make(place.holder, place.at, name, attributes)) return false;
    await this.#changed();
    this.bound = 'after';
    return true;
  }

  // A mark by the name of its element, for one the handles do not name
  // (what the catalogue offers in a line of text): laid over what is
  // selected or taken from it, and with nothing selected what is typed
  // next has it (see `toggle`).
  async mark_named(name) {
    const handle = `<${name}>`;
    this.marks[handle] ??= name;
    return this.toggle(handle);
  }

  // AN ELEMENT BY ITS NAME ALONE, for a bar that names the elements of
  // the document type themselves: laid over what is selected, or taken
  // from it where all of it is in one -- whatever attributes that one has;
  // with nothing selected, what is typed next is in it, or no longer.
  // (A mark of the handles is more than its element where two of them
  // share one -- an `emphasis` is "italic" only without the role that
  // makes it "bold" --, and `mark_named` goes by them. This does not.)
  // With `attributes` ({ name: value }) and text selected that is not in
  // such an element, it is laid WITH them, in one step: what a stylesheet
  // makes of an element may need them (a link without what it links to).
  async mark_element(name, attributes = {}) {
    // (Where every place is its own and nothing is selected, the place
    // for what is typed next is made in the document: the element comes
    // in EMPTY, the caret in it -- the engine says how such an element
    // sets its text, and the caret shows it at once, slanted in an
    // emphasis --, or, where the caret stands in one, that is parted
    // there; see `#turn`. One the document does not take so is switched
    // as before.)
    if (this.exact && await this.core.kept(FOCUS) && !await this.selected()) return this.#turn('=' + name, attributes);
    const given = Object.entries(attributes);
    if (given.length === 0 || !await this.selected() || await this.core.marked(name)) return this.toggle('=' + name);
    if (!await this.core.kept(FOCUS)) return false;
    this.typing = false;
    await this.core.group();
    if (!await this.core.mark(name)) return false;
    // (one element where the selection was in one run of text; where it
    // reached into other elements the pieces come without the attributes)
    const whole = await this.element_selected();
    if (whole && whole.name === name) for (const [attribute, value] of given) await this.core.set_attribute(whole.node, attribute, value);
    await this.set();
    return true;
  }

  // Which of the elements of these names all that is selected is in (with
  // nothing selected: what is typed next would be in): { name: true | false }.
  async marks_named(names) {
    const selected = await this.selected(), now = {};
    for (const name of names) now[name] = await this.#has('=' + name) !== (!selected && this.pending.has('=' + name));
    return now;
  }

  // The elements the document uses in text -- those that stand in an
  // element which takes text --, each with how often it does and whether
  // it takes text itself: [{ name, count, text }]. And the values an
  // attribute has in the document on the elements of a name, the one
  // that stands most often first.
  used() { return this.core.used(); }
  values_used(element, attribute) { return this.core.values_used(element, attribute); }

  // The elements a section made here would be one of (`section`): one
  // name, or those of the levels from the first on; [] where the editor
  // was given none.
  async section_names() { return this.sections ? [...await this.#ladder()] : []; }

  // the paragraph the caret is in: its node, -1 for none
  async block_here() {
    const focus = await this.core.kept(FOCUS);
    return focus ? this.core.block_of(focus.holder) : -1;
  }

  // the attributes an element of a name is declared to have: [{ name,
  // required, fixed, id, refers, tokens }]
  declared_named(name) { return this.core.declared_named(name); }

  // The attributes an element is declared to have, with the value it has
  // for each (null: none): [{ name, value, required, fixed, id, refers, tokens }]
  // -- `tokens` the values a group takes, null for one that takes text.
  async attributes_of(node) {
    const out = [];
    for (const declared of await this.core.declared(node)) out.push({ ...declared, value: await this.core.attribute(node, declared.name) });
    return out;
  }

  // An attribute of an element set to a value, or with null taken from
  // it. False where the document does not take it (a value its
  // declaration has not, a required attribute taken away), where the
  // element is closed to the user, and where nothing would change.
  // An element that comes and goes as a whole is closed, its attributes
  // too: a host fills it. `wholes` opens the attributes of such a one --
  // not of what is in it, and not in what is locked --, for a page whose
  // user says with them what it is: what a reference refers to.
  async set_attribute_of(node, name, value, { wholes = false } = {}) {
    if (await this.core.kind(node) !== 1 || await this.core.attribute(node, name) === value) return false;
    const host = wholes && await this.core.atom(node) === node && !await this.core.locked(await this.core.parent(node));
    this.typing = false;
    await this.core.group();
    if (!await (value === null ? this.core.remove_attribute(node, name, host) : this.core.set_attribute(node, name, value, host))) return false;
    await this.set();
    return true;
  }

  // The document as it is written, and in it the element the caret is
  // in: { xml, from, to } -- from = to = 0 without a caret.
  async source() {
    const xml = await this.core.xml(), focus = await this.core.kept(FOCUS);
    const before = focus ? await this.core.source_from(focus.holder) : -1;
    if (before < 0) return { xml, from: 0, to: 0 };
    // (the core counts bytes; a text here counts in units of UTF-16)
    const from = new TextDecoder().decode(new TextEncoder().encode(xml).subarray(0, before)).length;
    return { xml, from, to: from + (await this.core.xml(focus.holder)).length };
  }

  // ---- tables (see `table`) ----

  // whether the caret is in a cell of a table
  async in_table() {
    return !!this.table && !!await this.core.kept(FOCUS) && await this.core.above(this.table.cell) >= 0;
  }

  // one command of a table, taken as one group; the page set anew
  async #table(command) {
    if (!this.table || !await this.core.kept(FOCUS)) return false;
    this.column = null;
    this.typing = false;
    this.pending.clear(); this.waiting.clear();
    await this.core.group();
    if (!await command()) return false;
    await this.set();
    return true;
  }

  // A table of so many rows and columns, its cells without content,
  // behind the paragraph of the caret (behind what holds it, where the
  // document takes no table there); the caret is then in its first cell.
  insert_table(rows, columns) { return this.#table(() => this.core.table_insert(this.table_names, rows, columns)); }
  // a row under (1) or over (-1) the row of the caret; a column right or
  // left of its column; the caret stays
  insert_row(direction) { return this.#table(() => this.core.table_row(this.table_names, direction > 0)); }
  insert_column(direction) { return this.#table(() => this.core.table_column(this.table_names, direction > 0)); }
  // the row of the caret goes, or its column: the last one with the table
  delete_row() { return this.#table(() => this.core.table_row_delete(this.table_names)); }
  delete_column() { return this.#table(() => this.core.table_column_delete(this.table_names)); }

  // The Tab key in a table: to the next cell (1) or the one before (-1),
  // what is in it selected; behind the last cell a row comes in. False
  // outside of a table, and where there is no cell to go to.
  tab(direction) { return this.#table(() => this.core.table_next(this.table_names, direction > 0)); }

  // the borders of the table of the caret switched; whether it has them
  async toggle_border() {
    const border = this.table?.border;
    if (!border) return false;
    return this.#table(async () => {
      const table = await this.core.above(this.table.table);
      if (table < 0) return false;
      return await this.core.attribute(table, border.attribute) === border.on
        ? (border.off ? this.core.set_attribute(table, border.attribute, border.off) : this.core.remove_attribute(table, border.attribute))
        : this.core.set_attribute(table, border.attribute, border.on);
    });
  }
  async border_now() {
    const border = this.table?.border;
    if (!border || !await this.core.kept(FOCUS)) return false;
    const table = await this.core.above(this.table.table);
    return table >= 0 && await this.core.attribute(table, border.attribute) === border.on;
  }

  // which marks the selection has, or what is typed next will have:
  // { bold: true, ... }
  async marks_now() {
    const now = {};
    const selected = await this.selected();
    for (const handle of Object.keys(this.marks))
      now[handle] = await this.#has(handle) !== (!selected && this.pending.has(handle));
    return now;
  }

  // What is selected goes. With nothing selected, what one step of the
  // caret back (-1, the backspace key) or forward (+1) crosses: a
  // character, with `word` a word, a line break -- or the boundary of two
  // paragraphs, which become one. The backspace key at the beginning of an
  // item of a list makes it a plain paragraph first. The backspace key
  // behind an element of `dissolving` dissolves it.
  async erase(direction, { word = false } = {}) {
    this.column = null;
    this.typing = false;
    const focus = await this.core.kept(FOCUS);
    if (!focus) return false;
    if (!await this.selected()) {
      // (between elements: the element before the caret, or behind it, is
      // selected -- the key pressed again takes it. One that says nothing
      // has nothing to show as selected: it goes at once)
      if (await this.#among()) {
        const beside = await this.core.unit(focus.holder, direction < 0 ? focus.at - 1 : focus.at);
        if (beside.kind !== 1) return false;
        if (!await this.#says(beside.node)) return this.erase_element(beside.node);
        if (!await this.core.step_between(FOCUS, direction > 0, false)) return false;
        return this.#moved(true, direction > 0 ? 'before' : 'after');
      }
      if (direction < 0 && !word && focus.at > 0 && this.dissolving.size > 0) {
        const before = await this.core.unit(focus.holder, focus.at - 1);
        if (before.kind === 1 && await this.core.atom(before.node) === before.node && this.dissolving.has(await this.core.name(before.node)))
          return this.dissolve(before.node);
      }
      // (in an item that holds paragraphs: at the beginning of its first)
      let item = direction < 0 ? await this.#item() : -1;
      if (item >= 0 && !await this.#first_of_item(item)) item = -1;
      const opening = direction < 0 && item < 0 ? await this.#opening() : null;
      const { moved, crossed } = word ? await this.core.move(FOCUS, direction > 0, true) : await this.#step_on(direction > 0);
      // (the caret stood at the beginning of its paragraph: there was no
      // step, or the line feed it crossed was the paragraph's boundary)
      const began = (item >= 0 || opening) && (!moved || (crossed === 0x0A && await this.#left(focus)));
      if (item >= 0 && began) {
        await this.core.keep(FOCUS, focus.holder, focus.at, true);
        return this.#leave_list();
      }
      // (at the beginning of a heading: its section goes, and the heading
      // is a paragraph; of a term: its entry goes)
      if (opening && began) {
        await this.core.keep(FOCUS, focus.holder, focus.at, true);
        await this.#collapse();
        await this.core.group();
        const gone = opening === 'section'
          ? await this.core.section_join(await this.#ladder(), this.sections.title, this.plain)
          : await this.core.entry_off(this.entry_names);
        if (!gone) return false;
        return this.#changed();
      }
      if (!moved) return false;
    }
    await this.core.group();
    if (!await this.core.erase()) {
      // (what the document may not lose: the caret back where it was)
      await this.core.keep(FOCUS, focus.holder, focus.at, true);
      return false;
    }
    return this.#changed();
  }

  // The Enter key: what is selected goes, and the paragraph becomes two at
  // the caret, which is then at the beginning of the second. In an item of
  // a list that has no content the list ends: the item becomes a plain
  // paragraph. In a cell of a table it is a line break.
  async enter() {
    this.column = null;
    this.typing = false;
    if (!await this.core.kept(FOCUS)) return false;
    // (between elements: a paragraph comes in there)
    if (!await this.selected() && await this.#among()) {
      const focus = await this.core.kept(FOCUS);
      await this.core.group();
      if (!this.plain || !await this.core.make(focus.holder, focus.at, this.plain, {})) return false;
      await this.#changed();
      this.bound = 'after';
      return true;
    }
    const item = await this.#item();
    if (item >= 0 && await this.core.units(item) === 0 && await this.#all_of_item(item)) return this.#leave_list();
    // (an item that holds paragraphs: the paragraph two, and the item two
    // -- with a selection too, which goes first)
    if (this.held && (item >= 0 || await this.#listed(this.list_names))) {
      await this.core.group();
      if (!await this.core.item_break(this.list_names)) return false;
      await this.#changed();
      this.bound = 'after';
      return true;
    }
    const focus = await this.core.kept(FOCUS);
    const block = await this.core.block_of(focus.holder);
    const name = block >= 0 ? await this.core.name(block) : '';
    // (a cell of a table does not become two: a line break in it -- or,
    // where a cell may hold paragraphs, what it holds becomes two of them)
    if (await this.in_table() && !(this.table.paragraphs && name !== this.table.cell)) {
      if (!this.table.paragraphs) return this.break_line();
      await this.core.group();
      if (!await this.core.cell_break(this.plain)) return false;
      await this.#changed();
      this.bound = 'after';
      return true;
    }
    // (in a term: on to what is said of it)
    if (this.entries && name === this.entries.term) {
      for (let node = await this.core.next(block); node >= 0; node = await this.core.next(node)) {
        if (await this.core.kind(node) !== 1 || await this.core.name(node) !== this.entries.item) continue;
        // (the first paragraph in it)
        let first = await this.core.first(node);
        while (first >= 0 && await this.core.kind(first) === 1 && await this.core.name(first) !== this.plain && await this.core.first(first) >= 0
          && await this.core.kind(await this.core.first(first)) === 1) first = await this.core.first(first);
        if (first < 0 || await this.core.kind(first) !== 1 || !await this.core.keep(FOCUS, first, 0, true)) return false;
        await this.#collapse();
        this.bound = 'after';
        return true;
      }
      return false;
    }
    await this.core.group();
    // (in text that keeps its lines: the end of a line, as a file has it)
    if (this.verbatim.has(name)) {
      if (!await this.core.type('\r\n')) return false;
      return this.#changed();
    }
    const other = this.enter_as[name];
    // (at the end of a heading under which an empty paragraph stands --
    // the one that came in with it: on into that one, and no second)
    if (other && focus.holder === block && focus.at === await this.core.units(block) && !await this.selected()) {
      const under = await this.core.next(block);
      if (under >= 0 && await this.core.kind(under) === 1 && await this.core.name(under) === other && await this.core.units(under) === 0
        && await this.core.keep(FOCUS, under, 0, true)) {
        await this.#collapse();
        await this.#away();
        this.bound = 'after';
        return true;
      }
    }
    if (!(other ? await this.core.break_paragraph_as(other) : await this.core.break_paragraph())) {
      // (a heading behind which no paragraph may stand: on to the next
      // place for text behind it -- see `onward`)
      if (!this.onward || !other || await this.selected()) return false;
      for (let node = await this.core.next(block); node >= 0; node = await this.core.next(node)) {
        if (await this.core.kind(node) !== 1) continue;
        const to = await this.core.first_for_text(node);
        if (to < 0 || !await this.core.keep(FOCUS, to, 0, true)) continue;
        await this.#collapse();
        await this.#away();
        this.bound = 'after';
        return true;
      }
      return false;
    }
    await this.#changed();
    this.bound = 'after';
    return true;
  }

  // A line break within the paragraph (Shift+Enter): the element the
  // editor was given for it comes in at the caret, in the place of what is
  // selected. Nothing where there is no such element, or the document
  // takes none there.
  async break_line() {
    this.column = null;
    this.typing = false;
    if (!this.line_break || !await this.core.kept(FOCUS)) return false;
    await this.core.group();
    if (!await this.core.place_element(this.line_break)) return false;
    await this.#changed();
    this.bound = 'after';
    return true;
  }

  // ---- the caret's paragraph, as a text ----
  //
  // What a text area nobody sees is given (view.mjs), so that whoever
  // reads the screen to its user has a text to read from and a caret in
  // it: { text, start, end, backward, breaks } -- the paragraph the caret
  // is in as plain text, and the selection as offsets in it (JavaScript's,
  // as a text area counts), `backward` when the caret is its beginning.
  //
  // The text: the paragraph's characters in the order of the document; a
  // line feed for a line break in it; U+FFFC for any other element without
  // content. An element that comes and goes as a whole says its text like
  // any other (the caret is never in it), and so does a part that is
  // locked: it is there to be read.
  //
  // THE LINES OF THE TEXT ARE THE LINES OF THE PAGE: where the page begins
  // a new line of the paragraph the text has a line feed the document has
  // not, and `breaks` says where those are (offsets in the text, rising).
  // Whoever reads line by line reads what a line of the page says, and a
  // step down is a step into the next line of the text. A line feed is
  // all a text area has to end a line with, so a line the page broke and a
  // line break of the document read alike; they differ in `breaks` only --
  // which is what counts where the text is changed (`retype`, `select`
  // count the characters of the document). Two things keep the lines
  // apart from what would mislead: white space that is a line feed, a
  // carriage return or a tab in the document is a space in the text (the
  // page sets it as one), and a line the page broke at a soft hyphen goes
  // on in the text (the word stays one word).
  //
  // A caret where the page broke a line is before the line feed when it
  // shows at the end of the line, behind it when it shows at the beginning
  // of the next.
  //
  // A selection that reaches out of the paragraph is shown as far as it
  // lies in it: from the caret to the paragraph's end on the anchor's side.
  // Outside of every paragraph there is nothing to read ('').
  async reading() {
    const nothing = { text: '', start: 0, end: 0, backward: false, breaks: [] };
    const { anchor, focus } = await this.selection();
    if (!focus) return nothing;
    // (between elements the caret is in no paragraph -- though the element
    // it is in may be one the engine made a paragraph for, a section for
    // its number: that would be the whole section read)
    const block = await this.core.between(focus.holder) ? -1 : await this.core.block_of(focus.holder);
    if (block < 0) return nothing;
    // the lines the two ends show in: an end where a line was broken is
    // read in its line
    const line = await this.#caret_line();
    let other = line;
    if (anchor && await this.selected()) {
      const keep = this.bound;
      this.bound = 'after';
      const edge = await this.#shown(anchor.holder, anchor.at);
      this.bound = keep;
      other = edge && !edge.mark ? edge.line : Infinity;
    }
    const { text, found, breaks } = await this.#read(block, [focus, anchor ?? focus], [line, other]);
    if (found[0] < 0) return { ...nothing, text, breaks };
    if (found[1] < 0) {
      // the anchor is in another paragraph: before this one, or behind it
      const ends = await this.#ends();
      found[1] = !ends ? found[0] : ends.forward ? 0 : text.length;
    }
    return { text, start: Math.min(found[0], found[1]), end: Math.max(found[0], found[1]), backward: found[0] < found[1], breaks };
  }

  // What an element says as a text area holds it (see `reading`), and
  // where places of the document are in that text: { text, found, breaks }
  // -- `found` an offset for each of `places` (-1 for one that is not in
  // the element). `lines` says for each place the line of the page it is
  // read in: where the page broke a line exactly at the place, it is
  // behind the line feed if that line is the new one or a later one.
  async #read(element, places = [], lines = []) {
    await this.fresh();
    const core = this.core, line_break = this.line_break;
    // the places before the first character of every line of the
    // paragraph but its first
    const soft = [];
    for (const line of (this.geometry.block_lines.get(await core.element_index(element)) ?? []).slice(1)) {
      const edge = this.geometry.line_start(line);
      if (!edge || edge.empty) continue;
      const place = await this.#place(edge);
      if (place.at >= 0) soft.push({ ...place, line });
    }
    const found = places.map(() => -1), breaks = [];
    let text = '';
    // the place that is the offset `unit` of `holder` is here in the text
    const spot = (holder, unit) => {
      const broken = soft.find(s => !s.done && s.holder === holder && s.at === unit);
      if (broken) {
        broken.done = true;
        // (not behind a line break of the document: that line is ended;
        // not behind a soft hyphen: the word goes on)
        if (text !== '' && !text.endsWith('\n') && !text.endsWith(SOFT_HYPHEN)) {
          places.forEach((place, i) => {
            if (found[i] < 0 && place.holder === holder && place.at === unit && !(lines[i] >= broken.line)) found[i] = text.length;
          });
          breaks.push(text.length);
          text += '\n';
        }
      }
      places.forEach((place, i) => { if (found[i] < 0 && place.holder === holder && place.at === unit) found[i] = text.length; });
    };
    const say = async holder => {
      let unit = 0;
      for (let child = await core.first(holder); child >= 0; child = await core.next(child)) {
        const kind = await core.kind(child);
        if (kind === 2) {
          // a text: every character a unit
          for (const character of Array.from(await core.text(child))) {
            spot(holder, unit);
            text += character === '\n' || character === '\r' || character === '\t' ? ' ' : character;
            unit += 1;
          }
        } else if (kind === 1) {
          spot(holder, unit);
          if (line_break !== '' && await core.name(child) === line_break) text += '\n';
          else if (await core.first(child) < 0) text += OBJECT;
          else await say(child);
          unit += 1;
        }
      }
      spot(holder, unit);
    };
    await say(element);
    return { text, found, breaks };
  }

  // A place kept in a slot goes on (or back) over `count` characters as
  // `reading` counts them, without the line feeds of `breaks`: a step of
  // the core for each character -- but an element that comes and goes as
  // a whole is one step and as many characters as it says. False, and the
  // place where the last whole step left it, where the paragraph ends
  // before that many, and where the count ends inside such an element --
  // unless `near`: then the place stays before the element or goes behind
  // it, whichever is nearer (true).
  async #cross(slot, forward, count, near = false) {
    const core = this.core;
    const from = await core.kept(slot);
    if (!from) return false;
    const block = await core.block_of(from.holder);
    while (count > 0) {
      const before = await core.kept(slot);
      const { moved } = await core.move(slot, forward);
      const at = moved ? await core.kept(slot) : null;
      if (!at || await core.block_of(at.holder) !== block) {
        if (at) await core.keep(slot, before.holder, before.at, true);
        return false;
      }
      const atom = await this.#crossed(at, forward);
      const length = atom < 0 ? 1 : Math.max(1, Array.from((await this.#read(atom)).text).length);
      if (length > count) {
        if (near && count * 2 >= length) return true;
        await core.keep(slot, before.holder, before.at, true);
        return near;
      }
      count -= length;
    }
    return true;
  }

  // the element that comes and goes as a whole which a step of the core
  // crossed that ended at a place (forward: it stands before the place;
  // back: behind it), -1 for a step over anything else
  async #crossed(at, forward) {
    if (forward && at.at < 1) return -1;
    const unit = await this.core.unit(at.holder, forward ? at.at - 1 : at.at);
    return unit.kind === 1 && await this.core.atom(unit.node) === unit.node ? unit.node : -1;
  }

  // The element that comes and goes as a whole right behind a place
  // (forward) or right before it, in the place's paragraph: its node, -1
  // for none.
  async #atom_beside(place, forward) {
    const core = this.core;
    await core.keep(SCOUT, place.holder, place.at, true);
    const { moved } = await core.move(SCOUT, forward);
    const at = moved ? await core.kept(SCOUT) : null;
    await core.forget(SCOUT);
    if (!at || await core.block_of(at.holder) !== await core.block_of(place.holder)) return -1;
    return this.#crossed(at, forward);
  }

  // the element that comes and goes as a whole which is all that is
  // selected: its node, -1 for any other selection and for none
  async #atom_selected() {
    const { anchor, focus } = await this.selection();
    if (!anchor || !focus || anchor.holder !== focus.holder || Math.abs(anchor.at - focus.at) !== 1) return -1;
    const unit = await this.core.unit(focus.holder, Math.min(anchor.at, focus.at));
    return unit.kind === 1 && await this.core.atom(unit.node) === unit.node ? unit.node : -1;
  }

  // The element that comes and goes as a whole right behind the caret,
  // else the one right before it: { node, name }, null where none is and
  // where anything is selected. Nothing is selected by asking.
  async atom_beside() {
    const focus = await this.core.kept(FOCUS);
    if (!focus || await this.selected()) return null;
    let node = await this.#atom_beside(focus, true);
    if (node < 0) node = await this.#atom_beside(focus, false);
    return node >= 0 ? { node, name: await this.core.name(node) } : null;
  }

  // The element that comes and goes as a whole where the caret is: the
  // one that is selected, else the one right behind the caret, else the
  // one right before it. It is selected then, as a click selects it (a
  // key asks for it this way where a hand without a pointer wants to say
  // what a field holds). Its node, -1 where none is.
  async atom_here() {
    const focus = await this.core.kept(FOCUS);
    if (!focus) return -1;
    let node = await this.#atom_selected();
    if (node < 0) node = (await this.atom_beside())?.node ?? -1;
    return node >= 0 && await this.go_to(node) ? node : -1;
  }

  // The selection as a text area that showed `reading` has it now: from
  // `start` to `end` of that text, the caret at the end -- at the start
  // with `backward`. (What reads the screen to its user may move the caret
  // of the text area itself; that is told here.) The caret goes there by
  // the steps a hand would take, so it stands where a hand's caret
  // stands; an offset inside an element that comes and goes as a whole is
  // the nearer of its two ends. False where there is no paragraph to
  // count in.
  async select(start, end, { backward = false } = {}) {
    const reading = await this.reading();
    const focus = await this.core.kept(FOCUS);
    if (!focus || await this.core.between(focus.holder) || await this.core.block_of(focus.holder) < 0) return false;
    const limit = offset => Math.max(0, Math.min(reading.text.length, offset));
    const counted = offset => Array.from(reading.text.slice(0, offset)).length - reading.breaks.filter(b => b < offset).length;
    const from = limit(backward ? end : start), to = limit(backward ? start : end);
    // the caret to where the anchor is to be, then on to its own place
    let here = counted(reading.backward ? reading.start : reading.end);
    for (const [offset, extend] of from === to ? [[to, false]] : [[from, false], [to, true]]) {
      const there = counted(offset);
      if (there !== here) await this.#cross(FOCUS, there > here, Math.abs(there - here), true);
      if (extend) break;
      await this.#collapse();
      // (where the caret is now: beside an element that goes as a whole
      // it is not where it was sent)
      here = from === to ? there : counted((await this.reading()).start);
    }
    this.column = null;
    this.typing = false;
    await this.#away();
    // (at the end of a line the page broke, not at the beginning of the next)
    this.bound = reading.breaks.includes(to) ? 'before' : 'after';
    return true;
  }

  // What was done to a text area that showed `reading`: `text` stands in
  // the place of what was selected, of the `before` characters before it
  // and of the `after` characters behind it (typing is 0, 0 and the text;
  // a key held for another form of its letter takes the letter before the
  // caret with it; an input method may take more). The characters are
  // counted as the text area shows them, without the line feeds of
  // `breaks`: an element that comes and goes as a whole is as many as it
  // says, and goes as a whole or not at all -- what would take a part of
  // it is refused. One thing to take back.
  async retype(before, after, text) {
    if (before === 0 && after === 0) {
      if (text.length > 0) return this.insert(text);
      return await this.selected() ? this.erase(-1) : false;
    }
    const { anchor, focus } = await this.selection();
    if (!focus) return false;
    // the first end of the selection goes back, the last one on
    const ends = await this.#ends();
    const first = ends && !ends.forward ? FOCUS : ANCHOR, last = first === FOCUS ? ANCHOR : FOCUS;
    const back = async () => {
      await this.core.keep(ANCHOR, (anchor ?? focus).holder, (anchor ?? focus).at, true);
      await this.core.keep(FOCUS, focus.holder, focus.at, true);
      return false;
    };
    if (!await this.#cross(first, false, before) || !await this.#cross(last, true, after)) return back();
    this.typing = false;
    if (text.length > 0) return await this.insert(text) || back();
    this.column = null;
    await this.core.group();
    if (!await this.core.erase()) return back();
    return this.#changed();
  }

  // ---- what only the page shows of where the caret stands ----
  //
  // A page shows by its looks what a text does not say: that a part may
  // not be changed, that some words come and go as one, that a word is not
  // spelled as the dictionary has it, which page it is. For whoever is
  // told the screen instead of seeing it (view.mjs says it then):
  //
  //   { page, pages, paragraph, locked, atom, misspelled, wrong_before, between }
  //
  // page         the page the caret shows on (0 the first; -1: on none)
  // paragraph    the node of the caret's paragraph (-1 outside of all)
  // locked       the caret is in what the user may not change
  // atom         the element that comes and goes as a whole which is all
  //              that is selected, or which stands right behind the caret:
  //              { node, name, text, attributes: { name: value }, selected }
  // misspelled   the misspelled word the caret is in or at an end of:
  //              { word, start } (`start` its offset in `reading`) -- not
  //              the word that is being typed
  // wrong_before the misspelled word of the paragraph that ends last
  //              before the caret: { word, start }
  // between      the caret's place where it is between elements (see
  //              `between`), null in text
  //
  // null without a caret.
  async standing() {
    const core = this.core;
    const focus = await core.kept(FOCUS);
    if (!focus) return null;
    const caret = await this.caret();
    const block = await core.between(focus.holder) ? -1 : await core.block_of(focus.holder);
    const out = { page: caret ? caret.page : -1, pages: this.description.pages.length, paragraph: block,
      locked: await core.locked(focus.holder), atom: null, misspelled: null, wrong_before: null, between: await this.between() };
    const chosen = await this.#atom_selected();
    const node = chosen >= 0 ? chosen : await this.selected() ? -1 : await this.#atom_beside(focus, true);
    if (node >= 0) {
      const attributes = {};
      for (const declared of await this.attributes_of(node)) if (declared.value !== null) attributes[declared.name] = declared.value;
      out.atom = { node, name: await core.name(node), text: (await this.#read(node)).text, attributes, selected: chosen >= 0 };
    }
    if (block < 0) return out;
    // the misspelled words of the paragraph, by their offsets in its text
    const words = [];
    for (const word of await core.spell_wrong())
      if (await core.block_of(word.from.holder) === block) words.push(word);
    if (words.length === 0) return out;
    const places = [focus], lines = [await this.#caret_line()];
    for (const word of words) { places.push(word.from, word.to); lines.push(Infinity, -1); }
    const { text, found, breaks } = await this.#read(block, places, lines);
    const said = (from, to) => {
      let word = '';
      for (let at = from; at < to; at++) if (!breaks.includes(at)) word += text[at];
      return word;
    };
    words.forEach((_, i) => {
      const from = found[1 + 2 * i], to = found[2 + 2 * i];
      if (from < 0 || to < from || found[0] < 0) return;
      const word = { word: said(from, to), start: from };
      if (found[0] >= from && found[0] <= to) { if (!this.typing) out.misspelled = word; }
      else if (to < found[0] && (!out.wrong_before || from > out.wrong_before.start)) out.wrong_before = word;
    });
    return out;
  }

  // ---- what is a whole only while the pages show nothing of it ----
  //
  // A stylesheet may leave an element out where it stands -- an index term
  // is in the index, a remark is for the author --, and then it comes and
  // goes as a whole: no place in it is on the page. With a switch of the
  // stylesheet the same element shows there, every part of it with a place
  // of its own, and a hand wants to click into it and type. What the pages
  // say decides it, for whoever asks (the application; an editor that is
  // not asked has the rules it was given):

  // Whether the pages show an element of a name WHERE IT STANDS: an
  // element in one of them was processed there (it has a mark -- text set
  // only in a mode, as an index sets its terms, is not shown where it
  // stands), or one that holds no element has its own text set there
  // (the place of its characters is a showing that is in no mode and in
  // no line set again), or one without content has text of the
  // stylesheet where it begins, and no element behind it begins at that
  // point which the text could be for.
  async shows(name) {
    await this.fresh();
    const g = this.geometry;
    for (const { index, span } of await this.core.named(name)) {
      for (let inner = index + 1; inner < index + span; inner++) if (g.marks.has(inner)) return true;
      if (span > 1) continue;
      if ((g.runs.get(index) ?? []).some(run => !run.mode && !run.again)) return true;
      const box = g.made(index), line = g.within.get(index);
      if (!box || box.width <= 0) continue;
      let alone = true;
      for (const [other, at] of g.within) if (other > index && at === line && Math.abs(g.marks.get(other).x - box.x) <= 1) { alone = false; break; }
      if (alone) return true;
    }
    return false;
  }

  // The elements of these names come and go as a whole (`Core.protect`,
  // ATOMIC) -- each for as long as the pages show nothing of it where it
  // stands: asked again after the pages were set, a name is a whole or is
  // none any more. Answers the names that are a whole now.
  async whole_unless_shown(names) {
    const whole = [];
    for (const name of names) {
      // (shown, it stands in its line with no white space before it: its
      // first word is a word of its own to the spelling)
      if (!this.parting.has(name)) { this.parting.add(name); await this.core.spell_apart(name); }
      const shown = await this.shows(name);
      await this.core.protect_as(shown ? 0 : 2, name);
      if (!shown) whole.push(name);
    }
    return whole;
  }

  // ---- the clipboard, as text ----

  // what is selected, as text: a line for every paragraph and every line
  // break in it ('' with nothing selected)
  async copy() {
    if (!await this.selected()) return '';
    const text = await this.core.selected_text(this.line_break);
    if (!this.flowed || !text.includes('\uFFFC')) return text;
    // (a mark for every element that goes as a whole and holds no text:
    // what the page shows for it)
    const shown = await this.#wholes_shown();
    let next = 0;
    return text.replace(/\uFFFC/g, () => shown[next++]?.text ?? '');
  }

  // the elements that go as a whole and hold no text in what the core
  // last copied as text, in their order, each with the text the page shows
  // for it: [{ name, text }]
  async #wholes_shown() {
    const out = [];
    await this.fresh();
    for (const element of await this.core.selected_wholes())
      out.push({ name: await this.core.name(await this.core.element_node(element)), text: this.geometry.written(element) });
    return out;
  }

  // ---- the clipboard, with marks ----
  //
  // What is copied is said as HTML too, and what is put in is read from
  // HTML (clipboard.mjs): paragraphs, the marks called bold, italic and
  // underline, the lists called bullets and numbers, line breaks -- as far
  // as the editor was given elements for them (`marks`, `lists`,
  // `line_break`) and the document takes them where they come in.

  // what is selected, as paragraphs of runs with their marks (see
  // clipboard.mjs); [] with nothing selected
  async copy_rich() {
    const paragraphs = [];
    if (!await this.selected()) return paragraphs;
    // (the marks that are open, undefined for an element that is none)
    const open = [];
    let current = null;
    // (A paragraph may hold paragraphs -- a footnote stands in a line and
    // holds some: what stands behind it in that line is no text of the
    // footnote's last paragraph, and goes on in a paragraph of its own.
    // `nested`: how many elements were open in the line where its
    // paragraphs began; `resume`: the line goes on behind them.)
    let nested = -1, resume = false;
    const on = () => { if (resume) { current = { list: null, runs: [] }; paragraphs.push(current); resume = false; } };
    // (`flowed`: an element that goes as a whole and holds no text is the
    // text the page shows for it -- those of what is selected, in their
    // order; in the tokens each is an element that ends where it began)
    let shown = [];
    if (this.flowed && (await this.core.selected_text(this.line_break)).includes('\uFFFC')) shown = await this.#wholes_shown();
    let empty = null;
    // (the paragraphs whose text does not keep its lines)
    const flowing = new Set();
    let keeps = false;
    // (`carries`: text in the element for an address has that address
    // with it -- the addresses of the elements that are open, null for
    // an element that has none)
    const form = this.carries ? await this.#address() : null, leads = [];
    const led = () => leads.findLast(address => address !== null);
    for (const token of await this.core.selected_tokens()) {
      if (shown.length > 0) {
        if (token.close && empty !== null && empty === shown[0].name) {
          const { text } = shown.shift();
          if (text && current) current.runs.push({ text, marks: Array.from(new Set(open.slice(0, -1).filter(handle => handle))) });
        }
        empty = token.open !== undefined ? token.open : null;
      }
      if (token.paragraph !== undefined) {
        if (current && open.length > 0 && nested < 0) nested = open.length;
        const list = Object.entries(this.lists).find(([, known]) => known.list === token.parent && known.item === token.paragraph);
        current = { list: list ? list[0] : null, runs: [] };
        paragraphs.push(current);
        resume = false;
        keeps = this.verbatim.has(token.paragraph);
        if (!keeps) flowing.add(current);
      } else if (!current) continue;
      else if (token.open !== undefined) {
        on();
        // (an element may be one mark or another by an attribute: bold
        // AND italic is one of them in the other)
        open.push(this.#mark_of(token.open, token.attributes));
        leads.push(form && token.open === form.element && token.attributes?.[form.attribute] ? token.attributes[form.attribute] : null);
        if (token.open === this.line_break) current.runs.push({ br: true });
      } else if (token.close) {
        open.pop();
        leads.pop();
        if (nested >= 0 && open.length < nested) { nested = -1; resume = true; }
      } else {
        on();
        if (!keeps) flowing.add(current);
        const marks = Array.from(new Set(open.filter(handle => handle))), href = led();
        current.runs.push(href === undefined ? { text: token.text, marks } : { text: token.text, marks, href });
      }
    }
    // (`flowed`: a run of white space of the file is the one space the
    // page sets it as, and none stands at the ends of a paragraph -- but
    // in text that keeps its lines)
    if (this.flowed) for (const paragraph of paragraphs) {
      if (!flowing.has(paragraph)) continue;
      let spaced = true;
      for (const run of paragraph.runs) {
        if (run.br) { spaced = true; continue; }
        run.text = run.text.replace(/[ \t\r\n]+/g, ' ');
        if (spaced && run.text.startsWith(' ')) run.text = run.text.slice(1);
        if (run.text !== '') spaced = run.text.endsWith(' ');
      }
      for (let i = paragraph.runs.length - 1; i >= 0; i--) {
        const run = paragraph.runs[i];
        if (run.br) break;
        run.text = run.text.replace(/ +$/, '');
        if (run.text !== '') break;
      }
      paragraph.runs = paragraph.runs.filter(run => run.br || run.text !== '');
    }
    return paragraphs;
  }

  // ... and as HTML ('' with nothing selected)
  async copy_html() {
    const paragraphs = await this.copy_rich();
    return paragraphs.length > 0 ? to_html(paragraphs, { more: this.carries }) : '';
  }

  // the marks of the `count` characters just typed before the caret made
  // what they are to be: every mark of the documents laid or taken
  async #marks_typed(count, wanted) {
    const focus = await this.core.kept(FOCUS);
    await this.core.keep(ANCHOR, focus.holder, focus.at - count, false);
    // (two handles may be one element -- "sub" of the hints and
    // "subscript" of a list to choose from: it is asked once, and wanted
    // where one of its handles is)
    const form = handle => `${this.marks[handle]}\t${handle in this.told ? JSON.stringify(this.told[handle]) : ''}`;
    const asked = new Set(), want = new Set(wanted.filter(handle => handle in this.marks).map(form));
    for (const handle of Object.keys(this.marks)) {
      const is = form(handle);
      if (asked.has(is)) continue;
      asked.add(is);
      const has = await this.#has(handle);
      if (has !== want.has(is)) await this.#put(handle, !has);
    }
    await this.#collapse();
  }

  // Paragraphs put in at the caret, in the place of what is selected (see
  // clipboard.mjs for their form): the first goes on in the paragraph of
  // the caret, every other in a paragraph of its own -- behind a line
  // break or a space where the document takes no second paragraph. Text
  // has the marks it comes with and no others; a paragraph that is an
  // item of a list becomes one where the editor was given such a list
  // (the first only where the caret stood in a paragraph without
  // content). All of it is taken back as one. False where nothing came in.
  async paste_rich(paragraphs) {
    this.column = null;
    this.typing = false;
    this.pending.clear(); this.waiting.clear();
    if (paragraphs.length === 0 || !await this.core.kept(FOCUS)) return false;
    await this.core.group();
    if (await this.selected() && !await this.core.erase()) return false;
    const breaks = async () => (this.line_break !== '' && await this.core.place_element(this.line_break)) || this.core.type(' ');
    const begun = await this.core.block_of((await this.core.kept(FOCUS)).holder);
    const bare = begun >= 0 && await this.core.units(begun) === 0;
    let first = true, any = false, listed = false;
    for (const paragraph of paragraphs) {
      const known = paragraph.list ? this.lists[paragraph.list] : null;
      // (in an item that HOLDS paragraphs an item that comes in, and what
      // comes behind one, is the next item, as the Enter key makes it
      // there; a plain paragraph put into an item is a paragraph of it)
      if (!first && !(this.held && (listed || known) && await this.core.held(this.list_names)
        ? await this.core.item_break(this.list_names) : await this.core.break_paragraph())) await breaks();
      if (!first) any = true;
      // (the text of a link: its runs, whatever marks they have, are ONE
      // element for the address -- the place before the first of them is
      // kept through what the marks do, and the element is laid from
      // there to the caret when the last of them has come in. Only where
      // every place is its own, `exact`: where text goes on as the
      // character before it is, what is typed behind a link is typed
      // into it, and the text of a link comes in as text.)
      const form = this.carries && this.exact && paragraph.runs.some(run => run.href) ? await this.#address() : null;
      let leading = null;
      const led = async () => { if (leading !== null) { await this.#linked(form, leading); leading = null; } };
      for (const run of paragraph.runs) {
        if (run.br) { await led(); if (await breaks()) any = true; continue; }
        if (run.text === '') continue;
        if (leading !== null && run.href !== leading) await led();
        if (form && run.href && leading === null) {
          const here = await this.core.kept(FOCUS);
          if (await this.core.keep(LINK, here.holder, here.at, false)) leading = run.href;
        }
        if (!await this.core.type(run.text)) continue;
        any = true;
        await this.#marks_typed(Array.from(run.text).length, run.marks ?? []);
      }
      await led();
      if (known && (!first || bare)) {
        if (!this.held) await this.core.list_on(known.list, known.item, this.plain, this.list_names);
        // (an item that holds its paragraph: one of this list it is
        // already where the item before it was; of the other kind it
        // leaves that list first)
        else if (!await this.core.held([known.list])) {
          if (await this.core.held(this.list_names)) await this.core.held_off(this.list_names);
          await this.core.held_on(known.list, known.item, this.plain, this.list_names);
        }
      }
      // (a paragraph behind an item this made is an item by the Enter key: it is none where it came as none)
      else if (!known && !first && listed && await this.#listed(this.list_names)) await this.#list_off();
      listed = !!known && (!first || bare);
      first = false;
    }
    if (!any) return false;
    return this.#changed();
  }

  // The element an address comes in as (`carries`): { element, attribute }
  // -- the one the editor was given, else the mark `link` of the handles
  // with the attribute of it that is an address (href, with any prefix,
  // or url) --, where the document type declares it so; null else.
  async #address() {
    if (this.address_form !== undefined) return this.address_form;
    this.address_form = null;
    const link = this.marks.link;
    const element = this.address?.element ?? (typeof link === 'string' ? link : link?.element);
    if (!element) return null;
    const declared = await this.core.declared_named(element);
    const attribute = this.address?.attribute ?? declared.find(d => /(^|:)href$|^url$/.test(d.name))?.name;
    if (attribute && declared.some(d => d.name === attribute)) this.address_form = { element, attribute };
    return this.address_form;
  }

  // What came in between the place kept as LINK and the caret leads to
  // an address: ONE element for it around all of that -- the text and the
  // marks laid in it --, where the document takes it there; the caret
  // behind it. (The two places are taken out of the marks they ended up
  // in: what is selected begins and ends in one element then.)
  async #linked(form, href) {
    const core = this.core;
    let from = await core.kept(LINK), to = await core.kept(FOCUS);
    await core.forget(LINK);
    if (!from || !to) return false;
    const above = async holder => { const out = [holder]; for (let n = await core.parent(holder); n >= 0; n = await core.parent(n)) out.push(n); return out; };
    const up = await above(from.holder), common = (await above(to.holder)).find(n => up.includes(n));
    if (common === undefined) return false;
    while (from.holder !== common && from.at === 0) from = { holder: await core.parent(from.holder), at: await core.offset(from.holder) };
    while (to.holder !== common && to.at === await core.units(to.holder)) to = { holder: await core.parent(to.holder), at: await core.offset(to.holder) + 1 };
    if (from.holder !== common || to.holder !== common || to.at <= from.at) return false;
    let made = false;
    await core.keep(ANCHOR, from.holder, from.at, false);
    await core.keep(FOCUS, to.holder, to.at, true);
    if (await core.mark(form.element)) {
      const whole = await this.element_selected();
      if (whole && whole.name === form.element && await core.set_attribute(whole.node, form.attribute, href)) {
        await core.keep(FOCUS, await core.parent(whole.node), await core.offset(whole.node) + 1, true);
        made = true;
      } else await core.unmark(form.element);
    }
    await this.#collapse();
    return made;
  }

  // HTML put in at the caret: what of it this editor has elements for
  async paste_html(html) { return this.paste_rich(from_html(html, { more: this.carries })); }

  // what is selected goes, and is the answer; null where it may not go
  async cut() {
    this.column = null;
    this.typing = false;
    const text = await this.copy();
    if (text === '' && !await this.selected()) return '';
    await this.core.group();
    if (!await this.core.erase()) return null;
    await this.#changed();
    return text;
  }

  // text put in at the caret, in the place of what is selected: every
  // line of it a paragraph
  async paste(text) {
    this.column = null;
    this.typing = false;
    if (text.length === 0 || !await this.core.kept(FOCUS)) return false;
    await this.core.group();
    if (!await this.core.paste(text)) return false;
    return this.#changed();
  }

  // after a command that changed the document: no selection, the caret
  // held to what stands before it, the page set anew
  async #changed() {
    this.pending.clear(); this.waiting.clear();
    await this.#collapse();
    this.bound = 'before';
    await this.#renew();
    return true;
  }

  // the anchor to where the caret is
  async #collapse() {
    const focus = await this.core.kept(FOCUS);
    if (focus) await this.core.keep(ANCHOR, focus.holder, focus.at, true);
  }

  // the last group of steps taken back, or taken again
  async undo() { return this.#history(() => this.core.undo()); }
  async redo() { return this.#history(() => this.core.redo()); }
  // THE LAST COMMAND TAKEN BACK AS IF IT HAD NOT BEEN GIVEN: nothing of it
  // is left to take again, and the selection is what it was before it
  // (`was`: what `selection()` said then, `bound` the editor's then) --
  // for a page that takes back a command the stylesheet did not set
  // (`View.on_unset`). False where there was nothing to take back.
  async revoke(was = null, bound = 'before') {
    this.typing = false;
    this.column = null;
    this.pending.clear(); this.waiting.clear();
    if (await this.core.revoke() < 1) return false;
    for (const [slot, place] of [[ANCHOR, was?.anchor], [FOCUS, was?.focus]]) if (place) await this.core.keep(slot, place.holder, place.at, true);
    this.bound = bound;
    await this.#renew();
    return true;
  }
  async #history(take) {
    this.typing = false;
    this.column = null;
    if (await take() < 1) return false;
    this.bound = 'before';
    await this.#renew();
    return true;
  }
}
