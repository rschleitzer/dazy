// What the archive with the editor for a page holds, read from the
// script that packs it (tools/release.sh; run.sh names the directory in
// DAZY_TOOLS) and from the modules that lie beside it in web/: the names
// the chapter lists are those the script would pack from this tree.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const tools = process.env.DAZY_TOOLS;
if (!tools) throw new Error('DAZY_TOOLS is not set (run.sh sets it)');
const script = readFileSync(join(tools, 'release.sh'), 'utf8');
// the files of dazzle's build it copies, one by one
const engine = /for f in ([^;]+); do cp "\$ENGINE\/\$f" "\$W\/\$WEB\/"; done/.exec(script);
// and beside them the core, every module of web/, the licences
const own = /cp "\$PAGE\/core\.wasm" web\/\*\.mjs "\$W\/licences"\/LICENSE-\*\.txt "\$W\/\$WEB\/"/.test(script);
const version = /cp "\$W\/BUILT" "\$W\/\$WEB\/VERSION"/.test(script);
if (!engine || !own || !version) throw new Error('tools/release.sh packs the web archive otherwise than this example reads it');
const licences = [...new Set([...script.matchAll(/licences\/(LICENSE-[a-z]+\.txt)/g)].map(found => found[1]))].sort();
const modules = readdirSync(join(tools, '..', 'web')).filter(name => name.endsWith('.mjs')).sort();
const lines = (names, width = 72) => {
  const out = [];
  let line = '';
  for (const name of names) {
    if (line && line.length + 1 + name.length > width) { out.push(line); line = name; }
    else line = line ? `${line} ${name}` : name;
  }
  if (line) out.push(line);
  return out.map(text => `    ${text}`).join('\n');
};
const libraries = ['core.wasm', ...engine[1].split(' ').filter(name => name.endsWith('.wasm'))];
const theirs = engine[1].split(' ').filter(name => name.endsWith('.mjs'));
console.log(`the libraries (${libraries.length}):\n${lines(libraries)}`);
console.log(`what holds the engine and the language server for a page, from dazzle (${theirs.length}):\n${lines(theirs)}`);
console.log(`the modules of dazy (${modules.length}):\n${lines(modules)}`);
console.log(`the licences (${licences.length}):\n${lines(licences)}`);
console.log('and VERSION');
console.log(`in all ${libraries.length + theirs.length + modules.length + licences.length + 1} files, none in a directory`);
