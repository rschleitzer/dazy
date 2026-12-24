// The two stylesheets over the main one that come with the dazy
// stylesheets as examples, scaly.dsl and standard.dsl: the guide set with
// each.
import { dazy_files, set_alone, read } from './lab.mjs';
import { lines } from './facts.mjs';

const guide = { 'guide.xml': read('guide/guide.xml'), 'plan.svg': read('guide/plan.svg') };
for (const sheet of ['docbook/dsssl/dazy.dsl', 'docbook/dsssl/scaly.dsl', 'docbook/dsssl/standard.dsl']) {
  const { status, said, description } = await set_alone(dazy_files(guide), 'guide.xml', sheet);
  const all = lines(description);
  const chapter = all.findLast(l => /Tides$/.test(l.text) && !/Tables/.test(l.text)), section = all.findLast(l => /Tide Tables$/.test(l.text));
  const note = all.find(l => /^(Note|NOTE)/.test(l.text)), under = all[all.indexOf(note) + 1];
  console.log(`${sheet}: status ${status}, the engine said ${said === '' ? 'nothing' : JSON.stringify(said)}; "${chapter.text}" and "${section.text}" on page ${chapter.number}${chapter.number === section.number ? '' : ' and ' + section.number}; `
    + `the note: "${note.text}"${/falls dry/.test(note.text) ? '' : ` over "${under.text}"`}`);
}
