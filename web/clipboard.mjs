// What a clipboard holds beside text: paragraphs with marks, as HTML.
//
// An editor of structured documents has no HTML in it, and the clipboard of
// a desktop has nothing else that carries bold and lists from one program
// to another. So what is copied is said twice, as text and as HTML, and
// what is put in is read from HTML where there is some. Between the two
// stands a small form that knows no document type:
//
//   [{ list: null | 'bullets' | 'numbers',
//      runs: [{ text, marks: ['bold', 'italic', 'underline'] } | { br: true }] }]
//
// -- paragraphs, each of runs of text with the marks they have, and line
// breaks. The names are what a hand calls these things (the handles an
// editor is given elements for); what a document type has no element for
// is left out by who puts the paragraphs into a document.
//
//   from_html(html)        the paragraphs of a piece of HTML
//   to_html(paragraphs)    ... and HTML of paragraphs
//
// Both take `{ more: true }` for an editor that has more to lay than the
// three: then code, tt, kbd and samp are the mark 'code', sub and sup the
// marks 'sub' and 'sup', and the text of an `a` with an address has that
// address with it (a run's `href`); written, the three marks are code,
// sub and sup, and the runs of one address an `a` around them. Without
// it they are text as before.
//
// `from_html` reads what programs put on a clipboard, not what a browser
// would make of a page: tags and their style attribute, with no tree and
// no style sheet. Bold, italic and underlined come from b, strong, i, em, u
// and from font-weight, font-style and text-decoration of a style
// attribute; paragraphs from the elements that make blocks; lists from ul
// and ol, and from the paragraphs a word processor marks as items of a list
// (`mso-list`), whose number or bullet it writes as text and which is left
// out. Everything else of HTML -- fonts, sizes, colours, tables as tables,
// pictures -- is left out; the text of a table comes in a paragraph a row.

const VOID = new Set(['br', 'img', 'hr', 'meta', 'link', 'input', 'col', 'wbr', 'area', 'base', 'embed', 'source', 'track']);
const UNSEEN = new Set(['head', 'style', 'script', 'title', 'template', 'noscript', 'svg', 'math', 'object', 'iframe', 'select', 'textarea']);
const BLOCK = new Set(['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'tr', 'blockquote', 'pre', 'table', 'ul', 'ol', 'dl', 'dt', 'dd',
  'section', 'article', 'header', 'footer', 'aside', 'nav', 'figure', 'figcaption', 'address', 'center', 'body', 'html', 'caption', 'thead', 'tbody', 'tfoot']);
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', shy: '­', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü',
  szlig: 'ß', euro: '€', ndash: '–', mdash: '—', hellip: '…', bdquo: '„', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', sbquo: '‚', laquo: '«', raquo: '»',
  sect: '§', deg: '°', copy: '©', reg: '®', trade: '™', middot: '·', bull: '•', times: '×', frac12: '½', eacute: 'é', egrave: 'è', agrave: 'à', ccedil: 'ç' };

function decode(text) {
  return text.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z][a-zA-Z0-9]*);?/g, (all, name) => {
    if (name[0] === '#') {
      const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
    }
    return Object.hasOwn(NAMED, name) ? NAMED[name] : all;
  });
}

// the tags and the text of a piece of HTML, in their order
function* pieces(html) {
  const n = html.length;
  let i = 0;
  while (i < n) {
    const lt = html.indexOf('<', i);
    if (lt < 0) { yield { text: html.slice(i) }; return; }
    if (lt > i) yield { text: html.slice(i, lt) };
    if (html.startsWith('<!--', lt)) {
      const end = html.indexOf('-->', lt + 4);
      i = end < 0 ? n : end + 3;
      continue;
    }
    const next = html[lt + 1];
    if (next === '!' || next === '?') {
      const end = html.indexOf('>', lt);
      i = end < 0 ? n : end + 1;
      continue;
    }
    const begun = /^<(\/?)([a-zA-Z][^\s/>]*)/.exec(html.slice(lt, lt + 64));
    if (!begun) { yield { text: '<' }; i = lt + 1; continue; }
    let j = lt + begun[0].length, quote = '';
    while (j < n && (quote !== '' || html[j] !== '>')) {
      if (quote !== '') { if (html[j] === quote) quote = ''; } else if (html[j] === '"' || html[j] === "'") quote = html[j];
      j++;
    }
    // (a name with a prefix, as o:p, is a tag of its own and none known here)
    yield { tag: begun[2].toLowerCase(), close: begun[1] === '/', attributes: html.slice(lt + begun[0].length, j) };
    i = j + 1;
  }
}

function style_of(attributes) {
  const found = /(?:^|\s)style\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attributes);
  return found ? decode(found[1] ?? found[2] ?? found[3] ?? '').toLowerCase() : '';
}

function property(style, name) {
  const found = new RegExp('(?:^|;)\\s*' + name + '\\s*:\\s*([^;]*)').exec(style);
  return found ? found[1].trim() : null;
}

// the marks inside an element: those around it, changed by what it is and
// by what its style says
function marks_in(around, tag, style, more = false) {
  const marks = new Set(around);
  if (more && (tag === 'code' || tag === 'tt' || tag === 'kbd' || tag === 'samp')) marks.add('code');
  if (more && tag === 'sub') { marks.add('sub'); marks.delete('sup'); }
  if (more && tag === 'sup') { marks.add('sup'); marks.delete('sub'); }
  if (tag === 'b' || tag === 'strong') marks.add('bold');
  if (tag === 'i' || tag === 'em') marks.add('italic');
  if (tag === 'u' || tag === 'ins') marks.add('underline');
  const weight = property(style, 'font-weight');
  if (weight !== null) {
    if (weight === 'bold' || weight === 'bolder' || Number(weight) >= 600) marks.add('bold');
    else if (weight === 'normal' || weight === 'lighter' || Number(weight) > 0) marks.delete('bold');
  }
  const posture = property(style, 'font-style');
  if (posture !== null) {
    if (posture === 'italic' || posture === 'oblique') marks.add('italic');
    else if (posture === 'normal') marks.delete('italic');
  }
  const line = property(style, 'text-decoration-line') ?? property(style, 'text-decoration');
  if (line !== null) {
    if (line.includes('underline')) marks.add('underline');
    else if (line.includes('none')) marks.delete('underline');
  }
  return marks;
}

// the paragraphs of a piece of HTML (see above)
export function from_html(html, { more = false } = {}) {
  const known = more ? ['bold', 'italic', 'underline', 'code', 'sub', 'sup'] : ['bold', 'italic', 'underline'];
  const begins = html.indexOf('<!--StartFragment-->'), ends = html.lastIndexOf('<!--EndFragment-->');
  if (begins >= 0 && ends > begins) html = html.slice(begins + 20, ends);
  const paragraphs = [];
  // the elements that are open: { tag, marks, list (of ul, ol), unseen, ignored (text of a list's own mark) }
  const open = [{ tag: '', marks: new Set(), list: null, unseen: false }];
  let current = null;
  // a paragraph begun by an element that is one though it has nothing (an empty line)
  let line = false;
  const top = () => open[open.length - 1];
  const begin = () => (current ??= { list: null, runs: [] });
  const flush = () => {
    if (!current) { line = false; return; }
    const runs = current.runs;
    while (runs.length > 0 && runs[runs.length - 1].br) runs.pop();
    const last = runs[runs.length - 1];
    if (last && !last.br) {
      last.text = last.text.replace(/ +$/, '');
      if (last.text === '') runs.pop();
    }
    // a paragraph of nothing but a space that is not broken at is an empty line
    if (runs.length === 1 && !runs[0].br && /^[  ]*$/.test(runs[0].text)) runs.pop();
    if (runs.length > 0 || line) paragraphs.push(current);
    current = null;
    line = false;
  };
  const add = (text, marks, href = undefined) => {
    text = text.replace(/[ \t\r\n\f]+/g, ' ');
    const runs = begin().runs, last = runs[runs.length - 1];
    if ((!last || last.br || last.text.endsWith(' ')) && text.startsWith(' ')) text = text.slice(1);
    if (text === '') return;
    const names = known.filter(name => marks.has(name));
    if (last && !last.br && last.marks.join() === names.join() && last.href === href) last.text += text;
    else runs.push(href === undefined ? { text, marks: names } : { text, marks: names, href });
  };
  for (const piece of pieces(html)) {
    if (piece.text !== undefined) {
      const here = top();
      if (here.unseen) { if (here.ignored !== undefined) here.ignored += decode(piece.text); continue; }
      add(decode(piece.text), here.marks, here.href);
      continue;
    }
    const { tag, close, attributes } = piece;
    if (close) {
      // (an end tag closes the nearest element of its name; one without is dropped)
      let at = open.length - 1;
      while (at > 0 && open[at].tag !== tag) at--;
      if (at === 0) continue;
      while (open.length > at) {
        const gone = open.pop();
        if (gone.ignored !== undefined && current) current.list = /^\s*(?:\d+|[a-zA-Z]|[ivxlcIVXLC]+)[.)]/.test(gone.ignored) ? 'numbers' : 'bullets';
        if (BLOCK.has(gone.tag) && !gone.unseen) flush();
      }
      continue;
    }
    const around = top();
    if (around.unseen) {
      if (!VOID.has(tag) && !attributes.trimEnd().endsWith('/')) open.push({ tag, marks: around.marks, list: around.list, unseen: true });
      continue;
    }
    const style = style_of(attributes);
    if (tag === 'br') { begin().runs.push({ br: true }); continue; }
    if (VOID.has(tag) || attributes.trimEnd().endsWith('/')) continue;
    const element = { tag, marks: marks_in(around.marks, tag, style, more), list: tag === 'ul' ? 'bullets' : tag === 'ol' ? 'numbers' : around.list, unseen: false, href: around.href };
    // (the text of a link has its address with it)
    if (more && tag === 'a') {
      const to = /(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attributes);
      const address = to ? decode(to[1] ?? to[2] ?? to[3] ?? '').trim() : '';
      if (address !== '' && !/^(javascript|data|vbscript):/i.test(address)) element.href = address;
    }
    if (UNSEEN.has(tag) || property(style, 'display') === 'none') element.unseen = true;
    // the number or bullet a word processor writes into an item of a list
    else if (/mso-list\s*:\s*ignore/.test(style)) { element.unseen = true; element.ignored = ''; }
    if (BLOCK.has(tag) && !element.unseen) {
      // (a paragraph in an item of a list is that item)
      const item = current && current.runs.length === 0 ? current.list : null;
      flush();
      if (item) begin().list = item;
      if (tag === 'li') begin().list = around.list ?? 'bullets';
      else if (tag === 'p' || /^h[1-6]$/.test(tag)) {
        line = true;
        if (/mso-list\s*:/.test(style) && !/mso-list\s*:\s*none/.test(style)) begin().list = 'bullets';
      }
    }
    // (the cells of a row: parted by a space)
    if ((tag === 'td' || tag === 'th') && current && current.runs.length > 0) add(' ', around.marks);
    open.push(element);
  }
  flush();
  return paragraphs;
}

const escaped = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const TAGS = { bold: 'b', italic: 'i', underline: 'u' };
const MORE = { ...TAGS, code: 'code', sub: 'sub', sup: 'sup' };

// HTML of paragraphs (see above): p, ul and ol with li, b, i, u, br
export function to_html(paragraphs, { more = false } = {}) {
  const tags_of = more ? MORE : TAGS;
  let out = '', list = null;
  const tag_of = { bullets: 'ul', numbers: 'ol' };
  for (const paragraph of paragraphs) {
    const kind = tag_of[paragraph.list] ? paragraph.list : null;
    if (kind !== list) {
      if (list) out += `</${tag_of[list]}>`;
      if (kind) out += `<${tag_of[kind]}>`;
      list = kind;
    }
    out += kind ? '<li>' : '<p>';
    // (`more`: runs that are written alike are written as one -- code with
    // a part in it that has no tag here is one piece of code)
    // ... and the runs of one address are one `a` around them
    let runs = paragraph.runs;
    if (more) {
      runs = [];
      for (const run of paragraph.runs) {
        const last = runs[runs.length - 1], tags = run.br ? null : (run.marks ?? []).filter(name => tags_of[name]);
        if (last && !last.br && tags && last.marks.join() === tags.join() && last.href === run.href) last.text += run.text;
        else runs.push(run.br ? run : { text: run.text, marks: tags, href: run.href });
      }
    }
    let leading;
    const lead = href => {
      if (href === leading) return;
      if (leading !== undefined) out += '</a>';
      if (href !== undefined) out += `<a href="${escaped(href).replace(/"/g, '&quot;')}">`;
      leading = href;
    };
    for (const run of runs) {
      if (run.br) { lead(undefined); out += '<br>'; continue; }
      lead(more ? run.href : undefined);
      const tags = (run.marks ?? []).map(name => tags_of[name]).filter(tag => tag);
      out += tags.map(tag => `<${tag}>`).join('') + escaped(run.text) + tags.reverse().map(tag => `</${tag}>`).join('');
    }
    lead(undefined);
    out += kind ? '</li>' : '</p>';
  }
  if (list) out += `</${tag_of[list]}>`;
  return out;
}
