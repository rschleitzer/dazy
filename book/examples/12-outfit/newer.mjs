// A newer outfit taken: an outfit made beside the repository's -- its
// files with one changed, one more and one less, stamped with the next
// version -- is laid over an unchanged copy; and the older one does not
// write over the newer copy.
import { mkdirSync, cpSync, copyFileSync, appendFileSync, writeFileSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { work, shown, outfit, SCRIPT } from './outfit.mjs';

mkdirSync(join(work, 'book'));
console.log('the copy written:', outfit(['docbook'], { cwd: 'book' }).status === 0);

// the newer outfit: the files of the copy here, and the script beside them
const newer = join(work, 'newer');
cpSync(fileURLToPath(new URL('docbook', import.meta.url)), newer, { recursive: true });
copyFileSync(SCRIPT, join(newer, 'outfit.py'));
const script = join(newer, 'outfit.py');
appendFileSync(join(newer, 'dsssl', 'param.dsl'), ';; newer\n');
writeFileSync(join(newer, 'dsssl', 'more.dsl'), ';; one more\n');
rmSync(join(newer, 'dsssl', 'standard.dsl'));

// its stamp does not hold yet: it writes nothing
const early = outfit(['nowhere'], { script });
console.log(`before it is stamped: ${early.said.split('\n')[0].replace(/ \(.*?\) -- .*$/, '')} (status ${early.status}); a directory made: ${existsSync(join(work, 'nowhere'))}`);
shown(['--stamp'], { script });
shown(['docbook'], { cwd: 'book', script });
const copy = join(work, 'book', 'docbook');
console.log('in the copy: the changed file is the newer one', readFileSync(join(copy, 'dsssl', 'param.dsl'), 'utf8').endsWith(';; newer\n'),
  '| the new one is there', existsSync(join(copy, 'dsssl', 'more.dsl')), '| the one that went is gone', !existsSync(join(copy, 'dsssl', 'standard.dsl')));
// the repository's outfit, older now, over the newer copy
shown(['docbook'], { cwd: 'book' });
