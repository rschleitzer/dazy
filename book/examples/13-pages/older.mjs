// What an engine built before the stylesheets asked for blocks kept,
// frames, columns and the rest sets in their place: the stylesheets say
// it themselves, in the README that lies beside them in a copy of the
// outfit (docbook/dsssl/README.md) -- its item "With an older engine",
// printed as it stands there, in lines of the book's width.
import { text_of } from './lab.mjs';

const readme = text_of('docbook/dsssl/README.md').split('\n');
const from = readme.findIndex(line => line.startsWith('- **With an older engine**'));
if (from < 0) console.log('the README of the stylesheets has no item "With an older engine"');
else {
  const item = [];
  for (let n = from; n < readme.length && (n === from || readme[n].startsWith('  ')) && readme[n].trim() !== ''; n++) item.push(readme[n].trim());
  // (the marks of the README's own notation are taken out: heavy, code)
  const words = item.join(' ').replace(/^- /, '').replace(/\*\*/g, '').replace(/`/g, '').replace(/ --, /g, ', ').replace(/ -- /g, ' \u2013 ').split(' ');
  let line = '';
  for (const word of words) {
    if (line !== '' && line.length + 1 + word.length > 76) { console.log(line); line = word; }
    else line = line === '' ? word : line + ' ' + word;
  }
  if (line !== '') console.log(line);
}
