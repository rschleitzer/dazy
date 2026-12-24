// A small DocBook book (db/small.xml) set with the dazy stylesheets for
// DocBook: what its pages say, and whose each piece of a line is.
import { dazy, read, as_dazy } from './lab.mjs';
import { spaced } from './facts.mjs';

const { core, editor, opened } = await dazy('small.xml', { 'small.xml': as_dazy(read('db/small.xml')) });
console.log('opened:', opened.status, '| pages:', editor.description.pages.length);
editor.description.pages.forEach((page, number) => {
  console.log(`-- page ${number + 1}: ${page.ops.filter(op => op[0] === 'link').length} links`);
  for (const line of page.lines) {
    // (a place without a text: where a sequence of pages ends)
    if (line[5].length === 0) continue;
    const whose = [...new Set(line[5].map(run => run[5] < 0 ? 'the stylesheet\'s' : 'the document\'s'))].join(' and ');
    console.log(`${spaced(page, line)}   [${whose}${line[7] ? ', set again' : ''}]`);
  }
});
