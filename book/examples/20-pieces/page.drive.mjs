// The smallest page (index.html, page.mjs) in a browser: a click, typing,
// a double click, the keys of the marks, undo, the Enter key.
import { open, helpers, COMMAND } from './browser.mjs';

const page = await open('index.html');
try {
  const { where, xml } = helpers(page);
  const said = () => page.evaluate('document.getElementById("said").textContent');
  console.log('loaded:', await page.until('typeof dazy === "object" && document.querySelectorAll("canvas").length > 0'), '| pages drawn:', await page.evaluate('document.querySelectorAll("canvas").length'), '| the line at the top:', await said());
  const at = await where('machine');
  await page.click(at.x, at.y);
  console.log('a click in a paragraph:', await said(), '| the keys are the text\'s:', await page.evaluate('document.activeElement === dazy.view.input'), '| the caret shows:', await page.evaluate('getComputedStyle(document.querySelector(".dazy-caret")).visibility'));
  await page.type('XY');
  console.log('XY typed:', await xml('/new [^ ]* on/'));
  await page.click(at.x, at.y, { count: 2 });
  console.log('a double click selects:', JSON.stringify(await page.evaluate('dazy.editor.copy()')));
  await page.key('b', COMMAND);
  console.log('the key of bold:', await xml('/new .{0,40} on/'));
  await page.key('z', COMMAND);
  console.log('undo:', await xml('/new .{0,40} on/'));
  await page.key('Enter');
  console.log('the Enter key over the selection:', await xml('/new .{0,12}/'), '|', await said());
  await page.evaluate(`dazy.view.run(async () => { await dazy.editor.find('Before the', { exact: true }); await dazy.editor.step(1); })`);
  await page.key('Enter');
  console.log('the Enter key in a heading:', await said());
  console.log('the console of the page:', page.console.length ? JSON.stringify(page.console) : 'nothing');
} finally { await page.close(); }
