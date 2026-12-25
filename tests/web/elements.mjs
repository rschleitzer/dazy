// tests/web/elements.mjs -- elements that are what the view asks of them,
// for the probes that run it without a browser (reading.mjs, blocks.mjs):
// a text area is its text and its selection, an element its attributes,
// its listeners and what was put into it. Importing this puts a `document`
// of such elements where the view looks for the browser's.
export class Element {
  constructor(tag) {
    this.tag = tag;
    this.attributes = new Map();
    this.listeners = new Map();
    this.children = [];
    this.parentNode = null;
    this.style = {};
    this.className = '';
    this.classList = { add() {}, remove() {}, toggle() {} };
    this.offsetLeft = 0; this.offsetTop = 0; this.offsetWidth = 0;
    this.text = '';
    this.selectionStart = 0; this.selectionEnd = 0; this.selectionDirection = 'none';
    // how often the text was given anew
    this.given = 0;
    this.replaced = 0;
    this.textContent = '';
  }
  // (a text area given a text has its caret behind it)
  get value() { return this.text; }
  set value(text) { this.text = String(text); this.selectionStart = this.selectionEnd = this.text.length; this.selectionDirection = 'none'; this.given++; }
  setSelectionRange(start, end, direction = 'none') { this.selectionStart = start; this.selectionEnd = end; this.selectionDirection = direction; }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.has(name) ? this.attributes.get(name) : null; }
  addEventListener(type, listener) { this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]); }
  appendChild(child) { child.parentNode = this; this.children.push(child); return child; }
  remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter(c => c !== this); this.parentNode = null; }
  // (what was in it is gone; how often it was given its children anew is counted)
  replaceChildren(...children) { for (const c of this.children) c.parentNode = null; this.children = []; for (const c of children) this.appendChild(c); this.replaced++; }
  focus() {}
  scrollIntoView() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0 }; }
  // an event told; whether a listener prevented what the browser would do
  tell(type, event = {}) {
    let prevented = false;
    for (const listener of this.listeners.get(type) ?? []) listener({ type, preventDefault() { prevented = true; }, ...event });
    return prevented;
  }
}
globalThis.document = {
  createElement: tag => new Element(tag),
  // (some browsers tell a selection that has changed at the document, for the element that has the focus)
  activeElement: null,
  listeners: [],
  addEventListener(type, listener) { this.listeners.push([type, listener]); },
  tell(type) { for (const [told, listener] of this.listeners) if (told === type) listener({ type }); },
};
globalThis.getComputedStyle = () => ({ position: 'relative' });
