// web/terms.mjs -- the index terms of a DocBook document, read, made and
// changed: what the panel of an index (web/index.mjs) and its card work
// with, without a screen.
//
//   import { Terms } from './terms.mjs';
//   const terms = new Terms(editor);
//   await terms.able()                       // null where the document type has no index terms
//   const index = await terms.index();       // the index as it will be filed (web/filing.mjs)
//   await terms.make({ primary: { text: 'tides' } }, await terms.here());
//   await terms.reword(index, line, 'tide');  // every term of a line, one step
//
// Whoever calls is inside a turn of the page's view (`view.run`): a
// command here is several questions to the core. EVERY COMMAND THAT
// CHANGES THE DOCUMENT IS ONE STEP OF ITS HISTORY, however many terms it
// changes, and one that the document type does not take leaves nothing
// behind: what it had done is taken back as if it had not been asked.
// The pages are set after it as after any command of the editor.
//
// An index term is, to the user, a whole while the pages show nothing of
// it (Editor `whole_unless_shown`): what is in it is written here as the
// HOST writes, the term itself comes and goes as the user's -- where the
// user may not change the text, no term comes in.
//
// The names are DocBook's (`indexterm`, `primary`, `secondary`,
// `tertiary`, `see`, `seealso`; `class`, `startref`, `significance`,
// `zone`, `sortas`); the attribute that names a term is the one its
// declaration says is an ID (`xml:id`, in an older DocBook `id`).
//
// A PART OF A TERM MAY BE MARKED UP -- an identifier is written in the
// index as the text writes it, `<primary><function>element</function>
// (flow object class)</primary>` --, and is filed by its TEXT alone. A
// part is { text, sortas, runs, shape }: `runs` its text piece by piece,
// each with the elements around it from the outermost in ([{ text, wraps:
// [[name, { attribute: value }]] }]), `shape` the part as it is written
// without its attributes -- its text where it has no markup. A part that
// is GIVEN says `runs`, or `mark` (the name of an element around its
// name: `runs_of`), or neither -- then it is written as it was.
import { index_of, squeezed, places_of, sought, stands, sentence_of, NAMES } from './filing.mjs';

const PARTS = ['primary', 'secondary', 'tertiary'];
// places kept through the steps of a command (the editor has 0 to 3)
const FROM = 6, TO = 7;

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'' };
const resolved = text => text.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[A-Za-z][\w.-]*);/g, (all, name) => (name[0] !== '#' ? NAMED[name] ?? all
  : String.fromCodePoint(name[1] === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1)))));
// the text of a piece of a document as it is written, without its tags
const plain = written => resolved(written.replace(/<[^>]*>/g, ''));
const attributes_of = tag => {
  const out = {};
  for (const [, name, a, b] of tag.matchAll(/\s([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) out[name] = resolved(a ?? b);
  return out;
};
// The text of a part piece by piece, each with the elements around it
// from the outermost in; white space as a page sets it.
function runs_in(inner) {
  const runs = [], stack = [];
  for (const [token, close, name, tag, empty] of inner.matchAll(/<(\/?)([^\s<>\/]+)((?:\s[^<>]*?)?)(\/?)>|[^<]+/g)) {
    if (name === undefined) {
      const text = resolved(token).replace(/[ \t\n\r]+/g, ' '), wraps = stack.map(([n, given]) => [n, { ...given }]), last = runs[runs.length - 1];
      if (last && JSON.stringify(last.wraps) === JSON.stringify(wraps)) last.text += text; else runs.push({ text, wraps });
    } else if (close) stack.pop();
    else if (!empty) stack.push([name, attributes_of(tag)]);
  }
  for (let i = 1; i < runs.length; i++) if (runs[i - 1].text.endsWith(' ') && runs[i].text.startsWith(' ')) runs[i].text = runs[i].text.slice(1);
  if (runs.length > 0) { runs[0].text = runs[0].text.replace(/^ /, ''); runs[runs.length - 1].text = runs[runs.length - 1].text.replace(/ $/, ''); }
  return runs.filter(run => run.text !== '');
}
// a part as it is written, without the attributes of its markup
const shape_in = inner => squeezed(resolved(inner.replace(/<([^\s<>\/]+)(?:\s[^<>]*?)?(\/?)>/g, '<$1$2>')));
// the same of runs
export const shape_of = runs => runs.map(run => run.wraps.map(([name]) => `<${name}>`).join('') + run.text + [...run.wraps].reverse().map(([name]) => `</${name}>`).join('')).join('');
const same_runs = (a, b) => JSON.stringify((a ?? []).map(run => [run.text, run.wraps])) === JSON.stringify((b ?? []).map(run => [run.text, run.wraps]));

// THE RUNS OF A WORDING THAT IS A NAME: `mark` the element around it (the
// name of one, or the elements from the outermost in as a run has them;
// '' or none: no markup). What stands behind the name in parentheses says
// which thing of that name is meant and stands OUTSIDE the markup:
// "element (flow object class)" in `function` is the function `element`
// and, plain, " (flow object class)".
export function runs_of(text, mark = '') {
  const said = squeezed(text), wraps = typeof mark === 'string' ? (mark ? [[mark, {}]] : []) : mark ?? [];
  if (said === '') return [];
  if (wraps.length === 0) return [{ text: said, wraps: [] }];
  const m = /^(.*?\S)(\s+\([^()]*\))$/.exec(said);
  return m ? [{ text: m[1], wraps }, { text: m[2], wraps: [] }] : [{ text: said, wraps }];
}
// The element a part marks its name with -- its one run, or the first of
// two where the second is plain: what `runs_of` writes --, '' for a part
// without markup, null for one that is written otherwise.
export function mark_of(part) {
  const runs = part?.runs ?? [];
  if (runs.every(run => run.wraps.length === 0)) return '';
  if (runs.length > 2 || runs[0].wraps.length !== 1 || (runs.length === 2 && runs[1].wraps.length > 0)) return null;
  return same_runs(runs, runs_of(runs.map(run => run.text).join(''), [runs[0].wraps[0]])) ? runs[0].wraps[0][0] : null;
}
// ANOTHER WORDING IN THE FORM OF A PART: the name in the element that
// part has its name in; several names with one sign between them -- keys
// pressed together, `<keycap>Ctrl</keycap>+<keycap>Z</keycap>` -- each in
// that element again; a part written otherwise: plain.
export function runs_like(text, was) {
  const said = squeezed(text), runs = was?.runs ?? [];
  if (said === '' || runs.every(run => run.wraps.length === 0)) return runs_of(said);
  if (mark_of(was)) return runs_of(said, [runs[0].wraps[0]]);
  if (runs.length === 1) return [{ text: said, wraps: runs[0].wraps }];
  const between = runs[1].text, wraps = runs[0].wraps;
  const so = runs.length % 2 === 1 && !/[\p{L}\p{N}]/u.test(between) && runs.every((run, i) => (i % 2 === 1 ? run.wraps.length === 0 && run.text === between : JSON.stringify(run.wraps) === JSON.stringify(wraps)));
  const pieces = so ? said.split(between) : [];
  if (pieces.length < 2 || pieces.some(piece => piece.trim() === '')) return runs_of(said);
  return pieces.flatMap((piece, i) => (i === 0 ? [{ text: piece, wraps }] : [{ text: between, wraps: [] }, { text: piece, wraps }]));
}

// An index term as it is written (`Core.xml` of its element): see
// web/filing.mjs for what one is; a part is { text, sortas, runs, shape }
// (and `wraps`: the elements its text stands in alone, null where it is
// written in more than one run).
export function term_of(written, id_name = 'xml:id') {
  const head = /^<[^\s<>\/]+((?:\s[^<>]*?)?)\/?>/.exec(written), given = attributes_of(head ? head[1] : '');
  const parts = {};
  for (const [, name, tag, inner] of written.slice(head ? head[0].length : 0).matchAll(/<(primary|secondary|tertiary|see|seealso)\b((?:\s[^<>]*?)?)(?:\/>|>([\s\S]*?)<\/\1\s*>)/g)) {
    const runs = runs_in(inner ?? '');
    (parts[name] ??= []).push({ text: squeezed(plain(inner ?? '')), sortas: attributes_of(tag).sortas ?? '', runs, shape: shape_in(inner ?? ''), wraps: runs.length === 0 ? [] : runs.length === 1 ? runs[0].wraps : null });
  }
  const one = name => parts[name]?.[0] ?? null;
  return {
    primary: one('primary'), secondary: one('secondary'), tertiary: one('tertiary'),
    see: one('see')?.text || null, seealso: (parts.seealso ?? []).map(part => part.text).filter(text => text),
    kind: given.class === 'startofrange' || given.class === 'endofrange' ? given.class : '',
    id: given[id_name] ?? '', startref: given.startref ?? '', preferred: given.significance === 'preferred',
    zone: (given.zone ?? '').split(/\s+/).filter(id => id), type: given.type ?? null,
  };
}

// a name for a range out of the text it is filed under
const named_of = text => {
  const word = [...text.normalize('NFKD')].filter(c => /[A-Za-z0-9 _-]/.test(c)).join('').trim().toLowerCase().replace(/[ _]+/g, '-').replace(/-+/g, '-').slice(0, 32).replace(/^-|-$/g, '');
  return `ix.${word || 'range'}`;
};

export class Terms {
  constructor(editor, { element = 'indexterm', titles = ['title', 'subtitle', 'titleabbrev', 'info'], by_letters = true } = {}) {
    this.editor = editor;
    this.core = editor.core;
    this.element = element;
    // (elements a term for a whole section does not go into: its heading)
    this.titles = new Set(titles);
    this.by_letters = by_letters;
    this.can = undefined;
    this.raw = null;
    this.kept = null;
    // why the last command was not done ('' where it was)
    this.why = '';
  }

  // WHAT THE DOCUMENT TYPE HAS OF AN INDEX: null where it declares no
  // index term with a primary, else { id, range, preferred, sortas,
  // zone, parts, names } -- the name of the attribute that names a term, whether
  // a term can begin and end a range, say that it is the place to read
  // first, say what a part is sorted as, and the parts it has beside the
  // primary.
  async able() {
    if (this.can !== undefined) return this.can;
    const declared = new Set((await this.core.elements_declared()).map(e => e.name));
    if (!declared.has(this.element) || !declared.has('primary')) return (this.can = null);
    const own = await this.core.declared_named(this.element), has = name => own.some(a => a.name === name);
    const id = own.find(a => a.id)?.name ?? '';
    const held = (await this.core.elements_declared()).find(e => e.name === 'primary')?.holds ?? [];
    this.can = {
      // (the elements a name is marked up with in a part, of those this document type takes there)
      names: NAMES.filter(name => held.includes(name)),
      id, range: id !== '' && has('class') && has('startref'), preferred: has('significance'), zone: has('zone'),
      sortas: (await this.core.declared_named('primary')).some(a => a.name === 'sortas'),
      parts: ['secondary', 'tertiary', 'see', 'seealso'].filter(name => declared.has(name)),
    };
    return this.can;
  }

  // THE TERMS OF THE DOCUMENT, in its order: each as `term_of` says it,
  // with `node`, its element.
  async read() {
    const can = await this.able();
    if (!can) return [];
    const out = [];
    let raw = '';
    for (const { index } of await this.core.named(this.element)) {
      const node = await this.core.element_node(index), written = await this.core.xml(node);
      raw += `${node}\n${written}\n`;
      out.push({ node, written });
    }
    // (nothing of them is another: the terms read last, the same objects)
    if (raw === this.raw && this.kept) return this.kept.terms;
    this.raw = raw;
    this.kept = null;
    return out.map(({ node, written }) => ({ ...term_of(written, can.id || 'xml:id'), node }));
  }

  // THE INDEX AS IT WILL BE FILED (web/filing.mjs `index_of`), made of the
  // terms as they stand. While no term is another the answer is the SAME
  // OBJECT: who shows it asks after every change and compares.
  async index() {
    const terms = await this.read();
    if (this.kept && this.kept.terms === terms) return this.kept;
    this.kept = index_of(terms, { by_letters: this.by_letters });
    return this.kept;
  }

  // ---- places ----

  // where a place stands in the order of the document: the offsets from
  // the document element down
  async #order(place) {
    const out = [place.at];
    for (let node = place.holder; node >= 0 && await this.core.kind(node) === 1; node = await this.core.parent(node)) out.unshift(await this.core.offset(node));
    return out;
  }

  // the element a name is marked up with that a node is or is in, within
  // its paragraph: its node, -1
  async #named(node) {
    const names = (await this.able())?.names ?? [];
    for (let at = node; at >= 0 && await this.core.kind(at) === 1 && !await this.core.between(at); at = await this.core.parent(at)) {
      if (names.includes(await this.core.name(at))) return at;
      if (await this.core.block_of(at) === at) break;
    }
    return -1;
  }

  // the index term a node is or is in, -1
  async #term_around(node) {
    for (let at = node; at >= 0 && await this.core.kind(at) === 1; at = await this.core.parent(at)) if (await this.core.name(at) === this.element) return at;
    return -1;
  }

  // WHAT "INDEX THIS" IS ASKED OF: null without a caret, else
  // { text, from, to, several, selected, term, mark } -- with a selection
  // (`selected`) its text and its two ends in the order of the document,
  // `several` where it reaches over more than one paragraph; without one
  // the word at the caret and its ends ('' and the caret where it stands
  // at no word). `mark`: the
  // element of a name all of it lies in (`function`, `option`; ''), which
  // the primary is then marked up with. `term`: the
  // index term the caret is in, or -- with nothing selected -- stands
  // right behind, or whose word it is in (its node, -1): that one is
  // opened, not a second one made.
  async here() {
    const core = this.core, { anchor, focus } = await this.editor.selection();
    if (!focus) return null;
    const term = await this.#term_around(focus.holder);
    if (term >= 0) return { text: '', from: focus, to: focus, several: false, selected: false, term };
    let from = focus, to = focus, text = '';
    if (anchor && (anchor.holder !== focus.holder || anchor.at !== focus.at)) {
      const a = await this.#order(anchor), b = await this.#order(focus);
      let first = true;
      for (let i = 0; i < a.length && i < b.length; i++) if (a[i] !== b[i]) { first = a[i] < b[i]; break; }
      [from, to] = first ? [anchor, focus] : [focus, anchor];
      text = await this.editor.copy();
    } else {
      // (the word around the caret: selected for the question, and the selection put back)
      if (!await core.between(focus.holder) && await core.select_word()) {
        const a = await core.kept(0), b = await core.kept(1);
        if (a && b && a.holder === b.holder && a.at !== b.at) {
          [from, to] = a.at < b.at ? [a, b] : [b, a];
          text = await core.selected_text();
        }
      }
      await core.keep(0, focus.holder, focus.at, true);
      await core.keep(1, focus.holder, focus.at, true);
    }
    const several = text.includes('\n') || (await core.block_of(from.holder)) !== (await core.block_of(to.holder));
    // (right behind a term: where the caret is put when it is taken to one
    // that is not shown -- with nothing selected; what is selected is what is asked of)
    const selected = !!anchor && (anchor.holder !== focus.holder || anchor.at !== focus.at);
    const behind = selected ? -1 : (await this.#before(focus))[0] ?? (await this.#before(from))[0] ?? -1;
    // (in an element a name is marked up with: the name is the primary,
    // marked up so -- the whole of it where nothing is selected, or all of
    // it is; and the term then stands before that element)
    let mark = '', word = squeezed(text.split('\n')[0]);
    const named = several ? -1 : await this.#named(from.holder);
    if (named >= 0 && named === await this.#named(to.holder)) {
      mark = await core.name(named);
      const all = squeezed(plain(await core.xml(named)));
      if (!selected || word === all) {
        word = all;
        const parent = await core.parent(named), at = await core.offset(named);
        from = { holder: parent, at };
        to = { holder: parent, at: at + 1 };
      }
    }
    return { text: word, from, to, several, selected, term: behind, mark };
  }

  // the index term the caret is in: its node, -1
  async within() {
    const focus = await this.core.kept(1);
    return focus ? this.#term_around(focus.holder) : -1;
  }

  // the index terms the caret stands at: the one it is in, or those it
  // stands right behind, side by side -- their nodes, the nearest first
  async at_caret() {
    const focus = await this.core.kept(1);
    if (!focus) return [];
    const around = await this.#term_around(focus.holder);
    return around >= 0 ? [around] : this.#before(focus);
  }

  // The index terms a place stands at, side by side, the nearest first:
  // where the caret is put when it is taken to such a term
  // (`Editor.land`). Those right before the place -- the caret is put
  // behind a term. Where none stands there, those from the place to the
  // end of what holds it, if nothing else follows: a term that ends its
  // paragraph has the caret BEFORE it and those beside it. And for a place
  // at the very beginning of a paragraph those that stand right before
  // that paragraph, between it and the one before.
  async #before(place) {
    const core = this.core, out = [];
    const is_term = async unit => unit.kind === 1 && await core.name(unit.node) === this.element;
    let holder = place.holder, at = place.at;
    for (let depth = 0; depth < 8; depth++) {
      for (let k = at - 1; k >= 0 && out.length < 16; k--) {
        const unit = await core.unit(holder, k);
        if (!await is_term(unit)) break;
        out.push(unit.node);
      }
      if (out.length > 0) break;
      if (depth === 0) {
        const behind = [];
        for (let k = at; behind.length <= 16; k++) {
          const unit = await core.unit(holder, k);
          if (unit.kind < 0 && behind.length > 0) return behind;
          if (!await is_term(unit)) break;
          behind.push(unit.node);
        }
      }
      if (at > 0) break;
      at = await core.offset(holder);
      holder = await core.parent(holder);
      if (holder < 0 || await core.kind(holder) !== 1) break;
    }
    return out;
  }

  // the term of a node as it stands now (null: no index term)
  async term_at(node) {
    if (node < 0 || await this.core.kind(node) !== 1 || !await this.core.in_document(node) || await this.core.name(node) !== this.element) return null;
    const can = await this.able();
    return { ...term_of(await this.core.xml(node), can?.id || 'xml:id'), node };
  }

  // the term that ends the range a term begins, or begins the one it ends (null)
  async other_end(term) {
    if (term.kind === '') return null;
    for (const other of await this.read()) {
      if (term.kind === 'startofrange' && other.kind === 'endofrange' && term.id && other.startref === term.id) return other;
      if (term.kind === 'endofrange' && other.kind === 'startofrange' && other.id && other.id === term.startref) return other;
    }
    return null;
  }

  // THE SECTION THE CARET IS IN, for a term over all of it: null where it
  // is in none, else { node, name, from, to } -- the nearest element
  // around the caret that takes no text and begins with a heading, the
  // beginning of its first paragraph that is no heading, and the end of
  // its last.
  async section_here() {
    const core = this.core, { focus } = await this.editor.selection();
    if (!focus) return null;
    for (let node = focus.holder; node >= 0 && await core.kind(node) === 1; node = await core.parent(node)) {
      // (what is said about a text -- its `info` -- is no section of it)
      if (!await core.between(node) || this.titles.has(await core.name(node))) continue;
      const held = await core.children(node, 0);
      if (held.length < 2 || !this.titles.has(held[0].name)) continue;
      const first = await this.#paragraph(node, false), last = await this.#paragraph(node, true);
      if (first < 0 || last < 0) continue;
      return { node, name: await core.name(node), from: { holder: first, at: 0 }, to: { holder: last, at: await core.units(last) } };
    }
    return null;
  }

  // the first (or the last) element in a node that takes text, is no
  // heading and keeps no lines: a paragraph a term can stand in
  async #paragraph(node, last, depth = 0) {
    if (depth > 12) return -1;
    const held = await this.core.children(node, 0);
    for (const child of last ? held.reverse() : held) {
      if (this.titles.has(child.name) || child.whole || child.locked) continue;
      if (child.text) { if (!this.editor.verbatim.has(child.name)) return child.node; continue; }
      if (!child.holds) continue;
      const found = await this.#paragraph(child.node, last, depth + 1);
      if (found >= 0) return found;
    }
    return -1;
  }

  // ---- commands ----

  // One command: `steps` is given `step` (a step of the core counted:
  // true if it was taken) and answers whether all of it was done. What a
  // command that was not done had taken is taken back, and nothing of it
  // is left to take again.
  async #command(steps) {
    const editor = this.editor, core = this.core;
    this.why = '';
    editor.typing = false;
    editor.column = null;
    await core.group();
    let taken = 0;
    const step = async asked => { if (await asked) { taken++; return true; } return false; };
    let done = false;
    try { done = await steps(step); } catch (error) { if (taken > 0) await core.revoke(); throw error; }
    if (!done) {
      if (taken > 0) await core.revoke();
      if (!this.why) this.why = 'the document type does not take that';
      return false;
    }
    if (taken === 0) return true;
    editor.pending.clear(); editor.waiting.clear();
    const focus = await core.kept(1);
    if (focus) await core.keep(0, focus.holder, focus.at, true);
    editor.bound = 'before';
    if (editor.hurry && editor.hurry()) editor.stale = true; else await editor.set();
    return true;
  }

  // the node of a part of a term (the n-th of its name), -1
  async #part(term, name, nth = 0) {
    for (let child = await this.core.first(term); child >= 0; child = await this.core.next(child))
      if (await this.core.kind(child) === 1 && await this.core.name(child) === name && nth-- === 0) return child;
    return -1;
  }

  // runs written at the end of what an element holds: text, and around
  // it the elements a run says
  async #write(step, node, runs) {
    for (const run of runs) {
      let into = node, at = await this.core.units(node);
      for (const [wrap, given] of run.wraps) {
        if (!await step(this.core.insert_element(into, at, wrap, true))) return false;
        into = (await this.core.unit(into, at)).node;
        at = 0;
        for (const [attribute, value] of Object.entries(given)) if (!await step(this.core.set_attribute(into, attribute, value, true))) return false;
      }
      if (run.text !== '' && !await step(this.core.replace_text(into, at, at, run.text, true))) return false;
    }
    return true;
  }

  // the runs a part that is given is to have: those it says, those of
  // the element it says its name is marked with, and where it says
  // neither -- a wording typed anew -- as the part it takes the place of
  // marked its name (null for a new part: plain)
  #runs(part, was = null) {
    if (part.runs !== undefined && part.runs !== null) return part.runs;
    if (part.mark !== undefined && part.mark !== null) return runs_of(part.text, part.mark);
    if (part.wraps !== undefined && part.wraps !== null) return part.text === '' ? [] : [{ text: part.text, wraps: part.wraps }];
    if (!was) return runs_of(part.text);
    return squeezed(part.text) === was.text ? was.runs ?? runs_of(part.text) : runs_like(part.text, was);
  }

  // a part written into a term at a unit of its content
  async #lay(step, term, at, name, part) {
    if (!await step(this.core.insert_element(term, at, name, true))) return false;
    const into = (await this.core.unit(term, at)).node;
    if (part.sortas && !await step(this.core.set_attribute(into, 'sortas', part.sortas, true))) return false;
    return this.#write(step, into, this.#runs(part));
  }

  // a part made what it is to be: its text with its markup, what it is
  // sorted as
  async #rewrite(step, node, was, part) {
    const runs = this.#runs(part, was);
    if (!same_runs(runs, was.runs ?? runs_of(was.text))) {
      const units = await this.core.units(node);
      if (units > 0 && !await step(this.core.replace_text(node, 0, units, '', true))) return false;
      if (!await this.#write(step, node, runs)) return false;
    }
    if (part.sortas !== undefined && (part.sortas ?? '') !== (was.sortas ?? '')) {
      if (!await step(part.sortas ? this.core.set_attribute(node, 'sortas', part.sortas, true) : this.core.remove_attribute(node, 'sortas', true))) return false;
    }
    return true;
  }

  // what a term is to be, as a card or a command gives it, made whole:
  // { primary, secondary, tertiary: null | { text, sortas, runs, mark,
  // wraps }, see, seealso: [], preferred }
  #given(fields) {
    const part = given => (given && squeezed(given.text ?? '') !== '' ? { text: squeezed(given.text), sortas: squeezed(given.sortas ?? ''), runs: given.runs, mark: given.mark, wraps: given.wraps } : null);
    return {
      primary: part(fields.primary), secondary: part(fields.secondary), tertiary: part(fields.tertiary),
      see: squeezed(fields.see ?? '') || null, seealso: (fields.seealso ?? []).map(squeezed).filter(text => text), preferred: !!fields.preferred,
    };
  }

  // a term laid at a place, with what it holds; its node, -1 where the
  // document does not take it there. An element the place is in that
  // takes no index term -- a piece of code -- is left: the term stands
  // before it, in the same paragraph.
  async #place(step, where, fields, attributes = {}) {
    const core = this.core;
    let { holder, at } = where;
    if (await core.locked(holder)) { this.why = 'this is not to be changed'; return -1; }
    const block = await core.block_of(holder);
    while (!await step(core.insert_element(holder, at, this.element))) {
      if (holder === block || block < 0 || await core.between(holder)) { this.why = `the document type takes no index term there (${await core.name(holder)})`; return -1; }
      at = await core.offset(holder);
      holder = await core.parent(holder);
      if (holder < 0 || await core.kind(holder) !== 1) return -1;
    }
    const term = (await core.unit(holder, at)).node;
    for (const [name, value] of Object.entries(attributes)) if (!await step(core.set_attribute(term, name, value, true))) return -1;
    if (fields) {
      let k = 0;
      for (const name of PARTS) if (fields[name] && !await this.#lay(step, term, k++, name, fields[name])) return -1;
      if (fields.see && !await this.#lay(step, term, k++, 'see', { text: fields.see })) return -1;
      for (const text of fields.see ? [] : fields.seealso) if (!await this.#lay(step, term, k++, 'seealso', { text })) return -1;
    }
    return term;
  }

  // a name no element of the document has, for a range
  async #name(text) {
    const stem = named_of(text);
    for (let n = 1; ; n++) {
      const id = n === 1 ? stem : `${stem}-${n}`;
      if (await this.core.with_id(id) < 0) return id;
    }
  }

  // AN INDEX TERM COMES IN right before `where.from` -- what `here()`
  // said, or a place { holder, at } as `from` --, with `fields`:
  // { primary: { text, sortas, mark }, secondary, tertiary, see,
  // seealso: [], preferred }. With `range` it begins a range there that
  // ends at `where.to`: two terms, the first named so that no other
  // element has its name, the second referring to it. True where it came
  // in; `this.why` says why not. `this.made`: the node of the term.
  async make(fields, where, { range = false } = {}) {
    const can = await this.able(), given = this.#given(fields);
    if (!can || !where || !where.from) { this.why = 'there is no place for a term'; return false; }
    if (!given.primary) { this.why = 'a term is filed under something: its primary is empty'; return false; }
    if (range && !can.range) { this.why = 'this document type has no ranges of an index'; return false; }
    if (range && !where.to) { this.why = 'a range ends somewhere'; return false; }
    this.made = -1;
    return this.#command(async step => {
      const core = this.core;
      const attributes = given.preferred && can.preferred ? { significance: 'preferred' } : {};
      if (!range) { this.made = await this.#place(step, where.from, given, attributes); return this.made >= 0; }
      // (the end is kept while the beginning comes in before it)
      await core.keep(TO, where.to.holder, where.to.at, true);
      const id = await this.#name(given.primary.text);
      this.made = await this.#place(step, where.from, given, { class: 'startofrange', [can.id]: id, ...attributes });
      const to = await core.kept(TO);
      await core.forget(TO);
      return this.made >= 0 && to !== null && await this.#place(step, to, null, { class: 'endofrange', startref: id }) >= 0;
    });
  }

  // A TERM MADE WHAT `fields` SAY (as `make` takes them; a part that is
  // not named stays, one that is null or empty goes): its parts, what
  // they are sorted as, what it refers to, whether it is the place to
  // read first. True where it is that now.
  async change(node, fields) {
    const can = await this.able(), was = await this.term_at(node);
    if (!can || !was) { this.why = 'that is no index term'; return false; }
    if (was.kind === 'endofrange') { this.why = 'the end of a range says nothing: its beginning is changed'; return false; }
    const all = { primary: was.primary, secondary: was.secondary, tertiary: was.tertiary, see: was.see, seealso: was.seealso, preferred: was.preferred, ...fields };
    const given = this.#given(all);
    if (!given.primary) { this.why = 'a term is filed under something: its primary is empty'; return false; }
    if (given.tertiary && !given.secondary) { this.why = 'a tertiary stands under a secondary'; return false; }
    return this.#command(async step => this.#change(step, node, was, given, can));
  }

  async #change(step, node, was, given, can) {
    const core = this.core;
    // what goes, from the end: what it refers to, then the parts
    const sees = given.see ? [] : given.seealso;
    for (let n = was.seealso.length - 1; n >= 0; n--) {
      if (n < sees.length && !was.see) continue;
      const gone = await this.#part(node, 'seealso', n);
      if (gone >= 0 && !await step(core.replace_text(node, await core.offset(gone), await core.offset(gone) + 1, '', true))) return false;
    }
    if (was.see !== null || await this.#part(node, 'see') >= 0) {
      const gone = await this.#part(node, 'see');
      if (gone >= 0 && !given.see && !await step(core.replace_text(node, await core.offset(gone), await core.offset(gone) + 1, '', true))) return false;
    }
    for (const name of ['tertiary', 'secondary']) {
      const gone = was[name] && !given[name] ? await this.#part(node, name) : -1;
      if (gone >= 0 && !await step(core.replace_text(node, await core.offset(gone), await core.offset(gone) + 1, '', true))) return false;
    }
    // what stays or comes, from the beginning
    let k = 0;
    for (const name of PARTS) {
      if (!given[name]) continue;
      const part = await this.#part(node, name);
      if (part >= 0) { if (!await this.#rewrite(step, part, was[name] ?? { text: '', sortas: '' }, given[name])) return false; k = await core.offset(part) + 1; }
      else if (!await this.#lay(step, node, k++, name, given[name])) return false;
    }
    if (given.see) {
      const part = await this.#part(node, 'see');
      if (part >= 0) { if (!await this.#rewrite(step, part, { text: was.see ?? '', sortas: '' }, { text: given.see })) return false; }
      else if (!await this.#lay(step, node, k, 'see', { text: given.see })) return false;
    }
    for (let n = 0; n < sees.length; n++) {
      const part = was.see ? -1 : await this.#part(node, 'seealso', n);
      if (part >= 0) { if (!await this.#rewrite(step, part, { text: was.seealso[n] ?? '', sortas: '' }, { text: sees[n] })) return false; }
      else if (!await this.#lay(step, node, await core.units(node), 'seealso', { text: sees[n] })) return false;
    }
    if (can.preferred && given.preferred !== was.preferred
      && !await step(given.preferred ? core.set_attribute(node, 'significance', 'preferred', true) : core.remove_attribute(node, 'significance', true))) return false;
    return true;
  }

  // a term out of the document; one that begins or ends a range with the
  // other end (the end first: it refers to the beginning)
  async #drop(step, term, all) {
    const core = this.core, gone = [term];
    if (term.kind !== '') {
      const other = all.find(t => (term.kind === 'startofrange' ? t.kind === 'endofrange' && term.id !== '' && t.startref === term.id : t.kind === 'startofrange' && t.id !== '' && t.id === term.startref));
      if (other) { if (term.kind === 'startofrange') gone.unshift(other); else gone.push(other); }
    }
    for (const one of gone) {
      if (!await core.in_document(one.node)) continue;
      const parent = await core.parent(one.node), at = await core.offset(one.node);
      if (await core.locked(parent)) { this.why = 'this is not to be changed'; return false; }
      if (!await step(core.replace_text(parent, at, at + 1, ''))) return false;
    }
    return true;
  }

  // A TERM TAKEN AWAY; one of a range with its other end.
  async remove(node) {
    const term = await this.term_at(node);
    if (!term) { this.why = 'that is no index term'; return false; }
    const all = term.kind === '' ? [] : await this.read();
    return this.#command(step => this.#drop(step, term, all));
  }

  // the terms of a line of an index and of the lines under it
  #under(index, line) {
    const out = [...index.lines[line].terms];
    for (let k = line + 1; k < index.lines.length && index.lines[k].level > index.lines[line].level; k++) out.push(...index.lines[k].terms);
    return out;
  }

  // the part an entry of the index writes at a level -- `texts`: what it
  // is filed under, the primary first --, null where the index has none
  #part_known(index, level, texts) {
    return index.lines.find(l => l.level === level && texts.every((text, k) => l.texts[k] === text))?.part ?? null;
  }

  // ANOTHER WORDING EVERYWHERE: every term of a line of the index, and of
  // the lines under it, says `text` where it said the line's own text --
  // one step, however many terms. Where the index has an entry of that
  // wording already (beside the line: under the same primary for a
  // secondary), the terms are written as THAT one is, with what it is
  // sorted as: the two entries are one from then on. How many terms
  // changed, -1 where it was not done.
  async reword(index, line, text, { sortas, mark } = {}) {
    const l = index.lines[line], wanted = squeezed(text);
    if (!l || wanted === '') { this.why = 'an entry is filed under something'; return -1; }
    const name = PARTS[l.level], terms = this.#under(index, line);
    const known = wanted === l.texts[l.level] ? null : this.#part_known(index, l.level, [...l.texts.slice(0, l.level), wanted]);
    // (ONE form for all of them: the other entry's; the element said; else the line's own way of marking its name)
    const part = known ? { text: wanted, sortas: sortas ?? known.sortas, runs: known.runs }
      : { text: wanted, sortas, runs: mark !== undefined && mark !== null ? runs_of(wanted, mark) : this.#runs({ text: wanted }, l.part) };
    let changed = 0;
    const done = await this.#command(async step => {
      for (const term of terms) {
        const node = await this.#part(term.node, name);
        if (node < 0) continue;
        if (!await this.#rewrite(step, node, term[name], part)) return false;
        changed++;
      }
      return true;
    });
    return done ? changed : -1;
  }

  // TWO ENTRIES MADE ONE: the terms of a line say what the line `into`
  // says, at every level that one has -- a primary into a primary, a
  // secondary into a secondary of the same or of another primary. How
  // many terms changed, -1.
  async merge(index, line, into) {
    const from = index.lines[line], to = index.lines[into];
    if (!from || !to || from.level !== to.level || line === into) { this.why = 'two lines of one level are made one'; return -1; }
    // (written as the line that stays writes it, at every level)
    const terms = this.#under(index, line), model = {};
    for (let at = into; at >= 0; at = index.lines[at].of) model[PARTS[index.lines[at].level]] = index.lines[at].part;
    let changed = 0;
    const done = await this.#command(async step => {
      for (const term of terms) {
        for (let level = 0; level <= to.level; level++) {
          const name = PARTS[level], node = await this.#part(term.node, name);
          if (node < 0) return false;
          const as = model[name] ?? null;
          if (!await this.#rewrite(step, node, term[name], { text: to.texts[level], sortas: as ? as.sortas : undefined, runs: as ? as.runs : undefined })) return false;
        }
        changed++;
      }
      return true;
    });
    return done ? changed : -1;
  }

  // THE PLACES OF AN ENTRY MADE A SECONDARY OF ANOTHER: every term of a
  // primary line is filed under `primary` and, under that, `secondary`
  // (without one: what the line said); what it had as a secondary is its
  // tertiary. Not where a term of it has a tertiary already. How many
  // terms changed, -1.
  async under(index, line, primary, secondary = '') {
    const l = index.lines[line], above = squeezed(primary), second = squeezed(secondary) || (l ? l.texts[0] : '');
    if (!l || l.level !== 0 || above === '') { this.why = 'a primary goes under another primary'; return -1; }
    const terms = this.#under(index, line);
    if (terms.some(term => term.tertiary)) { this.why = 'a term of it has a tertiary already: three levels are all an index has'; return -1; }
    const known = this.#part_known(index, 0, [above]);
    const first = known ? { text: above, sortas: known.sortas, runs: known.runs } : { text: above, sortas: '', runs: runs_of(above) };
    const known2 = this.#part_known(index, 1, [above, second]);
    let changed = 0;
    const done = await this.#command(async step => {
      for (const term of terms) {
        const node = await this.#part(term.node, 'primary');
        if (node < 0) return false;
        // (what it was sorted as was said of the word it was filed under)
        const was = term.primary;
        if (!await this.#rewrite(step, node, was, first)) return false;
        const under_it = { text: second, sortas: known2 ? known2.sortas : second === was.text ? was.sortas : '', runs: known2 ? known2.runs : second === was.text ? l.part.runs : runs_of(second) };
        const second_node = await this.#part(term.node, 'secondary');
        if (second_node < 0) { if (!await this.#lay(step, term.node, 1, 'secondary', under_it)) return false; }
        else {
          if (!await this.#rewrite(step, second_node, term.secondary, under_it)) return false;
          if (!await this.#lay(step, term.node, 2, 'tertiary', term.secondary)) return false;
        }
        changed++;
      }
      return true;
    });
    return done ? changed : -1;
  }

  // ALL THE TERMS OF A LINE TAKEN AWAY, with those of the lines under it
  // and the ends of their ranges. How many terms went, -1.
  async remove_all(index, line) {
    if (!index.lines[line]) return -1;
    const terms = this.#under(index, line);
    let gone = 0;
    const done = await this.#command(async step => {
      for (const term of terms) { if (!await this.#drop(step, term, index.terms)) return false; gone++; }
      return true;
    });
    return done ? gone : -1;
  }

  // ---- where the words of an entry stand and are not indexed ----

  // the document as its paragraphs, read once for the text as it stands
  async #paragraphs() {
    const written = await this.core.xml();
    if (this.text && this.text.written === written) return this.text;
    const takes = new Set((await this.core.elements_declared()).filter(e => e.content === 'mixed' || e.content === 'text' || e.content === 'any').map(e => e.name));
    this.text = { written, ...paragraphs_in(written, { takes, term: this.element, titles: this.titles, verbatim: this.editor.verbatim ?? new Set() }) };
    return this.text;
  }

  // whether the document says it is German: the language of its first element
  async #german() {
    const root = await this.core.element_node(0);
    const said = root < 0 ? null : await this.core.attribute(root, 'xml:lang') ?? await this.core.attribute(root, 'lang');
    return /^de(?:[-_]|$)/i.test(said ?? '');
  }

  // the node of an element the text was read with, -1 where the document
  // has another there now (it was changed since)
  async #node(frame) {
    if (frame.node === undefined) {
      const node = await this.core.element_node(frame.index);
      frame.node = node >= 0 && await this.core.name(node) === frame.name && await this.core.units(node) === frame.units ? node : -1;
    }
    return frame.node;
  }

  // THE PLACES WHERE THE WORDS OF AN ENTRY STAND AND NO TERM OF IT DOES,
  // in the order of the document: for a line of the index (web/filing.mjs
  // `sought` says what it is looked for by -- a notion in the forms of its
  // words and not where the text marks a name up, a name exactly and
  // where the text marks it up so, a line under a primary where its own
  // words stand in the primary's sentence), ONE
  // PLACE A PARAGRAPH: the first of it. A paragraph is left out where a
  // term of the entry (of the line or of a line under it) stands in it,
  // where it lies in a range of the entry or in an element a term of it
  // names (`zone`), and where no term can stand: a heading, text that
  // keeps its lines, an index term. Nothing is changed and nothing
  // selected. null where the line is none (`why`), else
  //   { texts, said, places, stood, indexed }
  // -- `said` what was looked for, level by level (null: the entry has
  // nothing to look for, signs alone); `stood` in how many paragraphs it
  // stands, `indexed` how many of them have it; a place is
  //   { from, to,     what is selected there: the words found
  //     at,           where a term is laid: before them -- before the
  //                   element a name stands in
  //     said,         its sentence, [[text, found]] (`sentence_of`)
  //     more,         how often it stands in the paragraph beyond that
  //     heading,      the heading of the section it is in ('')
  //     key }         what it is known by while the document is the same
  async unindexed(index, line) {
    const l = index.lines[line];
    this.why = '';
    if (!l) { this.why = 'the index has no such line'; return null; }
    const read = await this.#paragraphs();
    if (read.terms.length !== index.terms.length) { this.why = 'the index is not that of the document as it stands'; return null; }
    const what = sought(index, line, { german: await this.#german() });
    const out = { texts: [...l.texts], said: what ? what.said : null, places: [], stood: 0, indexed: 0 };
    if (!what) return out;
    // what the entry has already: the paragraphs of its terms, its ranges, the elements it names
    const nth = new Map(index.terms.map((term, k) => [term, k]));
    const inside = new Set(), ranges = [], zones = new Set();
    for (const term of this.#under(index, line)) {
      const at = read.terms[nth.get(term)];
      if (at.paragraph) inside.add(at.paragraph);
      if (term.kind === 'startofrange' && term.id) {
        const end = index.terms.findIndex(other => other.kind === 'endofrange' && other.startref === term.id);
        if (end >= 0) ranges.push([at.order, read.terms[end].order]);
      }
      for (const id of term.zone ?? []) zones.add(id);
    }
    const names = new Set(NAMES);
    const zoned = frame => { for (let f = frame; f; f = f.parent) if (f.id !== '' && zones.has(f.id)) return true; return false; };
    const found = [];
    for (const paragraph of read.paragraphs) {
      if (paragraph.skip || paragraph.text === '') continue;
      const hits = stands(what, paragraph.text, (at, name) => { for (let f = piece_at(paragraph, at).frame; f && f !== paragraph.frame.parent; f = f.parent) if (name === '' ? names.has(f.name) : f.name === name) return true; return false; });
      if (hits.length === 0) continue;
      out.stood++;
      if (inside.has(paragraph) || ranges.some(([from, to]) => from < paragraph.order && paragraph.order < to) || (zones.size > 0 && zoned(paragraph.frame))) { out.indexed++; continue; }
      found.push([paragraph, hits]);
    }
    for (const [paragraph, hits] of found) {
      const hit = hits[0], first = piece_at(paragraph, hit.from), last = piece_at(paragraph, hit.to - 1);
      const holder = await this.#node(first.frame), end = await this.#node(last.frame);
      if (holder < 0 || end < 0) { this.why = 'the document was changed while it was read'; return null; }
      const from = { holder, at: first.at + units_of(first.text.slice(0, hit.from - first.start)) };
      const to = { holder: end, at: last.at + units_of(last.text.slice(0, hit.to - last.start)) };
      // (a name: the term stands before the element the name is in, not in it)
      let at = from;
      if (what.parts[0].mark !== '') {
        let named = first.frame;
        while (named !== paragraph.frame && named.name !== what.parts[0].mark) named = named.parent;
        if (named !== paragraph.frame) {
          const parent = await this.#node(named.parent);
          if (parent < 0) { this.why = 'the document was changed while it was read'; return null; }
          at = { holder: parent, at: named.at };
        }
      }
      let heading = '';
      for (let f = paragraph.frame.parent; f && heading === ''; f = f.parent) heading = f.heading;
      out.places.push({ from, to, at, said: sentence_of(paragraph.text, hit), more: hits.length - 1, heading, key: `${holder}:${from.at}` });
    }
    return out;
  }

  // A PLACE OF THEM GETS A TERM OF THE ENTRY, right before its words (one
  // step): filed under the line it was found for, every part written as
  // the index writes it -- with its markup and what it is sorted as.
  // Nothing is done where the document is another than the one the place
  // was read in (`why`): it is read anew then.
  async unindexed_take(index, line, place) {
    if (!this.text || await this.core.xml() !== this.text.written) { this.why = 'the document is another since the places were read'; return false; }
    const fields = {};
    for (let at = line; at >= 0 && index.lines[at]; at = index.lines[at].of) {
      const l = index.lines[at];
      fields[PARTS[l.level]] = l.part ? { text: l.texts[l.level], sortas: l.part.sortas, runs: l.part.runs } : { text: l.texts[l.level] };
    }
    if (!fields.primary) { this.why = 'the index has no such line'; return false; }
    return this.make(fields, { from: place.at });
  }
}

// a number of characters as the units of a holder's content: a line end
// of the file is two of them, a character beyond the first plane one
const units_of = text => {
  let n = text.length;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); if (c === 10) n++; else if (c >= 0xD800 && c < 0xDC00) n--; }
  return n;
};
// the piece of a paragraph's text an offset of it lies in
const piece_at = (paragraph, at) => {
  const pieces = paragraph.pieces;
  let low = 0, high = pieces.length - 1;
  while (low < high) { const mid = (low + high + 1) >> 1; if (pieces[mid].start <= at) low = mid; else high = mid - 1; }
  return pieces[low];
};

// THE PARAGRAPHS OF A DOCUMENT AS THE CORE WRITES IT (`Core.xml`: elements
// and text, nothing else), for who looks for words in it:
//   { paragraphs, terms }
// A PARAGRAPH is an element that takes text (`takes`: the names of those)
// in one that takes none -- what stands in a line of it is its text too,
// and a paragraph in it (a footnote's) is one of its own, which leaves a
// mark that is no text (U+FFFC) where it stands:
//   { name, frame, text, pieces, order, skip }
// -- `pieces` its text piece by piece, [{ start, text, frame, at }]: the
// offset in `text`, the element the piece is right in and the unit of
// that element's content it begins at; `skip`: a heading (`titles`),
// text that keeps its lines (`verbatim`), or what is said about a text
// and is none of it (in an element of `titles` that takes no text). A frame is an element as it was read: { index, name, parent,
// at, units, id, heading } -- its number in the order of the document,
// the unit it is in its parent, how many units it holds, its ID, and the
// text of its title where it has one. `terms`: where each index term
// (`term`) stands, [{ paragraph, order }] -- the paragraph it is in, or
// the next one where it stands between two; `order` counts paragraphs
// and terms through the document.
export function paragraphs_in(written, { takes, term = 'indexterm', titles = new Set(), verbatim = new Set() }) {
  const TAG = /<(\/?)([^\s<>\/="]+)((?:\s+[^\s<>\/="]+\s*=\s*"[^"]*")*)\s*(\/?)>/y;
  const SAID = { amp: '&', lt: '<', gt: '>', '#13': '\r', '#10': '\u2028' };
  const paragraphs = [], terms = [], stack = [], waiting = [];
  let elements = 0, order = 0;
  const close = () => {
    const frame = stack.pop(), paragraph = frame.paragraph;
    if (!paragraph || paragraph.frame !== frame) return;
    paragraph.text = paragraph.pieces.map(piece => piece.text).join('');
    // (a heading: said of what it is the heading of -- the first of them)
    if (titles.has(frame.name)) {
      let of = frame.parent;
      while (of && titles.has(of.name)) of = of.parent;
      if (of && of.heading === '') of.heading = squeezed(paragraph.text.replace(/\uFFFC/g, ' '));
    }
  };
  for (let at = 0; at < written.length;) {
    const tag = written.indexOf('<', at), raw = written.slice(at, tag < 0 ? written.length : tag), top = stack[stack.length - 1];
    if (raw !== '' && top) {
      const text = raw.includes('&') ? raw.replace(/&(amp|lt|gt|#13|#10);/g, (all, name) => SAID[name]) : raw;
      if (top.paragraph && !top.dead && (!top.paragraph.skip || titles.has(top.paragraph.name))) { top.paragraph.pieces.push({ start: top.paragraph.length, text, frame: top, at: top.units }); top.paragraph.length += text.length; }
      top.units += units_of(text);
    }
    if (tag < 0) break;
    TAG.lastIndex = tag;
    const m = TAG.exec(written);
    if (!m) throw new Error(`the document is not written as the core writes one, at ${written.slice(tag, tag + 40)}`);
    at = TAG.lastIndex;
    if (m[1]) { close(); continue; }
    const name = m[2], parent = top ?? null, text = takes.has(name);
    // (`dead`: its text is none of a paragraph's; `unsaid`: in what is said ABOUT a text, which is no text of it)
    const frame = { index: elements++, name, parent, at: parent ? parent.units : 0, units: 0, id: '', heading: '', paragraph: null, text,
      dead: !!parent && parent.dead, unsaid: (!!parent && parent.unsaid) || (!text && titles.has(name)) };
    if (m[3].includes('id="')) frame.id = (/\s(?:xml:)?id="([^"]*)"/.exec(m[3]) ?? ['', ''])[1];
    if (parent) parent.units++;
    if (name === term) {
      // (an index term: nothing of it is text of the paragraph it stands
      // in; one that stands between two paragraphs is the next one's)
      terms.push({ paragraph: parent && parent.paragraph, order: order++ });
      if (!terms[terms.length - 1].paragraph && parent) waiting.push([terms.length - 1, parent]);
      frame.paragraph = parent && parent.paragraph;
      frame.dead = true;
    } else if (frame.dead) { /* in an index term, or in text that keeps its lines */ } else if (text && parent && parent.text && parent.paragraph) {
      // (in a line of a paragraph; text that keeps its lines is none of it)
      frame.paragraph = parent.paragraph;
      if (verbatim.has(name) && !frame.paragraph.skip) { frame.dead = true; frame.paragraph.pieces.push({ start: frame.paragraph.length, text: '\uFFFC', frame: parent, at: frame.at }); frame.paragraph.length++; }
    } else if (text) {
      frame.paragraph = { name, frame, text: '', pieces: [], length: 0, order: order++, skip: titles.has(name) || verbatim.has(name) || frame.unsaid };
      paragraphs.push(frame.paragraph);
      frame.dead = verbatim.has(name);
      for (const [k, of] of waiting.splice(0)) for (let up = parent; up; up = up.parent) if (up === of) { terms[k].paragraph = frame.paragraph; break; }
    } else if (parent && parent.paragraph) {
      // (takes no text: a mark in the paragraph it stands in)
      parent.paragraph.pieces.push({ start: parent.paragraph.length, text: '\uFFFC', frame: parent, at: frame.at });
      parent.paragraph.length++;
    }
    stack.push(frame);
    if (m[4]) close();
  }
  return { paragraphs, terms };
}

export { places_of };
