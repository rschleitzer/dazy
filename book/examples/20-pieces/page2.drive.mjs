// The second page (index2.html, page2.mjs) in a browser: the bar the
// handles make, keys set from the pages kept and the whole when the hand
// rests, the Enter key in a heading, a link followed, a refusal said.
import { open, helpers, COMMAND } from './browser.mjs';

const page = await open('index2.html');
try {
  const { where, xml, path } = helpers(page);
  const said = () => page.evaluate('document.getElementById("said").textContent');
  const button = async label => {
    const at = await page.evaluate(`(() => { const b = [...document.querySelectorAll('#bar button')].find(b => b.textContent === ${JSON.stringify(label)}); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    await page.click(at.x, at.y);
  };
  console.log('loaded:', await page.until('typeof dazy === "object" && document.querySelectorAll("canvas").length > 0'));
  console.log('the bar:', (await page.evaluate('[...document.querySelectorAll("#bar button, #bar select")].map(b => b.tagName === "SELECT" ? "[" + b.options[0].textContent + "]" : b.textContent)')).join(' | '));
  console.log('the path:', await page.evaluate('[...document.querySelectorAll("#path button")].map(b => b.textContent).join(" ")'));

  let at = await where('machine');
  await page.click(at.x, at.y, { count: 2 });
  await button('bold');
  console.log('a word selected, the button bold:', await xml('/new .{0,40} on/'), '| pressed:', await page.evaluate('[...document.querySelectorAll("#bar button[aria-pressed=true]")].map(b => b.textContent).join()'), '| the keys are the text\'s:', await page.evaluate('document.activeElement === dazy.view.input'));

  await page.click(at.x, at.y);
  const before = await page.evaluate('({ keys: dazy.editor.keys, settings: dazy.editor.settings })');
  await page.type('abc');
  const typed = await page.evaluate('({ keys: dazy.editor.keys, settings: dazy.editor.settings, loose: dazy.editor.loose })');
  console.log('abc typed:', await xml('/new .{0,48} on/'), `| keys set from the pages kept: ${typed.keys - before.keys}, the whole document set: ${typed.settings - before.settings}, loose: ${typed.loose}`);
  console.log('the hand rests:', await page.until('!dazy.editor.loose', 5000), '| the whole document set:', await page.evaluate('dazy.editor.settings') - before.settings);

  at = await where('Before'); await page.click(at.x, at.y);
  await page.key('End'); await page.key('Enter'); await page.type('New.');
  console.log('the Enter key at the end of a heading, and "New.":', await xml('/<title>Before the move<\\/title><p>[^<]*<\\/p>/'), '|', await path());

  const link = await page.evaluate(`(() => { const op = dazy.editor.description.pages[0].ops.find(op => op[0] === 'link'); const frame = document.querySelector('.dazy-page').getBoundingClientRect(); const k = dazy.view.scale * 96 / 72 / 1000; return { x: frame.left + (op[1] + op[3] / 2) * k, y: frame.top + (op[2] + op[4] / 2) * k }; })()`);
  await page.click(link.x, link.y);
  console.log('a plain click on the reference:', await path());
  await page.click(link.x, link.y, { modifiers: COMMAND });
  console.log('a click with the command key:', await path());

  at = await where('Do not open'); await page.click(at.x, at.y);
  await button('section');
  console.log('the button section in a note:', JSON.stringify(await said()));
  console.log('the console of the page:', page.console.length ? JSON.stringify(page.console) : 'nothing');
} finally { await page.close(); }
