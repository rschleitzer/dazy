// The book itself, as its directory has it: opened by the editor's core
// with the document type of its copy of the outfit for DocBook, set by
// the engine with its own stylesheet over the copy's, its files held --
// and what the outfit makes for it: a title page, footnotes at the foot
// of their pages, an index.
import { core_of, lab, text_of } from './lab.mjs';
import { lines } from './facts.mjs';
import { readFileSync, readdirSync, statSync } from 'node:fs';

const book = process.env.DAZY_BOOK, files = {};
const take = (dir, under) => {
  for (const name of readdirSync(dir)) {
    const path = `${dir}/${name}`;
    if (statSync(path).isDirectory()) take(path, `${under}${name}/`);
    else files[`/work/${under}${name}`] = readFileSync(path);
  }
};
files['/work/dazy-book.xml'] = readFileSync(book + '/dazy-book.xml');
for (const part of ['chapters', 'style', 'docbook']) take(`${book}/${part}`, `${part}/`);
const handles = JSON.parse(text_of('docbook.json'));
const { core, editor, opened } = await lab(files, 'dazy-book.xml', 'style/dazy-book.dsl', { stops: true, exact: true, declaration: 'docbook/xml.dcl', ...handles }, { keeps: true });
console.log('opened:', opened.status + (opened.messages.trim() ? ' ' + opened.messages.trim() : ''));
const pages = editor.description.pages;
console.log('set by style/dazy-book.dsl:', pages.length > 100 ? 'more than a hundred pages' : `${pages.length} pages`);
const count = await core.file_count();
const names = [];
for (let file = 0; file < count; file++) names.push(await core.file_name(file));
console.log('its files are held:', (await core.source()).held, '| changed:', (await Promise.all(names.map((_, file) => core.file_changed(file)))).filter(changed => changed).length);
console.log('files that are not the book\'s own or a chapter\'s:', JSON.stringify(names.filter(name => name !== 'dazy-book.xml' && !/^chapters\/[a-z-]+\.xml$/.test(name))));
const outline = await editor.outline();
const of = name => outline.filter(found => found.name === name).length;
console.log('parts', of('part'), '| chapters', of('chapter'), '| appendices', of('appendix'));

// what the outfit makes of it
const all = lines(editor.description);
console.log('the title page:', all.filter(l => l.number === 1 && !/^[ivx]+$/.test(l.text)).map(l => l.text).join(' | '));
const notes = all.filter(l => l.page.height - l.line[1] < 150000 && /^\d+\. ?\S/.test(l.text) && l.line[5].some(run => run[5] >= 0));
const called = text => { const note = all.find(l => l.text.includes(text)); const call = note && all.find(l => l.number === note.number && /short rule\. ?\d/.test(l.text)); return note ? `on page ${note.number === call?.number ? 'of its call' : 'other than its call'}, in the lowest part of it: ${note.page.height - note.line[1] < 150000}` : 'on no page'; };
console.log('the footnote that says "Like this one.":', called('Like this one.'));
const index = all.find(l => l.text === 'Index' && l.line[5].every(run => run[5] < 0));
const entries = index ? all.filter(l => l.number >= index.number && /, \d+$/.test(l.text)) : [];
console.log('the index:', index ? `begins behind the last appendix, ${entries.length > 400 ? 'more than four hundred' : entries.length} lines with a page number` : 'none');
for (const name of ['Enter', '%bf-size%', 'footnotes', 'toggle_list()', 'bold (role)']) {
  const line = entries.find(l => l.text.startsWith(name + ','));
  console.log(`  ${name}: ${line ? 'there' : 'NOT there'}`);
}
