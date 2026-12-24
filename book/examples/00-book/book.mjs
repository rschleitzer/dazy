// The book itself: opened by the editor's core with its document type,
// set by the engine with the stylesheets it is set with, its files held --
// and none of them an example's.
import { docbook_files, core_of, lab, text_of } from './lab.mjs';
import { readFileSync, readdirSync } from 'node:fs';

const book = process.env.DAZY_BOOK;
const more = { 'dazy-book.xml': readFileSync(book + '/dazy-book.xml') };
for (const name of readdirSync(book + '/chapters')) if (name.endsWith('.xml')) more['chapters/' + name] = readFileSync(book + '/chapters/' + name);
const handles = JSON.parse(text_of('docbook.json'));
const { core, editor, opened } = await lab(docbook_files(more), 'dazy-book.xml', 'dsssl-stylesheets/print/docbook.dsl', { stops: true, exact: true, ...handles }, { keeps: true });
console.log('opened:', opened.status + (opened.messages.trim() ? ' ' + opened.messages.trim() : ''));
console.log('set:', editor.description.pages.length > 100 ? 'more than a hundred pages' : `${editor.description.pages.length} pages`);
const count = await core.file_count();
const names = [];
for (let file = 0; file < count; file++) names.push(await core.file_name(file));
console.log('its files are held:', (await core.source()).held, '| changed:', (await Promise.all(names.map((_, file) => core.file_changed(file)))).filter(changed => changed).length);
console.log('files that are not the book\'s own or a chapter\'s:', JSON.stringify(names.filter(name => name !== 'dazy-book.xml' && !/^chapters\/[a-z-]+\.xml$/.test(name))));
const outline = await editor.outline();
const of = name => outline.filter(found => found.name === name).length;
console.log('parts', of('part'), '| chapters', of('chapter'), '| appendices', of('appendix'));
