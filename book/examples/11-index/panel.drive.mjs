// The index beside the pages, in the application: the book of tide
// tables after a first pass -- the four terms of "index this", and one of
// another hand -- opened in a browser without a window. The panel shows
// the index as it will be filed and counts what is to look at; three
// commands of its lines mend that, each one step of the history; then
// the box, and the places of a line gone to.
import { application, open, helpers, COMMAND } from './browser.mjs';
import { first_pass } from './tides.mjs';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = mkdtempSync(join(tmpdir(), 'dazy-book-panel-'));
execFileSync('python3', [process.env.DAZY_OUTFIT, join(directory, 'docbook')]);
writeFileSync(join(directory, 'tides.xml'), first_pass());
const app = await application(directory);
const page = await open(app.url, { width: 1500, height: 950 });
try {
  const { path } = helpers(page);
  await page.until('typeof dazy === "object" && dazy.editor && dazy.index && document.querySelectorAll(".dazy-page").length > 0');
  // a button by what it says, clicked; the keys of a card
  const press = (within, says) => page.evaluate(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(within + ' button')})].find(b => b.textContent.startsWith(${JSON.stringify(says)})); if (!b) throw new Error('no button ' + ${JSON.stringify(says)}); b.click(); })()`).then(() => page.sleep(400));
  // the panel: the line over its list, the list (what a term marks up
  // between backticks, a line under another further in), the line under it
  const panel = () => page.evaluate(`(() => {
    const p = document.querySelector('#index .dazy-index');
    const text = e => [...e.childNodes].map(n => (n.nodeName === 'CODE' || n.nodeName === 'KBD' ? '\`' + n.textContent + '\`' : n.textContent)).join('');
    const counts = [...p.querySelector('.counts').children].map(c => c.textContent);
    const list = [...p.querySelector('.list').children].map(r => r.classList.contains('row')
      ? (r.classList.contains('l1') ? '  ' : r.classList.contains('l2') ? '    ' : '') + text(r.querySelector('.entry')) + (r.querySelector('.n').textContent ? '  ' + r.querySelector('.n').textContent : '') + (r.querySelector('.wrong') ? '  !' : '')
      : r.classList.contains('why') ? '      -- ' + r.textContent : r.textContent);
    return { counts, list, foot: p.querySelector('.foot').textContent.trim(), buttons: [...p.querySelectorAll('.foot button')].map(b => b.textContent) };
  })()`);
  const menu = text => page.evaluate(`(() => { const row = [...document.querySelectorAll('#index .row')].find(r => r.querySelector('.entry').textContent === ${JSON.stringify(text)}); if (!row) throw new Error('no line ' + ${JSON.stringify(text)}); row.querySelector('.more').click(); })()`).then(() => page.sleep(400));
  const card = () => page.evaluate(`(() => { const c = document.querySelector('.dazy-index-card'); return c ? { heading: c.querySelector('h4')?.textContent ?? '', buttons: [...c.querySelectorAll('button')].filter(b => !b.closest('.offers')).map(b => b.textContent), offers: [...c.querySelectorAll('.offers button')].map(b => b.querySelector('span').textContent + ' (' + b.querySelector('small').textContent + ')'), note: c.querySelector('.note')?.textContent ?? '' } : null; })()`);
  // a field of a card by its name: clicked three times, so what it holds is typed over
  const into = async name => {
    const at = await page.evaluate(`(() => { const r = document.querySelector('.dazy-index-card input[aria-label=${JSON.stringify(name)}]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    await page.click(at.x, at.y, { count: 3 });
  };
  const said = () => page.evaluate('document.getElementById("state").textContent');
  const show = lines => { for (const line of lines) console.log('    ' + line); };

  // ---- the panel ----
  await press('#top', 'index');
  await page.until('document.querySelectorAll("#index .row").length > 0');
  let p = await panel();
  console.log('"index": over the list', p.counts.map(c => `"${c}"`).join(' and the button '));
  show(p.list);

  // ---- what is to look at ----
  await press('#index .counts', '3 to look at');
  p = await panel();
  console.log('\n"3 to look at": those lines alone, each with what is said of it');
  show(p.list);
  await press('#index .counts', '3 to look at');

  // ---- made one with ----
  await menu('Tide tables');
  let c = await card();
  console.log('\nthe three dots at "Tide tables":', c.buttons.join(' | '));
  await press('.dazy-index-card', 'make one with');
  await page.type('tide');
  c = await card();
  console.log(`"make one with …": the card "${c.heading}"; "tide" typed, it offers ${c.offers.join(' | ')}`);
  await page.key('ArrowDown');
  await page.key('Enter');
  await page.key('Enter');
  console.log('arrow down, Enter, Enter:', await said());

  // ---- under another entry ----
  await menu('neap tides');
  await press('.dazy-index-card', 'under another entry');
  await page.type('tides');
  await into('secondary');
  await page.type('neap');
  c = await card();
  console.log(`\nthe three dots at "neap tides", "under another entry …": the card "${c.heading}" -- ${c.note}`);
  await page.key('Enter');
  console.log('primary "tides", secondary "neap", Enter:', await said());
  p = await panel();
  console.log('over the list:', p.counts.map(c => `"${c}"`).join(' and the button '));
  show(p.list);

  // ---- another wording everywhere ----
  await menu('tide tables');
  await press('.dazy-index-card', 'another wording everywhere');
  c = await card();
  console.log(`\nthe three dots at "tide tables", "another wording everywhere …": the card "${c.heading}"`);
  await page.type('tables of the tides');
  await page.key('Enter');
  console.log('"tables of the tides" typed, Enter:', await said());
  const filed = async () => (await panel()).list.filter(line => /tables/.test(line)).map(line => line.trim()).join(' | ');
  console.log('    in the list:', await filed());
  await page.evaluate('dazy.view.input.focus()');
  await page.key('z', COMMAND);
  await page.sleep(600);
  console.log('one undo:', await said());
  console.log('    in the list:', await filed());

  // ---- the box ----
  await page.evaluate('dazy.index.focus()');
  await page.type('ti');
  p = await panel();
  console.log('\n"ti" typed into the box:', p.list.map(line => line.trim()).join(' | '));
  for (let n = 0; n < 4; n++) {
    await page.key('Enter');
    await page.sleep(300);
    p = await panel();
    console.log(`Enter: ${p.foot.replace(new RegExp(`(${p.buttons.join('|')})+$`), '')}${p.buttons.length ? `  [${p.buttons.join('] [')}]` : ''} -- the caret in ${await path()}`);
    if (n === 2) { await page.key('ArrowDown'); console.log('arrow down'); }
  }
  await page.key('Escape');
  p = await panel();
  console.log(`Escape: the list has ${p.list.filter(line => !/^[A-Z]$/.test(line)).length} lines again;`, 'Escape again: the keys are', await (async () => { await page.key('Escape'); return page.evaluate('document.activeElement === dazy.view.input ? "in the text" : "elsewhere"'); })());

  // ---- a range ----
  await page.evaluate(`[...document.querySelectorAll('#index .row .entry')].find(e => e.textContent === 'low water').click()`);
  await page.sleep(500);
  p = await panel();
  console.log(`\na click on "low water": ${p.foot.replace(new RegExp(`(${p.buttons.join('|')})+$`), '')}  [${p.buttons.join('] [')}]`);
  console.log('the console of the page:', page.console.filter(line => !/^warning: hint:/.test(line)).length ? JSON.stringify(page.console) : 'nothing but the hints no command is made of');
} finally {
  await page.close();
  app.stop();
  try { rmSync(directory, { recursive: true, force: true }); } catch {}
}
