// A stylesheet that was made and kept, and a document type that goes on:
// the handbook's document type gets an element, motto, and a document
// uses it. What the kept stylesheet lacks, what its pages make of the
// element without a rule, the stylesheet made again, and a rule written.
import { lab, made_for, shown_of, text_of, core_of, path_of } from './lab.mjs';
import { plain_of, unruled } from './plain.mjs';

const { files, made } = await made_for('handbook', 'handbook.xml', 'handbook.dsl');
const kept = made.text;
const encode = text => new TextEncoder().encode(text);
// the document type as it is now, and a handbook that has a motto
const dtd = text_of('handbook/handbook.dtd').replaceAll('|table)*', '|table|motto)*').replace('<!ENTITY % ed', '<!ELEMENT motto (#PCDATA|em)*>\n<!ENTITY % ed');
const document = text_of('handbook/handbook.xml').replace('<title>Finding</title>', '<title>Finding</title>\n    <motto>Nothing is lost.</motto>');
const now = { ...files, '/work/handbook.dtd': encode(dtd), '/work/handbook.xml': encode(document) };
const core = core_of(now);
console.log('the document type with one element more, a handbook with a motto: opened', (await core.open('handbook.xml', { declaration: 'xml.dcl' })).status);
const names = (await core.elements_declared()).map(element => element.name);
console.log('the kept stylesheet says whose it is:', /made by dazy from the\s+document type/.test(kept.slice(0, 1200)));
console.log('elements declared:', names.length, '| without a rule in the kept stylesheet:', JSON.stringify(unruled(kept, names)));

// what the pages make of it
const line_of = async sheet => {
  const { editor, opened } = await lab({ ...now, '/work/handbook.dsl': encode(sheet) }, 'handbook.xml', 'handbook.dsl', made.hints.handles, { keeps: true });
  if (opened.status !== 0) throw new Error(opened.messages);
  const line = shown_of(editor.description).find(line => line.text === 'Nothing is lost.');
  await editor.find('is lost.', { exact: true }); await editor.step(1);
  return `"${line.text}" [${line.faces}] ${line.line[6] < 0 ? 'in a line that is no paragraph of an element' : 'a paragraph of its own'}; the caret in ${await path_of(editor)}, the Enter key: ${await editor.enter()}`;
};
console.log('set with the kept stylesheet:', await line_of(kept));

// made again from the document type as it is now
const again = (await plain_of(core)).text;
console.log('made again:', again.split('\n').find(line => line.startsWith('(element motto')), '| without a rule:', JSON.stringify(unruled(again, names)));
console.log('set with that:', await line_of(again));

// or a rule written into the kept one
const written = kept.replace('\n</style-specification-body>', `
(element motto
  (make paragraph
    font-posture: 'italic
    space-after: %paragraph-space%
    (process-children)))

</style-specification-body>`);
console.log('a rule written into the kept stylesheet; without a rule:', JSON.stringify(unruled(written, names)));
console.log('set with that:', await line_of(written));

// what counts as a rule
console.log('a rule in a comment or in a string is none:', JSON.stringify(unruled(kept + ';; (element motto (x))\n(define x "(element motto")\n', names)));
console.log('a rule for the element in a context is one:', JSON.stringify(unruled([kept, '(element (chapter motto) (x))'], names)));
console.log('a stylesheet with a default rule lacks nothing:', unruled([kept, '(default (process-children))'], names));
