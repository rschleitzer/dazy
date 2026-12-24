// What the checks of the outfit share: the script that writes it
// (docbook/outfit.py of the repository; run.sh names it in DAZY_OUTFIT),
// run in a directory of its own outside this one, and what it says with
// everything taken out that another outfit has otherwise -- the version
// (N; the next one N+1), the day (DATE) and the number of files (F).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const SCRIPT = process.env.DAZY_OUTFIT;
if (!SCRIPT) throw new Error('DAZY_OUTFIT is not set (run.sh sets it)');
// the copy run.sh laid here with the script: its stamp says the outfit
const stamp = readFileSync(new URL('docbook/dazy.outfit', import.meta.url), 'utf8');
export const VERSION = Number(/^version: (\d+)$/m.exec(stamp)[1]);
export const FILES = stamp.split('\n').filter(line => /^[0-9a-f]{64}  /.test(line)).length;

// a directory to work in, which goes at the end
export const work = mkdtempSync(join(tmpdir(), 'dazy-book-outfit-'));
process.on('exit', () => { try { rmSync(work, { recursive: true, force: true }); } catch {} });

export const plain = text => text
  .replaceAll(work + '/', '')
  .replace(/\b\d{4}-\d\d-\d\d\b/g, 'DATE')
  .replace(new RegExp(`\\b(version:? |and is version |newer than this outfit \\()${VERSION + 1}\\b`, 'g'), '$1N+1')
  .replace(new RegExp(`\\b(version:? |and is version |newer than this outfit \\()${VERSION}\\b`, 'g'), '$1N')
  .replace(new RegExp(`\\b${FILES} files\\b`, 'g'), 'F files')
  .replace(/\b[0-9a-f]{64}\b/g, '<sha-256>');
// The script run (`script`: another copy of it than the repository's),
// from `cwd` under the work directory: what it said and its status.
export function outfit(args, { cwd = '', script = SCRIPT } = {}) {
  const ran = spawnSync('python3', ['-I', script, ...args], { cwd: join(work, cwd), encoding: 'utf8' });
  return { status: ran.status, said: plain((ran.stdout + ran.stderr).trimEnd()) };
}
// said as a command and what it answered
export function shown(args, options) {
  const ran = outfit(args, options);
  console.log(`$ python3 outfit.py ${args.join(' ')}`);
  console.log(ran.said.split('\n').map(line => '  ' + line).join('\n').replace(/\s+$/gm, ''));
  console.log(`  (status ${ran.status})`);
  return ran;
}
// every file under a directory, from it
export function files_under(dir, under = '') {
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    if (statSync(join(dir, name)).isDirectory()) out.push(...files_under(join(dir, name), under + name + '/'));
    else out.push(under + name);
  }
  return out;
}
