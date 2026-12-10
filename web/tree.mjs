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
`;

export function tree_panel(element, editor, view, told, { most = 48 } = {}) {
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
  window.addEventListener('scroll', no_menu, true);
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
    for (const [label, command, then] of [['select', () => editor.select_element(item.node)], ['wrap in …', wrap, () => { if (offered) view.on_between?.(); }],
      ['unwrap', () => editor.unwrap_element(item.node)], ['delete', () => editor.erase_element(item.node)]]) {
      const choice = document.createElement('button');
      choice.type = 'button';
      choice.textContent = label;
      choice.addEventListener('mousedown', event => event.preventDefault());
      choice.addEventListener('click', () => { no_menu(); const ran = view.run(command); back(); if (then) ran.then(then); });
      menu.appendChild(choice);
    }
    document.body.appendChild(menu);
    menu.style.left = Math.min(x, window.innerWidth - menu.offsetWidth - 4) + 'px';
    menu.style.top = Math.min(y, window.innerHeight - menu.offsetHeight - 4) + 'px';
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
    item.begun = document.createElement('span');
    item.begun.className = 'dazy-tree-begins';
    item.row.append(item.twist, item.label, item.begun);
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
      view.run(() => editor.go_to(item.node));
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
