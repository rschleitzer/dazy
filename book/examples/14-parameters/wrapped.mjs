// A line of a listing that is longer than the text is wide: the guide
// with a listing of three lines before its section, the second of them
// longer than a line of the page -- where it is broken, the sign at the
// end of what was broken, where the rest begins, and the same with the
// three parameters defined otherwise and with the lines numbered.
import { text_of } from './lab.mjs';
import { guide_with, pages_of, all_lines, mm, pt } from './laid.mjs';

const LONG = 'tides --port west ' + Array.from({ length: 9 }, (_, n) => `--day ${n + 1} --berth ${n + 11}`).join(' ') + ' --done';
const lines_of = (attributes = '') => guide_with(`<programlisting${attributes}>tides --port west\n${LONG}\ntides --port east</programlisting>`);
const param = text_of('docbook/dsssl/param.dsl');
const is = name => new RegExp(`^\\(define ${name.replace(/[%?]/g, '\\$&')} (.+)\\)$`, 'm').exec(param)?.[1];

// the lines of the page the long line of the document became: from the
// line "tides --port west" to the line "tides --port east"
async function shown(define = '', attributes = '') {
  const description = await pages_of(lines_of(attributes), define), all = all_lines(description);
  const first = all.findIndex(l => l.text === 'tides --port west'), last = all.findIndex(l => l.text === 'tides --port east');
  const parts = all.slice(first + 1, last), page = all[first].page;
  // (the width of a character of the listing, and where the text of the page ends)
  const wide = all[first].line[2] / 'tides --port west'.length, right = page.width - all[first].line[0];
  // (what of the line of the document a part holds: all of the part, or all but a sign at its end)
  let at = 0;
  for (const [n, part] of parts.entries()) {
    while (LONG[at] === ' ') at++;
    const whole = LONG.startsWith(part.text, at), signed = !whole && LONG.startsWith(part.text.slice(0, -1), at);
    at += whole ? part.text.length : part.text.length - 1;
    const sign = signed ? `ends with the sign ${part.text.at(-1)}` : !whole ? 'is NOT what the document has there' : n < parts.length - 1 ? 'ends with no sign' : 'ends as the line of the document ends';
    const begins = Math.round((part.line[0] - all[first].line[0]) / wide * 10) / 10;
    const over = part.line[0] + part.line[2] > right + 1000 ? `, and runs ${mm(part.line[0] + part.line[2] - right)} mm over the margin` : '';
    console.log(`    ${n + 1}: "${part.text.length > 44 ? part.text.slice(0, 20) + ' ... ' + part.text.slice(-18) : part.text}" begins ${begins === 0 ? 'where the lines of the listing begin' : `${begins} characters in`}, ${sign}${over}`);
  }
  return parts.length;
}

if (!is('%verbatim-wrap-char%') || !is('%verbatim-wrap-indent%')) console.log('param.dsl does not define %verbatim-wrap-char% and %verbatim-wrap-indent%');
else {
  console.log(`a line of ${LONG.length} characters in a listing; %verbatim-wrap% is ${is('%verbatim-wrap%')}, %verbatim-wrap-char% is ${is('%verbatim-wrap-char%')}, %verbatim-wrap-indent% is ${is('%verbatim-wrap-indent%')}:`);
  await shown();
  console.log('  %verbatim-wrap-char% defined #f:');
  await shown('(define %verbatim-wrap-char% #f)');
  console.log('  %verbatim-wrap-char% defined #\\\\ and %verbatim-wrap-indent% defined 6:');
  await shown('(define %verbatim-wrap-char% #\\\\) (define %verbatim-wrap-indent% 6)');
  console.log('  %verbatim-wrap-indent% defined #f:');
  await shown('(define %verbatim-wrap-indent% #f)');
  console.log('  %verbatim-wrap% defined #f:');
  await shown('(define %verbatim-wrap% #f)');
  console.log('  the same listing with linenumbering="numbered":');
  await shown('', ' linenumbering="numbered"');
}
