// This book's own index, held to the rule its chapter on indexing gives:
// tools/index.py asked about the chapters as they lie (run.sh names the
// book's directory in DAZY_BOOK; the document there is a set of three
// books, and the one asked about is the User's Guide, by its ID). What
// it may say is to look at: lines that differ
// only in a sign or an ending where they ARE two -- a notion beside a
// name of that word, or two names --, and nothing of another kind.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const tools = process.env.DAZY_TOOLS, book = process.env.DAZY_BOOK;
if (!tools || !book) throw new Error('DAZY_TOOLS and DAZY_BOOK are not set (run.sh sets them)');
const run = spawnSync('python3', ['-I', join(tools, 'index.py'), '--wrong', '--book', 'book-user', join(book, 'dazy-book.xml')], { encoding: 'utf8' });
const said = run.stdout.split('\n').filter(line => line).map(line => line.split('\t'));
const kinds = [...new Set(said.map(([kind]) => kind))];
// a name: what is written with a sign of its own (a method with its
// parentheses, a parameter between its signs, keys with a plus sign), or
// the key that has the word as its name
const name = text => /[()%$+]/.test(text) || /^(Enter|Tab|PDF)$/.test(text);
const alike = said.filter(([kind]) => kind === 'alike').map(([, line]) => line.split(': '));
const notions = alike.filter(([line, beside]) => !name(line) && !beside.split(' | ').every(name));
const whole = spawnSync('python3', ['-I', join(tools, 'index.py'), '--book', 'book-user', join(book, 'dazy-book.xml')], { encoding: 'utf8' }).stdout.split('\n')[0];
console.log('$ python3 tools/index.py --wrong --book book-user book/dazy-book.xml');
console.log(`  the kinds it says: ${kinds.length === 0 ? 'none' : kinds.join(' ')}`);
console.log(`  lines of another kind than "alike": ${said.filter(([kind]) => kind !== 'alike').map(([kind, line]) => `${kind} ${line}`).join('; ') || 'none'}`);
console.log(`  of the lines that are alike, two notions beside each other: ${notions.map(([line, beside]) => `${line} / ${beside}`).join('; ') || 'none'} -- every one is a notion beside a name of that word, or two names:`);
for (const [line, beside] of alike.filter(([line]) => /^(caret|Enter|headings|PDF|Ctrl\+S)$/.test(line))) console.log(`      ${line}: ${beside}`);
console.log(`  the index has more than a thousand terms: ${Number(/index terms (\d+)/.exec(whole)?.[1] ?? 0) > 1000}; more than six hundred primaries: ${Number(/primaries (\d+)/.exec(whole)?.[1] ?? 0) > 600}`);
