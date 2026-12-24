// tests/web/noted.mjs -- the book of DocBook's shape with footnotes that
// stand at the foot of its pages: what tests/data has, with a `footnote`
// among what stands in a line, five of them in the document, and a
// stylesheet that makes a page-footnote of each (the extension class of the
// TeX backend, which dazzle sets at the foot of the page).
//
//   noted(files)   // the files of tests/data under /work, changed in place
//
// docbook.dtd and docbook.xml are those with footnotes then, and
// `notes.dsl` is the stylesheet. A footnote is called by a star: a number
// counts on behind one that comes in, and a key set from the pages the
// engine kept does not say it anew. Where a title is shown AGAIN -- in the
// contents, at the head of the pages, where a reference names it -- a
// footnote in it is not called: it would stand at the foot of each of
// those pages too.
const decoder = new TextDecoder(), encoder = new TextEncoder();

const RULES = `
(declare-flow-object-class page-footnote
  "UNREGISTERED::Sebastian Rahtz//Flow Object Class::page-footnote")
;; called by a star where it stands; what it holds at the foot of the page,
;; in no mode -- the first paragraph of an item is set in one
(element footnote
  (make sequence
    (make sequence font-size: 6pt position-point-shift: 3pt (literal "*"))
    (make page-footnote (with-mode #f (process-children)))))
(element (footnote para)
  (make paragraph font-size: 7pt line-spacing: 9pt space-after: 0pt
    font-weight: 'medium font-posture: 'upright font-family-name: "Helvetica"
    start-indent: 3mm first-line-start-indent: (if (= (child-number) 1) -3mm 0mm)
    (if (= (child-number) 1)
        (make line-field field-width: 3mm (literal "*"))
        (empty-sosofo))
    (process-children)))
(mode again
  (element title (process-children))
  (element footnote (empty-sosofo)))
`;

// where the stylesheet of the book shows a title again
const AGAIN = [
  `center-header: (make sequence font-size: 7pt
                     (with-mode title`,
  `(make paragraph start-indent: 5mm
      (with-mode title`,
  '(with-mode title (process-node-list (titles (element-with-id',
];

const LONG = 'A footnote the foot of its page cannot hold: it goes on at the foot of the next one. ';

// [what the document has, what it has with a footnote]
const CALLS = [
  ['with <emphasis>emphasis</emphasis>,', 'with <emphasis>emphasis</emphasis><footnote><para>The first footnote, of a few words.</para></footnote>,'],
  ['The second item, of two paragraphs.', 'The second item<footnote><para>Called in an item of a list.</para></footnote>, of two paragraphs.'],
  ['And a paragraph behind it,', 'And a paragraph<footnote><para>A footnote of two paragraphs.</para><para>This is its second, with <emphasis>emphasis</emphasis> in it.</para></footnote> behind it,'],
  ['<entry>A paragraph.</entry>', '<entry>A paragraph<footnote><para>Called in a cell of a table.</para></footnote>.</entry>'],
  ['The last paragraph of the book,', `The last paragraph<footnote><para>${LONG.repeat(14).trim()}</para></footnote> of the book,`],
];

export function noted(files) {
  const text = name => decoder.decode(files['/work/' + name]);
  let dtd = text('docbook.dtd');
  const inline = '<!ENTITY % inline "#PCDATA|';
  if (!dtd.includes(inline)) throw new Error('the document type of the book has no entity for what stands in a line');
  dtd = dtd.replace(inline, inline + 'footnote|') + '<!ELEMENT footnote (para+)>\n';
  let document = text('docbook.xml');
  for (const [was, now] of CALLS) {
    if (!document.includes(was)) throw new Error(`the book has not "${was}"`);
    document = document.replace(was, now);
  }
  let sheet = text('docbook.dsl');
  const end = '</style-specification-body>';
  if (!sheet.includes(end)) throw new Error('the stylesheet of the book does not end as expected');
  for (const was of AGAIN) {
    if (sheet.split(was).length !== 2) throw new Error(`the stylesheet of the book has not "${was}" once`);
    sheet = sheet.replace(was, was.replace('with-mode title', 'with-mode again'));
  }
  files['/work/docbook.dtd'] = encoder.encode(dtd);
  files['/work/docbook.xml'] = encoder.encode(document);
  files['/work/notes.dsl'] = encoder.encode(sheet.replace(end, RULES + end));
  return { document, calls: CALLS.length };
}
