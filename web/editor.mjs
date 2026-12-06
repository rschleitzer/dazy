// An editor without a screen: the document in the core, the page the
// engine sets from it, a caret -- and every thing a hand does to a text as a
// command by name.
//
//   const editor = new Editor({ core, engine, prolog, stylesheet: 'letter.dsl', declaration: 'xml.dcl' });
//   await editor.open('letter.xml');
//   await editor.click(0, x, y);          // the caret goes where the page was clicked
//   await editor.insert('a');             // typing
//   await editor.erase(-1);               // the backspace key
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
import { Geometry } from './geometry.mjs';

const ANCHOR = 0, FOCUS = 1;

// What stands before the document element of an XML document: the XML
// declaration, the document type declaration with its subset, comments.
// It is the host's to keep: the core writes the document element only.
export function prolog_of(text) {
  const doctype = /<!DOCTYPE\s+([^\s>\[]+)/.exec(text);
  if (!doctype) return '';
  const start = text.indexOf('<' + doctype[1], doctype.index + doctype[0].length);
  return start < 0 ? '' : text.slice(0, start);
}

export class Editor {
  constructor({ core, engine, prolog = '', stylesheet, declaration = '', work = '/work', arguments: more = [] }) {
    this.core = core;
    this.engine = engine;
    this.prolog = prolog;
    this.stylesheet = stylesheet;
    this.declaration = declaration;
    this.work = work;
    this.more = more;
    this.description = null;
    this.geometry = null;
    this.bound = 'after';
    // a run of typing is taken back as one
    this.typing = false;
    // called after every setting with the editor
    this.on_set = null;
  }

  // Opens the document at `path` (a file of the core's files). Answers what
  // Core.open answers; status 0: the document is set and the caret stands
  // before its first character.
  async open(path) {
    const opened = await this.core.open(path, { declaration: this.declaration });
    if (opened.status !== 0) return opened;
    await this.set();
    const first = this.geometry.line_beside(-1, 1);
    if (first >= 0) await this.#go(this.geometry.line_start(first), false);
    return opened;
  }

  // the document as it stands, set
  async set() {
    const xml = await this.core.xml();
    this.engine.files.write(`${this.work}/dazy-document.xml`, this.prolog + xml + '\n');
    const args = ['-t', 'canvas', '--origins', '-o', 'dazy-document.json', '-d', this.stylesheet, ...this.more];
    if (this.declaration) args.push(this.declaration);
    args.push('dazy-document.xml');
    const { status, stderr } = await this.engine.run(args);
    if (status !== 0 || stderr) throw new Error(`the engine did not set the document: status ${status}\n${stderr}`);
    this.description = JSON.parse(this.engine.files.text(`${this.work}/dazy-document.json`));
    this.geometry = new Geometry(this.description);
    if (this.on_set) this.on_set(this);
  }

  // ---- places and edges ----

  // the place an edge of the page is: { holder, at }
  async #place(edge) {
    const holder = await this.core.element_node(edge.element);
    const right = edge.side === 'right';
    return { holder, at: await this.core.own_place(holder, edge.own + (right ? 1 : 0), !right) };
  }

  // the caret (and, unless the selection is extended, its anchor) to an edge
  async #go(edge, extend) {
    if (!edge) return false;
    const { holder, at } = await this.#place(edge);
    if (at < 0) return false;
    await this.core.keep(FOCUS, holder, at, true);
    if (!extend) await this.core.keep(ANCHOR, holder, at, true);
    this.bound = edge.side === 'right' ? 'before' : 'after';
    this.typing = false;
    return true;
  }

  // Where a place shows on the page: the edge of the character before it
  // or behind it, whichever `bound` prefers and the page has; for a place in
  // an element without text, where that element begins. null for a place
  // the page does not show.
  async #shown(holder, at) {
    const order = this.bound === 'before' ? [false, true] : [true, false];
    let mark = null;
    for (const after of order) {
      const e = await this.core.edge(holder, at, after);
      if (e.kind === 1) {
        const edge = e.side === 0 ? this.geometry.left(e.element, e.own) : this.geometry.right(e.element, e.own);
        if (edge) return edge;
      } else if (e.kind === 2 && !mark) {
        mark = this.geometry.mark(e.element);
      }
    }
    return mark ? { ...mark, mark: true } : null;
  }

  // where the caret is to be drawn: { page, x, top, height }, null where the
  // page does not show it
  async caret() {
    const focus = await this.core.kept(FOCUS);
    if (!focus) return null;
    const edge = await this.#shown(focus.holder, focus.at);
    if (!edge) return null;
    if (edge.mark) {
      // an element without a line: a caret as high as the page's first line
      const any = this.geometry.box(this.geometry.line_beside(-1, 1));
      const height = any ? any.height : 12000;
      return { page: edge.page, x: edge.x, top: edge.y - height, height };
    }
    const box = this.geometry.box(edge.line);
    return { page: box.page, x: edge.x, top: box.top, height: box.height };
  }

  // the caret and the anchor as places: { anchor: { holder, at }, focus: ... }
  async selection() {
    return { anchor: await this.core.kept(ANCHOR), focus: await this.core.kept(FOCUS) };
  }

  // ---- commands ----

  // a click at a point of a page (the description's lengths): the caret goes
  // to the nearest character edge; with `extend` the anchor stays
  async click(page, x, y, extend = false) {
    return this.#go(this.geometry.hit(page, x, y), extend);
  }

  // text typed at the caret
  async insert(text) {
    const focus = await this.core.kept(FOCUS);
    if (!focus || text.length === 0) return false;
    if (!this.typing) await this.core.group();
    if (!await this.core.replace_text(focus.holder, focus.at, focus.at, text)) return false;
    this.typing = true;
    await this.#collapse();
    this.bound = 'before';
    await this.set();
    return true;
  }

  // the character before the caret (-1, the backspace key) or behind it (+1)
  // goes -- where that is a character of the text the caret is in
  async erase(direction) {
    const focus = await this.core.kept(FOCUS);
    if (!focus) return false;
    const from = direction < 0 ? focus.at - 1 : focus.at;
    if (from < 0 || (await this.core.unit(focus.holder, from)).kind !== 2) return false;
    await this.core.group();
    this.typing = false;
    if (!await this.core.replace_text(focus.holder, from, from + 1, '')) return false;
    await this.#collapse();
    await this.set();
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
  async #history(take) {
    this.typing = false;
    if (await take() < 1) return false;
    this.bound = 'before';
    await this.set();
    return true;
  }
}
