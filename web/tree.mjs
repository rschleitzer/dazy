// web/tree.mjs -- the structure of a document beside its pages, for a page
// that shows the editor: the elements as a tree, level by level, and
// between them the places a caret can stand in that no page shows.
//
//   const told = [];                       // called after every command
//   tree_panel(element, editor, view, told);
//
//  - A row is an element: its name, and how it begins (of a section its
//    heading, of a list its first item). The mark before the name opens
//    it: the elements it holds are asked for then, a level at a time -- a
//    book of a megabyte is a dozen rows until one of them is opened.
//  - A click on a row puts the caret INTO the element (Editor `go_to`); a
//    double click selects it as a whole (`select_element`), as a hand
//    selects what it means to take away. The pointer over a row draws the
//    element's extent over the pages (View `point_at`).
//  - The other button of the pointer on a row opens a menu for the
//    element: select it, lay an element around it ("wrap in": it is
//    selected, and the page offers under the caret what the document
//    takes around it), take its tags away ("unwrap": what it holds
//    stays), or take it out of the document with all that is in it
//    (`erase_element`). What the document does not take stays as it is,
//    and the page says why.
//  - AN ELEMENT THAT IS A FILE OF ITS OWN -- a chapter of a book of many
//    files -- says the file's name at the end of its row; one a file
//    begins with that holds more says it with dots behind. The menu of a
//    row makes an element a file ("a file of its own": it asks for the
//    name, and says why where that cannot be), takes a file back into the
//    file around it ("no file of its own"), names a file anew, and brings
//    a file that lies there in behind the element ("a file behind it":
//    the page's, through `hands`).
//  - BETWEEN the rows of an element that takes no text lie the places
//    between elements: before its first element, between two, behind its
//    last. The pointer over one shows a line there, and a click puts the
//    caret there (`go_between`) -- where the page shows it as a line, the
//    path names the two tags it stands between, and the Enter key offers
//    what the document takes there.
//  - THE TREE FOLLOWS THE CARET: the elements the caret is in are opened
//    as far as they hold elements, the one it is in is marked -- or,
//    between elements, the place. What was opened to follow it closes
//    when the caret has left; what a hand opened stays open.
// The tree takes no key: the keys stay in the text.
import { FILE_WHY } from './editor.mjs';

const STYLE = `
.dazy-tree { font: 12px/1.5 system-ui, sans-serif; color: #222; user-select: none; -webkit-user-select: none; }
.dazy-tree-row { display: flex; align-items: baseline; gap: 4px; padding: 0 6px 0 0; border-radius: 3px; cursor: default; white-space: nowrap; overflow: hidden; }
.dazy-tree-row:hover { background: #e4e4ea; }
.dazy-tree-row.here { background: #cfdcf8; }
.dazy-tree-row.around .dazy-tree-name { color: #1d4fc4; }
.dazy-tree-twist { flex: 0 0 14px; text-align: center; color: #555; font-size: 11px; cursor: pointer; }
.dazy-tree-twist.none { visibility: hidden; }
.dazy-tree-name { flex: 0 0 auto; font: 12px ui-monospace, monospace; }
.dazy-tree-row.whole .dazy-tree-name { font-style: italic; }
.dazy-tree-file { flex: 0 1 auto; max-width: 50%; overflow: hidden; text-overflow: ellipsis; padding: 0 4px; border: 1px solid #c9c9d2; border-radius: 3px; background: #f3f3f6; color: #555; font: 10px/1.4 ui-monospace, monospace; }
.dazy-tree-file:empty { display: none; }
.dazy-tree-file.more { border-style: dashed; }
.dazy-tree-begins { flex: 1 1 auto; overflow: hidden; text-overflow: ellipsis; color: #777; }
.dazy-tree-kids { margin-left: 14px; }
.dazy-tree-gap { position: relative; height: 5px; margin: -2px 0 -2px 14px; z-index: 1; cursor: pointer; }
.dazy-tree-gap::after { content: ''; position: absolute; left: 0; right: 4px; top: 1.5px; height: 2px; border-radius: 1px; background: transparent; }
.dazy-tree-gap:hover::after { background: #e2a096; }
.dazy-tree-gap.here::after { background: #c8321e; }
.dazy-tree-menu { position: fixed; z-index: 30; min-width: 9em; padding: 4px 0; background: #fff; border: 1px solid #bbb; border-radius: 6px; box-shadow: 0 2px 10px rgba(0, 0, 0, .2); font: 13px system-ui, sans-serif; }
.dazy-tree-menu div { padding: 2px 12px 4px; color: #777; font: 12px ui-monospace, monospace; border-bottom: 1px solid #e4e4e4; margin-bottom: 3px; }
.dazy-tree-menu button { display: block; width: 100%; padding: 4px 12px; border: 0; background: none; text-align: left; font: inherit; cursor: default; }
.dazy-tree-menu button:hover { background: #e8eefc; }
.dazy-tree-menu form { padding: 4px 12px 6px; }
.dazy-tree-menu label { display: block; color: #555; font-size: 12px; margin-bottom: 3px; }
.dazy-tree-menu input { width: 22em; max-width: 60vw; font: 12px ui-monospace, monospace; padding: 2px 4px; }
.dazy-tree-menu p { margin: 4px 0 0; color: #a3261a; font-size: 12px; max-width: 24em; white-space: normal; }
`;

// `hands`: what the page does for the files of a document and the editor
// cannot -- { include(holder, at, name): a file that lies there becomes a
// part of the document at that place, 0 or why not (FILE_WHY);
// candidates(): the files that could }. Without them the menu has no
// such choice. And `more(item)`: choices of the page's own for the menu of
// a row, [{ label, run }] -- an index term's card -- given the row's
// { node, name }.
export function tree_panel(element, editor, view, told, { most = 48, hands = null } = {}) {
  if (!document.getElementById('dazy-tree-style')) {
    const style = document.createElement('style');
    style.id = 'dazy-tree-style';
    style.textContent = STYLE;
    document.head.appendChild(style);
  }
  element.classList.add('dazy-tree');
  const core = editor.core;
  // the rows by the node of their element; the document itself (node 0)
  // holds the one row of the document element
  const items = new Map();
  const top = { node: 0, text: false, holds: true, open: true, by_hand: true, said: null, children: [], gaps: [], kids: element, parent: null };
  const back = () => view.input.focus({ preventScroll: true });

  // the menu of a row: what is done to its element as a whole
  let menu = null;
  const no_menu = () => { if (menu) { menu.remove(); menu = null; } };
  document.addEventListener('mousedown', event => { if (menu && !menu.contains(event.target)) no_menu(); });
  document.addEventListener('keydown', event => { if (menu && event.key === 'Escape') { event.preventDefault(); no_menu(); back(); } }, true);
  // (a menu that asks for a name stays while the page moves under it)
  window.addEventListener('scroll', () => { if (menu && !menu.querySelector('form')) no_menu(); }, true);
  const menu_of = (item, x, y) => {
    no_menu();
    menu = document.createElement('div');
    menu.className = 'dazy-tree-menu';
    const name = document.createElement('div');
    name.textContent = item.name;
    menu.appendChild(name);
    // ("wrap in": the element is selected, and what can be laid around it
    // is asked for where the page offers it -- under the caret)
    let offered = false;
    const wrap = async () => { offered = await editor.select_element(item.node) && !!await editor.elements_selected(); return offered; };
    const choices = [['select', () => editor.select_element(item.node)], ['wrap in …', wrap, () => { if (offered) view.on_between?.(); }],
      ['unwrap', () => editor.unwrap_element(item.node)], ['delete', () => editor.erase_element(item.node)]];
    for (const [label, command, then] of choices) {
      const choice = document.createElement('button');
      choice.type = 'button';
      choice.textContent = label;
      choice.addEventListener('mousedown', event => event.preventDefault());
      choice.addEventListener('click', () => { no_menu(); const ran = view.run(command); back(); if (then) ran.then(then); });
      menu.appendChild(choice);
    }
    // the files: an element that is one -- or with which one begins --
    // goes back into the file around it, or its file is named anew;
    // another becomes one -- but the document element, which is the
    // document's own file; and behind an element among elements a file
    // that lies there comes in
    const choose = (label, run) => {
      const choice = document.createElement('button');
      choice.type = 'button';
      choice.textContent = label;
      choice.addEventListener('mousedown', event => event.preventDefault());
      choice.addEventListener('click', run);
      menu.appendChild(choice);
    };
    if (item.file >= 0) {
      choose(item.file_whole ? 'no file of its own' : `no file ${short(item.file_name)}`, () => {
        const open = menu;
        view.run(async () => {
          const why = await editor.file_join(item.node);
          if (why === 0 || menu !== open) { if (menu === open) no_menu(); return; }
          const said = document.createElement('p');
          said.textContent = FILE_WHY[why] ?? `not done (${why})`;
          open.appendChild(said);
        });
        back();
      });
      choose('name its file anew …', () => ask(item, 'the file, from where the document lies', item.file_name, item.file_name.lastIndexOf('/') + 1, name => editor.file_rename(item.node, name)));
    } else if (item.parent !== top) {
      choose('a file of its own …', async () => {
        const open = menu;
        let proposed = null;
        await view.run(async () => { proposed = await editor.file_proposed(item.node); });
        if (menu === open) ask(item, 'the file, from where the document lies', proposed.name, proposed.folder.length, name => editor.file_split(item.node, name));
      });
    }
    if (hands?.include && item.parent !== top && !item.parent.text) {
      choose('a file behind it …', async () => {
        const open = menu;
        let known = [];
        if (hands.candidates) await view.run(async () => { known = await hands.candidates(); });
        if (menu === open) ask(item, 'a file that lies there, from where the document lies', known.length === 1 ? known[0] : '', 0,
          name => hands.include(item.parent.node, item.parent.children.indexOf(item) + 1, name), known);
      });
    }
    for (const { label, run } of hands?.more?.({ node: item.node, name: item.name }) ?? []) choose(label, () => { no_menu(); run(); });
    document.body.appendChild(menu);
    menu.style.left = Math.min(x, window.innerWidth - menu.offsetWidth - 4) + 'px';
    menu.style.top = Math.min(y, window.innerHeight - menu.offsetHeight - 4) + 'px';
  };

  const short = name => name.slice(name.lastIndexOf('/') + 1);

  // The name of a file, asked for in the menu: a path from where the
  // document lies. `value` is proposed, selected from `from` to its
  // ending; `take(name)` answers 0 or why not, which is said; `known`:
  // names to choose from.
  const ask = (item, text, value, from, take, known = []) => {
    const open = menu;
    const form = document.createElement('form'), label = document.createElement('label'), input = document.createElement('input'), said = document.createElement('p');
    label.textContent = text;
    input.type = 'text';
    input.spellcheck = false;
    input.value = value;
    form.appendChild(label);
    form.appendChild(input);
    if (known.length > 0) {
      const list = document.createElement('datalist');
      list.id = 'dazy-tree-files';
      for (const name of known) { const option = document.createElement('option'); option.value = name; list.appendChild(option); }
      input.setAttribute('list', list.id);
      form.appendChild(list);
    }
    form.appendChild(said);
    for (const child of [...menu.children].slice(1)) child.remove();
    menu.appendChild(form);
    input.focus();
    input.setSelectionRange(from, Math.max(from, value.lastIndexOf('.') > from ? value.lastIndexOf('.') : value.length));
    let taking = false;
    const run = () => {
      const name = input.value.trim();
      if (taking || name === '') return;
      taking = true;
      said.textContent = '';
      view.run(async () => {
        const why = await take(name);
        taking = false;
        if (why === 0) { if (menu === open) no_menu(); back(); } else said.textContent = FILE_WHY[why] ?? `not done (${why})`;
      });
    };
    form.addEventListener('submit', event => { event.preventDefault(); run(); });
    // (the Enter key takes the name; no other key of the form reaches the page)
    input.addEventListener('keydown', event => {
      if (event.key === 'Enter') { event.preventDefault(); run(); }
      if (event.key !== 'Escape') event.stopPropagation();
    });
  };

  const gap_of = (holder, at) => {
    const gap = document.createElement('div');
    gap.className = 'dazy-tree-gap';
    gap.addEventListener('mousedown', event => event.preventDefault());
    gap.addEventListener('click', () => { view.run(() => editor.go_between(holder.node, at)); back(); });
    return gap;
  };

  const row_of = info => {
    const item = { ...info, open: false, by_hand: false, said: null, children: [], gaps: [], parent: null };
    item.box = document.createElement('div');
    item.row = document.createElement('div');
    item.row.className = 'dazy-tree-row';
    item.twist = document.createElement('span');
    item.label = document.createElement('span');
    item.label.className = 'dazy-tree-name';
    item.filed = document.createElement('span');
    item.filed.className = 'dazy-tree-file';
    item.begun = document.createElement('span');
    item.begun.className = 'dazy-tree-begins';
    item.row.append(item.twist, item.label, item.begun, item.filed);
    item.kids = document.createElement('div');
    item.kids.className = 'dazy-tree-kids';
    item.kids.hidden = true;
    item.box.append(item.row, item.kids);
    item.row.addEventListener('mousedown', event => event.preventDefault());
    item.twist.addEventListener('click', event => {
      event.stopPropagation();
      if (!item.holds) return;
      view.run(async () => { if (item.open) shut(item); else { item.by_hand = true; await open(item); } });
      back();
    });
    item.row.addEventListener('click', event => {
      if (event.detail > 1) return;
      view.run(() => editor.jump(() => editor.go_to(item.node)));
      back();
    });
    item.row.addEventListener('dblclick', () => { view.run(() => editor.select_element(item.node)); back(); });
    item.row.addEventListener('contextmenu', event => { event.preventDefault(); menu_of(item, event.clientX, event.clientY); });
    item.row.addEventListener('mouseenter', () => view.point_at(item.node));
    item.row.addEventListener('mouseleave', () => view.point_at(null));
    return item;
  };

  // a row says what its element is now
  const say = (item, info) => {
    Object.assign(item, info);
    item.twist.className = 'dazy-tree-twist' + (item.holds ? '' : ' none');
    item.twist.textContent = item.open ? '▾' : '▸';
    if (item.label.textContent !== item.name) item.label.textContent = item.name;
    if (item.begun.textContent !== item.begins) item.begun.textContent = item.begins;
    // (the file it is, where it is a file of its own)
    // (its name at the end of the row; where it lies is said to the
    // pointer -- and a file that begins here and holds more says so)
    const file = item.file >= 0 ? item.file_name : '', shown = file ? short(file) + (item.file_whole ? '' : ' …') : '';
    if (item.filed.title !== file || item.filed.textContent !== shown) { item.filed.textContent = shown; item.filed.title = file; }
    item.filed.classList.toggle('more', file !== '' && !item.file_whole);
    item.row.classList.toggle('whole', item.whole);
  };

  const forget = item => {
    for (const child of item.children) forget(child);
    items.delete(item.node);
  };

  const shut = item => {
    item.open = false;
    item.by_hand = false;
    for (const child of item.children) forget(child);
    item.children = [];
    item.gaps = [];
    item.said = null;
    item.kids.replaceChildren();
    item.kids.hidden = true;
    if (item.twist) item.twist.textContent = '▸';
  };

  // The elements an open row holds, as the document has them now: rows
  // that were there stay the rows they were (with what is open under
  // them), and between them lie the places between elements.
  const load = async item => {
    const list = await core.children(item.node, most), said = JSON.stringify(list);
    if (said === item.said) return;
    item.said = said;
    const were = new Map(item.children.map(child => [child.node, child]));
    item.children = list.map(info => {
      const child = were.get(info.node) ?? row_of(info);
      were.delete(info.node);
      child.parent = item;
      items.set(child.node, child);
      say(child, info);
      if (child.open && !child.holds) shut(child);
      return child;
    });
    for (const gone of were.values()) forget(gone);
    // (what takes text has its places in the text; the document has none
    // beside its one element)
    const places = item !== top && !item.text;
    item.gaps = [];
    const parts = [];
    item.children.forEach((child, i) => {
      if (places) { item.gaps.push(gap_of(item, i)); parts.push(item.gaps[i]); }
      parts.push(child.box);
    });
    if (places) { item.gaps.push(gap_of(item, item.children.length)); parts.push(item.gaps[item.children.length]); }
    item.kids.replaceChildren(...parts);
  };

  const open = async item => {
    if (!item.holds && item !== top) return;
    item.open = true;
    item.kids.hidden = false;
    if (item.twist) item.twist.textContent = '▾';
    await load(item);
  };

  // every open row asked again, from the top down
  const sync = async item => {
    await load(item);
    for (const child of item.children) if (child.open) await sync(child);
  };

  let marked = null, around = [];
  const show = mark => {
    if (marked) marked.classList.remove('here');
    marked = mark;
    if (!mark) return;
    mark.classList.add('here');
    // (brought into view in the panel, not in the window)
    const scroller = element.closest('[data-dazy-scroll]') ?? element;
    const box = mark.getBoundingClientRect(), frame = scroller.getBoundingClientRect();
    if (box.top < frame.top + 4) scroller.scrollTop -= frame.top + 4 - box.top;
    else if (box.bottom > frame.bottom - 4) scroller.scrollTop += box.bottom - frame.bottom + 4;
  };

  // after every command: the tree as the document is, and where the caret is in it
  let following = null;
  told.push(async () => {
    // (not while nobody sees it)
    if (element.getClientRects().length === 0) return;
    await sync(top);
    const { focus } = await editor.selection();
    for (const row of around) row.classList.remove('around');
    around = [];
    if (!focus) { show(null); return; }
    // the elements the caret is in, from the document element down
    const path = [];
    for (let node = focus.holder; await core.kind(node) === 1; node = await core.parent(node)) path.unshift(node);
    // (what was opened to follow the caret and is left by it closes)
    const on_path = new Set(path);
    for (let item = following; item && item !== top; item = item.parent)
      if (!on_path.has(item.node) && item.open && !item.by_hand) shut(item);
    let item = top, last = null;
    for (const node of path) {
      const next = items.get(node);
      if (!next || next.parent !== item) break;
      last = next;
      next.row.classList.add('around');
      around.push(next.row);
      // (open as far as it holds elements; what takes text is not opened for its marks)
      if (!next.open) {
        if (!next.holds || next.text) break;
        await open(next);
      }
      item = next;
    }
    following = last;
    if (!last) { show(null); return; }
    const between = last.node === focus.holder && !last.text ? last.gaps[focus.at] : null;
    show(between ?? last.row);
  });
}
