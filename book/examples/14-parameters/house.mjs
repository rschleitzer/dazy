// A stylesheet over the dazy stylesheets that defines nine parameters
// again (guide/house.dsl): the same guide, the same questions.
import { dazy_files, set_alone, read } from './lab.mjs';
import { facts } from './facts.mjs';

const files = dazy_files({ 'guide.xml': read('guide/guide.xml'), 'plan.svg': read('guide/plan.svg'), 'house.dsl': read('guide/house.dsl') });
const { status, said, description } = await set_alone(files, 'guide.xml', 'house.dsl');
console.log(`set by house.dsl: status ${status}, the engine said ${said === '' ? 'nothing' : JSON.stringify(said)}`);
for (const fact of facts(description)) console.log(fact);
