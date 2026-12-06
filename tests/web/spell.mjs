// tests/web/spell.mjs -- words held against a spelling dictionary, in the library.
//
//   node spell.mjs <core-dir> words <aff> <dic> <file>
//       every line of <file> (UTF-8) is a word: "1 word" when the dictionary
//       has it, "0 word" when not; at the end how many, and how long it took
//   node spell.mjs <core-dir> suggest <aff> <dic> <word> ...
//       what the dictionary suggests for each word, and how long it took
//   node spell.mjs <core-dir> sets <dir> [name ...]
//       every <name>.aff in <dir> with its <name>.dic is a dictionary, and
//       <name>.good and <name>.wrong the words it must and must not have (a
//       word a line; lines of more than one word are passed over) -- the way
//       the tests of the file format are laid out. A line for each set: what its rules ask that is not
//       understood here, and how many words are judged as the lists say.
//
// <core-dir> is what web/build.sh writes. No dictionary is in this
// repository but the small one of the package's own tests; this is the tool
// to measure with one of yours.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import process from 'node:process';

const [core_dir, mode, ...rest] = process.argv.slice(2);
if (!core_dir || !['words', 'suggest', 'sets'].includes(mode)) {
  console.log('usage: node spell.mjs <core-dir> words <aff> <dic> <file> | suggest <aff> <dic> <word> ... | sets <dir> [name ...]');
  process.exit(2);
}
const load = name => import(pathToFileURL(join(resolve(core_dir), name)).href);
const { Core } = await load('core.mjs');
const wasi = await load('wasi.mjs');
const module = await WebAssembly.compile(readFileSync(join(core_dir, 'core.wasm')));
const WHY = ['', 'its encoding is not read here', 'the way its flags are written is not read here', 'its flags are numbered sets (AF)', 'no word in it'];

// how the word lists beside a dictionary are read: as its rules say its bytes are
function encoding_of(aff) {
  const set = /^SET[ \t]+(\S+)/m.exec(new TextDecoder('latin1').decode(aff));
  const name = set ? set[1].toUpperCase() : 'ISO8859-1';
  return name === 'UTF-8' ? 'utf-8' : name === 'ISO8859-15' ? 'iso-8859-15' : 'latin1';
}

async function opened(aff, dic) {
  const files = new wasi.MemoryFiles({ '/work/d.aff': aff, '/work/d.dic': dic });
  const core = new Core(module, { cwd: '/work', files });
  const started = performance.now();
  const status = await core.spell_load('d.aff', 'd.dic');
  return { core, status, took: performance.now() - started };
}

if (mode === 'words') {
  const [aff_path, dic_path, file] = rest;
  const { core, status, took } = await opened(readFileSync(aff_path), readFileSync(dic_path));
  if (status !== 0) { console.log(`not loaded: ${WHY[status] ?? status}`); process.exit(1); }
  const unknown = await core.spell_unknown();
  const words = readFileSync(file, 'utf8').split('\n').map(w => w.replace(/\r$/, '')).filter(w => w !== '');
  const started = performance.now();
  let right = 0;
  const lines = [];
  for (const word of words) {
    const ok = await core.spell_check(word);
    if (ok) right += 1;
    lines.push(`${ok ? 1 : 0} ${word}`);
  }
  const checked = performance.now() - started;
  console.log(lines.join('\n'));
  console.error(`${await core.spell_words()} words read in ${took.toFixed(0)} ms${unknown.length ? `; not understood: ${unknown.join(' ')}` : ''}; ${right} of ${words.length} right, ${(checked / Math.max(1, words.length) * 1000).toFixed(1)} µs a word; the library's memory ${core.memory_bytes()} bytes`);
  process.exit(0);
}

if (mode === 'suggest') {
  const [aff_path, dic_path, ...words] = rest;
  const { core, status } = await opened(readFileSync(aff_path), readFileSync(dic_path));
  if (status !== 0) { console.log(`not loaded: ${WHY[status] ?? status}`); process.exit(1); }
  for (const word of words) {
    const started = performance.now();
    const suggested = await core.spell_suggest(word);
    console.log(`${word}: ${suggested.join(', ') || '(nothing)'}  [${(performance.now() - started).toFixed(0)} ms]`);
  }
  process.exit(0);
}

const [dir, ...only] = rest;
const names = readdirSync(dir).filter(f => f.endsWith('.aff')).map(f => f.slice(0, -4)).filter(n => existsSync(join(dir, n + '.dic')) && (only.length === 0 || only.includes(n))).sort();
let understood = 0, understood_right = 0, others = 0, others_right = 0, unread = 0;
for (const name of names) {
  const aff = readFileSync(join(dir, name + '.aff'));
  // (the lists are UTF-8, or else as the dictionary's rules say its bytes are)
  const decoded = bytes => { try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder(encoding_of(aff)).decode(bytes); } };
  const list = kind => existsSync(join(dir, `${name}.${kind}`)) ? decoded(readFileSync(join(dir, `${name}.${kind}`))).split('\n').map(w => w.trim()).filter(w => w !== '' && !w.includes(' ')) : [];
  const good = list('good'), wrong = list('wrong');
  if (good.length + wrong.length === 0) continue;
  const { core, status } = await opened(aff, readFileSync(join(dir, name + '.dic')));
  if (status !== 0) { unread += 1; console.log(`${name}: not loaded (${WHY[status] ?? status})`); continue; }
  const unknown = await core.spell_unknown();
  const missed = [];
  for (const word of good) if (!await core.spell_check(word)) missed.push(`-${word}`);
  for (const word of wrong) if (await core.spell_check(word)) missed.push(`+${word}`);
  const all = missed.length === 0;
  if (unknown.length === 0) { understood += 1; if (all) understood_right += 1; } else { others += 1; if (all) others_right += 1; }
  console.log(`${name}: ${all ? 'as the lists say' : `${missed.length} of ${good.length + wrong.length} not`}${unknown.length ? ` [not understood: ${unknown.join(' ')}]` : ''}${all ? '' : ' ' + missed.slice(0, 8).join(' ')}`);
}
console.log(`\n${understood_right} of ${understood} sets whose rules are all understood are judged as their lists say; ${others_right} of ${others} of those that ask more; ${unread} not loaded`);
