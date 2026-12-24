// A text is found as the page shows it, over the end of a line of its
// file: the harbour guide, whose paragraphs are written in lines of some
// seventy characters -- found, replaced, and what the file is then.
import { dazy, read, flat } from './lab.mjs';

const source = new TextDecoder().decode(read('guide/guide.xml'));
const lines_of = text => text.split('\n').filter(line => /high water|12:31|noon/.test(line));
console.log('the file has:');
for (const line of lines_of(source)) console.log('  ' + line);
const { core, editor } = await dazy('guide.xml', { 'guide.xml': read('guide/guide.xml'), 'plan.svg': read('guide/plan.svg') });
const selected = async () => JSON.stringify((await editor.copy()).replace(/\s+/g, ' '));
const file = async () => new TextDecoder().decode(await core.file_bytes(0));
for (const [text, options] of [['low water at 12:31.', { exact: true }], ['LOW WATER AT 12:31', {}], ['low water at  12:31.', { exact: true }], ['water at12:31', { exact: true }]]) {
  const found = await editor.find(text, options);
  console.log(`find ${JSON.stringify(text)}${options.exact ? '' : ' (capitals ignored)'}: ${found ? 'found, selected ' + await selected() : 'not found'}`);
}
// a word found in an element and the next behind it, over a tag
console.log(`find "with tides": ${await editor.find('with tides', { exact: true }) ? 'found, selected ' + await selected() : 'not found'}`);
// replaced: the line end that was in what is replaced goes with it
await editor.find('low water at 12:31.', { exact: true });
console.log('replaced with "low water at noon.":', (await editor.replace('low water at 12:31.', 'low water at noon.', { exact: true })).replaced);
console.log('the file has then:');
for (const line of lines_of(await file())) console.log('  ' + line);
const other = (a, b) => { const x = a.split('\n'), y = b.split('\n'); return x.filter(line => !y.includes(line)).length; };
console.log('lines of the file that are no longer in it:', other(source, await file()));
// in text that keeps its lines a blank is a blank
console.log(`in the listing, find "west --days": ${await editor.find('west --days', { exact: true }) ? 'found' : 'not found'}; find "west  --days", two blanks: ${await editor.find('west  --days', { exact: true }) ? 'found' : 'not found'}`);
