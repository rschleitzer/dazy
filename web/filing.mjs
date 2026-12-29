// web/filing.mjs -- the index of a DocBook text as it will be filed, made
// of its index terms without a page being set: the lines of the index in
// their order, each with the number of its places, what is wrong with it
// as an index, and the lines that answer to what is typed.
//
//   import { index_of, found, offers } from './filing.mjs';
//   const index = index_of(terms);          // terms: as `Terms.read` says them
//   index.lines                             // [{ level, texts, terms, places, ... }]
//   index.wrong                             // [{ kind, line, said }]
//   found(index, 'tid')                     // the lines that answer, the best first
//
// No document, no editor and no screen are needed here: a term is
//
//   { primary, secondary, tertiary,       each null or { text, sortas }
//     see, seealso,                       a text or null; texts
//     kind,                               '' | 'startofrange' | 'endofrange'
//     id, startref,                       of a range
//     preferred,                          significance="preferred"
//     zone }                              the IDs it names, []
//
// and whatever else a caller keeps on it (its node) is carried along.
//
// THE ORDER IS THE STYLESHEET'S (docbook/dsssl: `filing-key`, and `arranged`
// of the index made), said again here: a part of a term is filed by its letters
// and digits, whatever signs stand in it or before it (`by_letters`, the
// stylesheet's %index-file-by-letters%), by what it says it is sorted as
// where it says so; the plain letter before the one with a mark, small
// before capital, and the signs tell apart only what is the same but for
// them; the German sharp s is two s (`DOUBLED`), as a German dictionary
// files it. Terms are ONE line only where their text is the same. A test
// holds the two against each other on a document with every case
// (tests/web/filing.mjs): a rule of filing changed there is changed here.
//
// THE MEASURES (`index.wrong`) are those of tools/index.py, kind by kind
// and word for word -- a test holds the two against each other too:
//
//   many      a line with more than six places
//   crowded   a primary with more than seven secondaries
//   alone     one secondary alone under its primary
//   beside    a primary with places of its own beside its secondaries,
//             other than the one place that says it is the one to read
//   both      a line that refers to another entry (see) and has places
//   alike     lines beside each other that differ only in capitals, signs,
//             marks or a plural ending
//   nowhere   a see or see also that leads to no entry
//   range     a range that never ends, or an end without a beginning
//   marked    a line whose terms do not write it alike: the same text
//             once with markup and once without, or in another element
//
// A PART MAY BE MARKED UP (an identifier, written in the index as the
// text writes it): { text, sortas, runs, shape } -- `shape` the part as
// it is written without the attributes of its markup, its text where it
// has none. It is filed, looked for and measured by its text alone; the
// shape is what `marked` compares, and a line's `part` is the part of
// one of its terms, a marked-up one where there is one, for who shows it.
//
// WHERE THE WORDS OF AN ENTRY STAND IN A TEXT (`sought`, `stands`,
// `sentence_of`; tools/index.py --where says the same of the files):
//  - a NOTION -- a part without markup -- is looked for word by word, as
//    whole words one behind the other, small or capital, with or without
//    marks over its letters, each word in the forms a rule without a
//    dictionary makes of it (`forms_of`) -- and not where the text marks
//    a name up (`NAMES`): the button "index" is not the notion index. In English: the word itself;
//    its plural (-s; -es behind s, x, z, ch, sh, o; -ies for a consonant
//    and y) and, of a word the index has in its plural, the singular;
//    -ed and -ing (a final e dropped, a final consonant behind one vowel
//    doubled; -ied for a consonant and y); and 's behind any of them. In
//    a document that says it is German (the language of its first
//    element): the word and what it is without one of the endings -e,
//    -en, -er, -ern, -es, -em, -n, -s, each with any of those endings --
//    a, o, u found as the letter with its mark too --, and a word the
//    entry writes with a capital only with a capital. What stands behind
//    the wording in parentheses is not looked for: it says which thing
//    of that name is meant.
//  - a NAME -- a part its term marks up -- is looked for exactly as it is
//    written, letter for letter, not inside a longer name (a letter, a
//    digit, a hyphen or an underscore before or behind it), and only
//    where the text has it in an element of the same name: the function
//    `element` is not the word element.
//  - under a primary (a secondary, a tertiary): where the primary stands
//    and, in the same sentence, every word of the line's own wording that
//    says something (not "of", "the", "in" ...) in any order -- a name
//    exactly.
// It does not know a synonym, an irregular plural, or what a sentence is
// about: it finds where a word stands, and whoever indexes decides.

// ---- the order of the alphabet, as the stylesheets have it ----

const ALPHABET = [
  [' '],
  ['0'], ['1'], ['2'], ['3'], ['4'], ['5'], ['6'], ['7'], ['8'], ['9'],
  ['aA', '\u00E0\u00C0', '\u00E1\u00C1', '\u00E2\u00C2', '\u00E3\u00C3', '\u00E4\u00C4', '\u00E5\u00C5', '\u0101\u0100'],
  ['bB'],
  ['cC', '\u00E7\u00C7', '\u0107\u0106', '\u010D\u010C'],
  ['dD', '\u010F\u010E'],
  ['eE', '\u00E8\u00C8', '\u00E9\u00C9', '\u00EA\u00CA', '\u00EB\u00CB', '\u0113\u0112', '\u0119\u0118'],
  ['fF'],
  ['gG'],
  ['hH'],
  ['iI', '\u00EC\u00CC', '\u00ED\u00CD', '\u00EE\u00CE', '\u00EF\u00CF'],
  ['jJ'],
  ['kK'],
  ['lL', '\u0142\u0141'],
  ['mM'],
  ['nN', '\u00F1\u00D1', '\u0144\u0143'],
  ['oO', '\u00F2\u00D2', '\u00F3\u00D3', '\u00F4\u00D4', '\u00F5\u00D5', '\u00F6\u00D6', '\u00F8\u00D8', '\u014D\u014C'],
  ['pP'],
  ['qQ'],
  ['rR', '\u0159\u0158'],
  ['sS', '\u015B\u015A', '\u0161\u0160', '\u00DF'],
  ['tT', '\u0165\u0164'],
  ['uU', '\u00F9\u00D9', '\u00FA\u00DA', '\u00FB\u00DB', '\u00FC\u00DC', '\u016B\u016A'],
  ['vV'],
  ['wW'],
  ['xX'],
  ['yY', '\u00FD\u00DD', '\u00FF\u0178'],
  ['zZ', '\u017A\u0179', '\u017C\u017B', '\u017E\u017D'],
];
// for every character of the alphabet: its place, its place among those
// that share it, its small form, its capital, and the plain small letter
// of its place
const CHARACTERS = new Map();
ALPHABET.forEach((group, place) => {
  const base = group[0][0];
  group.forEach((pair, among) => {
    const small = pair[0], capital = pair[pair.length - 1];
    for (const c of new Set([small, capital])) CHARACTERS.set(c, { place, among, small, capital, base });
  });
});
// the letters that are filed as their plain letter TWICE: the German
// sharp s is 'ss', as a German dictionary files it (the stylesheet's
// %index-doubled%)
const DOUBLED = '\u00DF';
const SIGNS = '!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~';

// a text with every run of white space one space, and none at its ends
export const squeezed = text => text.replace(/[ \t\n\r]+/g, ' ').replace(/^ | $/g, '');

// What a text is filed by: the places of its letters and digits in the
// alphabet; their places among those that share a place; small or
// capital; its signs; and what it is headed by in the index -- its first
// letter as a capital, '0' for a digit, '' for what has neither.
export function filing_key(text, by_letters = true) {
  const places = [], among = [], cases = [], signs = [];
  let head = null;
  for (const c of text) {
    const known = CHARACTERS.get(c), sign = known ? 0 : SIGNS.indexOf(c) + 1;
    if (known && c === ' ') {
      // (a space before the first letter is no place)
      if (by_letters && places.length === 0) continue;
      places.push(known.place); among.push(0); cases.push(0);
    } else if (known && DOUBLED.includes(c)) {
      // (two places of its plain letter, and a letter's head)
      places.push(known.place, known.place); among.push(known.among, 0); cases.push(0, 0);
      head ??= CHARACTERS.get(known.base).capital;
    } else if (known) {
      places.push(known.place); among.push(known.among);
      cases.push(c === known.capital && c !== known.small ? 1 : 0);
      head ??= known.small === known.capital ? '0' : CHARACTERS.get(ALPHABET[known.place][0][0]).capital;
    } else if (sign > 0 && by_letters) signs.push(sign);
    else if (sign > 0) { places.push(sign - 1000); among.push(0); cases.push(0); head ??= ''; }
    // (a letter of no alphabet written here: behind them all, headed by itself)
    else { places.push(9999); among.push(0); cases.push(0); head ??= c; }
  }
  return { places, among, cases, signs, head: head ?? '' };
}

const numbers_compared = (a, b) => {
  for (let i = 0; i < a.length && i < b.length; i++) if (a[i] !== b[i]) return a[i] > b[i] ? 1 : -1;
  return a.length === b.length ? 0 : a.length < b.length ? -1 : 1;
};
// two keys: by the places, then by the marks, then small before capital,
// then by the signs
export const keys_compared = (a, b) => numbers_compared(a.places, b.places) || numbers_compared(a.among, b.among) || numbers_compared(a.cases, b.cases) || numbers_compared(a.signs, b.signs);

// what a part of a term is filed by -- what it says it is sorted as, else
// its text -- and its text as it stands
function part_key(part, by_letters) {
  if (!part) return { ...filing_key('', by_letters), text: '' };
  const text = squeezed(part.text ?? ''), as = part.sortas ? squeezed(part.sortas) : '';
  const key = filing_key(as || text, by_letters);
  // (a text of signs alone is headed as one, whatever it says it is sorted as)
  if (part.sortas && filing_key(text, by_letters).head === '') key.head = '';
  return { ...key, text };
}

// The entries in the order of the index: by the primary, those of one
// primary by the secondary, those of one secondary by the tertiary;
// entries filed alike stay in the order of the document, those of one
// text together.
function arranged(entries, part) {
  if (part > 2 || entries.length < 2) return entries;
  const sorted = entries.map((entry, n) => [entry, n]).sort((a, b) => keys_compared(a[0].keys[part], b[0].keys[part]) || a[1] - b[1]).map(pair => pair[0]);
  const out = [];
  for (let from = 0; from < sorted.length;) {
    let to = from + 1;
    while (to < sorted.length && keys_compared(sorted[to].keys[part], sorted[from].keys[part]) === 0) to++;
    const by_text = new Map();
    for (const entry of sorted.slice(from, to)) {
      const text = entry.keys[part].text;
      if (!by_text.has(text)) by_text.set(text, []);
      by_text.get(text).push(entry);
    }
    for (const group of by_text.values()) out.push(...arranged(group, part + 1));
    from = to;
  }
  return out;
}

// how many places of the index a term is: none where it only refers to
// another entry or ends a range, one for each element it names (zone),
// else one
export const places_of = term => (term.kind === 'endofrange' || term.see ? 0 : term.zone && term.zone.length > 0 ? term.zone.length : 1);

// what tells two texts apart only by capitals, signs, marks or a plural
// ending, taken away
export function folded(text) {
  let out = '';
  for (const c of squeezed(text)) {
    const known = CHARACTERS.get(c);
    if (known) out += known.base;
    else if (SIGNS.includes(c)) continue;
    else out += c.toLowerCase();
  }
  out = squeezed(out);
  const cut = out.replace(/ies$/, 'y').replace(/[es]+$/, '');
  // (a text of signs alone is like no other)
  return cut || out || squeezed(text);
}

// what a text is compared by where something typed is looked for: its
// letters and digits, small and without marks, a space for every sign
function searched(text) {
  let out = '';
  for (const c of squeezed(text)) {
    const known = CHARACTERS.get(c);
    out += known ? known.base : SIGNS.includes(c) ? ' ' : c.toLowerCase();
  }
  return squeezed(out);
}

export const MOST_PLACES = 6, MOST_SECONDARIES = 7;

// THE INDEX of terms in the order of the document.
// { lines, wrong, counts, terms }:
//   lines   [{ level, texts, head, terms, places, ranges, preferred, sees,
//              seealsos, under, of, wrong, part, shapes }] -- `level` 0 a primary, 1, 2;
//           `texts` what it is filed under, the primary first; `head` on
//           the first line under a new letter: the letter, 'Symbols',
//           'Numbers'; `terms` those that stand for the line itself;
//           `places` how many page numbers it has; `under` how many lines
//           stand under it; `of` the line it stands under (-1); `wrong`
//           the kinds of what is wrong with it; `part` its own text as a
//           term writes it; `shapes` the ways its terms write it
//   wrong   [{ kind, line, said }] -- `said`: the line named, and what of it
//   counts  { terms, lines, primaries, places, references }
export function index_of(terms, { by_letters = true, type = null } = {}) {
  const entries = [];
  for (const term of terms) {
    if (term.kind === 'endofrange' || (type !== null && term.type !== type)) continue;
    const keys = [part_key(term.primary, by_letters), part_key(term.secondary, by_letters), part_key(term.tertiary, by_letters)];
    if (keys[0].text === '') continue;
    entries.push({ term, keys });
  }
  // how the terms write what a line is filed under, level by level: the
  // shapes in the order of the document, and a part to show it by
  const forms = new Map();
  for (const { term } of entries) {
    const texts = [];
    for (const part of [term.primary, term.secondary, term.tertiary]) {
      const text = part ? squeezed(part.text ?? '') : '';
      if (text === '') break;
      texts.push(text);
      const key = texts.join('\u0001'), shape = part.shape ?? text;
      let form = forms.get(key);
      if (!form) forms.set(key, form = { shapes: [], part });
      if (!form.shapes.includes(shape)) form.shapes.push(shape);
      if (shape !== text && (form.part.shape ?? text) === text) form.part = part;
    }
  }
  // the entries that are the same term together, and those of one primary
  const groups = [];
  for (const entry of arranged(entries, 0)) {
    const last = groups[groups.length - 1];
    if (last && [0, 1, 2].every(k => last[0].keys[k].text === entry.keys[k].text)) last.push(entry);
    else groups.push([entry]);
  }
  const lines = [];
  const line = (level, texts, group, of) => {
    const own = group.map(entry => entry.term);
    const unique = list => [...new Set(list.filter(text => text))];
    const form = forms.get(texts.join('\u0001'));
    lines.push({
      level, texts, head: null, terms: own, of, under: 0, wrong: [], part: form?.part ?? null, shapes: form?.shapes ?? [],
      places: own.reduce((sum, term) => sum + places_of(term), 0),
      ranges: own.filter(term => term.kind === 'startofrange').length,
      preferred: own.filter(term => term.preferred && places_of(term) > 0).length,
      sees: unique(own.map(term => (term.see ? squeezed(term.see) : ''))),
      seealsos: unique(own.flatMap(term => (term.see ? [] : (term.seealso ?? []).map(squeezed)))),
    });
    for (let up = of; up >= 0; up = lines[up].of) lines[up].under++;
    return lines.length - 1;
  };
  let letter = null;
  for (let from = 0; from < groups.length;) {
    let to = from + 1;
    while (to < groups.length && groups[to][0].keys[0].text === groups[from][0].keys[0].text) to++;
    const first = groups[from][0], alone = first.keys[1].text === '';
    const head = line(0, [first.keys[0].text], alone ? groups[from] : [], -1);
    const said = first.keys[0].head === '' ? 'Symbols' : first.keys[0].head === '0' ? 'Numbers' : first.keys[0].head;
    if (said !== letter) lines[head].head = letter = said;
    let before = null, second = -1;
    for (const group of groups.slice(alone ? from + 1 : from, to)) {
      const e = group[0], third = e.keys[2].text !== '';
      if (!before || e.keys[1].text !== before.keys[1].text) second = line(1, [e.keys[0].text, e.keys[1].text], third ? [] : group, head);
      if (third) line(2, [e.keys[0].text, e.keys[1].text, e.keys[2].text], group, second);
      before = e;
    }
    from = to;
  }

  // ---- what is wrong with it ----
  const wrong = [];
  const say = (kind, at, what = '') => { wrong.push({ kind, line: at, said: (at >= 0 ? lines[at].texts.join(', ') : '') + (what ? (at >= 0 ? ': ' : '') + what : '') }); if (at >= 0 && !lines[at].wrong.includes(kind)) lines[at].wrong.push(kind); };
  const known = new Set();
  for (const l of lines) { known.add(l.texts.join(', ')); if (l.level === 0) known.add(l.texts[0]); }
  const alike = list => {
    const by = new Map();
    for (const at of list) { const key = folded(lines[at].texts[lines[at].level]); if (!by.has(key)) by.set(key, []); by.get(key).push(at); }
    for (const same of by.values()) if (same.length > 1) for (const at of same) say('alike', at, same.filter(other => other !== at).map(other => lines[other].texts[lines[other].level]).join(' | '));
  };
  const primaries = [];
  lines.forEach((l, at) => {
    if (l.shapes.length > 1) say('marked', at, l.shapes.join(' and '));
    if (l.places > MOST_PLACES) say('many', at, `${l.places} places`);
    if (l.sees.length > 0 && l.places > 0) say('both', at, `see ${l.sees.join('; ')}`);
    for (const [word, targets] of [['see', l.sees], ['see also', l.seealsos]])
      for (const target of targets) if (!known.has(target) && !known.has(squeezed(target.split(',')[0]))) say('nowhere', at, `${word} ${target}`);
    if (l.level !== 0) return;
    primaries.push(at);
    const seconds = [];
    for (let k = at + 1; k < lines.length && lines[k].level > 0; k++) if (lines[k].level === 1) seconds.push(k);
    if (seconds.length > MOST_SECONDARIES) say('crowded', at, `${seconds.length} secondaries`);
    if (seconds.length === 1) say('alone', seconds[0]);
    if (seconds.length > 0 && l.places > 0 && !(l.places === 1 && l.preferred === 1)) say('beside', at, `${l.places} of its own, ${seconds.length} ${seconds.length === 1 ? 'secondary' : 'secondaries'}`);
    alike(seconds);
  });
  alike(primaries);
  // (ranges: by the terms themselves, also those that are no line)
  const begun = new Map(), ended = new Set();
  for (const term of terms) {
    if (term.kind === 'endofrange') ended.add(term.startref ?? '');
    else if (term.kind === 'startofrange' && term.id) begun.set(term.id, term);
  }
  const line_of = new Map();
  lines.forEach((l, at) => { for (const term of l.terms) line_of.set(term, at); });
  for (const term of terms) {
    if (term.kind === 'startofrange' && !(term.id && ended.has(term.id))) say('range', line_of.get(term) ?? -1, term.id ? `the range ${term.id} never ends` : 'a range without a name never ends');
    if (term.kind === 'endofrange' && !begun.has(term.startref ?? '')) say('range', -1, `the end of a range ${term.startref || 'without a name'} that never begins`);
  }
  // (in the order of the index)
  wrong.sort((a, b) => (a.line < 0 ? lines.length : a.line) - (b.line < 0 ? lines.length : b.line));

  return {
    lines, wrong, terms, by_letters,
    counts: {
      terms: terms.length, lines: lines.filter(l => l.terms.length > 0).length, primaries: primaries.length,
      places: lines.reduce((sum, l) => sum + l.places, 0), references: lines.reduce((sum, l) => sum + l.sees.length + l.seealsos.length, 0),
    },
  };
}

// what is wrong, a line each, as tools/index.py says it: the kind, a tab,
// what it is said of
export const wrong_lines = index => index.wrong.map(w => `${w.kind}\t${w.said}`);

// The index as it reads, a line each: two blanks in for every level, the
// text, and behind it in brackets the number of places and what it refers
// to -- as `tools/index.py --full` writes it.
export function index_lines(index) {
  return index.lines.map(l => {
    const more = [l.places > 0 ? String(l.places) : '', ...l.sees.map(text => `see ${text}`), ...l.seealsos.map(text => `see also ${text}`)].filter(text => text);
    return `${'    '.repeat(l.level)}${l.texts[l.level]}${more.length > 0 ? `  [${more.join('; ')}]` : ''}`;
  });
}

// THE LINES THAT ANSWER TO WHAT IS TYPED, the best first: those whose
// primary begins with it, then those of which a word of any level begins
// with it, then those that hold it -- compared as the filing compares
// (small and capital one, a mark none, a sign a blank). Within each the
// order of the index. [{ line, rank }]; with nothing typed, every line.
export function found(index, typed) {
  const want = searched(typed);
  if (want === '') return index.lines.map((_, line) => ({ line, rank: 0 }));
  const out = [];
  index.lines.forEach((l, line) => {
    const texts = l.texts.map(searched), own = texts[l.level];
    const rank = l.level === 0 && own.startsWith(want) ? 0
      : own.split(' ').some(word => word.startsWith(want)) || own.startsWith(want) ? 1
        : own.includes(want) ? 2 : -1;
    if (rank >= 0) out.push({ line, rank });
  });
  return out.sort((a, b) => a.rank - b.rank || a.line - b.line);
}

// THE ENTRIES THE INDEX ALREADY HAS for what is being typed into a field
// of a term: at `level` 0 the primaries, at 1 the secondaries under the
// primary `within`, at 2 the tertiaries under [primary, secondary] --
// those that begin with it first, then those of which a word begins with
// it, then those that hold it. [{ text, places, line, part }] -- `places`
// with those of the lines under it; `part` what the entry writes there
// (its text, what it is sorted as, its markup). At most `most`.
export function offers(index, typed, { level = 0, within = [], most = 8 } = {}) {
  const want = searched(typed), out = [];
  index.lines.forEach((l, line) => {
    if (l.level !== level || within.some((text, k) => l.texts[k] !== squeezed(text))) return;
    const own = searched(l.texts[level]);
    const rank = want === '' || own.startsWith(want) ? 0 : own.split(' ').some(word => word.startsWith(want)) ? 1 : own.includes(want) ? 2 : -1;
    if (rank < 0) return;
    let places = l.places;
    for (let k = line + 1; k < index.lines.length && index.lines[k].level > level; k++) places += index.lines[k].places;
    out.push({ text: l.texts[level], places, line, rank, part: l.part });
  });
  return out.sort((a, b) => a.rank - b.rank || a.line - b.line).slice(0, most);
}

// the lines of an entry: the line itself and those under it
export function lines_under(index, line) {
  const out = [line];
  for (let k = line + 1; k < index.lines.length && index.lines[k].level > index.lines[line].level; k++) out.push(k);
  return out;
}

// ---- where the words of an entry stand in a text ----

// the elements a name is marked up with in a text and in its index
export const NAMES = ['function', 'parameter', 'option', 'literal', 'code', 'tag', 'envar', 'filename', 'command', 'keycap', 'varname', 'constant', 'classname', 'methodname', 'type', 'property', 'symbol', 'token', 'markup', 'systemitem', 'package', 'application', 'guilabel', 'guibutton', 'guimenu', 'guimenuitem'];

// every character that is filed as a letter is, and its capitals alone
const VARIANTS = new Map(), CAPITALS = new Map();
for (const group of ALPHABET) {
  VARIANTS.set(group[0][0], group.join(''));
  CAPITALS.set(group[0][0], group.map(pair => pair[pair.length - 1]).join(''));
}
const escaped = text => text.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&');
// a pattern for a word written in plain small letters: small or capital,
// with or without a mark (`capital`: its first letter a capital)
const like = (form, capital = false) => [...form].map((c, i) => {
  const all = (capital && i === 0 ? CAPITALS : VARIANTS).get(c);
  if (all) return `[${all}]`;
  const big = c.toUpperCase();
  return big !== c && big.length === c.length ? `[${capital && i === 0 ? '' : escaped(c)}${escaped(big)}]` : escaped(c);
}).join('');

const GERMAN_ENDINGS = ['ern', 'en', 'er', 'em', 'es', 'e', 'n', 's'];
// words that say nothing by which a line under a primary could be found
const STOPS = new Set(('a an and are as at be by for from in into is it its no not of on or over than that the these this those to under with '
  + 'als am an auf aus bei das dem den der des die ein eine einem einen einer eines fuer fur im in ist mit nach nicht oder sind und unter vom von zu zum zur uber').split(' '));

// THE FORMS OF A WORD as far as a rule without a dictionary goes (see the
// head of this file), in plain small letters: the word itself first.
export function forms_of(word, german = false) {
  const w = searched(word).replace(/ /g, ''), out = new Set([w]);
  if (w.length < 3 || /\d/.test(w)) return [...out];
  const bases = new Set([w]);
  if (german) {
    for (const end of GERMAN_ENDINGS) if (w.endsWith(end) && w.length - end.length >= 3) bases.add(w.slice(0, -end.length));
    for (const base of bases) { out.add(base); for (const end of GERMAN_ENDINGS) out.add(base + end); }
    return [...out];
  }
  if (w.length > 4 && w.endsWith('ies')) bases.add(w.slice(0, -3) + 'y');
  else if (w.length > 4 && /(?:s|x|z|ch|sh)es$/.test(w)) bases.add(w.slice(0, -2));
  else if (w.length > 3 && w.endsWith('s') && !/(?:ss|us|is)$/.test(w)) bases.add(w.slice(0, -1));
  for (const base of bases) {
    out.add(base); out.add(base + 's');
    if (/(?:s|x|z|ch|sh|o)$/.test(base)) out.add(base + 'es');
    if (/[^aeiou]y$/.test(base)) { out.add(base.slice(0, -1) + 'ies'); out.add(base.slice(0, -1) + 'ied'); }
    if (base.endsWith('e')) { out.add(base + 'd'); out.add(base.slice(0, -1) + 'ing'); } else { out.add(base + 'ed'); out.add(base + 'ing'); }
    if (/[^aeiou][aeiou][^aeiouwxy]$/.test(base)) { const last = base[base.length - 1]; out.add(base + last + 'ed'); out.add(base + last + 'ing'); }
  }
  return [...out];
}

const EDGE = '[\\p{L}\\p{N}]', OWNED = '(?:[\'\u2019]s?)?', APART = '[\\s\u00A0\\-\u2010\u2011/]+';
// the pattern of a word in its forms, the longest first
const word_like = (word, german) => {
  const capital = german && /^\p{Lu}/u.test(word);
  const forms = forms_of(word, german).sort((a, b) => b.length - a.length || (a < b ? -1 : a > b ? 1 : 0));
  return `(?:${forms.map(form => like(form, capital)).join('|')})`;
};
const whole = (words, german) => new RegExp(`(?<!${EDGE})${words.map(word => word_like(word, german)).join(OWNED + APART)}(?!${EDGE})`, 'gu');

// what a part of a term is looked for by: { kind: 'name' | 'words', said,
// mark, whole, words } -- `whole` the pattern of all of it (null: nothing
// to look for), `words` those of its words that say something, `mark`
// the element a name stands in ('' for a notion)
function looked_for(part, text, german) {
  const runs = part?.runs ?? [], first = runs.findIndex(run => run.wraps.length > 0);
  if (first >= 0) {
    let last = runs.length - 1;
    while (runs[last].wraps.length === 0) last--;
    const name = runs.slice(first, last + 1).map(run => run.text).join('').trim(), wraps = runs[first].wraps;
    if (name !== '') return { kind: 'name', said: name, mark: wraps[wraps.length - 1][0], words: [], whole: new RegExp(`(?<![\\p{L}\\p{N}_\\-])${escaped(name)}(?![\\p{L}\\p{N}_\\-])`, 'gu') };
  }
  const all = squeezed(text), said = (all.replace(/\s*\([^()]*\)$/, '') || all).replace(/['\u2019]s(?![\p{L}\p{N}])/gu, '');
  const words = said.match(/[\p{L}\p{N}]+/gu) ?? [], telling = words.filter(word => !STOPS.has(searched(word)));
  return { kind: 'words', said, mark: '', whole: words.length > 0 ? whole(words, german) : null, words: telling.length > 0 ? telling.map(word => whole([word], german)) : words.length > 0 ? [whole(words, german)] : [] };
}

// WHAT A LINE OF THE INDEX IS LOOKED FOR BY in the text: { parts, german,
// said } -- a part for the primary and one for every level down to the
// line; null where its primary has nothing to look for (signs alone).
export function sought(index, line, { german = false } = {}) {
  const levels = [];
  for (let at = line; at >= 0 && index.lines[at]; at = index.lines[at].of) levels.unshift(index.lines[at]);
  if (levels.length === 0) return null;
  const parts = levels.map(l => looked_for(l.part, l.texts[l.level], german));
  return parts.every(part => part.whole) ? { parts, german, said: parts.map(part => part.said) } : null;
}

// where a sentence ends: behind its mark and what closes with it, before
// a capital letter or a digit
const SENTENCE_END = /[.!?\u2026]["'\u201D\u2019)\]]*\s+(?=["'\u201C\u2018(\[]*[\p{Lu}\p{N}])/gu;
// the sentence around an offset of a text: where it begins and ends
export function sentence_at(text, at) {
  let from = 0, to = text.length;
  for (const m of text.matchAll(SENTENCE_END)) {
    const end = m.index + m[0].length;
    if (end <= at) from = end;
    else if (m.index >= at) { to = end; break; }
  }
  return [from, to];
}

// WHERE WHAT IS SOUGHT STANDS IN THE TEXT OF A PARAGRAPH: [{ from, to,
// also }] in its order -- for a primary every place its wording stands
// at; under a primary one place a sentence: the primary's there, `also`
// where the words of the lines under it stand in that sentence.
// `marked(at, name)`: whether the text at an offset is in an element of
// that name -- with '' as the name: in one that marks a name up, where a
// notion is not looked for. Without it the text is plain: a name is
// found everywhere, and so is a notion.
export function stands(what, text, marked = null) {
  const first = what.parts[0], out = [];
  // (a name where the text marks it up so; a notion where it marks no name up)
  const there = (part, at) => !marked || (part.mark !== '' ? marked(at, part.mark) : !marked(at, ''));
  let done = -1;
  for (const m of text.matchAll(first.whole)) {
    if (m.index < done || !there(first, m.index)) continue;
    const hit = { from: m.index, to: m.index + m[0].length, also: [] };
    if (what.parts.length > 1) {
      const [from, to] = sentence_at(text, m.index), said = text.slice(from, to);
      let all = true;
      for (const part of what.parts.slice(1)) {
        for (const pattern of part.kind === 'name' ? [part.whole] : part.words) {
          let found = null;
          for (const x of said.matchAll(pattern)) if (there(part, from + x.index)) { found = x; break; }
          if (!found) { all = false; break; }
          hit.also.push([from + found.index, from + found.index + found[0].length]);
        }
        if (!all) break;
      }
      if (!all) continue;
      done = to;
    }
    out.push(hit);
  }
  return out;
}

// THE SENTENCE A PLACE STANDS IN, for who shows it: [[text, found]] --
// its pieces in their order, `found` true for what was looked for; white
// space as a page sets it, and a long sentence cut before and behind.
export function sentence_of(text, hit, { before = 90, behind = 130 } = {}) {
  const [from, to] = sentence_at(text, hit.from), out = [];
  const marks = [[hit.from, hit.to], ...(hit.also ?? [])].filter(([a, b]) => a >= from && b <= to).sort((a, b) => a[0] - b[0]);
  let at = from;
  for (const [a, b] of marks) {
    if (a < at) continue;
    if (a > at) out.push([text.slice(at, a), false]);
    out.push([text.slice(a, b), true]);
    at = b;
  }
  if (at < to) out.push([text.slice(at, to), false]);
  // (what stands in the text and is no text -- a reference, a footnote -- is not said)
  for (const piece of out) piece[0] = piece[0].replace(/\uFFFC/g, '').replace(/\s+/gu, ' ');
  const head = out[0], tail = out[out.length - 1];
  if (!head[1]) {
    head[0] = head[0].replace(/^ /, '');
    if (head[0].length > before) { const cut = head[0].slice(head[0].length - before); head[0] = '\u2026' + cut.slice(cut.indexOf(' ') + 1); }
  }
  if (!tail[1]) {
    tail[0] = tail[0].replace(/ $/, '');
    if (tail[0].length > behind) { const cut = tail[0].slice(0, behind); tail[0] = cut.slice(0, cut.lastIndexOf(' ') > 0 ? cut.lastIndexOf(' ') : behind) + '\u2026'; }
  }
  return out.filter(piece => piece[0] !== '');
}

// a place as a line, as tools/index.py --where writes it: what was found
// between two asterisks
export const place_line = said => said.map(([text, found]) => (found ? `*${text}*` : text)).join('');

// ... and a place of those `Terms.unindexed` says (web/terms.mjs), as the
// tool writes it: the heading of its section, a tab, its sentence, and
// where the words stand more than once in the paragraph a tab and "+n"
export const where_line = place => `${place.heading}\t${place_line(place.said)}${place.more > 0 ? `\t+${place.more}` : ''}`;

// what a kind of `wrong` says, for who reads it at a line
export const WRONG = {
  many: `more than ${MOST_PLACES} places: a reader gives up -- secondaries that say which, a range over the section that treats it, or only the places that matter`,
  crowded: `more than ${MOST_SECONDARIES} secondaries under one primary`,
  alone: 'a secondary alone under its primary: a primary of its own, or a place of the primary',
  beside: 'places of its own beside its secondaries: only the one place that defines it (preferred) stands there',
  both: 'refers to another entry and has places of its own: one of the two words has the places',
  alike: 'differs from the line beside it only in capitals, signs or an ending',
  nowhere: 'refers to an entry the index has not',
  range: 'a range that does not end, or an end without its beginning',
  marked: 'its terms do not write it alike -- with markup in one and without in another, or in another element: one line, one form ("another wording everywhere" writes them all alike)',
};
