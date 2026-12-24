// Twelve hints that use the roles of a table, a reference, a caption, a
// footnote and a list of terms wrongly (misuse.ed), read with the
// handbook's document type in the place of its own hints: what the reader
// says of each.
import { text_of, core_of, files_of } from './lab.mjs';
import { hints_of } from './hints.mjs';

// (the document type without the line that takes its own hints in)
const dtd = text_of('handbook/handbook.dtd').replace(/<!ENTITY % ed [^\n]*\n/, '') + '<?ed-version 1?>\n' + text_of('misuse.ed');
const core = core_of({ ...files_of('handbook'), '/work/handbook.dtd': new TextEncoder().encode(dtd) });
console.log('opened:', (await core.open('handbook.xml', { declaration: 'xml.dcl' })).status);
const hints = await hints_of(core);
console.log('-- errors');
for (const line of hints.errors) console.log(line);
console.log('-- warnings');
for (const line of hints.warnings) console.log(line);
console.log('-- left');
for (const line of hints.left) console.log(line);
console.log('-- handles');
console.log(JSON.stringify(hints.handles));
