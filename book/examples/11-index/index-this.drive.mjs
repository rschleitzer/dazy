// "terms" and "index this", in the application: the book of tide tables
// with the copy of the outfit, opened in a browser without a window. The
// switch shows the index terms where they stand and hides them again;
// then four terms are made with the keys -- a word typed over, an entry
// the book already has taken from those offered, two paragraphs as a
// range, and a name of the text taken along with its markup.
import { application, open, helpers, COMMAND } from './browser.mjs';
import { mkdtempSync, copyFileSync, readFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = mkdtempSync(join(tmpdir(), 'dazy-book-index-'));
execFileSync('python3', [process.env.DAZY_OUTFIT, join(directory, 'docbook')]);
copyFileSync(new URL('tides/tides.xml', import.meta.url), join(directory, 'tides.xml'));
const before = readFileSync(join(directory, 'tides.xml'), 'utf8');
const ALT_SHIFT = 9, SHIFT = 8;
const app = await application(directory);
const page = await open(app.url, { width: 1500, height: 950 });
try {
  const { seen, xml } = helpers(page);
  await page.until('typeof dazy === "object" && dazy.editor && dazy.index && document.querySelectorAll(".dazy-page").length > 0');
  const said = () => page.evaluate('document.getElementById("state").textContent');
  // the card: its heading, a field by its name, what it offers
  const card = () => page.evaluate(`(() => {
    const card = document.querySelector('.dazy-index-card');
    if (!card) return null;
    const field = name => card.querySelector('input[aria-label="' + name + '"]')?.value ?? null;
    const choice = name => { const s = card.querySelector('select[aria-label="' + name + '"]'); return s ? s.options[s.selectedIndex].textContent : null; };
    return { heading: card.querySelector('h4').textContent, primary: field('primary'), marked: choice('primary, marked up as'), stands: choice('Where the term stands'),
      offers: [...card.querySelectorAll('.offers button')].map(b => (b.classList.contains('marked') ? '[' : '') + b.querySelector('span').textContent + ' (' + b.querySelector('small').textContent + ')' + (b.classList.contains('marked') ? ']' : '')) };
  })()`);
  // the lines of the text that show an index term, as the pages have them
  const shown = () => page.evaluate(`(() => {
    const out = [];
    for (const page of dazy.editor.description.pages) for (const line of page.lines) {
      const text = line[5].map(run => run[2] < 0 ? ' ' : page.ops[run[2]][6].slice(run[3], run[3] + run[4])).join('');
      if (text.includes('\\u2039')) out.push(text.length > 60 ? text.slice(0, 60) + ' ...' : text);
    }
    return out;
  })()`);
  const index_this = async () => { await page.key('x', ALT_SHIFT); await page.sleep(400); return card(); };

  // ---- the switch ----
  console.log('the buttons of the index:', await page.evaluate('["index-button", "term-button", "terms-button"].map(id => document.getElementById(id)).filter(b => !b.hidden).map(b => b.textContent).join(" | ")'));
  console.log('lines that show an index term:', (await shown()).length);
  await page.key('i', ALT_SHIFT);
  await page.until('document.getElementById("terms-button").getAttribute("aria-pressed") === "true"');
  console.log('Alt+Shift+I:', await said());
  for (const line of await shown()) console.log('   ', line);
  console.log('    handed to the engine beside the stylesheet:', await page.evaluate('dazy.editor.more.join(" ")'));
  await page.key('i', ALT_SHIFT);
  await page.until('document.getElementById("terms-button").getAttribute("aria-pressed") === "false"');
  console.log('Alt+Shift+I again:', await said());
  console.log('lines that show an index term:', (await shown()).length, '| the document changed:', await page.evaluate('!document.getElementById("save").disabled'));

  // ---- a word, typed over ----
  let at = await seen('harbour');
  await page.click(at.x, at.y);
  let c = await index_this();
  console.log(`\nthe caret in "harbour", Alt+Shift+X: the card "${c.heading}", its primary "${c.primary}"`);
  await page.type('harbour office');
  await page.key('Enter');
  console.log('"harbour office" typed over it, Enter:', await said());
  console.log('   ', await xml('/The <indexterm>.*?each port\\./'));

  // ---- an entry the book has ----
  at = await seen('table.');
  await page.click(at.x, at.y);
  c = await index_this();
  console.log(`\nthe caret in "table" at the end of "Other Ports", Alt+Shift+X: its primary "${c.primary}"`);
  await page.type('ti');
  c = await card();
  console.log('"ti" typed: the card offers', c.offers.join(' | '));
  await page.key('ArrowDown');
  c = await card();
  console.log('arrow down:', c.offers.join(' | '));
  await page.key('Enter');
  c = await card();
  console.log(`Enter: the primary is "${c.primary}"`);
  await page.key('Enter');
  console.log('Enter again:', await said());
  console.log('   ', await xml('/every time of the.*?<\\/para>/'));

  // ---- a range ----
  await seen('The inner basin', 0);
  const end = await seen('or so.', 1, true);
  at = await seen('The inner basin', 0, true);
  await page.click(at.x, at.y);
  await page.click(end.x, end.y, { modifiers: SHIFT });
  c = await index_this();
  console.log(`\nthe two paragraphs under "Low Water" selected, Alt+Shift+X: its primary "${c.primary}", it stands for "${c.stands}"`);
  await page.type('low water');
  await page.key('Enter');
  console.log('"low water" typed, Enter:', await said());
  console.log('   ', await xml('/<section xml:id="low">.*?<\\/section>/'));
  const terms = () => page.evaluate('dazy.core.named("indexterm").then(found => found.length)');
  const count = await terms();
  // (the key of the commands with Z, and with Shift)
  await page.key('z', COMMAND);
  const back = await terms();
  await page.key('z', COMMAND | SHIFT);
  console.log(`one step: the document has ${count} index terms; taken back with one undo, ${back}; taken again, ${await terms()}`);

  // ---- a name of the text ----
  at = await seen('printed by tides', 0.9);
  await page.click(at.x, at.y);
  c = await index_this();
  console.log(`\nthe caret in the name of the command, Alt+Shift+X: its primary "${c.primary}", marked up as "${c.marked}"`);
  await page.key('End');
  await page.type(' (command)');
  await page.key('Enter');
  console.log('" (command)" typed behind it, Enter:', await said());
  console.log('   ', await xml('/printed by.*?<\\/command>\\./'));

  // ---- the card of a term that is there ----
  await page.key('x', ALT_SHIFT);
  await page.sleep(400);
  console.log('\nAlt+Shift+X where the caret stands now, behind that term:', await page.evaluate(`(() => { const card = document.querySelector('.dazy-index-card'); return '"' + card.querySelector('h4').textContent + '", with the buttons ' + [...card.querySelectorAll('.buttons button')].map(b => b.textContent).join(' | '); })()`));
  await page.key('Escape');

  // ---- saved ----
  await page.evaluate('dazy.save()');
  await page.until('document.getElementById("save").disabled');
  const after = readFileSync(join(directory, 'tides.xml'), 'utf8');
  const rest = after.replace(/<indexterm[^>]*\/>|<indexterm[^>]*>.*?<\/indexterm>/g, ''), was = before.replace(/<indexterm[^>]*\/>|<indexterm[^>]*>.*?<\/indexterm>/g, '');
  console.log(`\nsaved: the file has ${(after.match(/<indexterm/g) ?? []).length} index terms for ${(before.match(/<indexterm/g) ?? []).length}, and without them it is the file it was: ${rest === was}`);
  console.log('the console of the page:', page.console.filter(line => !/^warning: hint:/.test(line)).length ? JSON.stringify(page.console) : 'nothing but the hints no command is made of');
} finally {
  await page.close();
  app.stop();
  try { rmSync(directory, { recursive: true, force: true }); } catch {}
}
