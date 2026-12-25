// The measures of the index in a terminal: tools/index.py of the
// repository (run.sh names its directory in DAZY_TOOLS) asked about the
// book of tide tables after a first pass, as the panel of the application
// is asked in its example -- only what is to look at, then the index as
// it will be filed -- and about the book when its index is done.
import { first_pass, finished } from './tides.mjs';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const tools = process.env.DAZY_TOOLS;
if (!tools) throw new Error('DAZY_TOOLS is not set (run.sh sets it)');
const work = mkdtempSync(join(tmpdir(), 'dazy-book-filed-'));
try {
  writeFileSync(join(work, 'tides.xml'), first_pass());
  const asked = (...given) => {
    const run = spawnSync('python3', ['-I', join(tools, 'index.py'), ...given, 'tides.xml'], { cwd: work, encoding: 'utf8' });
    console.log(`$ python3 tools/index.py ${given.join(' ')}${given.length ? ' ' : ''}tides.xml`);
    const said = (run.stdout + run.stderr).replace(/\n+$/, '');
    for (const line of said === '' ? ['(nothing)'] : said.split('\n')) console.log('  ' + line.replace(/\t/g, '    '));
    console.log(`  (status ${run.status})`);
  };
  asked('--wrong');
  asked('--index');
  writeFileSync(join(work, 'tides.xml'), finished());
  console.log('the same book when its index is done:');
  asked('--wrong');
  asked('--index');
} finally {
  try { rmSync(work, { recursive: true, force: true }); } catch {}
}
