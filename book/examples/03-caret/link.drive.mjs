// A link through the clipboard, in the application: a sentence of a web
// page with a link whose text is bold in part is put into a paragraph of
// a book, and the paragraph is copied again. The clipboard is the one
// the view is handed with the events of putting in and of copying, as a
// browser hands it over with Ctrl+V and Ctrl+C; nothing of the machine's
// own clipboard is read or written.
import { application, open, helpers } from './browser.mjs';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = mkdtempSync(join(tmpdir(), 'dazy-book-link-'));
execFileSync('python3', [process.env.DAZY_OUTFIT, join(directory, 'docbook')]);
writeFileSync(join(directory, 'book.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE book PUBLIC "-//dazy//DTD DocBook V5.2.1-Based Variant dazy V1.0//EN" "docbook/dazy.dtd">
<book xmlns="http://docbook.org/ns/docbook" xmlns:xlink="http://www.w3.org/1999/xlink" version="5.2">
  <title>Tide Tables</title>
  <chapter>
    <title>Reading a Table</title>
    <para>Ask first.</para>
  </chapter>
</book>
`);
const HTML = '<p>The <a href="https://harbour.example/office">harbour <b>office</b></a> knows <code>tides --port west</code>.</p>';
const app = await application(directory);
const page = await open(app.url, { width: 1500, height: 950 });
try {
  const { where, xml } = helpers(page);
  await page.until('typeof dazy === "object" && dazy.editor && document.querySelectorAll(".dazy-page").length > 0');
  const paragraph = await where('Ask first.');
  await page.click(paragraph.x, paragraph.y);
  await page.key('End');
  await page.type(' ');
  console.log('put in behind "Ask first." and a blank, as HTML:');
  console.log('   ', HTML);
  await page.evaluate(`(async () => {
    const held = new DataTransfer();
    held.setData('text/html', ${JSON.stringify(HTML)});
    held.setData('text/plain', 'The harbour office knows tides --port west.');
    dazy.view.input.dispatchEvent(new ClipboardEvent('paste', { clipboardData: held, bubbles: true, cancelable: true }));
    await dazy.view.busy;
  })()`);
  await page.sleep(600);
  console.log('the paragraph:');
  console.log('   ', await xml('/<para>Ask first.*?<\\/para>/'));
  // the paragraph selected with three clicks, and copied
  const again = await where('Ask first.');
  await page.click(again.x, again.y, { count: 3 });
  const copied = await page.evaluate(`(async () => {
    await dazy.view.busy;
    const held = new DataTransfer();
    dazy.view.input.dispatchEvent(new ClipboardEvent('copy', { clipboardData: held, bubbles: true, cancelable: true }));
    return { text: held.getData('text/plain'), html: held.getData('text/html') };
  })()`);
  console.log('the paragraph copied, as text:');
  console.log('   ', copied.text);
  console.log('and as HTML:');
  console.log('   ', copied.html);
  console.log('the console of the page:', page.console.filter(line => !/^warning: hint:/.test(line)).length ? JSON.stringify(page.console) : 'nothing but the hints no command is made of');
} finally {
  await page.close();
  app.stop();
  try { rmSync(directory, { recursive: true, force: true }); } catch {}
}
