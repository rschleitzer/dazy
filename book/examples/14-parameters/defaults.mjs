// The dazy stylesheets for DocBook as they are: what the pages of the
// guide say of the paper, the margins, the type and the labels.
import { dazy_files, set_alone, read } from './lab.mjs';
import { facts } from './facts.mjs';

const files = dazy_files({ 'guide.xml': read('guide/guide.xml'), 'plan.svg': read('guide/plan.svg') });
const { status, said, description } = await set_alone(files, 'guide.xml');
console.log(`set by docbook/dsssl/dazy.dsl: status ${status}, the engine said ${said === '' ? 'nothing' : JSON.stringify(said)}`);
for (const fact of facts(description)) console.log(fact);
