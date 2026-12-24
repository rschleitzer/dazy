// The examples of the hints' reference for the roles that are no marks and
// no paragraphs, and for what is said of a table, a column and a cell --
// each read against the handbook's document type (handbook/handbook.dtd,
// without its own hints), and every error of theirs, one hint each.
import { text_of, core_of, files_of } from './lab.mjs';
import { hints_of, lines_of, ROLES } from './hints.mjs';
import { show, read } from './reference.mjs';

const DOCUMENTS = { handbook: ['handbook', 'handbook.dtd', '<handbook><front><title>t</title></front><chapter><title>t</title></chapter></handbook>'] };
const dtd = text_of('handbook/handbook.dtd').replace(/<!ENTITY % ed [^\n]*\n/, '');
const files = () => ({ ...files_of('handbook'), '/work/handbook.dtd': new TextEncoder().encode(dtd) });
const against = (label, hints) => show(label, 'handbook', hints, DOCUMENTS, files());

// what the vocabulary has, as web/hints.mjs says it
const source = text_of('hints.mjs');
const listed = name => [...new RegExp(`const ${name} = \\[([^\\]]*)\\]`).exec(source)[1].matchAll(/'([^']+)'/g)].map(found => found[1]);
console.log('-- the vocabulary');
console.log(`names (${listed('NAMES').length}): ${listed('NAMES').join(' ')}`);
console.log(`roles in a line (${ROLES.inline.length}): ${ROLES.inline.join(' ')}`);
console.log(`  of them no marks (${listed('NO_MARKS').length}): ${listed('NO_MARKS').join(' ')}`);
console.log(`roles of paragraphs and around them (${ROLES.block.length}): ${ROLES.block.join(' ')}`);

console.log('-- the examples');
await against('a footnote', '<?ed element="fn" role="footnote"?>');
await against('a reference', '<?ed element="see" role="reference"?>');
await against('a caption', '<?ed element="p" role="paragraph"?>\n<?ed element="caption" role="caption"?>');
await against('terms', '<?ed element="terms" role="list-terms"?>\n<?ed element="term" role="term"?>\n<?ed element="def" role="definition"?>');
await against('two remarks', '<?ed element="note" role="note"?>\n<?ed element="warning" role="note"?>');
await against('a table whose rows stand in a body', '<?ed element="grid" role="table"?>\n<?ed element="row" role="row"?>\n<?ed element="cell" role="cell"?>');
await against('... with a head and a foot', '<?ed element="grid" role="table"?>\n<?ed element="head" role="table-head"?>\n<?ed element="foot" role="table-foot"?>\n<?ed element="row" role="row"?>\n<?ed element="cell" role="cell"?>');
await against('... its columns counted, and an element around it', '<?ed element="grid" role="table" columns="cols" around="table"?>\n<?ed element="row" role="row"?>\n<?ed element="cell" role="cell"?>');
await against('... and its columns described', '<?ed element="grid" role="table"?>\n<?ed element="col" role="column" width="width" name="name" align="align"?>\n<?ed element="row" role="row"?>\n<?ed element="cell" role="cell" align="align"?>');
await against('said about the document, in a line and among the chapters', '<?ed element="ix" role="meta"?>\n<?ed element="keywords" role="meta"?>');
await against('a title page', '<?ed element="front" role="title-page"?>');
await against('a title page in one element alone', '<?ed element="front" context="handbook" role="title-page"?>');
await against('a list of terms whose terms are its children', '<?ed element="entry" role="list-terms"?>\n<?ed element="term" role="term"?>\n<?ed element="def" role="definition"?>');
await against('a table told by an attribute', '<?ed element="grid" attr="cols" value="2" role="table"?>\n<?ed element="row" role="row"?>\n<?ed element="cell" role="cell"?>');
await against('a table whose rows stand deeper', '<?ed element="table" role="table"?>\n<?ed element="row" role="row"?>\n<?ed element="cell" role="cell"?>');

console.log('-- the errors, one hint each');
const wrong = [
  '<?ed element="p" role="paragraph" columns="cols"?>', '<?ed element="p" role="paragraph" around="chapter"?>', '<?ed element="grid" role="table" width="cols"?>',
  '<?ed element="grid" role="table" name="cols"?>', '<?ed element="row" role="row" align="align"?>',
  '<?ed element="grid" role="table" columns="zebra"?>', '<?ed element="col" role="column" width="zebra"?>', '<?ed element="col" role="column" name="zebra"?>', '<?ed element="cell" role="cell" align="zebra"?>',
  '<?ed element="grid" role="table" around="zebra"?>', '<?ed element="grid" role="table" around="chapter"?>',
  '<?ed element="cell" role="column"?>', '<?ed element="col" attr="align" value="left" role="column"?>',
  '<?ed element="col" role="reference"?>', '<?ed element="em" role="reference"?>',
  '<?ed element="table" role="caption"?>', '<?ed element="entry" role="term"?>',
  '<?ed element="see" role="footnote"?>', '<?ed element="see" role="note"?>', '<?ed element="col" role="definition"?>', '<?ed element="col" role="title-page"?>',
  '<?ed element="cell" attr="align" value="left" role="footnote"?>', '<?ed element="cell" attr="align" value="left" role="list-terms"?>', '<?ed element="cell" attr="align" value="left" role="title-page"?>',
  '<?ed element="cell" attr="align" value="left" role="table-head"?>', '<?ed element="cell" attr="align" value="left" role="table-foot"?>',
  '<?ed element="col" tip="x" width="width"?>', '<?ed attlist="col" attr="width" tip="x" align="align"?>',
];
for (const hint of wrong) {
  const got = await read('handbook', hint, DOCUMENTS, files());
  console.log(`${hint}\n   ${[...got.errors, ...got.warnings.map(line => 'warning: ' + line)].map(line => line.replace(hint + ': ', '')).join(' | ')}`);
}
console.log('-- what the roles need of each other');
await against('a head without a row', '<?ed element="head" role="table-head"?>');
await against('a foot without a row', '<?ed element="foot" role="table-foot"?>');
await against('a list of terms without a term', '<?ed element="terms" role="list-terms"?>\n<?ed element="def" role="definition"?>');

console.log('-- laid under a document type, leniently');
// (hints written for more than one document type: an attribute and an
// element this one has not are passed over, and the roles stay)
const under = lines_of('<?ed element="grid" role="table" columns="cols" around="frame"?>\n<?ed element="col" role="column" width="width" name="colname"?>\n<?ed element="row" role="row"?>\n<?ed element="cell" role="cell" align="align"?>\n<?ed element="aside" role="note"?>');
const core = core_of({ ...files(), '/work/doc.xml': new TextEncoder().encode(`<?xml version="1.0"?>\n<!DOCTYPE handbook SYSTEM "handbook.dtd">\n${DOCUMENTS.handbook[2]}\n`) });
await core.open('doc.xml', { declaration: 'xml.dcl' });
const laid = await hints_of(core, { under });
console.log(`its own: ${laid.own} | errors ${laid.errors.length}, warnings ${laid.warnings.length}, passed over ${laid.passed} | ${JSON.stringify(laid.handles)}`);
console.log('the column:', JSON.stringify(laid.roles.find(r => r.role === 'column')));
