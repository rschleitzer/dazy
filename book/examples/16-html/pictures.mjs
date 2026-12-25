// The pictures beside the pages: the harbour guide, whose figure names
// plan.svg beside the document, made pages -- the picture is copied into
// the directory of the pages, byte for byte; with a directory for what
// is copied; not copied, and addressed where the document has it; and a
// picture that is not there, which the engine says.
import { read } from './lab.mjs';
import { site, command, DIR } from './html.mjs';

const plan = read('guide/plan.svg');
const text = new TextDecoder().decode(read('guide/guide.xml'));
const guide = { document: text, name: 'guide.xml', more: { 'plan.svg': plan } };
const same = (a, b) => a !== undefined && a.length === b.length && a.every((byte, n) => byte === b[n]);
const run = async (given, book = guide) => {
  const { status, said, files, bytes } = await site(given, book);
  console.log(command(given, { name: 'guide.xml' }));
  const page = Object.keys(files).find(name => /<img /.test(files[name]));
  const picture = /<img src="([^"]+)"/.exec(files[page])[1];
  // where that address leads, from the page
  const parts = page.split('/').slice(0, -1);
  for (const step of picture.split('/')) { if (step === '..') parts.pop(); else parts.push(step); }
  const there = parts.join('/');
  console.log(`  ${said === '' ? 'the engine said nothing' : 'the engine said: ' + said}`);
  console.log(`  ${page} names the picture "${picture}": that is ${there} of the book's directory`);
  console.log(`  ${bytes[there] ? `written there, ${bytes[there].length} bytes${same(bytes[there], plan) ? ', the bytes of plan.svg' : ', NOT the bytes of plan.svg'}` : there === 'plan.svg' ? 'where the picture lies; nothing was copied' : 'where nothing lies'}`);
  console.log(`  in the directory of the pages: ${Object.keys(files).filter(name => name.startsWith('site/')).map(name => name.slice(5)).sort().join(' ')}`);
};
await run(DIR);
await run([...DIR, '-V', '(define %html-media-dir% "media")']);
await run([...DIR, '-V', '(define %html-copy-media% #f)']);
// (the same book without the picture beside it)
await run(DIR, { document: text, name: 'guide.xml' });
