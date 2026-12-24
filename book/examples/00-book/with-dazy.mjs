// The book itself set by the dazy stylesheets for DocBook, held against
// dazy's document type for DocBook 5.2.1 (laid under the name the book's
// document type declaration gives): it is opened, set without a message,
// and its files are held.
import { dazy_files, lab, read, text_of } from './lab.mjs';
import { readFileSync, readdirSync } from 'node:fs';

const book = process.env.DAZY_BOOK;
const more = { 'dazy-book.xml': readFileSync(book + '/dazy-book.xml'), 'docbook.dtd': read('docbook/dazy.dtd') };
for (const name of readdirSync(book + '/chapters')) if (name.endsWith('.xml')) more['chapters/' + name] = readFileSync(book + '/chapters/' + name);
const handles = JSON.parse(text_of('docbook.json'));
const { core, editor, opened } = await lab(dazy_files(more), 'dazy-book.xml', 'docbook/dsssl/dazy.dsl', { stops: true, exact: true, declaration: 'docbook/xml.dcl', ...handles }, { keeps: true });
console.log('opened:', opened.status + (opened.messages.trim() ? ' ' + opened.messages.trim() : ''));
console.log('set:', editor.description.pages.length > 100 ? 'more than a hundred pages' : `${editor.description.pages.length} pages`);
console.log('its files are held:', (await core.source()).held);
