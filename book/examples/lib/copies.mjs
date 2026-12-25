// Can the engine lay a file beside the pages it writes -- has it the flow
// object file-copy? Asked as the stylesheets for HTML ask: an external
// procedure the engine has not is #f. Says yes or no.
import { readFileSync } from 'node:fs';
import { MemoryFiles } from './wasi.mjs';
import { Engine } from './engine.mjs';

const sheet = `<!DOCTYPE style-sheet PUBLIC "-//James Clark//DTD DSSSL Style Sheet//EN">
<style-sheet><style-specification><style-specification-body>
(declare-flow-object-class element "UNREGISTERED::James Clark//Flow Object Class::element")
(define known? (external-procedure "UNREGISTERED::Dazzle//Procedure::flow-object-class?"))
(root (make element gi: "p"
  (literal (if (if known? (apply known? (list "UNREGISTERED::Dazzle//Flow Object Class::file-copy")) #f) "yes" "no"))))
</style-specification-body></style-specification></style-sheet>
`;
const bytes = text => new TextEncoder().encode(text);
const files = new MemoryFiles({ '/work/copies.dsl': bytes(sheet), '/work/d.sgml': bytes('<!DOCTYPE d [<!ELEMENT d (#PCDATA)>]><d>x</d>\n') });
const engine = new Engine(await WebAssembly.compile(readFileSync(new URL('engine.wasm', import.meta.url))), { env: { DAZZLE_FONTS: '' }, cwd: '/work', files });
const { stdout } = await engine.run(['-t', 'sgml-html', '-d', 'copies.dsl', 'd.sgml']);
console.log(/<p>yes<\/p>/.test(stdout) ? 'yes' : 'no');
