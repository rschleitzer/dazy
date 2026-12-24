// The outfit for DocBook written into the directory of a book: what the
// script says, what lies there then, what the stamp says, the copy
// checked and written again -- and the harbour guide set and opened with
// that copy and nothing else.
import { mkdirSync, copyFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { work, shown, outfit, files_under, plain, FILES } from './outfit.mjs';
import { lab, files_of, set_alone, read, text_of, path_of } from './lab.mjs';

const book = join(work, 'book');
mkdirSync(book);
for (const name of ['guide.xml', 'plan.svg']) copyFileSync(new URL('guide/' + name, import.meta.url), join(book, name));

shown(['docbook'], { cwd: 'book' });
const lying = files_under(join(book, 'docbook'));
const listed = outfit(['--list']).said.split('\n');
console.log('every file the outfit lists lies there, and the stamp beside them:', JSON.stringify([...listed, 'dazy.outfit'].sort()) === JSON.stringify([...lying].sort()), `(F is ${lying.length - 1 === FILES ? 'their number' : 'NOT their number'})`);
console.log('at its top:', [...new Set(lying.map(name => name.includes('/') ? name.slice(0, name.indexOf('/') + 1) : name))].join(' '));
console.log('the stamp begins:');
const stamp = readFileSync(join(book, 'docbook', 'dazy.outfit'), 'utf8').split('\n');
// (where it is from: the address of dazy's repository)
for (const line of stamp.slice(0, 4)) console.log('  ' + plain(line).replace(/^from: \S+/, 'from: <the repository of dazy>'));
console.log('and has a line for every file, as:');
console.log('  ' + plain(stamp.find(line => line.endsWith('  dsssl/dazy.dsl'))));
shown(['--check', 'docbook'], { cwd: 'book' });
const again = outfit(['docbook'], { cwd: 'book' });
console.log('written again:', again.said.split('\n')[0], `(status ${again.status})`);

// the guide with the copy alone
const files = files_of(book);
const set = await set_alone(files, 'guide.xml');
console.log(`the guide set by docbook/dsssl/dazy.dsl of the copy: status ${set.status}, the engine said ${set.said === '' ? 'nothing' : JSON.stringify(set.said)}, ${set.description.pages.length} pages`);
const handles = JSON.parse(text_of('docbook.json'));
const { editor, opened } = await lab(files, 'guide.xml', 'docbook/dsssl/dazy.dsl', { stops: true, exact: true, declaration: 'docbook/xml.dcl', ...handles }, { keeps: true });
await editor.find('Tide Tables', { exact: true });
console.log(`opened by the editor: status ${opened.status}; "Tide Tables" found in ${await path_of(editor)}`);
// a document that names its document type by the public identifier alone
const named = new TextDecoder().decode(files['/work/guide.xml']).replace(/\s+"docbook\/dazy\.dtd">/, '>');
const alone = await set_alone({ ...files, '/work/guide.xml': new TextEncoder().encode(named) }, 'guide.xml');
console.log(`the document type named by its public identifier alone: status ${alone.status}, the engine said ${alone.said === '' ? 'nothing' : JSON.stringify(alone.said.split('\n')[0])}`);
