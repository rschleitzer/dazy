// The roles that are no marks and no paragraphs, on a handbook whose
// document type says them (handbook/): what the reader makes of its hints,
// and an editor that has those handles and nothing else -- on the pages of
// the stylesheet made from the same hints.
import { lab, made_for, shown_of, flat, path_of, core_of, files_of } from './lab.mjs';
import { hints_of } from './hints.mjs';
import { ATOMIC } from './core.mjs';

const asked = core_of(files_of('handbook'));
console.log('opened:', (await asked.open('handbook.xml', { declaration: 'xml.dcl' })).status, '| hints:', (await asked.hints()).length);
const hints = await hints_of(asked);
console.log('errors', JSON.stringify(hints.errors), 'warnings', JSON.stringify(hints.warnings), 'left', JSON.stringify(hints.left));
// (a blank behind a colon and a comma, so that a long line breaks there)
for (const [name, handle] of Object.entries(hints.handles)) console.log(`"${name}": ${JSON.stringify(handle).replaceAll('":', '": ').replaceAll(',"', ', "')}`);

const { files, made } = await made_for('handbook', 'handbook.xml', 'handbook.dsl');
const { core, editor } = await lab(files, 'handbook.xml', 'handbook.dsl', hints.handles, { keeps: true });
const cut = async pattern => (flat(await core.xml()).replace(/> </g, '><').match(pattern) ?? ['(no match)'])[0];
const lines = () => shown_of(editor.description).map(line => line.text);
const back = async () => { for (let i = 0; i < 12 && await editor.undo(); i++); };

console.log('-- a footnote');
await editor.find('with the name', { exact: true }); await editor.step(1);
console.log('what the place takes:', (await editor.catalogue()).map(found => found.name).join(' '));
console.log('taken from it:', await editor.make('fn'), await cut(/with the name.*?<\/p>/), '| the caret in:', await path_of(editor));
console.log('typed:', await editor.insert('Or a part of it.'), await cut(/<fn><p>Or.*?<\/fn>/));
await editor.settle();
const caret = await editor.caret(), last = shown_of(editor.description).at(-1);
console.log(`the last line of its page: "${last.text}" | the caret in that line: ${caret !== null && caret.top === last.line[1]}`);
await back();

console.log('-- a reference');
console.log('the IDs to refer to:', editor.targets().map(({ id, element }) => `${id} (${element})`).join(', '));
await editor.find('with the name.', { exact: true }); await editor.step(1);
console.log('refer:', await editor.refer('sizes'), await cut(/with the name.*?<\/p>/));
await editor.settle();
console.log('the page:', JSON.stringify(lines().find(line => line.startsWith('Run'))));
await back();

console.log('-- terms');
await editor.find('Run', { exact: true });
console.log('entry:', await editor.entry(), await cut(/<terms><entry><term>Run.*?<\/terms>/));
console.log('Enter in the term:', await editor.enter(), '| the caret in:', await path_of(editor));
console.log('typed:', await editor.insert('The command.'), await cut(/<def><p>The.*?<\/def>/));
await back();

console.log('-- a table');
await editor.find('with the name.', { exact: true }); await editor.step(1);
console.log('a table of two rows and two columns:', await editor.insert_table(2, 2), await cut(/<table><grid.*?<\/table>/));
console.log('typed, the Tab key, typed:', await editor.insert('one'), await editor.tab(1), await editor.insert('two'), await cut(/<row><cell>one.*?<\/row>/));
await back();
await editor.find('North', { exact: true });
console.log('a column behind the first of the table that is there:', await editor.insert_column(1), await cut(/<grid.*?<col name="boxes"/), '...', await cut(/<head>.*?<\/head>/));
await back();

console.log('-- a caption');
await editor.find('About', { exact: true }); await editor.step(1);
console.log('Enter in the title of a remark:', await editor.enter(), await cut(/<note><caption>About.*?<\/note>/));
await back();

console.log('-- what comes and goes as a whole');
// (as the application does with `atomic` and `unless_shown` of the handles)
const whole = hints.handles.atomic.filter(name => !hints.handles.unless_shown.includes(name));
for (const name of whole) await core.protect(ATOMIC, name);
console.log('a whole:', whole.join(' '), '| a whole while the pages show nothing of it:', (await editor.whole_unless_shown(hints.handles.unless_shown)).join(' '));
const at = async () => (await editor.selection()).focus.at;
await editor.find('The archive', { exact: true }); await editor.step(1);
const before = await at();
await editor.step(1);
console.log('a step from behind "The archive", over the index word:', await at() - before, 'place | its text is found:', await editor.find('store', { exact: true }) > 0);
await editor.find('The archive', { exact: true }); await editor.step(1); await editor.step(1);
console.log('the Backspace key behind the index word:', await editor.erase(-1), await cut(/The archive.{0,16}/));
await back();
await editor.find(' says where', { exact: true }); await editor.step(-1);
console.log('the Backspace key behind the reference:', await editor.erase(-1), await cut(/, and .*?lies\./));
await back();
console.log('valid:', await core.valid());

// the same where the stylesheet shows what is said about the document
console.log('-- with %show-meta% #t');
const shown = made.text.replace('(define %show-meta% #f)', '(define %show-meta% #t)');
const other = await lab({ ...files, '/work/handbook.dsl': new TextEncoder().encode(shown) }, 'handbook.xml', 'handbook.dsl', hints.handles, { keeps: true });
console.log('on the pages:', shown_of(other.editor.description).filter(line => /^(archive|upkeep)$|store/.test(line.text)).map(line => `"${line.text.slice(0, 32)}"`).join(' '));
console.log('a whole while the pages show nothing of it:', (await other.editor.whole_unless_shown(hints.handles.unless_shown)).join(' ') || 'none');
await other.editor.find('upkeep', { exact: true }); await other.editor.step(1);
console.log('typed behind a keyword:', await other.editor.insert(' and care'), flat(await other.core.xml()).match(/<keyword>upkeep.*?<\/keyword>/)[0], '| in', await path_of(other.editor));
await other.editor.find('store', { exact: true }); await other.editor.step(1);
console.log('typed behind the text of the index word:', await other.editor.insert('room'), flat(await other.core.xml()).match(/<ix>store.*?<\/ix>/)?.[0] ?? '(the index word is as it was)', '| in', await path_of(other.editor));
