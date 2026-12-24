// The document type changes under an open document, in the application:
// a directory that holds the handbook (handbook/) and no stylesheet. The
// document type is written anew by another hand twice -- once while the
// stylesheet is made and no file, once after it was kept. Real clicks and
// keys, in a browser without a window.
import { application, open, helpers, COMMAND } from './browser.mjs';
import { mkdtempSync, readFileSync, writeFileSync, readdirSync, copyFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = mkdtempSync(join(tmpdir(), 'dazy-book-type-'));
for (const name of ['handbook.dtd', 'handbook.ed', 'handbook.xml']) copyFileSync(new URL('handbook/' + name, import.meta.url), join(directory, name));
const app = await application(directory);
const page = await open(app.url, { width: 1500, height: 950 });
try {
  const { where, xml } = helpers(page);
  const plain = text => (text ?? '').replace(/\s+/g, ' ').trim();
  const line = id => page.evaluate(`(() => { const e = document.getElementById(${JSON.stringify(id)}); return e && !e.hidden ? e.innerText : ''; })()`).then(plain);
  const sheet = () => page.evaluate('dazy.core.files.text("/work/handbook.dsl")');
  const rule = async name => (await sheet()).split('\n').find(l => l.startsWith(`(element ${name} `)) ?? 'none';
  // (another hand writes the document type: an element more in a chapter and a section)
  const declare = (name, content) => {
    const dtd = readFileSync(join(directory, 'handbook.dtd'), 'utf8');
    writeFileSync(join(directory, 'handbook.dtd'), dtd.replaceAll('|table', `|table|${name}`).replace('<!ENTITY % ed', `<!ELEMENT ${name} ${content}>\n<!ENTITY % ed`));
  };
  // (the page looks at its directory every two seconds while it is seen)
  const taken = () => page.until('/taken in from the directory/.test(document.getElementById("state").textContent)', 15000);

  console.log('opened:', await page.until('typeof dazy === "object" && dazy.editor && document.querySelectorAll(".dazy-page").length > 0'));
  console.log('in the directory:', readdirSync(directory).sort().join(', '));
  console.log('under the bar:', (await line('said')).replace(/(: \d+ pages?);.*/, '$1'));
  console.log('in the bar:', await line('made'));
  // something typed and not saved
  const heading = await where('By name');
  await page.click(heading.x, heading.y);
  await page.key('End');
  await page.type(' and number');
  console.log('typed at the end of a heading:', await xml('/<title>By name.*?<\\/title>/'));

  console.log('-- the document type written anew: an element motto');
  declare('motto', '(#PCDATA|em)*');
  console.log('taken in:', await taken(), '|', await line('state'));
  console.log('the rule of the element that came:', await rule('motto'));
  console.log('what was typed:', await xml('/<title>By name.*?<\\/title>/'), '| the catalogue of a chapter has it:', await page.evaluate(`dazy.core.elements_declared().then(all => all.find(e => e.name === 'chapter').holds.includes('motto'))`));

  console.log('-- the stylesheet kept');
  const keep = await page.evaluate(`(() => { const box = [...document.querySelectorAll('#made button')].find(b => /keep the stylesheet/.test(b.textContent)).getBoundingClientRect(); return { x: box.left + 20, y: box.top + box.height / 2 }; })()`);
  await page.click(keep.x, keep.y);
  await page.until('/the stylesheet is the file/.test(document.getElementById("state").textContent)', 10000);
  console.log('said:', await line('state'));
  console.log('in the directory:', readdirSync(directory).filter(name => !name.startsWith('.')).sort().join(', '), '| the file is the stylesheet with the rule for motto:', readFileSync(join(directory, 'handbook.dsl'), 'utf8').includes('(element motto (text-paragraph))'));
  console.log('in the bar:', await line('made') || 'nothing of the stylesheet');

  console.log('-- the document type written once more: an element aside');
  await page.click(heading.x, heading.y);
  declare('aside', '(p+)');
  console.log('taken in:', await taken(), '|', await line('state'));
  console.log('the rule of the element that came:', await rule('aside'));
  console.log('in the bar:', await line('made'));

  console.log('-- saved, and the page loaded again');
  await page.key('s', COMMAND);
  console.log('saved:', await page.until('/saved/.test(document.getElementById("state").textContent)', 5000));
  await page.evaluate('setTimeout(() => location.reload(), 0)');
  await page.sleep(500);
  console.log('opened:', await page.until('typeof dazy === "object" && dazy.editor && document.querySelectorAll(".dazy-page").length > 0'));
  console.log('under the bar:', (await line('said')).replace(/(: \d+ pages?);.*/, '$1'));
  console.log('in the bar:', await line('made'));
  console.log('the console of the page:', page.console.length ? JSON.stringify(page.console) : 'nothing');
} finally {
  await page.close();
  app.stop();
  try { rmSync(directory, { recursive: true, force: true }); } catch {}
}
