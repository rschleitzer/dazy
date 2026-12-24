// A small DocBook book (db/small.xml) set with the print stylesheets for
// DocBook: what its pages say, and whose each piece of a line is.
import { docbook, read, said } from './lab.mjs';

const { core, editor, opened } = await docbook('small.xml', { 'small.xml': read('db/small.xml') });
console.log('opened:', opened.status, '| pages:', editor.description.pages.length);
editor.description.pages.forEach((page, number) => {
  console.log(`-- page ${number + 1}: ${page.ops.filter(op => op[0] === 'link').length} links`);
  for (const line of page.lines) {
    const whose = [...new Set(line[5].map(run => run[5] < 0 ? 'the stylesheet\'s' : 'the document\'s'))].join(' and ');
    console.log(`${said(page, line).replace(/\.{5,}/, ' ... ')}   [${whose}${line[7] ? ', set again' : ''}]`);
  }
});
