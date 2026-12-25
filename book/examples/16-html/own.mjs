// A stylesheet of the book's own over html.dsl, and a style sheet of its
// own for the look: tides/site.dsl and tides/harbour.css beside the book,
// the engine started where the book lies.
import { read } from './lab.mjs';
import { site, command, names, main_of, contents_of } from './html.mjs';

const more = { 'site.dsl': read('tides/site.dsl'), 'harbour.css': read('tides/harbour.css') };
const plainly = await site();
const { status, said, files } = await site([], { sheet: 'site.dsl', more });
console.log(command([], { sheet: 'site.dsl' }));
console.log(`  ${status === 0 && said === '' ? '' : `status ${status} ${said} -- `}written: ${names(files)}`);
const page = files['site/low.html'], was = plainly.files['site/reading.html'];
console.log('the style sheets a page names, in their order:', [...page.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map(m => m[1]).join(', '));
console.log('the heading of the section "Low Water":');
console.log('  with html.dsl:', /<h2[^>]*>.*Low Water<\/h2>/.exec(was)[0], 'in reading.html');
console.log('  with site.dsl:', /<h1[^>]*>.*Low Water<\/h1>/.exec(page)[0], 'in low.html');
console.log('the contents of the first page:', contents_of(files['site/index.html']).map(([text, to]) => `${text} -> ${to}`).join(' | '));
const program = page => /printed by (?:<span[^>]*><\/span>)*(<(b|code) class="command">.*?<\/\2>)/.exec(page)[1];
console.log('the name of the command:');
console.log('  with html.dsl:', program(plainly.files['site/tables-chapter-2.html']));
console.log('  with site.dsl:', program(files['site/tables-chapter-2.html']));
console.log('at the foot of every page:', /<p class="foot-text">.*?<\/p>/.exec(page)[0]);
