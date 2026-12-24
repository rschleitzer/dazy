// A stylesheet of one's own over the dazy stylesheets (guide/own.dsl):
// what the pages of the guide say then, and the guide edited on them.
import { dazy, read, text_of, flat, path_of } from './lab.mjs';
import { lines } from './facts.mjs';

const guide = { 'guide.xml': read('guide/guide.xml'), 'plan.svg': read('guide/plan.svg') };
const own = text_of('guide/own.dsl');
const { core, editor, opened } = await dazy('guide.xml', { ...guide, 'own.dsl': own }, {}, 'own.dsl');
const description = editor.description, fonts = description.fonts;
console.log(`set by own.dsl: status ${opened.status}, ${description.pages.length} pages`);
const all = lines(description), begins = start => all.find(l => l.text.startsWith(start));
// the faces and sizes of a line's pieces, each once
const faces = l => [...new Set(l.line[5].filter(run => run[2] >= 0).map(run => { const op = l.page.ops[run[2]]; return `${fonts[op[3]].standard} ${op[4] / 1000} pt`; }))].join(', ');
const whose = l => l.line[5].every(run => run[5] < 0) ? "the stylesheet's" : "the document's";
const mm = length => Math.round(length / 1000 / 72 * 25.4 * 10) / 10;
console.log(`the paper: ${mm(description.pages[0].width)} x ${mm(description.pages[0].height)} mm`);
for (const start of ['A table is read', 'Note', 'The west port', 'FROM THE LOG', '12 March', 'The east port'])
  console.log(`"${begins(start).text}" -- ${faces(begins(start))}, ${mm(begins(start).line[0])} mm from the left edge, ${whose(begins(start))}`);

// what the pages name as paragraphs, of the elements of the section
const named = async ({ core, editor: { description } }) => {
  const names = [];
  for (const page of description.pages) for (const mark of page.marks) if (mark[3] === 1) names.push(await core.name(await core.element_node(mark[0])));
  return names.slice(names.lastIndexOf('title')).join(' ');
};
console.log('the paragraphs of the section, as the pages name them:', await named({ core, editor }));

// the entry of the log edited
const line = begins('FROM THE LOG');
await editor.click(line.number - 1, line.line[0] + 20000, line.line[1] + 4000);
console.log('a click on "FROM THE LOG": the caret is in', await path_of(editor));
await editor.find('12:31.', { exact: true }); await editor.step(1);
await editor.enter();
console.log('Enter behind the entry:', await path_of(editor), '|', await editor.caret() === null ? 'no place on the page' : 'a place on the page');
await editor.insert('13 March: fog.');
console.log('typed:', flat(await core.xml()).match(/<sidebar role[^]*?<\/sidebar>/)[0]);
console.log('valid:', await core.valid());

// the same line made in the sidebar's own rule
const wrong = own.replace('(with-mode log-line (process-node-list (current-node)))',
  '(make paragraph font-size: (* %bf-size% 0.8) (literal "FROM THE LOG"))');
if (wrong === own) throw new Error('own.dsl has not the line this check changes');
const other = await dazy('guide.xml', { ...guide, 'own.dsl': wrong }, {}, 'own.dsl');
console.log('with the line made in the rule of the sidebar itself:', await named(other));
