// The examples of the hints' reference that are about DocBook, read
// against DocBook 5.0's own document type.
import { docbook_files } from './lab.mjs';
import { show } from './reference.mjs';

const DOCUMENTS = { docbook: ['', 'docbook.dtd', '<book><title>t</title><chapter><title>t</title><para>p</para></chapter></book>'] };
const files = () => { const all = docbook_files(); for (const path of Object.keys(all)) if (path.startsWith('/work/dsssl-stylesheets/')) delete all[path]; return all; };
const against = (label, hints) => show(label, 'docbook', hints, DOCUMENTS, files());

await against('a tip', '<?ed element="note" tip="A remark, set apart from the text"?>');
await against('tips', `<?ed element="note" tip="Something beside the matter that the reader may pass over; what he must not miss is important, what may do harm warning"?>
<?ed element="title" tip="The heading of what it is the first element of"?>
<?ed element="title" context="figure" tip="The caption of the figure"?>
<?ed attlist="orderedlist" attr="numeration" tip="What the items are counted with"?>
<?ed attlist="orderedlist" attr="numeration" value="loweralpha" tip="a, b, c"?>`);
await against('several values for a role', `<?ed element="emphasis" role="italic"?>\n<?ed element="emphasis" attr="role" value="strong" role="bold"?>\n<?ed element="emphasis" attr="role" value="bold" role="bold"?>`);
await against('lists', `<?ed element="para" role="paragraph"?>\n<?ed element="itemizedlist" role="list-unordered"?>\n<?ed element="orderedlist" role="list-ordered"?>\n<?ed element="listitem" role="list-item"?>`);
await against('headings by number', `<?ed element="title" context="sect1" role="heading" level="1"?>\n<?ed element="title" context="sect2" role="heading" level="2"?>`);
await against('headings by depth', `<?ed element="title" context="section" role="heading" level="depth"?>`);
await against('two elements for a role, one preferred', `<?ed element="literal" role="code"?>\n<?ed element="code" role="code" preferred="yes"?>`);
await against('two elements for a role, none preferred', `<?ed element="literal" role="code"?>\n<?ed element="code" role="code"?>`);
