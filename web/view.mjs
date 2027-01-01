// The editor on a screen: its pages on canvases, the caret over them, and
// the keys and clicks of a hand turned into the editor's commands.
//
//   const view = new View(editor, container, { scale: 1.5 });
//   await view.refresh();
//
// The pages are drawn by dazzle's pages.mjs, which puts every character
// where the engine's advances put it. What is typed arrives in a text area
// nobody sees, which stands where the caret is: the browser composes dead
// keys and input methods there. Commands run one after the other (a key
// pressed while the page is being set waits for it).
//
// THE TEXT AREA HOLDS THE CARET'S PARAGRAPH, and its selection is the
// editor's (`editor.reading`): a canvas says nothing to whoever reads the
// screen to its user, a text area says its text, its caret and what is
// selected, character by character and word by word. So what is typed is
// not what the text area holds but what has CHANGED in it since it was
// given its text (`difference`), and that goes to the editor
// (`editor.retype`). After every command, once no other is waiting, the
// text area is given the paragraph anew -- while a hand types on, it is
// left as the browser has it. Its lines are the lines of the page (the
// line feeds the document has not are `breaks`, and are never counted),
// and a selection it is given by another hand than the view's -- by what
// reads the screen, by a key that is the browser's -- becomes the
// editor's (`editor.select`).
//
// WHAT ONLY THE LOOKS OF THE PAGE SAY is said in words too, in an element
// that is read out when it changes (`announce`): that the caret has come
// into a part that is locked or has left it, that an element stands at the
// caret that comes and goes as a whole, that the caret is in a misspelled
// word or has just left one behind, that it has come to another page.
//
// WITHOUT A POINTER: the menu of a misspelled word opens for the word the
// caret is in with the menu key or Shift+F10 (`on_misspelled`), and the
// element that comes and goes as a whole at the caret is asked for with F2
// or Alt+Enter (`on_atom`). Anywhere else the menu key asks for what belongs
// to the element the caret is in (`on_context`), where a page listens.
//
// BETWEEN ELEMENTS (see editor.mjs) the caret is a line across the page,
// where the page has room for such a place, with the two tags it stands
// between written at its beginning -- the only tags the page ever shows,
// and they take no room. There the arrow keys step over tags -- up and
// down into a paragraph on its first line or its last --, with the key of
// the larger step up and down over whole elements; the Enter key asks for what the
// document takes there (`on_between`), and what is typed narrows what is
// offered -- it never becomes text there. An editor
// with `stops` rests there on its way from one paragraph into the next,
// by the arrow keys alone. Alt+Up and Alt+Down (on a Mac with the Command key too) put
// the caret there from anywhere: before what it is in, or behind it.
//
// WHAT THE PAGES SAY is beside every canvas as elements nobody sees
// (blocks.mjs): a page is a group with its name, and in it its text as
// paragraphs in the order it is read, a heading where `roles` names one,
// the items of the editor's lists as a list and the cells of its table as
// a table. So who reads the screen with other keys than the caret's reads
// the document page by page; the text area stays what is typed into and
// what follows the caret. The canvas itself is hidden from that reader:
// what it shows is said beside it. The elements are brought up to date a
// moment after the page was set (`blocks_wait`), not with every key, and
// only for a page that says something else than before.
import { load_fonts, load_images, draw_page } from './pages.mjs';
import { page_blocks, pages_for, write_blocks, unseen } from './blocks.mjs';

// the keyboard of a Mac names its larger steps with other keys (see #key)
const MAC = /Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? '');

// the keys of the marks, by what the editor calls them
const MARKS = { b: 'bold', i: 'italic', u: 'underline' };

// What both texts of a text area begin with and end with alike -- what it
// was given (`said`: { text, start, end }) and what it holds (`now`) -- as
// far as it lies outside of the selection: { head, rest }, lengths. Typed
// in the middle of "aaa", an "a" is the one at the caret.
function alike(said, now) {
  const { text, start, end } = said;
  const tail = text.length - end;
  let head = 0;
  while (head < start && head < now.length && text[head] === now[head]) head++;
  let rest = 0;
  while (rest < tail && rest < now.length - head && text[text.length - 1 - rest] === now[now.length - 1 - rest]) rest++;
  // (never between the two halves of one character)
  const low = c => c >= 0xDC00 && c <= 0xDFFF;
  if (head > 0 && head < text.length && low(text.charCodeAt(head))) head--;
  if (rest > 0 && low(text.charCodeAt(text.length - rest))) rest--;
  return { head, rest };
}

// What was done to a text area: `said` is what it was given ({ text,
// start, end, breaks }: its text, its selection and where its lines end
// that are the page's and not the document's), `now` the text it holds.
// { before, after, text } -- `text` stands in the place of what was
// selected, of `before` characters before it and of `after` behind it
// (characters as the document counts them: a line feed of `breaks` is
// none); null for nothing.
export function difference(said, now) {
  const { text, start, end, breaks = [] } = said;
  if (now === text) return null;
  const { head, rest } = alike(said, now);
  const counted = (from, to) => Array.from(text.slice(from, to)).length - breaks.filter(b => b >= from && b < to).length;
  return { before: counted(head, start), after: counted(end, text.length - rest), text: now.slice(head, now.length - rest) };
}

// Where the lines end that are the page's (`said.breaks`) in the text the
// text area holds now: those in what was changed are gone, those behind
// it have moved with it.
export function carried(said, now) {
  const { text, breaks = [] } = said;
  if (now === text || breaks.length === 0) return breaks;
  const { head, rest } = alike(said, now);
  return breaks.filter(b => b < head || b >= text.length - rest).map(b => (b < head ? b : b + now.length - text.length));
}

// What is said of where the caret stands (the option `announce`): a kind
// and what belongs to it, made a text. This one is English; whoever shows
// the editor says it in its user's language, and what an element is
// called there. Kinds: 'page' { page, pages }; 'locked' and 'unlocked' {};
// 'atom' { node, name, text, attributes, selected }; 'misspelled' { word };
// 'between' { within, before, behind } (the caret between elements: the
// names of the element it is in, of the one before it and of the one
// behind it, '' at an end).
// A kind that is given no text ('') is not said.
export function announced(kind, details) {
  if (kind === 'between') {
    const { within, before, behind } = details;
    if (before && behind) return `Between ${before} and ${behind}, in ${within}`;
    if (behind) return `At the beginning of ${within}, before ${behind}`;
    if (before) return `At the end of ${within}, behind ${before}`;
    return `In ${within}, which holds nothing`;
  }
  if (kind === 'page') return `Page ${details.page} of ${details.pages}`;
  if (kind === 'locked') return 'Locked';
  if (kind === 'unlocked') return 'Not locked';
  if (kind === 'atom') return `${details.name}${details.selected ? ' selected' : ''}: ${details.text}`;
  if (kind === 'misspelled') return `Misspelled: ${details.word}`;
  return '';
}

export class View {
  // `label` names the text area for whoever reads the screen to its user,
  // `page_label` a page (the number of the page and of the pages);
  // `announce` makes the texts that are read out (see `announced`; null:
  // nothing is). `roles` says what elements are that the pages do not say
  // of themselves, by their names: { title: { heading: 1 }, entry: 'item',
  // field: 'cell' } -- the items of the editor's lists and the cells of
  // its table are known without it. `blocks_wait` is how long after a
  // page was set what it says is written beside it, in milliseconds (0:
  // at once).
  //
  // WHAT A PAGE THAT SHOWS A BOOK ASKS FOR, and a page that says nothing
  // has not (three options; without them a view does what it did before
  // there were any):
  //  - `patience`: in a run of commands that does not end -- a hand that
  //    types faster than a page is set -- the pages are not set and the
  //    screen is not brought up to date between them, nor is `on_change`
  //    told, but after the last and every so many milliseconds. 0, the
  //    default: after EVERY command the pages are set, the screen is up
  //    to date and `on_change` is told, one call a command.
  //  - `near`: only the pages near what is seen are drawn and said
  //    beside their canvas -- a book has hundreds, and a canvas of a page
  //    is megabytes; the others keep their room. `true`: near what the
  //    window shows; an element: near what that element shows, where the
  //    pages scroll in it. Without it EVERY page is drawn and said.
  //  - `leaves`: Alt and the arrow up or down (on a Mac Option+Command)
  //    take the caret out of what it is in, to the place before it or
  //    behind it between elements (Editor `leave`) -- for a page that
  //    shows such a place (`.dazy-gap`, `.dazy-gap-tags`) and has a way
  //    to bring an element in there. Without it the keys are what they
  //    are without the Alt key.
  constructor(editor, container, { scale = 1.5, bytes_of = () => null, label = 'Document', page_label = (page, pages) => `Page ${page} of ${pages}`, announce = announced, roles = {}, blocks_wait = 300, patience = 0, tab_stays = false, near: only_near = false, leaves = false } = {}) {
    this.editor = editor;
    this.container = container;
    this.scale = scale;
    this.bytes_of = bytes_of;
    this.page_label = page_label;
    this.announce = announce;
    this.roles = roles;
    this.blocks_wait = blocks_wait;
    // THE TAB KEY STAYS IN THE TEXT (`tab_stays`: a page that is the
    // document's own): where it is no command -- in a table it goes from
    // cell to cell, in an item it makes the item deeper -- it does
    // nothing, and the keys stay where they are. Without it the key is
    // the browser's there and goes on to the next thing of the page that
    // takes keys, as in any page; with it Shift+Tab still does.
    this.tab_stays = tab_stays;
    this.leaves = leaves;
    // the timer that waits before what the pages say is written anew
    this.blocks_timer = null;
    // (how many pages were read for what they say, in all: a test counts by it)
    this.blocks_worked = 0;
    // what the text area was given, or was last seen to hold
    this.said = { text: '', start: 0, end: 0, backward: false, breaks: [] };
    // where the caret stood when that was last said (see #tell)
    this.stood = null;
    // where the caret was last drawn: { page, x, top, height }
    this.caret_box = null;
    // the menu of a misspelled word is being asked for; and it was asked
    // for by a key whose menu of the browser is still to come
    this.asking = false;
    this.menu_key = false;
    // the commands that have not run yet
    this.waiting = 0;
    // when the screen was last brought up to date, and how long a run of
    // commands may leave it as it is
    this.shown_at = 0;
    this.patience = patience;
    this.frames = [];
    // The pages near what is seen (their indices), where the view was
    // asked to draw only those (`near`): told by the browser as the
    // window, or the element the pages scroll in, is scrolled. Where it
    // was not asked to, or nothing tells it (no browser), every page is
    // near.
    this.near = new Set();
    this.watcher = only_near && typeof IntersectionObserver === 'function'
      ? new IntersectionObserver(entries => {
        for (const entry of entries) {
          const index = this.frames.findIndex(f => f.frame === entry.target);
          if (index < 0) continue;
          if (entry.isIntersecting) this.near.add(index); else this.near.delete(index);
        }
        this.#draw();
        this.busy = this.busy.then(() => this.#blocks()).catch(error => { console.error(error); });
      }, { root: only_near === true ? null : only_near, rootMargin: '150% 0px' })
      : null;
    this.fonts_key = '';
    this.faces = [];
    this.images = [];
    // EVERYTHING IS TO BE DRAWN ANEW at the next `refresh` (`stale`: set
    // by whoever changed what the pages are drawn with -- the scale, a
    // font that came --; a scale that is another is seen without it). And
    // `reset`: the editor set pages since the screen was last brought up
    // to date -- those it says are other (`editor.changed`) are drawn.
    this.stale = true;
    this.reset = false;
    this.drawn_scale = scale;
    this.composing = false;
    this.dragging = false;
    this.caret_at = '';
    // whether the caret is in a table (the Tab key is the editor's there)
    this.in_table = false;
    this.in_item = false;
    this.drag_waiting = false;
    this.marked = [];
    // the frames of the element pointed at (see `point_at`)
    this.extents = [];
    this.pointed = null;
    // the elements marked on the pages (see `mark_elements`)
    this.matched = [];
    this.matched_marks = [];
    this.busy = Promise.resolve();
    // called after every command, when the screen is up to date (a bar of
    // buttons shows there what the selection has)
    this.on_change = null;
    // called for Ctrl+F with the text that is selected: whoever shows the
    // editor shows what is asked for there (without it the key is the
    // browser's)
    this.on_find = null;
    // a command the document refused: ({ reason, detail, node, name }) => ...
    // (the core's REFUSED and INVALID; `name` the element that was in the way)
    this.on_refused = null;
    // called for the context menu on a misspelled word, with { word,
    // suggestions, x, y } (the pointer in the window): the word is selected
    // then, and `editor.correct` puts another in its place (without it the
    // menu is the browser's)
    this.on_misspelled = null;
    // called for a plain click on an element that comes and goes as a
    // whole, with { node, x, y } (the pointer in the window): the element
    // is selected then, and the screen is up to date (a field asks for
    // what it is to say there, and `editor.fill` gives it that)
    this.on_atom = null;
    // called for the context menu anywhere else on a page -- a click with
    // the other button, or the menu key and Shift+F10 at the caret
    // (`keyboard: true`) --, with { x, y } (the pointer, or the caret, in
    // the window): the caret was put where the pointer is, and whoever
    // shows the editor shows what belongs to the element there (without
    // it the menu is the browser's). On a misspelled word the menu is
    // `on_misspelled`'s.
    this.on_context = null;
    // LINKS ARE FOLLOWED where a view is told so (`links`: a page that is
    // the document's own -- without it a click is a click, as ever): a
    // click with the command key on a link the stylesheet made puts the
    // caret where the link goes, and a click without it too where the
    // point is in no line with text of the document -- the line of a
    // chapter in a table of contents, where a caret has no place. A
    // reference in a paragraph is selected by a plain click, as before.
    // The pointer is a hand where a click would follow.
    // And with the command key a click goes where the DOCUMENT says the
    // text there leads, where the stylesheet made no link of it (Editor
    // `leads_at`): to the element an attribute refers to, to an address.
    // An address is not the view's to open: `on_address` is told it, with
    // { address, x, y }. While the key is held, a line at the pointer
    // says where a click would lead.
    this.links = false;
    this.on_address = null;
    // ... AND A LINK LANDS WHERE WHAT IT LEADS TO STANDS (`lands`, with
    // `links`: the application's): a plain click follows also where the
    // point is on text the stylesheet wrote in a line that holds text of
    // the document -- the number of a page in a line of an index, whose
    // word is the term's own text set again -- unless that text is what
    // the page shows for an element there (a reference, which a plain
    // click selects); and the caret goes to where the element stands,
    // not into what the pages show of it elsewhere (Editor `land`: behind
    // an index term the stylesheet leaves out, before the word it is for).
    this.lands = false;
    // called for the Enter key with the caret between elements, with the
    // place (Editor `between`) and { x, y } (where it shows in the window):
    // whoever shows the editor offers what the document takes there
    // (without it the key begins a paragraph). And for text typed there,
    // with `typed`: it narrows what is offered (without it such text is
    // refused).
    this.on_between = null;
    this.wrong = [];
    this.squiggles = [];
    globalThis.addEventListener?.('mouseup', () => { this.dragging = false; });
    // (the command key going down while the pointer rests on a page, and
    // going up: what is said of where a click would lead comes and goes)
    const command_key = MAC ? 'Meta' : 'Control';
    globalThis.addEventListener?.('keydown', event => { if (this.links && event.key === command_key && this.pointer) this.#lead(this.pointer); });
    globalThis.addEventListener?.('keyup', event => { if (this.links && event.key === command_key) this.#lead(null); });
    globalThis.addEventListener?.('blur', () => { if (this.links) this.#lead(null); });
    editor.on_set = () => { this.reset = true; };
    // a command that changed the document while the next one waits
    // does not set the pages where the view was given `patience`: the
    // last of them does (see run)
    editor.hurry = () => this.patience > 0 && this.waiting > 1;

    this.caret = document.createElement('div');
    this.caret.className = 'dazy-caret';
    // the caret between elements: a line across the page, and the two
    // tags it stands between
    this.gap = document.createElement('div');
    this.gap.className = 'dazy-gap';
    this.gap_line = document.createElement('div');
    this.gap_line.className = 'dazy-gap-line';
    this.gap_tags = document.createElement('div');
    this.gap_tags.className = 'dazy-gap-tags';
    this.gap.appendChild(this.gap_line);
    this.gap.appendChild(this.gap_tags);
    this.input = document.createElement('textarea');
    this.input.className = 'dazy-input';
    this.input.setAttribute('autocapitalize', 'off');
    this.input.setAttribute('autocomplete', 'off');
    this.input.setAttribute('spellcheck', 'false');
    // its lines are the lines it is given, and none is broken
    this.input.setAttribute('wrap', 'off');
    this.input.setAttribute('aria-multiline', 'true');
    this.input.setAttribute('aria-label', label);

    // What an input method composes stands in the text area until it is
    // done; some browsers tell the input once more after the end, and
    // there is nothing new then.
    this.input.addEventListener('compositionstart', () => { this.composing = true; });
    this.input.addEventListener('compositionend', () => {
      this.composing = false;
      this.#heard();
    });
    this.input.addEventListener('input', () => {
      if (!this.composing) this.#heard();
    });
    this.input.addEventListener('keydown', event => this.#key(event));
    // The selection of the text area, set by another hand than the
    // view's. (Browsers tell it at the text area or at the document.)
    this.input.addEventListener('select', () => this.#chosen());
    this.input.addEventListener('selectionchange', () => this.#chosen());
    globalThis.document?.addEventListener?.('selectionchange', () => { if (document.activeElement === this.input) this.#chosen(); });
    // The menu key and Shift+F10 ask for a menu at the text area, where
    // the focus is: for the misspelled word the caret is in it is the
    // one of `on_misspelled`.
    this.input.addEventListener('contextmenu', event => {
      // (the key was taken already, see #key)
      if (this.menu_key) { this.menu_key = false; event.preventDefault(); return; }
      this.#ask(event);
    });
    // The clipboard, as text. A copy event wants its answer at once, and
    // the document answers later: what is selected is read whenever the
    // selection changes (`refresh`), and is at hand here.
    // It is said twice, as text and as HTML (the marks and lists the
    // editor has names for); what is put in is read from HTML where
    // there is some -- unless the Shift key is held with the key (paste
    // as text).
    this.selected_text = '';
    this.selected_html = '';
    this.plain_paste = false;
    const give = event => {
      event.clipboardData.setData('text/plain', this.selected_text);
      if (this.selected_html) event.clipboardData.setData('text/html', this.selected_html);
    };
    this.input.addEventListener('copy', event => {
      event.preventDefault();
      if (this.selected_text) give(event);
    });
    this.input.addEventListener('cut', event => {
      event.preventDefault();
      if (!this.selected_text) return;
      give(event);
      this.run(() => this.editor.cut());
    });
    this.input.addEventListener('paste', event => {
      event.preventDefault();
      const text = event.clipboardData.getData('text/plain'), html = this.plain_paste ? '' : event.clipboardData.getData('text/html');
      this.plain_paste = false;
      if (html) this.run(async () => await this.editor.paste_html(html) || (text !== '' && this.editor.paste(text)));
      else if (text) this.run(() => this.editor.paste(text));
    });
    // The text area has ONE place among the elements, in the container, and
    // is only moved about by its coordinates: an element that is put
    // somewhere else in the document loses the focus, and with it the keys
    // -- which a caret that goes to another page must not.
    if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
    container.appendChild(this.input);
    // (a text area that gets the focus back has the editor's selection
    // again: what its own was while it had not was the browser's to change)
    this.input.addEventListener('focus', () => { this.container.classList.add('dazy-focused'); this.run(() => {}); });
    this.input.addEventListener('blur', () => this.container.classList.remove('dazy-focused'));
    // What is said in words (#tell): read out when it changes, without
    // taking the focus, and seen by nobody -- whatever the page's own
    // style sheet says of it.
    this.live = document.createElement('div');
    this.live.className = 'dazy-live';
    this.live.setAttribute('role', 'status');
    this.live.setAttribute('aria-live', 'polite');
    this.live.setAttribute('aria-atomic', 'true');
    Object.assign(this.live.style, { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clipPath: 'inset(50%)', whiteSpace: 'nowrap' });
    this.spoken = null;
    container.appendChild(this.live);
  }

  // lengths of the page description (thousandths of a point) in CSS pixels
  get #k() { return this.scale * 96 / 72 / 1000; }

  // One command after the other, the screen brought up to date and
  // `on_change` told after each. With `patience` not while more of them
  // wait: a hand that types faster than a page is set is not held up by
  // the pages between -- the screen is brought up to date after the last
  // of them, and in a run that does not end (a key held down) every
  // `patience` milliseconds.
  run(command) {
    this.waiting++;
    // (a command that was not taken because the document refused it is
    // said to whoever listens: `on_refused`, with the core's reason)
    const asked = !this.on_refused ? command : async () => {
      const core = this.editor.core, before = await core.refusals();
      this.editor.declined = null;
      const done = await command();
      if (done === false && await core.refusals() !== before) {
        const why = await core.refusal();
        // (`asked`: which of the editor's commands it was, where the
        // command says so -- Editor `declined`)
        await this.on_refused({ ...why, name: why.node >= 0 && await core.kind(why.node) === 1 ? await core.name(why.node) : '', asked: this.editor.declined });
      }
      return done;
    };
    // (and a command that left a document the engine does not set -- the
    // stylesheet stops at an element it was given without what it needs
    // -- is taken back, and that is said to whoever listens: `on_unset`,
    // with the engine's messages. Taken back as if it had not been given:
    // nothing of it is left to take again, and the selection is what it
    // was before it (Editor `revoke`). Without a listener it is an error
    // as any other.)
    const kept = !this.on_unset ? asked : async () => {
      const was = await this.editor.selection(), bound = this.editor.bound;
      try { return await asked(); } catch (error) {
        if (!/^the engine did not set/.test(error?.message ?? '')) throw error;
        let back = false;
        try { back = await this.editor.revoke(was, bound); } catch (again) { console.error(again); }
        this.on_unset({ messages: error.message.split('\n').slice(1).join('\n').trim(), back });
        return false;
      }
    };
    this.busy = this.busy.then(kept).finally(() => { this.waiting--; }).then(() => {
      if (this.waiting > 0 && Date.now() - this.shown_at < this.patience) return undefined;
      return this.refresh().then(() => { this.shown_at = Date.now(); return this.on_change?.(this); });
    }).catch(error => { console.error(error); });
    return this.busy;
  }

  // The text area holds something else than it was given: that is what was
  // typed. From here on it is what it holds that later changes are told by
  // (a second key may come before the first one's command has run).
  #heard() {
    const now = this.input.value;
    const change = difference(this.said, now);
    this.said = { text: now, start: this.input.selectionStart, end: this.input.selectionEnd, backward: false, breaks: carried(this.said, now) };
    if (!change) return;
    // (between elements what is typed is no text of the document: whoever
    // offers what comes in there is given it, to narrow that)
    let place = null;
    this.run(async () => {
      if (this.on_between && change.before === 0 && change.after === 0) {
        place = await this.editor.between();
        if (place) return true;
      }
      // (a line feed that comes in as text -- from a voice, from a key of
      // the browser -- is a space: the Enter key is the view's)
      return this.editor.retype(change.before, change.after, change.text.replace(/[\r\n]/g, ' '));
    }).then(() => { if (place) this.on_between?.({ ...place, typed: change.text.trim(), keyboard: true }); });
  }

  // The text area has another selection than it was given, and the same
  // text: what reads the screen to its user has moved its caret, or a key
  // has that is not the view's. The editor's selection follows; what the
  // text area is given after that is where the editor's caret can stand.
  // Only of a text area that has the focus: a browser puts the selection of
  // one that lost it to a click elsewhere (the other button on a page) back
  // where it was, and that is nobody's choice.
  #chosen() {
    if (this.composing || this.waiting > 0) return;
    if (globalThis.document?.activeElement !== this.input) return;
    const input = this.input, said = this.said;
    // (a text that has changed is told as typed, see #heard)
    if (input.value !== said.text) return;
    const start = input.selectionStart, end = input.selectionEnd;
    const backward = start !== end && input.selectionDirection === 'backward';
    if (start === said.start && end === said.end && backward === (start !== end && said.backward)) return;
    this.said = { ...said, start, end, backward };
    this.run(() => this.editor.select(start, end, { backward }));
  }

  // The text area is given the caret's paragraph and the selection in it --
  // unless a command waits (the last one's refresh does it) or an input
  // method composes in it.
  async #say() {
    if (this.waiting > 0 || this.composing) return;
    const reading = await this.editor.reading();
    if (this.waiting > 0 || this.composing) return;
    const input = this.input;
    if (input.value !== reading.text) input.value = reading.text;
    const direction = reading.backward ? 'backward' : 'forward';
    if (input.selectionStart !== reading.start || input.selectionEnd !== reading.end || (reading.start !== reading.end && input.selectionDirection !== direction))
      input.setSelectionRange(reading.start, reading.end, direction);
    this.said = { text: reading.text, start: reading.start, end: reading.end, backward: reading.backward, breaks: reading.breaks };
  }

  // What only the looks of the page say of where the caret stands, said
  // in words -- what has changed since it was last said, and at first only
  // what is not as a text is by itself (locked, an element that goes as a
  // whole, a misspelled word).
  async #tell() {
    if (!this.announce || this.waiting > 0 || this.composing) return;
    const now = await this.editor.standing();
    if (!now || this.waiting > 0) return;
    const was = this.stood, lines = [];
    const say = (kind, details) => { const text = this.announce(kind, details); if (text) lines.push(text); };
    const key = word => (word ? `${now.paragraph} ${word.start} ${word.word}` : '');
    const atom = now.atom ? `${now.atom.node} ${now.atom.selected} ${now.atom.text}` : '';
    const between = now.between ? `${now.between.holder} ${now.between.at}` : '';
    const word = key(now.misspelled), before = key(now.wrong_before), wrong = this.wrong.length;
    if (was && now.page >= 0 && was.page >= 0 && now.page !== was.page) say('page', { page: now.page + 1, pages: now.pages });
    if (now.locked !== (was ? was.locked : false)) say(now.locked ? 'locked' : 'unlocked', {});
    if (now.between && between !== (was ? was.between : '')) say('between', now.between);
    if (now.atom && atom !== (was ? was.atom : '')) say('atom', now.atom);
    if (now.misspelled) { if (word !== (was ? was.word : '')) say('misspelled', now.misspelled); }
    // a word that has just become one more misspelled word behind the caret
    else if (was && now.wrong_before && wrong === was.wrong + 1 && before !== was.before) say('misspelled', now.wrong_before);
    this.stood = { page: now.page, locked: now.locked, atom, word, before, wrong, between };
    if (lines.length === 0) return;
    // (an element of its own for every saying: the same words are said again)
    this.spoken?.remove();
    this.spoken = document.createElement('div');
    this.spoken.textContent = lines.join(', ');
    this.live.appendChild(this.spoken);
  }

  // The menu of the misspelled word the caret is in or at an end of, asked
  // for without a pointer; whether there is such a word (the event is the
  // view's then). The word is selected, and `on_misspelled` is told it with
  // where the caret is in the window and `keyboard: true`.
  #ask(event) {
    const caret = this.caret_box;
    if (!caret) return false;
    const y = caret.top + caret.height / 2;
    if (!this.on_misspelled || !this.wrong.some(w => w.boxes.some(b => b.page === caret.page && caret.x >= b.x && caret.x <= b.x + b.width && y >= b.top && y <= b.top + b.height))) {
      // (anywhere else: what belongs to the element the caret is in)
      if (!this.on_context) return false;
      event.preventDefault();
      const box = (caret.between ? this.gap : this.caret).getBoundingClientRect();
      this.on_context({ x: box.left, y: box.top + box.height, keyboard: true });
      return true;
    }
    event.preventDefault();
    if (this.asking) return true;
    this.asking = true;
    let found = null;
    this.run(async () => { found = await this.editor.misspelled_at(caret.page, caret.x, y); }).then(() => {
      this.asking = false;
      if (!found) return;
      const box = this.caret.getBoundingClientRect();
      this.on_misspelled?.({ ...found, x: box.left, y: box.top + box.height, keyboard: true });
    });
    return true;
  }

  // The keys. A movement is named once: the Shift key makes any of them
  // extend the selection (`extend`), and nothing else is said about it here.
  // The key held beside an arrow takes the larger step: the Ctrl key a word
  // or a paragraph, and with Home and End the document; on a Mac the Option
  // key a word or a paragraph, the Command key a line or the document.
  #key(event) {
    if (this.composing) return;
    const editor = this.editor, key = event.key, lower = key.toLowerCase();
    const command = event.ctrlKey || event.metaKey;
    // The menu key and Shift+F10: the menu of the misspelled word at the
    // caret (the browser may still ask for its own menu behind the key:
    // `menu_key`); anywhere else the key is the browser's.
    this.menu_key = false;
    if (key === 'ContextMenu' || (key === 'F10' && event.shiftKey)) {
      this.menu_key = this.#ask(event);
      return;
    }
    // F2 and Alt+Enter: the element that comes and goes as a whole at the
    // caret, as a click on it -- it is selected, and `on_atom` is told it
    // with where it is in the window and `keyboard: true`.
    if ((key === 'F2' || (key === 'Enter' && event.altKey)) && this.on_atom) {
      event.preventDefault();
      let atom = -1;
      this.run(async () => { atom = await editor.atom_here(); }).then(() => {
        if (atom < 0) return;
        const box = (this.marked[0] ?? this.caret).getBoundingClientRect();
        this.on_atom?.({ node: atom, x: box.left, y: box.top + box.height, keyboard: true });
      });
      return;
    }
    // (what the paste that follows this key is to be: text only with the Shift key)
    if (command && lower === 'v') this.plain_paste = event.shiftKey;
    if (command && lower === 'f' && this.on_find) {
      event.preventDefault();
      this.on_find(this.selected_text);
      return;
    }
    const larger = MAC ? event.altKey : event.ctrlKey;
    const far = MAC && event.metaKey;
    const extend = event.shiftKey;
    // (out of what the caret is in, to the place before it or behind it)
    const out = this.leaves && (MAC ? event.altKey && event.metaKey && !event.ctrlKey : event.altKey && !event.ctrlKey && !event.metaKey);
    // The Enter key between elements: what the document takes there is
    // asked for (`on_between`); in text it is the Enter key.
    if (key === 'Enter' && !event.shiftKey && !event.altKey && !command && this.on_between) {
      event.preventDefault();
      let place = null;
      this.run(async () => { place = await editor.between(); return place ? true : editor.enter(); }).then(() => {
        if (!place) return;
        const box = this.gap_line.getBoundingClientRect();
        this.on_between?.({ ...place, x: box.left, y: box.bottom, keyboard: true });
      });
      return;
    }
    let run = null;
    if (out && (key === 'ArrowUp' || key === 'ArrowDown')) run = () => editor.leave(key === 'ArrowDown' ? 1 : -1, { extend });
    else if (key === 'ArrowLeft') run = () => far ? editor.line_edge(false, { extend }) : editor.step(-1, { word: larger, extend });
    else if (key === 'ArrowRight') run = () => far ? editor.line_edge(true, { extend }) : editor.step(1, { word: larger, extend });
    else if (key === 'ArrowUp') run = () => far ? editor.document_edge(false, { extend }) : larger ? editor.paragraph(-1, { extend }) : editor.line(-1, { extend });
    else if (key === 'ArrowDown') run = () => far ? editor.document_edge(true, { extend }) : larger ? editor.paragraph(1, { extend }) : editor.line(1, { extend });
    else if (key === 'Home') run = () => command ? editor.document_edge(false, { extend }) : editor.line_edge(false, { extend });
    else if (key === 'End') run = () => command ? editor.document_edge(true, { extend }) : editor.line_edge(true, { extend });
    else if (key === 'PageUp') run = () => editor.line(-1, { extend, lines: this.#lines_a_page() });
    else if (key === 'PageDown') run = () => editor.line(1, { extend, lines: this.#lines_a_page() });
    else if (key === 'Backspace') run = () => editor.erase(-1, { word: larger });
    else if (key === 'Delete') run = () => editor.erase(1, { word: larger });
    else if (key === 'Enter') run = () => event.shiftKey ? editor.break_line() : editor.enter();
    else if (key === 'Tab' && this.in_table && !command && !event.altKey) run = () => editor.tab(event.shiftKey ? -1 : 1);
    // (in an item that holds paragraphs: one deeper, with Shift less deep)
    else if (key === 'Tab' && this.in_item && !command && !event.altKey) run = () => editor.item_level(event.shiftKey ? -1 : 1);
    else if (key === 'Tab' && this.tab_stays && !command && !event.altKey && !event.shiftKey) { event.preventDefault(); return; }
    else if (command && lower === 'a') run = () => editor.select_all();
    else if (command && MARKS[lower] && editor.marks[MARKS[lower]]) run = () => editor.toggle(MARKS[lower]);
    else if (command && !event.shiftKey && lower === 'z') run = () => editor.undo();
    else if (command && (lower === 'y' || (event.shiftKey && lower === 'z'))) run = () => editor.redo();
    if (!run) return;
    event.preventDefault();
    this.run(run);
  }

  // How many lines a page up or down goes: those the fullest page of the
  // document has, less one -- lines side by side (the cells of a row) one
  // line, those of a footnote none. (Not those of the FIRST page: a book
  // begins with a title page of two lines, and the keys went one line.)
  #lines_a_page() {
    const heights = new Map();
    for (const l of this.editor.geometry.lines) {
      if (l.runs.length === 0 || l.note !== undefined) continue;
      if (!heights.has(l.page)) heights.set(l.page, new Set());
      heights.get(l.page).add(l.top);
    }
    let most = 0;
    for (const tops of heights.values()) most = Math.max(most, tops.size);
    return Math.max(1, most - 1);
  }

  // What the elements whose names `roles` or the editor's handles know
  // are, for the paragraphs of a page description: element (its index) ->
  // what blocks.mjs asks for. The nearest of an element and those it is in
  // says it; an item is as deep as it has items around it, a cell is in
  // the row and the table it is in.
  async #roles(description, worked = null) {
    const editor = this.editor, core = editor.core;
    const named = new Map();
    for (const known of Object.values(editor.lists ?? {})) named.set(known.item, 'item');
    if (editor.table) named.set(editor.table.cell, 'cell');
    for (const [name, is] of Object.entries(this.roles)) named.set(name, is);
    const found = new Map();
    if (named.size === 0) return found;
    const paragraphs = new Set();
    // (of a view that draws what is near: the pages worked out for those)
    for (const [p, page] of description.pages.entries()) {
      if (worked && !worked.has(p)) continue;
      for (const line of page.lines || []) if (line[6] >= 0) paragraphs.add(line[6]);
      for (const [element, , , paragraph] of page.marks || []) if (paragraph === 1) paragraphs.add(element);
    }
    // a node of the document: its name and what it is in (-1 above the document element)
    const nodes = new Map();
    const of = async node => {
      if (!nodes.has(node)) nodes.set(node, await core.kind(node) === 1 ? { name: await core.name(node), parent: await core.parent(node) } : null);
      return nodes.get(node);
    };
    for (const element of paragraphs) {
      const path = [];
      for (let node = await core.element_node(element), is = await of(node); is; node = is.parent, is = await of(node)) path.push({ node, ...is });
      const at = path.findIndex(step => named.has(step.name));
      if (at < 0) continue;
      const is = named.get(path[at].name), node = path[at].node;
      if (is === 'item') found.set(element, { item: node, level: path.slice(at).filter(step => named.get(step.name) === 'item').length });
      else if (is === 'cell') found.set(element, { cell: node, row: path[at + 1]?.node ?? -1, table: path[at + 2]?.node ?? -1 });
      else if (is && is.heading !== undefined) found.set(element, { heading: is.heading });
    }
    return found;
  }

  // What the pages say, written beside them: for every page that says
  // something else than it did.
  async #blocks() {
    const description = this.editor.description;
    if (!description) return;
    // (a view that draws what is near says what is near: of a book, the
    // blocks of a few pages and not of five hundred)
    const only = this.watcher ? this.near : null;
    const roles = await this.#roles(description, only ? pages_for(only, description.pages.length) : null);
    this.blocks_worked += only ? pages_for(only, description.pages.length).size : description.pages.length;
    page_blocks(description, { role: element => roles.get(element) ?? null, only }).forEach((blocks, index) => {
      const frame = this.frames[index];
      if (!frame || !blocks || !this.#is_near(index)) return;
      const said = JSON.stringify(blocks);
      if (said === frame.said) return;
      frame.said = said;
      write_blocks(frame.text, blocks);
    });
  }

  #frame(index) {
    while (this.frames.length <= index) {
      const frame = document.createElement('div');
      frame.className = 'dazy-page';
      // a group with a name; what the canvas shows is said beside it
      frame.setAttribute('role', 'group');
      const canvas = document.createElement('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      frame.appendChild(canvas);
      const text = unseen(document.createElement('div'));
      text.className = 'dazy-blocks';
      frame.appendChild(text);
      const page = this.frames.length;
      const point = event => {
        const box = canvas.getBoundingClientRect();
        return [(event.clientX - box.left) / this.#k, (event.clientY - box.top) / this.#k];
      };
      // a click puts the caret, a second one takes the word, a third the
      // paragraph; with the Shift key, and while the button is held, the
      // selection reaches to the pointer
      frame.addEventListener('mousedown', event => {
        if (event.button !== 0) return;
        event.preventDefault();
        const [x, y] = point(event);
        this.input.focus({ preventScroll: true });
        // (a click that follows a link drags no selection behind it)
        const command = MAC ? event.metaKey : event.ctrlKey;
        const follows = this.links && event.detail === 1 && !event.shiftKey && (command || this.#follows(page, x, y, event));
        this.dragging = !follows;
        this.#lead(null);
        if (event.detail === 2) this.run(() => this.editor.select_word(page, x, y));
        else if (event.detail >= 3) this.run(() => this.editor.select_paragraph(page, x, y));
        else {
          let atom = -1, followed = false, address = null;
          const at = { x: event.clientX, y: event.clientY };
          this.run(async () => {
            if (follows) {
              // (with the command key: where the document says it leads,
              // too; without it only a link of the page)
              const lead = command ? await this.editor.leads_at(page, x, y) : await this.editor.link_at(page, x, y);
              // (the way back leads to the link, not to where the caret was
              // before it -- where a caret has a place at the link)
              if (command && lead && lead.node >= 0 && !lead.plain) await this.editor.click(page, x, y);
              if (lead && lead.node >= 0) followed = await this.editor.jump(() => this.lands ? this.editor.land(lead.node) : this.editor.go_into(lead.node));
              else if (lead && lead.address && this.on_address) { address = lead.address; return; }
            }
            if (followed) return;
            await this.editor.click(page, x, y, event.shiftKey);
            if (this.on_atom && !event.shiftKey) atom = await this.editor.atom_at(page, x, y);
          }).then(() => {
            if (address) this.on_address?.({ address, ...at });
            if (atom >= 0) this.on_atom?.({ node: atom, ...at });
            // (where the link went is shown with room over it, not at the
            // edge of the window the caret came in by)
            if (followed) (this.caret.isConnected ? this.caret : this.gap).scrollIntoView?.({ block: 'center', inline: 'nearest' });
          });
        }
      });
      frame.addEventListener('contextmenu', event => {
        const [x, y] = point(event);
        // (whether a misspelled word is there is known from what was drawn)
        const wrong = !!this.on_misspelled && this.wrong.some(w => w.boxes.some(b => b.page === page && x >= b.x && x <= b.x + b.width && y >= b.top && y <= b.top + b.height));
        if (!wrong && !this.on_context) return;
        event.preventDefault();
        const at = { x: event.clientX, y: event.clientY };
        if (wrong) {
          let found = null;
          this.run(async () => { found = await this.editor.misspelled_at(page, x, y); }).then(() => { if (found) this.on_misspelled({ ...found, ...at }); });
          return;
        }
        // anywhere else the caret goes there, and whoever listens is told
        // where the pointer is
        let went = false;
        this.input.focus({ preventScroll: true });
        this.run(async () => { went = await this.editor.click(page, x, y); }).then(() => { if (went) this.on_context?.(at); });
      });
      frame.addEventListener('mousemove', event => {
        if (this.links && (event.buttons & 1) === 0) {
          const [x, y] = point(event);
          this.pointer = { frame, page, x, y, at: { x: event.clientX, y: event.clientY } };
          if (MAC ? event.metaKey : event.ctrlKey) this.#lead(this.pointer);
          else {
            this.#lead(null);
            const hand = this.#follows(page, x, y, event) ? 'pointer' : '';
            if (frame.style.cursor !== hand) frame.style.cursor = hand;
          }
        }
        // (on whatever page the button went down: a selection is dragged
        // over the pages)
        if (!this.dragging || (event.buttons & 1) === 0) return;
        const [x, y] = point(event);
        // one movement waits at most: what the pointer passed is not caught up
        if (this.drag_waiting) return;
        this.drag_waiting = true;
        this.run(() => { this.drag_waiting = false; return this.editor.click(page, x, y, true); });
      });
      frame.addEventListener('mouseleave', () => { this.pointer = null; this.#lead(null); });
      this.container.appendChild(frame);
      this.frames.push({ frame, canvas, text, said: '', drawn: false });
      this.watcher?.observe(frame);
    }
    return this.frames[index];
  }

  // WHERE A CLICK WITH THE COMMAND KEY WOULD LEAD is said at the pointer
  // while the key is held: the pointer a hand, and a line beside it with
  // the address, or the element. `where`: { frame, page, x, y, at } of the
  // pointer; null: nothing is said. One question waits at most, and it is
  // asked behind the commands, without a screen brought up to date for it.
  #lead(where) {
    if (!where) {
      this.lead_asked = null;
      if (this.lead_frame) { this.lead_frame.style.cursor = ''; this.lead_frame = null; }
      if (this.tip) this.tip.style.display = 'none';
      return;
    }
    this.lead_asked = where;
    if (this.lead_waiting) return;
    this.lead_waiting = true;
    this.busy = this.busy.then(async () => {
      const asked = this.lead_asked;
      this.lead_waiting = false;
      if (!asked) return;
      const lead = await this.editor.leads_at(asked.page, asked.x, asked.y);
      // (the pointer has gone on, or the key is up: said for the next)
      if (this.lead_asked !== asked) { if (this.lead_asked) this.#lead(this.lead_asked); return; }
      if (this.lead_frame && this.lead_frame !== asked.frame) this.lead_frame.style.cursor = '';
      this.lead_frame = asked.frame;
      asked.frame.style.cursor = lead ? 'pointer' : '';
      if (!lead) { if (this.tip) this.tip.style.display = 'none'; return; }
      if (!this.tip) {
        this.tip = document.createElement('div');
        this.tip.className = 'dazy-tip';
        Object.assign(this.tip.style, { position: 'fixed', zIndex: '30', pointerEvents: 'none', maxWidth: '40em', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', padding: '2px 7px', background: '#333', color: '#fff', borderRadius: '4px', font: '12px system-ui, sans-serif' });
        document.body.appendChild(this.tip);
      }
      this.tip.textContent = lead.address ?? `\u2192 ${lead.name}`;
      this.tip.style.left = asked.at.x + 14 + 'px';
      this.tip.style.top = asked.at.y + 18 + 'px';
      this.tip.style.display = 'block';
    }).catch(error => { this.lead_waiting = false; console.error(error); });
  }

  // whether a click at a point of a page would follow a link (see `links`),
  // by the pages as they are read now
  #follows(page, x, y, event) {
    const geometry = this.links ? this.editor.geometry : null;
    if (!geometry?.link_at(page, x, y)) return false;
    if ((MAC ? event.metaKey : event.ctrlKey) || !geometry.in_text(page, x, y)) return true;
    // (text of the stylesheet's own in a line of the document, and no element's: see `lands`)
    return this.lands && geometry.character_at(page, x, y) === null && geometry.made_at(page, x, y).length === 0;
  }

  #is_near(index) { return !this.watcher || this.near.has(index); }

  // The pages near what is seen, drawn if they are not; the canvas of a
  // page that is far gives its picture back and keeps its room.
  #draw() {
    const description = this.editor.description;
    if (!description) return;
    this.frames.forEach((f, index) => {
      if (index >= description.pages.length) return;
      if (this.#is_near(index)) {
        if (f.drawn) return;
        draw_page(f.canvas, description, index, { faces: this.faces, images: this.images, scale: this.scale });
        f.drawn = true;
      } else if (f.drawn) {
        f.canvas.width = 0;
        f.canvas.height = 0;
        f.drawn = false;
      }
    });
  }

  // THE ELEMENT POINTED AT: its extent is drawn over the pages, a frame
  // (`.dazy-extent`) around each of its boxes, which takes no room and no
  // pointer; null: none. It stays as the document changes, and goes when
  // the element is no longer in the document.
  point_at(node) {
    this.pointed = node;
    this.busy = this.busy.then(() => this.#extent()).catch(error => { console.error(error); });
    return this.busy;
  }

  async #extent() {
    for (const old of this.extents) old.remove();
    this.extents = [];
    if (this.pointed === null || !this.editor.description) return;
    for (const box of await this.editor.extent(this.pointed)) {
      const frame = this.frames[box.page];
      if (!frame) continue;
      const mark = document.createElement('div');
      mark.className = 'dazy-extent';
      mark.style.position = 'absolute';
      mark.style.pointerEvents = 'none';
      mark.style.left = box.x * this.#k + 'px';
      mark.style.top = box.top * this.#k + 'px';
      mark.style.width = box.width * this.#k + 'px';
      mark.style.height = box.height * this.#k + 'px';
      frame.frame.appendChild(mark);
      this.extents.push(mark);
    }
  }

  // ELEMENTS MARKED ON THE PAGES: a mark (`.dazy-matched`) around each box
  // of each of them, which takes no room and no pointer -- what a rule of
  // a stylesheet can be for, shown by whoever edits the stylesheet beside
  // the pages. An empty list: none. They stay as the document changes, and
  // one that is no longer in the document has no mark. Answers how many
  // boxes were marked.
  mark_elements(nodes) {
    this.matched = [...nodes];
    const done = this.busy.then(() => this.#matched());
    this.busy = done.catch(error => { console.error(error); });
    return done;
  }

  async #matched() {
    for (const old of this.matched_marks) old.remove();
    this.matched_marks = [];
    if (this.matched.length === 0 || !this.editor.description) return 0;
    for (const node of this.matched) {
      for (const box of await this.editor.extent(node)) {
        const frame = this.frames[box.page];
        if (!frame) continue;
        const mark = document.createElement('div');
        mark.className = 'dazy-matched';
        mark.style.position = 'absolute';
        mark.style.pointerEvents = 'none';
        mark.style.left = box.x * this.#k + 'px';
        mark.style.top = box.top * this.#k + 'px';
        mark.style.width = box.width * this.#k + 'px';
        mark.style.height = box.height * this.#k + 'px';
        frame.frame.appendChild(mark);
        this.matched_marks.push(mark);
      }
    }
    return this.matched_marks.length;
  }

  // the pages as the editor has them now, and the caret
  async refresh() {
    const description = this.editor.description;
    if (!description) return;
    if (this.stale || this.reset || this.scale !== this.drawn_scale) {
      // (asked for as a whole, or at another scale: every page anew)
      const all = this.stale || this.scale !== this.drawn_scale;
      this.stale = false;
      this.reset = false;
      this.drawn_scale = this.scale;
      const key = JSON.stringify(description.fonts) + JSON.stringify(description.images ?? []);
      if (key !== this.fonts_key) {
        this.fonts_key = key;
        this.faces = await load_fonts(description, this.bytes_of);
        this.images = await load_images(description, this.bytes_of);
      }
      // (an engine that keeps its pages says which are other than they
      // were: the others stay as they are drawn)
      const changed = all ? null : this.editor.changed;
      this.editor.changed = new Set();
      description.pages.forEach((page, index) => {
        if (changed && !changed.has(index) && this.frames[index]) return;
        const f = this.#frame(index);
        f.frame.setAttribute('aria-label', this.page_label(index + 1, description.pages.length));
        // the room of the page, drawn or not; what it shows is of the setting before
        f.canvas.style.width = page.width * this.#k + 'px';
        f.canvas.style.height = page.height * this.#k + 'px';
        f.drawn = false;
      });
      while (this.frames.length > description.pages.length) {
        const gone = this.frames.pop();
        this.watcher?.unobserve(gone.frame);
        this.near.delete(this.frames.length);
        gone.frame.remove();
      }
      this.#draw();
      // what the pages say: at once, or when no page has been set for a while
      if (this.blocks_wait > 0) {
        clearTimeout(this.blocks_timer);
        this.blocks_timer = setTimeout(() => { this.busy = this.busy.then(() => this.#blocks()).catch(error => { console.error(error); }); }, this.blocks_wait);
      } else await this.#blocks();
    }
    // what is selected, under the caret
    for (const old of this.marked) old.remove();
    this.marked = [];
    for (const box of await this.editor.selection_boxes()) {
      const frame = this.frames[box.page];
      if (!frame) continue;
      const mark = document.createElement('div');
      mark.className = 'dazy-selection';
      mark.style.left = box.x * this.#k + 'px';
      mark.style.top = box.top * this.#k + 'px';
      mark.style.width = box.width * this.#k + 'px';
      mark.style.height = box.height * this.#k + 'px';
      frame.frame.appendChild(mark);
      this.marked.push(mark);
    }
    await this.#extent();
    if (this.matched.length > 0) await this.#matched();
    // what is misspelled, under its words
    for (const old of this.squiggles) old.remove();
    this.squiggles = [];
    this.wrong = await this.editor.misspellings();
    for (const wrong of this.wrong) {
      for (const box of wrong.boxes) {
        const frame = this.frames[box.page];
        if (!frame) continue;
        const mark = document.createElement('div');
        mark.className = 'dazy-misspelled';
        mark.style.left = box.x * this.#k + 'px';
        mark.style.top = (box.top + box.height) * this.#k - 2 + 'px';
        mark.style.width = box.width * this.#k + 'px';
        frame.frame.appendChild(mark);
        this.squiggles.push(mark);
      }
    }
    this.selected_text = await this.editor.copy();
    this.selected_html = this.selected_text ? await this.editor.copy_html() : '';
    this.in_table = await this.editor.in_table();
    this.in_item = !this.in_table && await this.editor.in_item();
    await this.#say();
    const caret = await this.editor.caret();
    this.caret_box = caret && this.frames[caret.page] ? caret : null;
    if (!this.caret_box) {
      this.caret.remove();
      this.gap.remove();
      return;
    }
    const frame = this.frames[caret.page].frame, k = this.#k;
    // (in text a bar as high as its line; between elements a line across
    // the page with the two tags it stands between)
    const shown = caret.between ? this.gap : this.caret, blinks = caret.between ? this.gap_line : this.caret;
    (caret.between ? this.caret : this.gap).remove();
    if (shown.parentNode !== frame) frame.appendChild(shown);
    shown.style.left = caret.x * k + 'px';
    shown.style.top = caret.top * k + 'px';
    if (caret.between) {
      const { within, before, behind } = caret.between;
      shown.style.width = caret.width * k + 'px';
      const tags = `${before ? `</${before}>` : `<${within}>`}\u2038${behind ? `<${behind}>` : `</${within}>`}`;
      if (this.gap_tags.textContent !== tags) this.gap_tags.textContent = tags;
      // (the tags before the line, in the margin and beyond the page if
      // need be; behind the line where the window has no room before it)
      this.gap_tags.classList.toggle('dazy-gap-behind', this.gap_tags.offsetWidth + 8 > frame.offsetLeft + caret.x * k);
    } else {
      // (where the caret says its shape -- an editor in which every place
      // is its own --: as high as the text there, where it stands, slanted)
      const ink = caret.ink;
      if (ink) shown.style.top = ink.top * k + 'px';
      shown.style.height = (ink ? ink.height : caret.height) * k + 'px';
      const slant = ink && ink.slant ? 'skewX(-12deg)' : '';
      if (shown.style.transform !== slant) shown.style.transform = slant;
      // (and heavier in bold text: twice as wide, about its middle still)
      const wide = ink && ink.bold ? '3px' : '';
      if (shown.style.width !== wide) { shown.style.width = wide; shown.style.marginLeft = wide ? '-1.5px' : ''; }
    }
    // the text area at the caret (an input method opens its window there),
    // in the coordinates of the container
    this.input.style.left = frame.offsetLeft + caret.x * k + 'px';
    this.input.style.top = frame.offsetTop + caret.top * k + 'px';
    this.input.style.height = (caret.height || 12000) * k + 'px';
    // a caret that has moved is brought into view
    const at = `${caret.page}:${caret.x}:${caret.top}`;
    if (at !== this.caret_at) {
      this.caret_at = at;
      shown.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    // the blinking begins anew with every move
    blinks.style.animation = 'none';
    void blinks.offsetWidth;
    blinks.style.animation = '';
    await this.#tell();
  }
}
