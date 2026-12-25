// Where else an entry stands: tools/index.py of the repository (run.sh
// names its directory in DAZY_TOOLS) asked for the places where the
// words of a line of the index stand in the book of tide tables and no
// term of that line is in the paragraph -- the list the panel of the
// application goes through, in a terminal: a notion that stands in a
// paragraph without a term of it, one whose paragraphs lie in its range,
// a line under a primary, and an entry the index has not.
import { finished } from './tides.mjs';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const tools = process.env.DAZY_TOOLS;
if (!tools) throw new Error('DAZY_TOOLS is not set (run.sh sets it)');
const work = mkdtempSync(join(tmpdir(), 'dazy-book-where-'));
try {
  writeFileSync(join(work, 'tides.xml'), finished());
  for (const entry of ['tides', 'low water', 'tides, neap', 'high water']) {
    const run = spawnSync('python3', ['-I', join(tools, 'index.py'), '--where', entry, 'tides.xml'], { cwd: work, encoding: 'utf8' });
    console.log(`$ python3 tools/index.py --where '${entry}' tides.xml`);
    const said = (run.stdout + run.stderr).replace(/\n+$/, '');
    for (const line of said === '' ? ['(nothing)'] : said.split('\n')) console.log('  ' + line.replace(/\t/g, '    '));
    console.log(`  (status ${run.status})`);
  }
} finally {
  try { rmSync(work, { recursive: true, force: true }); } catch {}
}
