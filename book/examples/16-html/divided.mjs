// How a book is divided into pages, and how they are named: the book of
// tide tables with a parameter of HTML given for one run -- one page for
// all of it, a page for every section, another name for the first page,
// no search, no style sheet -- and the pages where the engine is started.
import { site, command, names, DIR } from './html.mjs';

for (const more of [
  ['-V', '(define %html-one-page% #t)'],
  ['-V', '(define %html-section-page-depth% 1)'],
  ['-V', '(define %html-root-name% "contents")', '-V', '(define %html-ext% ".htm")'],
  ['-V', '(define %html-search% #f)'],
  ['-V', '(define %html-css-file% #f)', '-V', '(define %html-search% #f)'],
]) {
  const given = [...DIR, ...more];
  const { status, said, files } = await site(given);
  console.log(command(given));
  console.log(`  ${status === 0 && said === '' ? '' : `status ${status} ${said} -- `}written: ${names(files)}`);
}
// the first section on its chapter's page; names in small letters
const later = [];
for (const more of [
  ['-V', '(define %html-section-page-depth% 1)', '-V', '(define %html-first-section-stays% #t)'],
  ['-V', '(define %html-root-name% "Start")', '-V', '(define %html-small-names% #t)'],
]) {
  const given = [...DIR, ...more];
  const { status, said, files } = await site(given);
  later.push(command(given), `  ${status === 0 && said === '' ? '' : `status ${status} ${said} -- `}written: ${names(files)}`);
}
// without a directory named: where the engine is started
for (const from of ['', 'pages']) {
  const { status, said, files } = await site([], { from });
  console.log(`${from ? `$ mkdir ${from} && cd ${from}\n` : ''}${command([], { from })}`);
  console.log(`  ${status === 0 && said === '' ? '' : `status ${status} ${said} -- `}written: ${names(files)}`);
}
// (said last: the chapter shows the lines above by their numbers)
for (const line of later) console.log(line);
