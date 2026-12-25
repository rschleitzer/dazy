// Where a picture is found from a page: the harbour guide, whose figure
// names plan.svg beside the document, made pages three ways -- into a
// directory the stylesheets are told of, in a directory the engine was
// started in, and there with the way back said.
import { read } from './lab.mjs';
import { site, command, DIR } from './html.mjs';

const guide = { document: new TextDecoder().decode(read('guide/guide.xml')), name: 'guide.xml', more: { 'plan.svg': read('guide/plan.svg') } };
for (const [given, from] of [[DIR, ''], [[], 'site'], [['-V', '(define %html-media-base% "../")'], 'site']]) {
  const { status, said, files } = await site(given, { ...guide, from });
  console.log(`${from ? `$ mkdir ${from} && cd ${from}\n` : ''}${command(given, { name: 'guide.xml', from })}`);
  const page = Object.keys(files).find(name => /<img /.test(files[name]));
  const picture = /<img src="([^"]+)"/.exec(files[page])[1];
  // where that address leads, from the page
  const parts = page.split('/').slice(0, -1);
  for (const step of picture.split('/')) { if (step === '..') parts.pop(); else parts.push(step); }
  console.log(`  ${status === 0 && said === '' ? '' : `status ${status} ${said} -- `}${page} names the picture "${picture}": that is ${parts.join('/')} of the book's directory, where ${parts.join('/') === 'plan.svg' ? 'it lies' : 'nothing lies'}`);
}
