// Marks with a value, and attributes of a paragraph (a small note type).
import { lab } from './lab.mjs';

const { core, editor } = await lab('note', 'note.xml', 'note.dsl', {
  paragraph: 'p', marks: { bold: 'b' },
  values: { size: { element: 'span', attributes: ['size'] }, colour: { element: 'span', attributes: ['red', 'green', 'blue'] } },
  attributes: { align: { attribute: 'align', values: ['left', 'center', 'right'] }, indent: { attribute: 'indent', steps: ['1', '2', '3'] } },
});
await editor.find('two');
console.log('the size of a plain word:', await editor.value_now('size'));
console.log('size 14:', await editor.set_value('size', '14'), await core.xml(), JSON.stringify(await editor.value_now('size')));
console.log('colour 1, 0, 0:', await editor.set_value('colour', ['1', '0', '0']), await core.xml());
console.log('the size taken:', await editor.set_value('size', null), await core.xml());
console.log('the colour taken:', await editor.set_value('colour', null), await core.xml());
console.log('align center:', await editor.set_attribute('align', 'center'), await editor.attribute_now('align'), await core.xml());
console.log('indent, two steps in:', await editor.step_attribute('indent', 1), await editor.step_attribute('indent', 1), await editor.attribute_now('indent'));
console.log('and two back:', await editor.step_attribute('indent', -1), await editor.step_attribute('indent', -1), await editor.attribute_now('indent'), await core.xml());
console.log('right is taken, justify is not declared:', await editor.set_attribute('align', 'right'), await editor.set_attribute('align', 'justify'));
