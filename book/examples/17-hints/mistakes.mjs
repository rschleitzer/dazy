// Ten hints with mistakes (mistakes.ed), added to the memo's DTD: what the
// reader says of each.
import { text_of, core_of, files_of } from './lab.mjs';
import { hints_of } from './hints.mjs';

const dtd = text_of('memo/memo.dtd') + '<?ed-version 1?>\n' + text_of('mistakes.ed');
const core = core_of({ ...files_of('memo'), '/work/memo.dtd': new TextEncoder().encode(dtd) });
console.log('opened:', (await core.open('memo.xml', { declaration: 'xml.dcl' })).status);
const hints = await hints_of(core);
console.log('-- errors');
for (const line of hints.errors) console.log(line);
console.log('-- warnings');
for (const line of hints.warnings) console.log(line);
console.log('-- handles');
console.log(JSON.stringify(hints.handles));
