// The memo's dazy.json as the application lays it over the handles its
// hints make, and what follows from the file.
import { lab, flat, text_of, core_of, files_of, read } from './lab.mjs';
import { hints_of } from './hints.mjs';
import { ATOMIC, LOCKED, REFUSED } from './core.mjs';

const hinted = text_of('memo/memo-hinted.dtd');
const first = core_of({ ...files_of('memo'), '/work/memo.dtd': new TextEncoder().encode(hinted) });
await first.open('memo.xml', { declaration: 'xml.dcl' });
const made = (await hints_of(first)).handles;
// (five entries are combined name by name, the file's over the hints';
// every other entry of the file takes the place of the hints')
let handles = JSON.parse(text_of('memo/dazy.json'));
for (const key of ['marks', 'lists', 'roles', 'asked', 'enter']) if (made[key] || handles[key]) handles[key] = { ...(made[key] ?? {}), ...(handles[key] ?? {}) };
handles = { ...made, ...handles };
console.log('enter:', JSON.stringify(handles.enter), '| paragraph:', handles.paragraph, '| sections:', JSON.stringify(handles.sections), '| bar:', handles.bar);

const more = { 'memo.dtd': hinted, 'letter.aff': read('data/letter.aff'), 'letter.dic': read('data/letter.dic') };
const { core, editor } = await lab('memo', 'memo.xml', 'memo.dsl', handles, { more });
for (const name of handles.locked ?? []) await core.protect(LOCKED, name);
for (const name of handles.atomic ?? []) await core.protect(ATOMIC, name);

await editor.find('Moving', { exact: true });
console.log('typing into the locked subject:', await editor.insert('x'), '| protected:', (await core.refusal()).reason === REFUSED.PROTECTED);
console.log('the IDs to refer to:', editor.targets().map(({ id, element }) => `${id} (${element})`).join(', '));
await editor.find('once.', { exact: true }); await editor.step(1);
console.log('refer:', await editor.refer('after'), flat(await core.xml()).match(/<p>Close[^]*?<\/p>/)[0]);
await editor.undo();

// spelling: the small dictionary of the sample letter knows neither "sync"
// nor "archive"; a word in an element the handles skip is not looked at
console.log('marked before a dictionary:', (await editor.misspellings()).length);
console.log('dictionary:', await editor.dictionary('letter.aff', 'letter.dic'));
const words = [];
for (const wrong of await editor.misspellings()) {
  await core.keep(0, wrong.from.holder, wrong.from.at); await core.keep(1, wrong.to.holder, wrong.to.at);
  words.push(await editor.copy());
}
console.log('"archive" marked:', words.includes('archive'), '| "sync", in a code:', words.includes('sync'));
