// Words parted on the pages of the application: a directory with a book,
// the outfit and a stylesheet that switches %hyphenation% on, and the
// program started with a directory of patterns (--hyphenation) -- two
// files this example writes itself, a few patterns each, as parted.mjs
// has them. What the line under the bar says, which words the pages
// part, and the same pages asked for without patterns.
import { application, open } from './browser.mjs';
import { lines } from './facts.mjs';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = mkdtempSync(join(tmpdir(), 'dazy-book-parted-')), patterns = mkdtempSync(join(tmpdir(), 'dazy-book-patterns-'));
execFileSync('python3', [process.env.DAZY_OUTFIT, join(directory, 'docbook')]);
writeFileSync(join(patterns, 'hyph-en.pat.txt'), '% written for this example\nhar1bour\nwa1ter\nr1line\nr1mas\n');
writeFileSync(join(patterns, 'hyph-de.pat.txt'), '% written for this example\nhafen1meis\nwasser1stand\nniedrig1was\n');
const many = words => Array.from({ length: 12 }, () => words).join(' ');
writeFileSync(join(directory, 'book.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE book PUBLIC "-//dazy//DTD DocBook V5.2.1-Based Variant dazy V1.0//EN" "docbook/dazy.dtd">
<book xmlns="http://docbook.org/ns/docbook" version="5.2" xml:lang="en">
  <title>The Harbour Guide</title>
  <chapter>
    <title>Tides</title>
    <para>English ${many('harbourmaster waterline')}</para>
    <para xml:lang="de">Deutsch ${many('Hafenmeister Wasserstand Niedrigwasser')}</para>
    <para xml:lang="fr">Français ${many('capitainerie embarcadère')}</para>
  </chapter>
</book>
`);
writeFileSync(join(directory, 'book.dsl'), `<!DOCTYPE style-sheet PUBLIC "-//James Clark//DTD DSSSL Style Sheet//EN" [
<!ENTITY dazy.dsl SYSTEM "docbook/dsssl/dazy.dsl" CDATA DSSSL>
]>
<style-sheet>
<style-specification use="dazy">
<style-specification-body>
(define %hyphenation% #t)
</style-specification-body>
</style-specification>
<external-specification id="dazy" document="dazy.dsl">
</style-sheet>
`);

// the words parted at the end of a line, paragraph by paragraph
function parted(description) {
  const all = lines(description);
  const starts = ['English', 'Deutsch', 'Français'].map(start => all.findIndex(l => l.text.startsWith(start)));
  return starts.map((from, n) => {
    const of = all.slice(from, starts[n + 1] ?? all.length);
    const words = of.flatMap((l, k) => l.text.endsWith('-') && of[k + 1] ? [l.text.split(' ').at(-1) + of[k + 1].text.split(' ')[0]] : []);
    return words.length === 0 ? 'none' : [...new Set(words)].join(', ');
  });
}
const WHERE = ['in the paragraph of the book\'s language, en', 'in the paragraph that says xml:lang="de"', 'in the paragraph that says xml:lang="fr"'];
async function shown(app, more = '') {
  const page = await open(app.url + more, { width: 1500, height: 950 });
  try {
    await page.until('typeof dazy === "object" && dazy.editor && document.querySelectorAll(".dazy-page").length > 0');
    const said = (await page.evaluate('document.getElementById("said").innerText')).replace(/\s+/g, ' ');
    console.log('  under the bar:', /set by [^:]*/.exec(said)?.[0] ?? '(no stylesheet said)', '|', /words parted[^;]*/.exec(said)?.[0] ?? 'nothing about words parted');
    parted(JSON.parse(await page.evaluate('JSON.stringify(dazy.editor.description)'))).forEach((words, n) => console.log(`    ${WHERE[n]}: ${words}`));
    return page.console.filter(line => !/^warning: hint:/.test(line));
  } finally { await page.close(); }
}

let app = await application(directory, 'book.xml', 'book.dsl', '--hyphenation', patterns);
let console_said = [];
try {
  console.log('dazy --hyphenation <the directory of the two files> <the directory of the book> book.xml book.dsl:');
  console_said.push(...await shown(app));
  console.log('the same program, the address with ?hyphenation=none:');
  console_said.push(...await shown(app, '?hyphenation=none'));
} finally { app.stop(); }
app = await application(directory, 'book.xml', 'book.dsl');
try {
  console.log('dazy <the directory of the book> book.xml book.dsl, no patterns named:');
  console_said.push(...await shown(app));
} finally {
  app.stop();
  for (const made of [directory, patterns]) try { rmSync(made, { recursive: true, force: true }); } catch {}
}
console.log('the console of the pages:', console_said.length ? JSON.stringify(console_said) : 'nothing but the hints no command is made of');
