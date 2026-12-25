// search.mjs <work> -- the script of the search (dsssl/dazy-search.js) run
// under node against what the stylesheets wrote for it.
//
// <work> is the directory sheets/htmlpages.py core has written into: the
// pages of a set of two books (html-set), of a document with every case of
// filing (html-filed), of a book with an entry that refers to another
// (html-more), of a book whose index terms mark identifiers up
// (html-marked) and of an article without index terms (html-plain), each with
// the script as the stylesheet wrote it and the file it searches. Held:
// how what is typed is compared (no capitals, a letter with a mark as the
// plain one, the signs before a term passed over), the order of what is
// found, an entry found by a line under it, what an entry refers to, the
// titles, the books of a set, what marks an entry's text up (looked for
// in the plain text, cut into pieces for the eye), and that the places
// lead where the pages have an id.
//
// No page is opened: the script sets `dazySearch` where there is no
// document, and that is what is asked here. A line for each fault, exit
// status 1 where there is one.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const work = process.argv[2];
const failed = [];
let checks = 0;
const check = (held, text) => { checks += 1; if (!held) failed.push(text); };

// What a directory of pages gives the box: the script's two classes, and
// the index made of the file written beside them.
function loaded(name) {
  const dir = join(work, name);
  const scope = {};
  new Function('window', 'globalThis', readFileSync(join(dir, 'dazy-search.js'), 'utf8'))(undefined, scope);
  const holder = {};
  new Function('window', readFileSync(join(dir, 'dazy-index.js'), 'utf8'))(holder);
  return { dir, data: holder.dazyIndex, index: new scope.dazySearch.Index(holder.dazyIndex), Folding: scope.dazySearch.Folding };
}
const words = found => found.entries.map(e => e.entry[0]);
const ranks = found => found.entries.map(e => e.rank);

// ---- a set of two books
const set = loaded('html-set');
{
  const { index, data } = set;
  check(JSON.stringify(data.books) === '["The North","The South"]', `the books of a set: ${JSON.stringify(data.books)}`);
  check(index.folding.fold('\u00c4quator') === 'aquator' && index.folding.fold('Stra\u00dfe') === 'strase' && index.folding.fold('ICE') === 'ice',
    'what is typed is folded as the index is filed: no capitals, a letter with a mark as the plain one');
  let found = index.search('ice');
  check(JSON.stringify(words(found)) === '["ice","no ice","pack ice","%show-ice%"]' && JSON.stringify(ranks(found)) === '[0,1,1,1]',
    `"ice": the entry that begins with it first, then those in which a word does, in the order of the index: ${JSON.stringify(words(found))} ${JSON.stringify(ranks(found))}`);
  const ice = found.entries[0].entry;
  check(ice[1].length === 2 && ice[1][0][0] === 'Ice' && ice[1][0][2] === 1 && ice[1][0][3] === 1 && ice[1][1][2] === 0 && ice[1][1][3] === undefined,
    `the places of an entry say their book, the preferred one first: ${JSON.stringify(ice[1])}`);
  check(ice[4].length === 1 && ice[4][0][0] === 'floes' && ice[4][0][1][0][0] === 'Floes', `an entry has its lines under it: ${JSON.stringify(ice[4])}`);
  check(JSON.stringify(words(index.search('IC'))) === JSON.stringify(words(index.search('ic'))), 'capitals typed are no other search');
  found = index.search('aq');
  check(JSON.stringify(words(found)) === '["\u00c4quator"]' && found.entries[0].rank === 0 && found.entries[0].at === 0, `"aq" finds a word that begins with a letter with a mark: ${JSON.stringify(words(found))}`);
  found = index.search('show');
  check(JSON.stringify(words(found)) === '["%show-ice%"]' && found.entries[0].rank === 0 && found.entries[0].at === 1,
    `"show" finds %show-ice% as one that begins with it, the sign before it passed over: ${JSON.stringify(words(found))} ${JSON.stringify(ranks(found))}`);
  found = index.search('%sh');
  check(JSON.stringify(words(found)) === '["%show-ice%"]' && found.entries[0].rank === 0 && found.entries[0].at === 0, '"%sh" finds it with its sign');
  found = index.search('-t');
  check(JSON.stringify(words(found)) === '["-t"]' && found.entries[0].rank === 0 && found.titles.length === 0,
    `"-t" finds -t, and no title that merely begins with t: ${JSON.stringify(words(found))}, ${found.titles.length} titles`);
  found = index.search('-x');
  check(found.entries.length === 0 && found.titles.length === 0, '"-x" finds nothing');
  found = index.search('-s');
  check(JSON.stringify(words(found)) === '["%show-ice%","snow","ice"]' && JSON.stringify(ranks(found)) === '[0,0,2]',
    `a sign typed that finds nothing as it stands is passed over: ${JSON.stringify(words(found))}`);
  found = index.search('floe');
  check(JSON.stringify(words(found)) === '["ice"]' && found.entries[0].rank === 1 && found.entries[0].at === -1,
    `"floe" finds the entry that has it in a line under it: ${JSON.stringify(words(found))} ${JSON.stringify(ranks(found))}`);
  check(found.titles.length === 1 && found.titles[0].title[1] === 'Floes' && found.titles[0].title[0] === '1.1. ' && found.titles[0].title[3] === 0 && found.titles[0].rank === 0,
    `... and the title that begins with it, with its label and its book: ${JSON.stringify(found.titles.map(t => t.title))}`);
  found = index.search('ce');
  check(JSON.stringify(ranks(found)) === '[2,2,2,2]' && found.titles.every(t => t.rank === 2), `"ce" is found inside words only: ${JSON.stringify(ranks(found))}`);
  found = index.search('pack');
  check(found.entries.length === 1 && JSON.stringify(found.entries[0].entry[2]) === '["ice"]' && found.entries[0].entry[1].length === 0,
    `an entry that only refers to another says so: ${JSON.stringify(found.entries.map(e => e.entry))}`);
  const to = index.entry('ice');
  check(to !== null && to.entry[0] === 'ice' && to.entry[1].length === 2 && index.entry('nothing of the kind') === null, 'what an entry refers to is found, with its places');
  check(index.search('   ').entries.length === 0 && index.search('').titles.length === 0, 'nothing typed finds nothing');
  found = index.search('ice');
  check(found.titles.length === 2 && found.titles.every(t => t.title[1] === 'Ice') && found.titles[0].title[3] === 0 && found.titles[1].title[3] === 1,
    `two chapters of one title in two books are told apart by their book: ${JSON.stringify(found.titles.map(t => t.title))}`);
  // the places lead where the pages have an id
  let lost = 0;
  let asked = 0;
  const leads = address => {
    const [file, id] = address.split('#');
    asked += 1;
    if (!existsSync(join(set.dir, file))) { lost += 1; return; }
    if (id !== undefined && !readFileSync(join(set.dir, file), 'utf8').includes(`id="${id}"`)) lost += 1;
  };
  const walk = entry => { entry[1].forEach(place => leads(place[1])); entry[4].forEach(walk); };
  data.entries.forEach(walk);
  data.titles.forEach(title => leads(title[2]));
  check(lost === 0 && asked >= 9, `every place and every title of the file leads to a page and an id that are there: ${lost} of ${asked} do not`);
  check(Array.isArray(data.index) && existsSync(join(set.dir, data.index[0])) && data.entries.every((entry, n) => readFileSync(join(set.dir, data.index[0]), 'utf8').includes(`id="${data.index[1].split('#')[1]}${n + 1}"`)),
    `the entries of the file are the entries of the index, by their numbers: ${JSON.stringify(data.index)}`);
  check(data.words.index === 'Index' && data.words.none === 'Nothing found' && data.most[0] === 12 && data.most[1] === 8, 'the words the box says, and how much it shows at most');
}

// ---- every case of filing: the order of what is found is the order of the index
{
  const { index, data } = loaded('html-filed');
  check(JSON.stringify(data.entries.map(e => e[0])) === JSON.stringify(['+', '*', '42 fathoms', '-a', '-A', 'apple', 'Apple', '%bf-size%', 'color', 'color:', 'enter()', 'Enter', '--option', 'Tidenhub', 'tide table']),
    `the entries are written in the order of the index: ${JSON.stringify(data.entries.map(e => e[0]))}`);
  let found = index.search('a');
  check(JSON.stringify(words(found).slice(0, 4)) === '["-a","-A","apple","Apple"]', `"a": -a, -A, apple, Apple, as the index has them: ${JSON.stringify(words(found))}`);
  found = index.search('-a');
  check(JSON.stringify(words(found)) === '["-a","-A"]', `"-a" finds the two that are written so: ${JSON.stringify(words(found))}`);
  found = index.search('bf');
  check(JSON.stringify(words(found)) === '["%bf-size%"]' && found.entries[0].rank === 0, '"bf" finds %bf-size%');
  found = index.search('opt');
  check(JSON.stringify(words(found)) === '["--option"]' && found.entries[0].rank === 0, '"opt" finds --option');
  found = index.search('green');
  check(JSON.stringify(words(found)) === '["apple","Apple"]', `"green" finds both entries it stands under: ${JSON.stringify(words(found))}`);
  found = index.search('tide');
  check(JSON.stringify(words(found)) === '["Tidenhub","tide table"]', `"tide": ${JSON.stringify(words(found))}`);
  found = index.search('+');
  check(JSON.stringify(words(found)) === '["+"]', `a sign alone finds the term that is one: ${JSON.stringify(words(found))}`);
}

// ---- see, in a book
{
  const { index, data } = loaded('html-more');
  const found = index.search('moon');
  check(found.entries.length === 1 && found.entries[0].entry[0] === 'Moon' && JSON.stringify(found.entries[0].entry[2]) === '["tides"]' && found.entries[0].rank === 0,
    `"moon": the entry that refers to tides: ${JSON.stringify(found.entries.map(e => [e.entry[0], e.rank]))}`);
  check(index.entry('tides') !== null && index.entry('tides').entry[1].length === 1 && data.books.length === 0, 'and tides is found for it; a book has no books to say');
}

// ---- what marks a text up: looked for in the plain text, shown as the pages show it
{
  const { index, data } = loaded('html-marked');
  const shown = (text, at, length, marks) => index.pieces(text, at, length, marks)
    .map(p => (p.kind === null ? '' : (index.kinds[p.kind] ?? ['none']).join('.') + ':') + (p.typed ? '[' + p.text + ']' : p.text)).join('|');
  let found = index.search('attr');
  check(JSON.stringify(words(found)) === '["attribute-string"]' && found.entries[0].rank === 0
    && shown(found.entries[0].entry[0], found.entries[0].at, found.entries[0].length, found.entries[0].entry[5]) === 'code.function:[attr]|code.function:ibute-string',
    `"attr" finds attribute-string, an identifier, and what was typed is marked in it: ${found.entries.map(e => shown(e.entry[0], e.at, e.length, e.entry[5]))}`);
  found = index.search('proc');
  check(JSON.stringify(words(found)) === '["tide-of (procedure)"]' && found.entries[0].rank === 1
    && shown(found.entries[0].entry[0], found.entries[0].at, found.entries[0].length, found.entries[0].entry[5]) === 'code.function:tide-of| (|[proc]|edure)',
    `what stands beside an identifier is looked through too: ${found.entries.map(e => shown(e.entry[0], e.at, e.length, e.entry[5]))}`);
  found = index.search('of (p');
  check(found.entries.length === 1 && shown(found.entries[0].entry[0], found.entries[0].at, found.entries[0].length, found.entries[0].entry[5]) === 'code.function:tide-|code.function:[of]|[ (p]|rocedure)',
    `what was typed may begin in an identifier and end behind it: ${found.entries.map(e => shown(e.entry[0], e.at, e.length, e.entry[5]))}`);
  found = index.search('show');
  check(JSON.stringify(words(found)) === '["%show-tides%"]' && found.entries[0].rank === 0 && index.kinds[found.entries[0].entry[5][2]].join('.') === 'var.parameter', '"show" finds a parameter with its sign, marked up or not');
  found = index.search('enter');
  check(JSON.stringify(words(found)) === '["Enter"]' && shown('Enter', 0, 5, found.entries[0].entry[5]) === 'kbd.keycap:[Enter]', 'a key is a key');
  found = index.search('notion');
  check(found.entries.length === 1 && found.entries[0].entry[5] === undefined && shown('notion', 0, 3, undefined) === '[not]|ion', 'a notion has no marks');
  found = index.search('one');
  check(found.titles.length === 1 && shown(found.titles[0].title[1], -1, 0, found.titles[0].title[4]) === 'One, with |code.function:tide-of', `a title says what is marked up in it: ${JSON.stringify(found.titles.map(t => t.title))}`);
  check(index.entry('tide-of (procedure)') !== null && index.entry('tide-of (procedure)').entry[5].length === 3, 'what an entry refers to is found with its marks');
  check(shown('abc', 1, 9, [0, 9, 999]) === 'none:a|none:[bc]', 'marks and a match that reach beyond a text end with it');
}

// ---- a document without index terms: the titles alone
{
  const { index, data } = loaded('html-plain');
  const found = index.search('mol');
  check(data.entries.length === 0 && data.index === null && found.entries.length === 0 && found.titles.length === 1 && found.titles[0].title[1] === 'Die Mole'
    && found.titles[0].title[2] === 'index.html#mole' && data.words.none === 'Nichts gefunden',
    `without index terms the titles are searched, and the words are the document's language: ${JSON.stringify(found.titles.map(t => t.title))}`);
}

if (failed.length) {
  for (const line of failed) console.log(line);
  process.exit(1);
}
console.log(`${checks} things asked of the script of the search, run against what the stylesheets wrote: what is typed compared as the index is filed, the entry that begins with it first, an entry found by a line under it, a sign passed over where it finds nothing, what an entry refers to, the titles, the books of a set, what marks a text up shown and not looked at, and every place leading to an id of a page`);
