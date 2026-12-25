// Does the book hold every parameter of HTML? html-param.dsl of the
// stylesheets, as the tree has it (beside the script run.sh names in
// DAZY_OUTFIT), held against the chapter on HTML as it was made
// (chapters/html.xml of the book, DAZY_BOOK): what the file defines, and
// the entries of the chapter's list.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const script = process.env.DAZY_OUTFIT, book = process.env.DAZY_BOOK;
if (!script || !book) throw new Error('DAZY_OUTFIT and DAZY_BOOK are not set (run.sh sets them)');
const param = readFileSync(join(dirname(script), 'dsssl', 'html-param.dsl'), 'utf8');
const chapter = readFileSync(join(book, 'chapters', 'html.xml'), 'utf8');
const plain = text => text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

// what the file defines: a name behind "(define " or "(define (" at the
// beginning of a line; its groups: a comment line of equal signs
const defined = [...param.matchAll(/^\(define \(?([^\s()]+)/gm)].map(m => m[1]);
const groups = [...param.matchAll(/^;; ={4,} *(.+?) *$/gm)].map(m => m[1]);
// the entries of the chapter's list: a term that is a name, with its index
// term, which marks the name up as the list does
const entries = [...chapter.matchAll(/<term><code>([^<]+)<\/code><indexterm><primary><code>([^<]+)<\/code><\/primary><\/indexterm><\/term>/g)].map(m => [plain(m[1]), plain(m[2])]);
const listed = new Set(entries.map(([name]) => name)), filed = new Set(entries.filter(([name, term]) => name === term).map(([name]) => name));
const sections = [...chapter.matchAll(/<section xml:id="html-param-[a-z-]+">\s*<title>([^<]+)<\/title>/g)].map(m => plain(m[1]));

const names = list => list.length === 0 ? 'none' : list.join(' ');
console.log(`html-param.dsl defines ${defined.length} parameters in ${groups.length} groups; the chapter lists ${entries.length} in ${sections.length} sections`);
console.log(`defined and not in the chapter: ${names(defined.filter(name => !listed.has(name)))}`);
console.log(`in the chapter and not defined: ${names([...listed].filter(name => !defined.includes(name)))}`);
console.log(`in the chapter without an index term of its name: ${names([...listed].filter(name => !filed.has(name)))}`);
console.log(`defined twice: ${names(defined.filter((name, n) => defined.indexOf(name) !== n))}`);
// the definition itself, as the chapter prints it: the first line of each
const printed = plain(chapter);
const lines = [...param.matchAll(/^\(define \(?[^\s()]+.*$/gm)].map(m => m[0]);
console.log(`definitions the chapter does not print as the file has them: ${names(lines.filter(line => !printed.includes(line)))}`);
