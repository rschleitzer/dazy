// A parameter for one run, as the engine's command line gives it
// (-V "(define ...)"): the guide on A5, and printed on both sides.
import { dazy_files, set_alone, read } from './lab.mjs';
import { spaced } from './facts.mjs';

const files = dazy_files({ 'guide.xml': read('guide/guide.xml'), 'plan.svg': read('guide/plan.svg') });
const mm = length => Math.round(length / 1000 / 72 * 25.4 * 10) / 10;
for (const given of [[], ['-V', '(define %paper-type% "A5")'], ['-V', '(define %two-side% #t)'], ['-V', '(define %paper-type% "A5")', '-V', '(define %bf-size% 9pt)']]) {
  const { status, said, description } = await set_alone(files, 'guide.xml', undefined, given);
  if (status !== 0) { console.log(given.join(' '), '-- status', status, said); continue; }
  // the page the chapter begins on: its first line is its number
  const page = description.pages.find(page => page.lines.some(line => spaced(page, line).startsWith('The tide')));
  const foot = page.lines[0], text = page.lines.find(line => spaced(page, line).startsWith('The tide'));
  console.log(`${given.length ? given.join(' ') : '(nothing given)'}: ${mm(page.width)} x ${mm(page.height)} mm, the text ${Math.round(page.ops[text[5][0][2]][4] / 10) / 100} pt, `
    + `the number of page ${spaced(page, foot)} ${mm(foot[0])} mm from the left edge${said ? ' -- ' + said : ''}`);
}
