// web/icons.mjs -- THE ICONS OF THE ROLES: what a hand calls an element
// (web/hints.mjs), drawn as everyone knows it -- a heavy B, a slanted I,
// an x with a small 2 under it, three lines behind three dots.
//
//   const icons = icons_of(hints, handles);    // null: the document type says no role
//   element_bar(..., { icons });
//
// An icon is a picture of 16 by 16, drawn in the colour of the text it
// stands in (SVG, as text to lay into a button). A hint may name another
// one than its role's own (`icon`): one of the names of ICONS.
import { ROLES } from './hints.mjs';

const svg = inner => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
const letter = (text, more = '', y = 13.2, size = 15) => `<text x="8" y="${y}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="${size}" fill="currentColor" stroke="none" ${more}>${text}</text>`;
// (an x with a small 2, low or high)
const scripted = y => `<text x="5.6" y="12.4" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-style="italic" font-size="14" fill="currentColor" stroke="none">x</text>`
  + `<text x="12.8" y="${y}" text-anchor="middle" font-family="system-ui, sans-serif" font-weight="700" font-size="8.5" fill="currentColor" stroke="none">2</text>`;
const lines = '<path d="M6.5 4h8M6.5 8h8M6.5 12h8"/>';
const digit = (text, y) => `<text x="2.6" y="${y}" text-anchor="middle" font-family="system-ui, sans-serif" font-weight="700" font-size="5.6" fill="currentColor" stroke="none">${text}</text>`;
const angles = '<path d="M5 4.5 1.5 8 5 11.5M11 4.5 14.5 8 11 11.5M9.3 3.2 6.7 12.8"/>';

export const ICONS = {
  // ---- in a line ----
  bold: svg(letter('B', 'font-weight="700"')),
  italic: svg(letter('I', 'font-style="italic"')),
  underline: svg(letter('U', '', 11.2, 12.5) + '<path d="M3 14.6h10"/>'),
  strike: svg(letter('S') + '<path d="M2 8.6h12"/>'),
  sub: svg(scripted(15.4)),
  sup: svg(scripted(6.8)),
  code: svg(angles),
  link: svg('<path d="M6.8 9.2a2.8 2.8 0 0 0 4 0l2-2a2.8 2.8 0 0 0-4-4l-.9.9"/><path d="M9.2 6.8a2.8 2.8 0 0 0-4 0l-2 2a2.8 2.8 0 0 0 4 4l.9-.9"/>'),
  // (a line ended: down and back to the left)
  break: svg('<path d="M13 3.5v4.2a2 2 0 0 1-2 2H3.5"/><path d="M6.3 6.9 3.5 9.7l2.8 2.8"/>'),
  // (a word with a small 1 high behind it, and its line at the foot)
  footnote: svg('<path d="M2 5.5h7M2 8.5h5"/><path d="M2 12.5h5" stroke-width="1"/>' + `<text x="12.2" y="7.2" text-anchor="middle" font-family="system-ui, sans-serif" font-weight="700" font-size="7.5" fill="currentColor" stroke="none">1</text>`),
  // (an arrow that goes up and to the right: to another place)
  reference: svg('<path d="M4.5 11.5 11.5 4.5M6.5 4.5h5v5"/><path d="M2.5 13.5h11" stroke-width="1"/>'),
  // ---- paragraphs and around them ----
  paragraph: svg('<path d="M10.5 2.5v11M7.5 2.5v11M12.5 2.5H6.8a3 3 0 0 0 0 6h.7"/>'),
  heading: svg('<path d="M3.5 3v10M12.5 3v10M3.5 8h9" stroke-width="1.9"/>'),
  'list-unordered': svg('<circle cx="2.6" cy="4" r="1.15" fill="currentColor" stroke="none"/><circle cx="2.6" cy="8" r="1.15" fill="currentColor" stroke="none"/><circle cx="2.6" cy="12" r="1.15" fill="currentColor" stroke="none"/>' + lines),
  'list-ordered': svg(digit('1', 5.8) + digit('2', 9.8) + digit('3', 13.8) + lines),
  // (a word, and what is said of it standing in under it)
  'list-terms': svg('<path d="M1.5 3h5M5 6h9.5M1.5 10h5M5 13h9.5"/>'),
  term: svg('<path d="M1.5 5h7" stroke-width="2"/><path d="M5 10h9.5" stroke-width="1"/>'),
  definition: svg('<path d="M1.5 5h7" stroke-width="1"/><path d="M5 10h9.5" stroke-width="2"/>'),
  'list-item': svg('<circle cx="2.6" cy="8" r="1.15" fill="currentColor" stroke="none"/><path d="M6.5 8h8"/>'),
  quote: svg('<path d="M3 11.5c2-.6 3-2.2 3-4.2V4.5H3v3h2M9.5 11.5c2-.6 3-2.2 3-4.2V4.5h-3v3h2"/>'),
  // (a frame with an i in it)
  note: svg('<rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><path d="M8 7.6v3.4"/><circle cx="8" cy="5.4" r=".9" fill="currentColor" stroke="none"/>'),
  codeblock: svg('<rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><path d="M6 6 4 8l2 2M10 6l2 2-2 2"/>'),
  table: svg('<rect x="1.5" y="2.5" width="13" height="11" rx="1.2"/><path d="M1.5 6.2h13M1.5 9.9h13M6 2.5v11M10.3 2.5v11"/>'),
  row: svg('<rect x="1.5" y="5.5" width="13" height="5" rx="1"/><path d="M6 5.5v5M10.3 5.5v5"/>'),
  cell: svg('<rect x="3.5" y="4.5" width="9" height="7" rx="1"/>'),
  'table-head': svg('<rect x="1.5" y="2.5" width="13" height="11" rx="1.2"/><path d="M1.5 6.2h13M6 6.2v7.3M10.3 6.2v7.3"/><path d="M3 4.4h10" stroke-width="2"/>'),
  'table-foot': svg('<rect x="1.5" y="2.5" width="13" height="11" rx="1.2"/><path d="M1.5 9.9h13M6 2.5v7.4M10.3 2.5v7.4"/><path d="M3 11.7h10" stroke-width="2"/>'),
  column: svg('<rect x="5.5" y="1.5" width="5" height="13" rx="1"/><path d="M5.5 5.8h5M5.5 10.2h5"/>'),
  // (a small line under a picture or a table)
  caption: svg('<rect x="2.5" y="1.5" width="11" height="8" rx="1.2"/><path d="M3.5 13h9" stroke-width="2"/>'),
  image: svg('<rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><circle cx="5.2" cy="6" r="1.2"/><path d="M2 12l3.6-3.4 2.6 2.2 2.4-2.6 3.6 3.6"/>'),
  figure: svg('<rect x="2.5" y="1.5" width="11" height="8.5" rx="1.2"/><path d="M3 9l2.8-2.6 2 1.7 1.9-2 3 3M4 13.5h8"/>'),
  // (a tag on a string: what is said about a thing)
  meta: svg('<path d="M2.5 8.2V3.5h4.7l6.3 6.3-4.7 4.7z"/><circle cx="5.2" cy="6.2" r=".9" fill="currentColor" stroke="none"/>'),
  // (a page with its title in the middle)
  'title-page': svg('<rect x="3" y="1.5" width="10" height="13" rx="1.2"/><path d="M5.5 6h5" stroke-width="2"/><path d="M6.5 9h3"/>'),
};

// The icons of a document type's roles, for a bar: null where it says none.
//   marks      [{ handle, element, plain, svg, title }] -- the roles in a
//              line that the editor has as marks (`handles.marks`), in the
//              order of the vocabulary: `handle` is what `Editor.toggle`
//              takes, `plain` says that the element alone is the mark (no
//              value of an attribute), `title` what a hand calls it with
//              the element and the document type's tip
//   element    name => the icon of the role an element has by its name
//              alone (a list, a paragraph), null for one without
export function icons_of(hints, handles = {}) {
  if (!hints || hints.roles.length === 0) return null;
  const marks = [];
  for (const role of ROLES.inline) {
    const known = (handles.marks ?? {})[role];
    if (known === undefined) continue;
    const plain = typeof known === 'string', element = plain ? known : known.element;
    const said = hints.roles.find(r => r.role === role && r.element === element && (plain ? r.attribute === null : r.attribute === known.attribute));
    if (!said) continue;
    const how = plain ? element : `${element} ${known.attribute}="${(known.values ?? [known.value])[0]}"`;
    const tip = said.tip ?? (plain ? hints.elements[element]?.tip : null) ?? null;
    marks.push({ handle: role, element, plain, svg: ICONS[said.icon] ?? ICONS[role], title: `${role} (${how})${tip ? ': ' + tip : ''}` });
  }
  return {
    marks,
    element: name => {
      const said = hints.roles.find(r => r.element === name && r.attribute === null && r.context === null);
      return said ? ICONS[said.icon] ?? ICONS[said.role] ?? null : null;
    },
  };
}
