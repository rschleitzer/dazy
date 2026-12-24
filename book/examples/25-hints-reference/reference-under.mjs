// DocBook's hints (docbook.ed of the outfit for DocBook, docbook/) laid
// under a book whose document type says nothing itself: read leniently,
// held against DocBook as the outfit's document type declares it -- the
// handles they make, and the roles that are no marks and no paragraphs.
import { text_of, core_of, dazy_files, DECLARATION } from './lab.mjs';
import { hints_of, lines_of } from './hints.mjs';

const book = '<?xml version="1.0"?>\n<!DOCTYPE book SYSTEM "docbook/dazy.dtd">\n<book><title>A book</title><chapter><title>A chapter</title><para>A paragraph.</para></chapter></book>\n';
const core = core_of(dazy_files({ 'book.xml': book }));
console.log('opened:', (await core.open('book.xml', { declaration: DECLARATION })).status, '| hints of the document type itself:', (await core.hints()).length);
const hints = await hints_of(core, { under: lines_of(text_of('docbook/docbook.ed')) });
console.log(`its own: ${hints.own} | errors ${hints.errors.length}, warnings ${hints.warnings.length}, passed over ${hints.passed}`);
console.log('left:');
for (const line of hints.left) console.log('  ' + line);
for (const name of ['table', 'entries', 'references', 'atomic', 'unless_shown', 'blocks', 'enter']) console.log(`"${name}": ${JSON.stringify(hints.handles[name])}`);
console.log('the roles that are no marks and no paragraphs:');
const said = r => `${r.context ? `${r.element} in ${r.context}` : r.element}${['columns', 'around', 'width', 'name', 'align', 'src'].filter(of => r[of]).map(of => ` ${of}="${r[of]}"`).join('')}`;
for (const role of ['footnote', 'reference', 'caption', 'list-terms', 'term', 'definition', 'note', 'table', 'table-head', 'table-foot', 'row', 'cell', 'column', 'image', 'meta', 'title-page'])
  console.log(`  ${role}: ${hints.roles.filter(r => r.role === role).map(said).join(', ')}`);
