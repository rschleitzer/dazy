// The books themselves, as their directory has them -- one document, a
// set of three books: opened by the editor's core with the document type
// of its copy of the outfit for DocBook, set by the engine with its own
// stylesheet over the copy's, its files held -- and what the outfit makes
// for it: title pages, footnotes at the foot of their pages, an index for
// each book.
//
//   node book.mjs        the English set, dazy-book.xml
//   node book.mjs de     the set in a language, dazy-book.de.xml with its
//                        chapters under chapters/de/: opened, set, held and
//                        counted as the English one, and an index behind
//                        each of its books. What is asked about the TEXT --
//                        the title page, a footnote, entries of an index --
//                        is asked of the English set alone.
import { core_of, lab, text_of } from './lab.mjs';
import { lines } from './facts.mjs';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';

const book = process.env.DAZY_BOOK, files = {};
const language = process.argv[2] ?? 'en';
const document = language === 'en' ? 'dazy-book.xml' : `dazy-book.${language}.xml`;
// (the chapters of a set in a language lie in a directory of its name)
const chapter = language === 'en' ? /^chapters\/[a-z-]+\.xml$/ : new RegExp(`^chapters/${language}/[a-z-]+\\.xml$`);
const take = (dir, under) => {
  for (const name of readdirSync(dir)) {
    const path = `${dir}/${name}`;
    if (statSync(path).isDirectory()) take(path, `${under}${name}/`);
    else files[`/work/${under}${name}`] = readFileSync(path);
  }
};
if (!existsSync(`${book}/${document}`)) {
  console.log(`there is no set in "${language}": book/${document} is not there`);
  process.exit(1);
}
files[`/work/${document}`] = readFileSync(`${book}/${document}`);
for (const part of ['chapters', 'style', 'docbook']) take(`${book}/${part}`, `${part}/`);
const handles = JSON.parse(text_of('docbook.json'));
const { core, editor, opened } = await lab(files, document, 'style/dazy-book.dsl', { stops: true, exact: true, declaration: 'docbook/xml.dcl', ...handles }, { keeps: true });
console.log('opened:', opened.status + (opened.messages.trim() ? ' ' + opened.messages.trim() : ''));
const pages = editor.description.pages;
console.log('set by style/dazy-book.dsl:', pages.length > 100 ? 'more than a hundred pages' : `${pages.length} pages`);
const count = await core.file_count();
const names = [];
for (let file = 0; file < count; file++) names.push(await core.file_name(file));
console.log('its files are held:', (await core.source()).held, '| changed:', (await Promise.all(names.map((_, file) => core.file_changed(file)))).filter(changed => changed).length);
console.log('files that are not the book\'s own or a chapter\'s:', JSON.stringify(names.filter(name => name !== document && !chapter.test(name))));
const outline = await editor.outline();
const of = name => outline.filter(found => found.name === name).length;
console.log('books', of('book'), '| parts', of('part'), '| chapters', of('chapter'), '| appendices', of('appendix'));

// what the outfit makes of it
const all = lines(editor.description);
// (the word the stylesheets write over an index, in the language the set says)
const index_word = { en: 'Index', de: 'Stichwortverzeichnis' }[language];
if (language !== 'en') {
  const named = all.filter(l => l.text === index_word && l.line[5].every(run => run[5] < 0));
  const headings = named.filter((l, at) => named.findIndex(other => other.number === l.number) === at && !named.some(other => other.number === l.number - 1));
  console.log('the indexes:', headings.length, '-- one behind the last chapter or appendix of each book');
  process.exit(0);
}
console.log('the title page:', all.filter(l => l.number === 1 && !/^[ivx]+$/.test(l.text)).map(l => l.text).join(' | '));
const notes = all.filter(l => l.page.height - l.line[1] < 150000 && /^\d+\. ?\S/.test(l.text) && l.line[5].some(run => run[5] >= 0));
const called = text => { const note = all.find(l => l.text.includes(text)); const call = note && all.find(l => l.number === note.number && /short rule\. ?\d/.test(l.text)); return note ? `on page ${note.number === call?.number ? 'of its call' : 'other than its call'}, in the lowest part of it: ${note.page.height - note.line[1] < 150000}` : 'on no page'; };
console.log('the footnote that says "Like this one.":', called('Like this one.'));
// an index for each book: its heading is the stylesheet's, and its lines
// are those of the pages from there to the first page without one
// (the pages of an index say "Index" at their heads too: an index begins
// on the first of a run of such pages)
const named = all.filter(l => l.text === 'Index' && l.line[5].every(run => run[5] < 0));
const headings = named.filter((l, at) => named.findIndex(other => other.number === l.number) === at && !named.some(other => other.number === l.number - 1));
console.log('the indexes:', headings.length, '-- one behind the last chapter or appendix of each book');
const entered = /, \d+$/;
const entries_of = heading => {
  const out = [];
  for (let number = heading.number; all.some(l => l.number === number && entered.test(l.text)); number++)
    out.push(...all.filter(l => l.number === number && entered.test(l.text)));
  return out;
};
const said = (title, heading, least, word, names) => {
  const entries = heading ? entries_of(heading) : [];
  console.log(`  ${title}: ${entries.length > least ? `more than ${word}` : entries.length} lines with a page number`);
  for (const name of names) console.log(`    ${name}: ${entries.some(l => l.text.startsWith(name + ',')) ? 'there' : 'NOT there'}`);
};
said('Installation', headings[0], 20, 'twenty', ['installing', 'DAZY_VERSION', 'fonts']);
said('User\'s Guide', headings[1], 400, 'four hundred', ['Enter', '%bf-size%', 'footnotes', 'toggle_list()', 'bold (role)']);
