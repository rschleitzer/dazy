// tests/web/targets.mjs -- what a reference may refer to, by its title
// (web/targets.mjs): the elements of a document with an ID read out of its
// text with their headings, and found by what is typed. Without a browser:
// the field and its list are looked at in one.
//
//   node targets.mjs <data-dir>
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { targets_of, targets_found } from '../../web/targets.mjs';

const [data] = process.argv.slice(2);
if (!data) { console.log('usage: node targets.mjs <data-dir>'); process.exit(2); }
const failures = [];
let checks = 0;
const check = (held, text) => { checks++; if (!held) failures.push(text); };
const show = value => JSON.stringify(value);

const text = `<book id="b"><info><title>The <emphasis>whole</emphasis> book</title></info>
<!-- <section id="no"><title>None</title></section> --><?pi id="neither"?>
<chapter xml:id="one"><title><indexterm><primary>hidden</primary></indexterm>Caf&#233; &amp;
   more<footnote id="f"><para>A note</para></footnote></title>
<section id='deep' role="a > b"><title>Overview</title><para id="p">A paragraph that <code>goes</code> on.</para><anchor id="a"/></section>
<section id="two"><title>Overview <![CDATA[<x> & y]]></title><indexterm id="ix"><primary>Words</primary><secondary>of it</secondary></indexterm></section>
<figure id="bare"><section><title>Of what is in it</title></section></figure></chapter>
<para id="long">${'word '.repeat(40)}</para></book>`;
const all = targets_of(text, { leave_out: ['indexterm', 'footnote'] }), of = id => all.find(t => t.id === id);
check(all.map(t => t.id).join() === 'b,one,f,deep,p,a,two,ix,bare,long', `the IDs in the order of the document, none of a comment or an instruction: ${all.map(t => t.id)}`);
check(of('b').title === 'The whole book' && of('b').headed, `a heading in the first element of it: ${of('b').title}`);
check(of('one').title === 'Caf\u00e9 & more', `a heading without the index term and the footnote in it, its references read: ${of('one').title}`);
check(of('two').title === 'Overview <x> & y', `a CDATA section is its characters: ${of('two').title}`);
check(of('p').title === 'A paragraph that goes on.' && !of('p').headed, `without a heading, how its text begins: ${of('p').title}`);
check(of('a').title === '' && of('a').element === 'anchor', 'an empty element has none');
check(of('ix').title === 'Words of it' && of('f').title === 'A note', `what is left out of what is around it has its own text: ${show([of('ix').title, of('f').title])}`);
check(!of('bare').headed, `the heading of an element in it is not its own: ${show(of('bare'))}`);
check(of('long').title.length <= 60 && of('long').title.endsWith('\u2026'), `a long one is cut: ${of('long').title}`);
check(of('deep').within === 'Caf\u00e9 & more' && of('one').within === 'The whole book' && of('b').within === '' && of('deep').level === 2 && of('b').level === 0, `what each is in, and how deep: ${show(all.map(t => [t.id, t.within, t.level]))}`);
check(targets_of('<a id="x"><head>Named so</head></a>', { headings: ['head'] })[0].title === 'Named so', 'the headings are those the page names');

const ids = typed => targets_found(all, typed).map(t => t.id).join();
check(ids('') === ids('  ') && targets_found(all, '').length === all.length, 'nothing typed: all of them');
check(ids('overview') === 'deep,two', `by a title two have: ${ids('overview')}`);
check(ids('CAFE') === 'one' && ids('caf\u00e9') === 'one', 'capitals and accents are no matter');
check(ids('goes para') === 'p' && ids('more caf') === 'one', `every word, in any order: ${ids('goes para')}`);
check(ids('two') === 'two' && ids('book') === 'b' && ids('nowhere') === '', 'by the ID; none where none has it');
check(targets_found([{ id: 'a', title: 'The way' }, { id: 'b', title: 'Way back' }], 'way').map(t => t.id).join() === 'b,a', 'what begins with it comes first');

// (and the IDs of a document are those a list of them had)
const book = readFileSync(join(data, 'docbook.xml'), 'utf8'), body = book.slice(book.search(/<[a-z]/));
const listed = [...body.matchAll(/<([^\s<>\/!?]+)(?=[\s>])[^<>]*?\s(?:xml:)?id="([^"]*)"/g)].map(([, element, id]) => `${id} ${element}`);
const read = targets_of(body);
check(listed.length > 3 && show(read.map(t => `${t.id} ${t.element}`)) === show(listed), `the IDs of the book: ${show([listed, read.map(t => t.id)])}`);

if (failures.length) { console.log(`dazy-targets: FAIL -- ${failures.length} of ${checks}\n${failures.join('\n')}`); process.exit(1); }
console.log(`dazy-targets: PASS (${checks} checks: the elements of a document that have an ID, with their headings or how they begin, what each is in and how deep; found by words of the title or the ID, whatever the capitals and the accents)`);
