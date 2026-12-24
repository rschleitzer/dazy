// Three traps of a stylesheet of one's own, each tried on the small book
// (db/small.xml): a rule for every paragraph that forgets what the
// stylesheets' own rule does, the same rule going on to the one under it,
// and what a string may not hold because the file is read as SGML.
import { dazy_files, set_alone, read, over, as_dazy } from './lab.mjs';
import { lines } from './facts.mjs';

const small = { 'small.xml': as_dazy(read('db/small.xml')) };
async function tried(what, body, shown = /of two\.$/) {
  const { status, said, description } = await set_alone(dazy_files({ ...small, 'over.dsl': over(body) }), 'small.xml', 'over.dsl');
  if (status !== 0) { console.log(`${what}: not set -- ${said.split('\n')[0].replace(/^[^:]*:/, '')}`); return; }
  console.log(`${what}: ${lines(description).filter(l => shown.test(l.text)).map(l => `"${l.text}"`).join(', ')}`);
}
await tried('the stylesheets as they are', '');
await tried('a rule of one\'s own for every paragraph', `(element para
  (make paragraph space-before: 6pt (process-children)))`);
await tried('the same for one role, any other paragraph left to the rule under it', `(element para
  (if (equal? (attr "role") "lead")
      (make paragraph font-weight: 'bold (process-children))
      (next-match)))`);
const lead = string => `(element (chapter para)
  (make paragraph (literal "${string}") (process-children)))`;
await tried('a string that holds "</b>"', lead('</b> '), /Its paragraph/);
await tried('a string that holds "&b;"', lead('&b; '), /Its paragraph/);
await tried('the less-than sign and the ampersand by their numbers', lead('\\U-003C;/b> \\U-0026;b; '), /Its paragraph/);

// a rule that writes the text of its element out as one string
{
  const { dazy, path_of } = await import('./lab.mjs');
  const body = `(element (chapter para)
  (make paragraph space-before: 6pt (literal (data (current-node)))))`;
  const { editor } = await dazy('small.xml', { ...small, 'over.dsl': over(body) }, {}, 'over.dsl');
  const line = lines(editor.description).find(l => l.text.startsWith('Its paragraph'));
  await editor.click(line.number - 1, line.line[0] + 10000, line.line[1] + 5000);
  console.log(`a paragraph written out as one string: "${line.text}" is ${line.line[5].every(run => run[5] < 0) ? "the stylesheet's" : "the document's"}; a click on it puts the caret into ${await path_of(editor)}`);
}

// where a stylesheet lies: beside a catalogue that names the SGML
// declaration for XML it is read as XML too, and is not set
{
  const catalog = 'SGMLDECL "docbook/xml.dcl"\n';
  const beside = await set_alone(dazy_files({ ...small, 'over.dsl': over(''), catalog }), 'small.xml', 'over.dsl');
  console.log(`a stylesheet beside a catalog that names the declaration for XML: ${beside.status === 0 ? 'set' : 'not set -- ' + beside.said.split('\n')[0].replace(/^.*?:E: /, '')}`);
  const apart = await set_alone(dazy_files({ ...small, 'style/over.dsl': over('').replace('"docbook/dsssl/dazy.dsl"', '"../docbook/dsssl/dazy.dsl"'), catalog }), 'small.xml', 'style/over.dsl');
  console.log(`the same stylesheet in a directory of its own, style/: ${apart.status === 0 ? 'set, ' + apart.description.pages.length + ' pages' : 'not set -- ' + apart.said.split('\n')[0]}`);
}
// (and a catalogue beside it that names no declaration does no harm)
{
  const { status } = await set_alone(dazy_files({ ...small, 'over.dsl': over(''), catalog: 'PUBLIC "-//Example//ENTITIES Signs//EN" "signs.ent"\n' }), 'small.xml', 'over.dsl');
  console.log(`a stylesheet beside a catalog that names no declaration: ${status === 0 ? 'set' : 'not set'}`);
}
