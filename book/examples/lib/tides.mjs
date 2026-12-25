// book/examples/lib/tides.mjs -- the book of tide tables (tides/tides.xml)
// as the chapter on indexing leaves it: with the four index terms its
// first example lays in the application, written here as that example
// writes them -- and as it stands after a first pass through the whole
// book, with a term a second hand wrote. What the later examples of that
// chapter and those of the chapter on HTML begin with.
import { read } from './lab.mjs';

const put = (text, before, term) => {
  if (!text.includes(before)) throw new Error(`the book of tide tables has no "${before}"`);
  return text.replace(before, term + before);
};
// the four terms of "index this"
export function indexed() {
  let text = new TextDecoder().decode(read('tides/tides.xml'));
  text = put(text, 'harbour office', '<indexterm><primary>harbour office</primary></indexterm>');
  text = put(text, 'table.</para>', '<indexterm><primary>tide tables</primary></indexterm>');
  text = put(text, 'The inner basin', '<indexterm xml:id="ix.low-water" class="startofrange"><primary>low water</primary></indexterm>');
  text = put(text, '</para>\n</section>\n<section>', '<indexterm startref="ix.low-water" class="endofrange"/>');
  text = put(text, '<command>tides</command>. Its', '<indexterm><primary><command>tides</command> (command)</primary></indexterm>');
  return text;
}
// ... and one more, of another hand: the same entry with a capital
export const first_pass = () => put(indexed(), 'The table of a port', '<indexterm><primary>Tide tables</primary></indexterm>');
// ... and as it stands when its index is done: the two entries made one
// and the primary put under another, as the panel's commands do it, and
// two terms more written in the file -- an option with its markup, and a
// word that refers to another entry.
export function finished() {
  let text = first_pass()
    .replace('<primary>Tide tables</primary>', '<primary>tide tables</primary>')
    .replace('<primary>neap tides</primary>', '<primary>tides</primary><secondary>neap</secondary>');
  text = put(text, '<option>--port</option> names', '<indexterm><primary><option>--port</option> (option)</primary></indexterm>');
  text = put(text, 'The inner basin', '<indexterm><primary>ebb</primary><see>low water</see></indexterm>');
  return text;
}
