// The stylesheet made for the handbook (handbook/) as the stylesheet of a
// document: what it defines at its head, the pages it makes of a handbook
// whose table has forty rows, and each of its parameters switched.
import { lab, made_for, shown_of, text_of, set_alone, core_of } from './lab.mjs';
import { plain_of } from './plain.mjs';

const { files, made } = await made_for('handbook', 'handbook.xml', 'handbook.dsl');
const text = made.text, lines = text.split('\n');
console.log('the parameters at its head:');
for (const line of lines.slice(lines.findIndex(line => line.startsWith(';; The headings of sections')), lines.indexOf('(define %show-meta% #f)') + 1)) console.log('  ' + line);
console.log('and further down, with what the rules share:');
for (const name of ['%headings%', '%numbered%', '%contents-indent%', '%item-indent%', '%term-indent%', '%note-indent%', '%footnote-size%', '%cell-margin%'])
  console.log('  ' + lines.find(line => line.startsWith(`(define ${name} `)));

// the handbook with a longer table
const rows = Array.from({ length: 40 }, (_, i) => `<row><cell>Shelf ${i + 1}</cell><cell>${(i * 7) % 23 + 4}</cell><cell>texts of the year ${1980 + i}</cell></row>`).join('\n');
const long = text_of('handbook/handbook.xml').replace(/<body>[^]*<\/body>/, `<body>${rows}</body>`);
const held = { ...files, '/work/handbook.xml': new TextEncoder().encode(long) };
// (a line of the contents: its dots as three)
const dotted = line => line.replace(/( \.){5,}/, ' ...');
// What the pages say, a line a page: what stands at its head and its foot
// (lines the engine says are set again, above and under the text), what
// is set again among the text, its first line, and its footnotes.
const top = 70866, bottom = 771024;
function told(description) {
  return description.pages.map((page, n) => {
    const all = shown_of({ ...description, pages: [page] }), again = all.filter(l => l.line[7] === 1);
    const head = again.filter(l => l.line[1] < top).map(l => `"${l.text}"`), foot = again.filter(l => l.line[1] > bottom).map(l => l.text);
    const among = again.filter(l => l.line[1] >= top && l.line[1] <= bottom).map(l => l.text);
    const notes = page.notes?.length ? all.filter(l => l.line[7] !== 1 && l.line[1] >= Math.min(...page.notes.map(note => note[2]))) : [];
    const body = all.filter(l => l.line[7] !== 1 && !notes.includes(l));
    return `page ${n + 1}: at its head ${head.join(' and ') || 'nothing'}, at its foot ${foot.join(' ')}; begins "${dotted(body[0]?.text ?? '')}"`
      + (among.length ? `; set again: ${among.join(' | ')}` : '') + (notes.length ? `; footnotes: ${notes.map(l => `"${l.text}"`).join(' ')}` : '');
  });
}
const whole = await lab(held, 'handbook.xml', 'handbook.dsl', made.hints.handles, { keeps: true });
console.log(`the handbook, its table with forty rows: status ${whole.opened.status}, ${whole.editor.description.pages.length} pages`);
for (const line of told(whole.editor.description)) console.log('  ' + line);
const contents = description => shown_of(description).filter(l => / \. \. \. /.test(l.text)).map(l => dotted(l.text));
console.log('its contents:');
for (const line of contents(whole.editor.description)) console.log('  ' + line);
const foot_row = shown_of(whole.editor.description).filter(l => ['Shelf 40', 'Both'].includes(l.text)).map(l => `${l.text} on page ${whole.editor.description.pages.indexOf(l.page) + 1}`);
console.log('the last row and the foot of the table:', foot_row.join(', '));
// typed into the head of the table: both showings follow
await whole.editor.find('Boxes', { exact: true }); await whole.editor.step(1);
await whole.editor.insert(' held');
console.log('typed into a cell of the head:', shown_of(whole.editor.description).filter(l => l.text.startsWith('Boxes')).map(l => `"${l.text}" on page ${whole.editor.description.pages.indexOf(l.page) + 1}`).join(', '));

// each parameter switched: the same handbook, set by the engine alone
const headings = description => shown_of(description).filter(l => l.faces.startsWith('Helvetica-Bold') && parseFloat(l.faces.split(' ')[1]) > 15 && l.whose !== "the stylesheet's").map(l => l.text);
// (the pages the chapters begin on)
const begun = description => ['Keeping', 'Finding'].map(title => { const l = shown_of(description).find(l => l.line[7] !== 1 && l.faces.startsWith('Helvetica-Bold') && l.text.replace(/^\d+ /, '') === title); return `${title} on page ${description.pages.indexOf(l.page) + 1}`; }).join(', ');
async function switched(changes, say) {
  let sheet = text;
  for (const [from, to] of changes) {
    if (!sheet.includes(`(define ${from})`)) throw new Error(`the stylesheet has no (define ${from})`);
    sheet = sheet.replace(`(define ${from})`, `(define ${to})`);
  }
  const set = await set_alone({ ...held, '/work/switched.dsl': new TextEncoder().encode(sheet) }, 'handbook.xml', 'switched.dsl', [], 'xml.dcl');
  if (set.status !== 0 || set.said) throw new Error(`${changes}: ${set.said}`);
  console.log(changes.map(([, to]) => `(define ${to})`).join(' '));
  console.log(`  ${set.description.pages.length} pages; ${say(set.description)}`);
}
console.log('-- each switched');
await switched([['%heading-numbers% #t', '%heading-numbers% #f']], d => `the headings: ${headings(d).slice(1, 4).join(' | ')}; the contents begin: ${contents(d).slice(0, 2).join(' | ')}`);
await switched([['%contents-depth% 2', '%contents-depth% 0']], d => `lines of contents: ${contents(d).length}; the chapters begin: ${begun(d)}`);
await switched([['%contents-depth% 2', '%contents-depth% 1']], d => `lines of contents: ${contents(d).length}`);
await switched([['%contents-depth% 2', '%contents-depth% 1'], ['%contents-from% 3', '%contents-from% 2']], d => `the contents: ${contents(d).join(' | ')}`);
await switched([['%contents-title% "Contents"', '%contents-title% "In this handbook"']], d => `page 2 begins "${told(d)[1].split('begins "')[1].split('"')[0]}"`);
await switched([[`%chapters% '("chapter")`, `%chapters% '()`]], d => `the chapters begin: ${begun(d)}; ${told(d)[2].split(';')[0]}`);
await switched([[`%numbered% '("handbook" "chapter" "section")`, `%numbered% '("handbook" "chapter")`], ['%contents-from% 3', '%contents-from% 2']], d => `the headings: ${headings(d).slice(1, 4).join(' | ')}; the contents: ${contents(d).join(' | ')}`);
await switched([['%show-meta% #f', '%show-meta% #t']], d => `page 2 begins ${shown_of({ ...d, pages: [d.pages[1]] }).filter(l => l.line[7] !== 1).slice(0, 3).map(l => `"${l.text}"`).join(' ')}; in the first chapter: "${shown_of(d).find(l => /store/.test(l.text)).text.slice(0, 32)}"`);

// a chapter whose title the document type gives a level is no chapter
// until %chapters% names it
console.log('-- the title of a chapter hinted as a heading of the first level');
const levelled = text_of('handbook/handbook.ed').replace('<?ed element="title" context="section"', '<?ed element="title" context="chapter" role="heading" level="1"?>\n<?ed element="title" context="section"');
const other = { ...held, '/work/handbook.ed': new TextEncoder().encode(levelled) };
const core = core_of(other);
await core.open('handbook.xml', { declaration: 'xml.dcl' });
const flat = (await plain_of(core)).text;
for (const line of flat.split('\n').filter(line => /^\(define %chapters%|^\(element \((chapter|section) title\)/.test(line))) console.log('  ' + line);
for (const [what, sheet] of [['as it is made', flat], ['with the chapter named there', flat.replace(`(define %chapters% '())`, `(define %chapters% '("chapter"))`)]]) {
  const set = await set_alone({ ...other, '/work/flat.dsl': new TextEncoder().encode(sheet) }, 'handbook.xml', 'flat.dsl', [], 'xml.dcl');
  console.log(`  ${what}: ${set.said || `${set.description.pages.length} pages; the chapters begin: ${begun(set.description)}`}`);
}
