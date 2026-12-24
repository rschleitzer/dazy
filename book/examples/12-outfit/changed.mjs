// A copy of the outfit that was changed: the script names the file and
// writes nothing; a file whose line ends became two characters is no
// change; a file that is gone is named; and a directory that has a file
// of such a name and no stamp is not written into.
import { mkdirSync, appendFileSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { work, shown, outfit } from './outfit.mjs';

mkdirSync(join(work, 'book'));
const copy = join(work, 'book', 'docbook');
console.log('the copy written:', outfit(['docbook'], { cwd: 'book' }).status === 0);

// a line of the book's own in a file of the copy
const param = join(copy, 'dsssl', 'param.dsl'), was = readFileSync(param);
appendFileSync(param, '(define %bf-size% 12pt)\n');
shown(['docbook'], { cwd: 'book' });
console.log('the line is still there:', readFileSync(param, 'utf8').endsWith('(define %bf-size% 12pt)\n'));
shown(['--check', 'docbook'], { cwd: 'book' });
writeFileSync(param, was);

// line ends of two characters, as a checkout may write them
const lib = join(copy, 'dsssl', 'lib.dsl'), lines = readFileSync(lib);
writeFileSync(lib, readFileSync(lib, 'utf8').replace(/\n/g, '\r\n'));
const check = outfit(['--check', 'docbook'], { cwd: 'book' });
console.log(`a file with line ends of two characters (${readFileSync(lib).length - lines.length > 0 ? 'longer by its lines' : 'NOT other'}): ${check.said.split('\n').at(-1)} (status ${check.status})`);
writeFileSync(lib, lines);

// a file gone
rmSync(join(copy, 'dsssl', 'scaly.dsl'));
const gone = outfit(['--check', 'docbook'], { cwd: 'book' });
console.log(`a file taken away: ${gone.said.split('\n').at(-1)} (status ${gone.status})`);

// a directory with a file of its own and no stamp
mkdirSync(join(work, 'other'));
writeFileSync(join(work, 'other', 'dazy.dtd'), 'another document type\n');
shown(['other']);
console.log('written there:', existsSync(join(work, 'other', 'xml.dcl')) ? 'something' : 'nothing', '| its file:', JSON.stringify(readFileSync(join(work, 'other', 'dazy.dtd'), 'utf8')));
