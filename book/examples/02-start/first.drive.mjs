// A first book, as somebody makes it who starts the application for the
// first time: an empty directory, the button that begins a book, a title,
// a heading, two paragraphs, a word made bold, the book saved. Real
// clicks and keys, in a browser without a window.
import { application, open, helpers, COMMAND } from './browser.mjs';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = mkdtempSync(join(tmpdir(), 'dazy-book-first-'));
const app = await application(directory);
const page = await open(app.url, { width: 1500, height: 950 });
try {
  const { where, xml, path } = helpers(page);
  const state = () => page.evaluate('document.getElementById("state").textContent');
  // (the number of the outfit is the tree's: the book names none)
  const plain = text => text.replace(/\s+/g, ' ').replace(/version \d+/g, 'version N').trim();
  await page.until('[...document.querySelectorAll("button")].some(b => /begin a book/.test(b.textContent))');
  console.log('an empty directory:', plain(await page.evaluate('document.getElementById("said").innerText')));
  const begin = await page.evaluate(`(() => { const box = [...document.querySelectorAll('button')].find(b => /begin a book/.test(b.textContent)).getBoundingClientRect(); return { x: box.left + 20, y: box.top + box.height / 2 }; })()`);
  await page.click(begin.x, begin.y);
  console.log('the button pressed, the book opened:', await page.until('typeof dazy === "object" && dazy.editor && document.querySelectorAll(".dazy-page").length > 0'));
  console.log('in the directory:', readdirSync(directory).sort().join(', '), '| in docbook/:', ['dazy.dtd', 'xml.dcl', 'dsssl'].filter(name => readdirSync(join(directory, 'docbook')).includes(name)).join(', '));
  console.log('the path:', await path(), '| pages:', await page.evaluate('dazy.editor.description.pages.length'));
  // the title page is white: a click on it gives the keys to the text
  const sheet = await page.evaluate(`(() => { const box = document.querySelector('.dazy-page').getBoundingClientRect(); return { x: box.left + box.width / 2, y: box.top + 300 }; })()`);
  await page.click(sheet.x, sheet.y);
  console.log('a click on the title page: the keys are the text\'s:', await page.evaluate('document.activeElement === dazy.view.input'), '| the path:', await path());
  await page.type('Tide Tables');
  console.log('typed:', await xml('/<title>.*?<\\/title>/'), '|', await state());
  for (let i = 0; i < 3; i++) await page.key('ArrowRight');
  console.log('the right arrow three times:', await path());
  await page.type('Reading a Table');
  await page.key('Enter');
  console.log('a heading typed, Enter:', await path());
  await page.type('A table is read from the left.');
  await page.key('Enter');
  await page.type('High water comes twice a day.');
  console.log('two paragraphs:', await xml('/<chapter>.*<\\/chapter>/'));
  const word = await where('twice');
  await page.click(word.x, word.y, { count: 2 });
  await page.key('b', COMMAND);
  console.log('a double click on "twice", the key of bold:', await xml('/comes .{0,60}/'));
  await page.key('s', COMMAND);
  await page.until('/saved/.test(document.getElementById("state").textContent)', 5000);
  console.log('the key of saving:', await state());
  console.log('book.xml:');
  console.log(readFileSync(join(directory, 'book.xml'), 'utf8').trimEnd());
  console.log('the console of the page:', page.console.length ? JSON.stringify(page.console) : 'nothing');
} finally {
  await page.close();
  app.stop();
  try { rmSync(directory, { recursive: true, force: true }); } catch {}
}
