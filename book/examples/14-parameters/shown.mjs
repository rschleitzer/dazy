// What a switch of the stylesheets shows and hides: the title of a figure
// under it or over it, a remark, an annotation, an index term, the
// address of a link. Each is asked as param.dsl has it and defined the
// other way in a stylesheet over the dazy stylesheets -- and whether the
// caret has a place in what a switch took from the page.
import { dazy, dazy_files, set_alone, read, text_of, over, node_of, path_of } from './lab.mjs';
import { lines } from './facts.mjs';
import { feet } from './laid.mjs';

const guide = { 'guide.xml': read('guide/guide.xml'), 'plan.svg': read('guide/plan.svg') };
const param = text_of('docbook/dsssl/param.dsl');
async function pages(define) {
  const { status, said, description } = await set_alone(dazy_files({ ...guide, 'over.dsl': over(define) }), 'guide.xml', 'over.dsl');
  if (status !== 0 || said !== '') throw new Error(`not set with ${define}: ${said}`);
  return description;
}
const has = (description, text) => lines(description).some(l => l.text.includes(text));
const SWITCHES = [
  ['%figure-title-after%', description => {
    const title = lines(description).find(l => l.text.endsWith('The harbour at low water') && l.text.startsWith('Figure'));
    const picture = title.page.ops.find(op => op[0] === 'circle');
    return `the title of the figure stands ${title.line[1] > picture[2] ? 'under' : 'over'} the picture`;
  }],
  ['%show-comments%', description => `the remark is ${has(description, 'check the hours') ? '' : 'not '}on the page`],
  ['%show-annotations%', description => `the annotation is ${has(description, 'Say where the hours are from.') ? '' : 'not '}on the page`],
  ['%show-indexterms%', description => {
    const line = lines(description).find(l => l.text.startsWith('The tide'));
    return `the paragraph begins "${line.text.slice(0, line.text.indexOf(' in '))}": the index term is ${/tides/.test(line.text.slice(0, 30)) ? '' : 'not '}on the page`;
  }],
  ['%show-ulinks%', description => `the link reads "${/the quay( \([^)]*\))?/.exec(lines(description).map(l => l.text).join(' '))[0]}"`],
];
for (const [name, told] of SWITCHES) {
  const is = new RegExp(`^\\(define ${name} (#[tf])\\)`, 'm').exec(param)?.[1];
  if (!is) { console.log(`${name}: param.dsl does not define it`); continue; }
  const other = is === '#t' ? '#f' : '#t';
  console.log(`${name} is ${is}: ${told(await pages(''))}`);
  console.log(`    defined ${other}: ${told(await pages(`(define ${name} ${other})`))}`);
}

// what a switch took from the page is still in the document: the caret
// in it, and a character typed there
for (const [name, element] of [['%show-comments%', 'remark'], ['%show-annotations%', 'annotation'], ['%show-indexterms%', 'primary']]) {
  for (const value of ['#t', '#f']) {
    const { core, editor } = await dazy('guide.xml', { ...guide, 'over.dsl': over(`(define ${name} ${value})`) }, {}, 'over.dsl');
    // (the annotation's text is in its paragraph, the third of the document: the footnote's is the second)
    await editor.go_to(await node_of(core, element === 'annotation' ? 'para' : element, element === 'annotation' ? 2 : 0));
    const before = await editor.caret();
    await editor.insert('X');
    const after = await editor.caret(), kept = /<(remark|primary|para)>X/.test(await core.xml());
    console.log(`${name} ${value}: the caret in the ${element === 'primary' ? 'index term' : element} ${before === null ? 'has no place on a page' : `stands on page ${feet(editor.description)[before.page]}`}; `
      + `a character typed there is ${kept ? '' : 'NOT '}in the document, and ${before === null ? 'nothing shows it' : `the caret ${after && after.x > before.x ? 'moves on behind it' : 'stays where it was'}`}`);
  }
}

// an index term is a whole only while the pages show nothing of it: the
// editor asked as the application asks it after every setting
for (const value of ['#f', '#t']) {
  const { core, editor } = await dazy('guide.xml', { ...guide, 'over.dsl': over(`(define %show-indexterms% ${value})`) }, {}, 'over.dsl');
  const shown = await editor.shows('indexterm'), whole = (await editor.whole_unless_shown(['indexterm'])).includes('indexterm');
  await editor.find('The tide', { exact: true }); await editor.step(1);
  await editor.step(1); await editor.step(1);
  const stepped = (await path_of(editor)).replace('book > chapter > ', '');
  await editor.go_to(await node_of(core, 'primary', 0));
  const taken = await editor.element_selected();
  let sent = `the index term is selected as a whole`;
  if (!taken) { await editor.insert('X'); sent = `the caret is in ${(await path_of(editor)).replace('book > chapter > ', '')}, and a character typed there is ${/<primary>X?tidesX?<\/primary>/.exec(await core.xml())?.[0].includes('X') ? 'in the index term' : 'NOT in it'}`; }
  console.log(`%show-indexterms% ${value}, the editor asked: the pages ${shown ? 'show the index term' : 'show nothing of the index term'} where it stands, and it is ${whole ? 'a whole' : 'text like any other'}; `
    + `two steps from before it end in ${stepped}; sent into it, ${sent}`);
}
