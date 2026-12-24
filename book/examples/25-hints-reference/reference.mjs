// The examples of the hints' reference read by the reader, each against a
// document type that has what it names (the sample letter's, the memo's),
// and every error and warning of its lists, one hint each.
import { text_of, core_of, files_of } from './lab.mjs';
import { hints_of } from './hints.mjs';

const DOCUMENTS = {
  letter: ['data', 'letter.dtd', '<letter id="l1"><head>h</head><p id="p1">p</p></letter>'],
  memo: ['memo', 'memo.dtd', '<memo><subject>s</subject></memo>'],
};
// the hints in the internal subset of a small document of that type
export async function read(type, hints, documents = DOCUMENTS, base = null) {
  const [dir, dtd, element] = documents[type];
  const files = base ?? files_of(dir);
  files['/work/doc.xml'] = new TextEncoder().encode(`<?xml version="1.0"?>\n<!DOCTYPE ${/<(\w+)/.exec(element)[1]} SYSTEM "${dtd}" [\n${hints}\n]>\n${element}\n`);
  const core = core_of(files);
  const opened = await core.open('doc.xml', { declaration: 'xml.dcl' });
  return opened.status === 0 ? hints_of(core) : { not_opened: opened };
}
export async function show(label, type, hints, documents, base) {
  const got = await read(type, hints, documents, base);
  if (got.not_opened) { console.log(`${label} [${type}]: NOT OPENED (${got.not_opened.status}) ${got.not_opened.messages}`); return; }
  console.log(`${label} [${type}]: errors ${got.errors.length}, warnings ${got.warnings.length}, left ${got.left.length} | ${JSON.stringify(got.handles)}`);
  for (const line of got.errors) console.log('   error:', line.replace(/^<\?ed[^]*?\?>: /, ''));
  for (const line of got.warnings) console.log('   warning:', line.replace(/^<\?ed[^]*?\?>: /, ''));
  for (const line of got.left) console.log('   left:', line);
}

if (process.argv[1].endsWith('reference.mjs')) {
  console.log('-- the examples');
  await show('the form, over two lines and with the other quotes', 'letter', `<?ed attlist="p" attr="align"\n     value="justify" tip="Both edges straight"?>\n<?ed element='i' tip='Slanted: a title, a word of another language -- "so"'?>`);
  await show('a role by the element alone', 'letter', '<?ed element="b" role="bold"?>');
  await show('a role by a value of an attribute', 'memo', '<?ed element="em" attr="kind" value="strong" role="bold"?>');
  await show('a break', 'letter', '<?ed element="br" role="break"?>');
  await show('another icon', 'letter', '<?ed element="b" role="bold" icon="heading"?>');
  await show('an icon that is no role\'s', 'letter', '<?ed element="b" role="bold" icon="zebra"?>');
  await show('the letter\'s hints', 'letter', `<?ed-version 1?>
<?ed element="head" role="heading" level="1" tip="What the letter is about"?>
<?ed element="p" role="paragraph" tip="A paragraph of the letter"?>
<?ed element="b" role="bold" tip="Heavy: what must not be missed"?>
<?ed element="i" role="italic"?>
<?ed element='i' tip='Slanted: a title, a word of another language -- "so"'?>
<?ed element="ul" role="list-unordered" tip="A list whose items have no order"?>
<?ed element="ol" role="list-ordered"?>
<?ed element="li" role="list-item" tip="An item of a list"?>
<?ed element="li" context="ol" tip="An item with its number"?>
<?ed element="table" role="table"?>
<?ed element="row" role="row"?>
<?ed element="cell" role="cell"?>
<?ed element="p" attr="role" value="motto" role="quote"?>
<?ed attlist="p" attr="align" tip="Where the lines of the paragraph stand"?>
<?ed attlist="p" attr="align"
     value="justify" tip="Both edges straight"?>`);
  await show('another version', 'letter', '<?ed-version 2?>\n<?ed element="b" role="bold"?>');
  await show('a target that begins with ed-', 'letter', '<?ed-zebra 1?>\n<?ed element="b" role="bold"?>');
  await show('another target, and a hint in a comment', 'letter', '<?xml-stylesheet href="a.css"?>\n<!-- <?ed element="b" role="bold"?> -->\n<?ed element="i" role="italic"?>');

  console.log('-- the errors, one hint each');
  const wrong = [
    '<?ed element="p" tipp="x"?>', '<?ed element="p" tip="x" tip="y"?>', '<?ed element="p" attlist="p" attr="align" tip="x"?>', '<?ed tip="x"?>',
    '<?ed element="zebra" tip="x"?>', '<?ed element="b" context="zebra" tip="x"?>', '<?ed attlist="p" attr="zebra" tip="x"?>', '<?ed element="p" attr="zebra" value="x" role="quote"?>',
    '<?ed attlist="p" value="left" tip="x"?>', '<?ed attlist="p" attr="align" value="zebra" tip="x"?>', '<?ed attlist="p" tip="x"?>',
    '<?ed attlist="p" attr="align" tip="x" role="bold"?>', '<?ed attlist="p" attr="align"?>', '<?ed element="p"?>',
    '<?ed element="li" context="p" tip="x"?>', '<?ed element="b" tip="x" level="1"?>', '<?ed element="b" role="heavy"?>', '<?ed element="b" role="break"?>',
    '<?ed element="p" attr="align" role="quote"?>', '<?ed element="b" role="bold" level="1"?>', '<?ed element="head" role="heading" level="one"?>',
    '<?ed element="head" role="heading" level="depth"?>', '<?ed element="b" role="bold" src="id"?>', '<?ed element="b" role="bold" preferred="maybe"?>',
    '<?ed element="b" tip=unquoted?>',
  ];
  for (const hint of wrong) {
    const got = await read('letter', hint);
    console.log(`${hint}\n   ${[...got.errors, ...got.warnings.map(line => 'warning: ' + line)].map(line => line.replace(hint + ': ', '')).join(' | ')}`);
  }
  console.log('-- what the roles need of each other');
  await show('a list without an item', 'letter', '<?ed element="p" role="paragraph"?>\n<?ed element="ul" role="list-unordered"?>');
  await show('a table without a row', 'letter', '<?ed element="table" role="table"?>');
  await show('a row without a cell', 'letter', '<?ed element="table" role="table"?>\n<?ed element="row" role="row"?>');
  console.log('-- the warnings');
  await show('said twice', 'letter', '<?ed element="b" tip="one"?>\n<?ed element="b" tip="two"?>\n<?ed element="li" context="ol" tip="a"?>\n<?ed element="li" context="ol" tip="b"?>\n<?ed attlist="p" attr="align" tip="a"?>\n<?ed attlist="p" attr="align" tip="b"?>\n<?ed attlist="p" attr="align" value="left" tip="a"?>\n<?ed attlist="p" attr="align" value="left" tip="b"?>\n<?ed element="i" role="italic"?>\n<?ed element="i" role="italic"?>\n<?ed element="b" role="bold"?>\n<?ed element="i" role="bold"?>');
}
