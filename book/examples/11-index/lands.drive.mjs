// A click on a page number of the index, in the application: the book of
// tide tables with the four terms of "index this", opened in a browser
// without a window. The number of a page is a link the stylesheet made,
// and a plain click on it lands where the term stands: before the word
// it is for -- and, with the terms shown, in the term.
import { application, open, helpers } from './browser.mjs';
import { indexed } from './tides.mjs';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = mkdtempSync(join(tmpdir(), 'dazy-book-lands-'));
execFileSync('python3', [process.env.DAZY_OUTFIT, join(directory, 'docbook')]);
writeFileSync(join(directory, 'tides.xml'), indexed());
const app = await application(directory);
const page = await open(app.url, { width: 1500, height: 950 });
try {
  const { path } = helpers(page);
  await page.until('typeof dazy === "object" && dazy.editor && dazy.index && document.querySelectorAll(".dazy-page").length > 0');
  // the lines of the last page that end in a link, each with the middle
  // of its link in the window (the page brought into sight)
  const numbers = () => page.evaluate(`(async () => {
    const pages = dazy.editor.description.pages, n = pages.length - 1, last = pages[n];
    const sheet = document.querySelectorAll('.dazy-page')[n];
    sheet.scrollIntoView({ block: 'start' });
    await new Promise(done => setTimeout(done, 300));
    const frame = sheet.getBoundingClientRect(), k = dazy.view.scale * 96 / 72 / 1000;
    const text = line => line[5].map(run => run[2] < 0 ? ' ' : last.ops[run[2]][6].slice(run[3], run[3] + run[4])).join('');
    const out = [];
    for (const link of last.ops.filter(op => op[0] === 'link')) {
      const line = last.lines.find(l => l[1] <= link[2] + link[4] / 2 && l[1] + l[3] >= link[2] + link[4] / 2 && l[0] <= link[1] && l[0] + l[2] >= link[1]);
      out.push({ line: line ? text(line) : '', x: frame.left + (link[1] + link[3] / 2) * k, y: frame.top + (link[2] + link[4] / 2) * k });
    }
    return { page: n + 1, of: pages.length, out };
  })()`);
  // where the caret is: its page, and what the line says from it on
  const caret = () => page.evaluate(`(async () => {
    const c = await dazy.editor.caret(), pg = dazy.editor.description.pages[c.page];
    const line = pg.lines.find(l => l[1] <= c.top + 100 && l[1] + l[3] >= c.top + c.height - 100 && l[0] <= c.x + 300 && l[0] + l[2] >= c.x - 300);
    const behind = line ? line[5].filter(run => run[0] >= c.x - 300).map(run => run[2] < 0 ? ' ' : pg.ops[run[2]][6].slice(run[3], run[3] + run[4])).join('') : '';
    return 'on page ' + (c.page + 1) + ', before "' + behind.slice(0, 24).trim() + '"';
  })()`);
  let index = await numbers();
  console.log(`the index is page ${index.page} of ${index.of}; its lines with the number of a page:`);
  console.log('    ' + index.out.map(number => number.line.trim()).join(' | '));
  for (const line of ['harbour office', 'low water', 'tides (command)']) {
    index = await numbers();
    const number = index.out.find(number => number.line.trim().startsWith(line));
    await page.click(number.x, number.y);
    console.log(`a click on the number behind "${line}": the caret is ${await caret()}, in ${await path()}`);
  }
  // with the terms shown, the link goes into the term
  await page.key('i', 9);
  await page.until('document.getElementById("terms-button").getAttribute("aria-pressed") === "true"');
  index = await numbers();
  const number = index.out.find(number => number.line.trim().startsWith('harbour office'));
  await page.click(number.x, number.y);
  console.log(`with the terms shown, the index is page ${index.page} of ${index.of}, and a click on the number behind "harbour office": the caret is ${await caret()}, in ${await path()}`);
  // a click on the word of the line: the text of the term, shown again
  await page.key('i', 9);
  await page.until('document.getElementById("terms-button").getAttribute("aria-pressed") === "false"');
  console.log('the console of the page:', page.console.filter(line => !/^warning: hint:/.test(line)).length ? JSON.stringify(page.console) : 'nothing but the hints no command is made of');
} finally {
  await page.close();
  app.stop();
  try { rmSync(directory, { recursive: true, force: true }); } catch {}
}
